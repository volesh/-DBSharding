import { DataSource, type DataSourceOptions } from 'typeorm';

const getRequiredEnv = (name: string) => {
    const value = process.env[name];

    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }

    return value;
};

const dbPort = Number(getRequiredEnv('DB_PORT'));
const username = getRequiredEnv('DB_USERNAME');
const password = getRequiredEnv('DB_PASSWORD');
const database = getRequiredEnv('DB_NAME');
const dbPoolMax = Number(getRequiredEnv('DB_POOL_MAX'));

type ShardConfig = {
    name: string;
    writeHost: string;
    readHost: string;
};

const shardConfigs: ShardConfig[] = [
    {
        name: 'shard1',
        writeHost: getRequiredEnv('SHARD_1_PGBOUNCER_WRITE_HOST'),
        readHost: getRequiredEnv('SHARD_1_PGBOUNCER_READ_HOST'),
    },
    {
        name: 'shard2',
        writeHost: getRequiredEnv('SHARD_2_PGBOUNCER_WRITE_HOST'),
        readHost: getRequiredEnv('SHARD_2_PGBOUNCER_READ_HOST'),
    },
];

const createDataSource = (host: string, name: string): DataSource => {
    const options: DataSourceOptions = {
        type: 'postgres',
        host,
        port: dbPort,
        username,
        password,
        database,

        synchronize: false,
        logging: false,

        entities: ['src/entities/**/*.ts'],
        migrations: ['src/migrations/**/*.ts'],

        extra: {
            max: dbPoolMax,
        },
    };

    return new DataSource(options);
};

export type ShardDataSource = { name: string; write: DataSource; read: DataSource };

export const shardDataSources: ShardDataSource[] = shardConfigs.map((config) => ({
    name: config.name,
    write: createDataSource(config.writeHost, config.name),
    read: createDataSource(config.readHost, config.name),
}));

export const initializeShardDataSources = async (): Promise<void> => {
    await Promise.all(shardDataSources.flatMap(({ write, read }) => [write.initialize(), read.initialize()]));
};

export const getShardHealth = () => shardDataSources.map(({ name, write, read }) => ({ name, write: write.isInitialized, read: read.isInitialized }));

export const runShardMigrations = async (): Promise<void> => {
    for (const { write } of shardDataSources) {
        await write.initialize();
        await write.runMigrations();
    }
};
