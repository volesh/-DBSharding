import 'reflect-metadata';
import dns from 'node:dns/promises';
import express from 'express';
import type { DataSource, EntityManager } from 'typeorm';
import { getShardHealth, initializeShardDataSources } from './database/shards.js';
import { shardConnectionManager, userIdResolver } from './database/proxy/index.js';
import { User } from './entities/User.js';
import { Todo } from './entities/Todo.js';

const app = express();
const port = Number(process.env.PORT) || 3000;

// Maps a shard to the hostnames HAProxy can pick from, so we can turn the raw
// IP that inet_server_addr() returns back into a readable "shard1-replica2".
const replicaHostsByShard: Record<string, string[]> = {
    shard1: [process.env.SHARD_1_REPLICA_1_HOST, process.env.SHARD_1_REPLICA_2_HOST].filter((host): host is string => Boolean(host)),
    shard2: [process.env.SHARD_2_REPLICA_1_HOST, process.env.SHARD_2_REPLICA_2_HOST].filter((host): host is string => Boolean(host)),
};

const primaryHostByShard: Record<string, string | undefined> = {
    shard1: process.env.SHARD_1_PRIMARY_HOST,
    shard2: process.env.SHARD_2_PRIMARY_HOST,
};

const resolveServerHost = async (shardId: string, operation: 'read' | 'write', ip: string | null): Promise<string> => {
    if (!ip) return 'unknown';

    if (operation === 'write') {
        return primaryHostByShard[shardId] ?? ip;
    }

    for (const host of replicaHostsByShard[shardId] ?? []) {
        try {
            const { address } = await dns.lookup(host);
            if (address === ip) return host;
        } catch {
            // host not resolvable right now — fall through and try the next one
        }
    }

    return ip;
};

// TypeORM has no public API for live pool metrics, so this reaches into the
// pg.Pool the postgres driver keeps internally under `driver.master`.
const getPoolStats = (dataSource: DataSource) => {
    const pool = (dataSource.driver as unknown as { master: { totalCount: number; idleCount: number; waitingCount: number } }).master;

    return {
        total: pool.totalCount,
        active: pool.totalCount - pool.idleCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
    };
};

// Runs work inside a single DB transaction and reports which physical server handled it,
// so every response can show which shard/replica actually served the request.
const withServerInfo = async <T>(
    dataSource: DataSource,
    shardId: string,
    operation: 'read' | 'write',
    work: (manager: EntityManager) => Promise<T>,
) => {
    const { data, server_addr } = await dataSource.transaction(async (manager) => {
        const data = await work(manager);
        const [{ server_addr }] = await manager.query<{ server_addr: string | null }[]>('SELECT inet_server_addr() AS server_addr');
        return { data, server_addr };
    });

    return {
        data,
        shardId,
        serverHost: await resolveServerHost(shardId, operation, server_addr),
        pool: getPoolStats(dataSource),
    };
};

const parseUserId = (raw: string): string | null => (raw.trim() !== '' ? raw : null);

type ResolvedShard = { shardId: string; logicalShardId: number };

// getPhysicalShardForUser/getLogicalShardForUser throw (not return null) when they
// can't resolve a shard — turn that into a 400 instead of an unhandled 500.
const resolveShardOr400 = (userId: string, response: express.Response): ResolvedShard | undefined => {
    try {
        return {
            shardId: userIdResolver.getPhysicalShardForUser(userId),
            logicalShardId: userIdResolver.getLogicalShardForUser(userId),
        };
    } catch {
        response.status(400).json({ error: `Cannot resolve a shard for userId "${userId}"` });
        return undefined;
    }
};

const parseTodoId = (raw: string): number | null => {
    const id = Number(raw);
    return Number.isInteger(id) ? id : null;
};

const randomName = () => `User-${Math.floor(Math.random() * 100_000)}`;
const randomAge = () => 18 + Math.floor(Math.random() * 60);
const randomPhone = () => `+1${Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)}`;

const TODO_TITLES = ['Buy groceries', 'Walk the dog', 'Write report', 'Clean the house', 'Read a book', 'Call mom', 'Fix the bug', 'Water plants'];
const randomTodoTitle = () => TODO_TITLES[Math.floor(Math.random() * TODO_TITLES.length)];

app.get('/health', async (_request, response) => {
    response.status(200).json({
        status: 'ok',
        shards: getShardHealth(),
    });
});

app.get('/users/create', async (_request, response) => {
    const userId = userIdResolver.generateUserId();
    const resolved = resolveShardOr400(userId, response);
    if (!resolved) return;
    const { shardId, logicalShardId } = resolved;

    const dataSource = shardConnectionManager.getWriteDataSource(shardId);

    const user = { id: userId, name: randomName(), age: randomAge(), phone: randomPhone() };

    try {
        const result = await withServerInfo(dataSource, shardId, 'write', async (manager) => {
            await manager.getRepository(User).insert(user);
            return user;
        });

        console.log(
            `[createUser] id=${userId} logicalShard=${logicalShardId} shard=${shardId} target=${result.serverHost} pool=${JSON.stringify(result.pool)}`,
        );

        response
            .status(201)
            .json({ user: result.data, shardId: result.shardId, logicalShardId, serverHost: result.serverHost, pool: result.pool });
    } catch (error) {
        console.error(`[createUser] FAILED id=${userId} shard=${shardId}`, error);
        response.status(500).json({ error: 'failed to create user' });
    }
});

app.get('/users/:id', async (request, response) => {
    const userId = parseUserId(request.params.id);
    if (userId === null) {
        response.status(400).json({ error: `Invalid user id "${request.params.id}"` });
        return;
    }

    const resolved = resolveShardOr400(userId, response);
    if (!resolved) return;
    const { shardId, logicalShardId } = resolved;

    const dataSource = shardConnectionManager.getReadDataSource(shardId);

    try {
        const result = await withServerInfo(dataSource, shardId, 'read', (manager) => manager.getRepository(User).findOneBy({ id: userId }));

        console.log(`[getUser] id=${userId} logicalShard=${logicalShardId} shard=${shardId} target=${result.serverHost} pool=${JSON.stringify(result.pool)}`);

        if (!result.data) {
            response
                .status(404)
                .json({ error: 'user not found', shardId: result.shardId, logicalShardId, serverHost: result.serverHost, pool: result.pool });
            return;
        }

        response
            .status(200)
            .json({ user: result.data, shardId: result.shardId, logicalShardId, serverHost: result.serverHost, pool: result.pool });
    } catch (error) {
        console.error(`[getUser] FAILED id=${userId} shard=${shardId}`, error);
        response.status(500).json({ error: 'failed to get user' });
    }
});

app.get('/todos/create/:userId', async (request, response) => {
    const userId = parseUserId(request.params.userId);
    if (userId === null) {
        response.status(400).json({ error: `Invalid user id "${request.params.userId}"` });
        return;
    }

    const resolved = resolveShardOr400(userId, response);
    if (!resolved) return;
    const { shardId, logicalShardId } = resolved;

    const dataSource = shardConnectionManager.getWriteDataSource(shardId);

    try {
        const result = await withServerInfo(dataSource, shardId, 'write', (manager) =>
            manager.getRepository(Todo).save({ userId, title: randomTodoTitle(), completed: false }),
        );

        console.log(
            `[createTodo] userId=${userId} logicalShard=${logicalShardId} shard=${shardId} target=${result.serverHost} pool=${JSON.stringify(result.pool)}`,
        );

        response
            .status(201)
            .json({ todo: result.data, shardId: result.shardId, logicalShardId, serverHost: result.serverHost, pool: result.pool });
    } catch (error) {
        // Postgres foreign key violation: the user doesn't exist in this shard.
        if ((error as { code?: string }).code === '23503') {
            response.status(404).json({ error: `user ${userId} not found in ${shardId}` });
            return;
        }

        console.error(`[createTodo] FAILED userId=${userId} shard=${shardId}`, error);
        response.status(500).json({ error: 'failed to create todo' });
    }
});

app.get('/todos/:userId/:todoId', async (request, response) => {
    const userId = parseUserId(request.params.userId);
    const todoId = parseTodoId(request.params.todoId);
    if (userId === null || todoId === null) {
        response.status(400).json({ error: `Invalid id: userId="${request.params.userId}" todoId="${request.params.todoId}"` });
        return;
    }

    const resolved = resolveShardOr400(userId, response);
    if (!resolved) return;
    const { shardId, logicalShardId } = resolved;

    const dataSource = shardConnectionManager.getReadDataSource(shardId);

    try {
        const result = await withServerInfo(dataSource, shardId, 'read', (manager) => manager.getRepository(Todo).findOneBy({ id: todoId, userId }));

        console.log(
            `[getTodo] userId=${userId} todoId=${todoId} logicalShard=${logicalShardId} shard=${shardId} target=${result.serverHost} pool=${JSON.stringify(result.pool)}`,
        );

        if (!result.data) {
            response
                .status(404)
                .json({ error: 'todo not found', shardId: result.shardId, logicalShardId, serverHost: result.serverHost, pool: result.pool });
            return;
        }

        response
            .status(200)
            .json({ todo: result.data, shardId: result.shardId, logicalShardId, serverHost: result.serverHost, pool: result.pool });
    } catch (error) {
        console.error(`[getTodo] FAILED userId=${userId} todoId=${todoId} shard=${shardId}`, error);
        response.status(500).json({ error: 'failed to get todo' });
    }
});

initializeShardDataSources()
    .then(() => {
        app.listen(port, () => {
            console.log(`Server is running on port ${port}`);
        });
    })
    .catch((error: unknown) => {
        console.error('Failed to initialize database shards', error);
        process.exit(1);
    });
