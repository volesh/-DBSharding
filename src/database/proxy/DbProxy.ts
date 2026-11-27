import { DataSource } from 'typeorm';
import { ShardConnectionManager } from './ShardConnectionManager';
import { UserIdResolver } from './UserIdResolver';

export class DbProxy {
    constructor(
        private readonly userIdResolver: UserIdResolver,
        private readonly shardConnectionManager: ShardConnectionManager,
    ) {}

    async read<T>(userId: string, callBack: (db: DataSource) => Promise<T>): Promise<T> {
        const shardId = this.userIdResolver.getPhysicalShardForUser(userId);
        const dataSource = this.shardConnectionManager.getReadDataSource(shardId);
        return callBack(dataSource);
    }

    async write<T>(userId: string, callBack: (db: DataSource) => Promise<T>): Promise<T> {
        const shardId = this.userIdResolver.getPhysicalShardForUser(userId);
        const dataSource = this.shardConnectionManager.getWriteDataSource(shardId);
        return callBack(dataSource);
    }
}
