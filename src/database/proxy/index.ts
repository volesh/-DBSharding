import { shardDataSources } from '../shards';
import { DbProxy } from './DbProxy';
import { ShardConnectionManager } from './ShardConnectionManager';
import { UserIdResolver } from './UserIdResolver';

export const shardConnectionManager = new ShardConnectionManager();
for (const { name, read, write } of shardDataSources) {
    shardConnectionManager.registerShard(name, { read, write });
}

export const userIdResolver = new UserIdResolver();
export const dbProxy = new DbProxy(userIdResolver, shardConnectionManager);
