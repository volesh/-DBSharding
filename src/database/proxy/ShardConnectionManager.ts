import { DataSource } from 'typeorm';

type ShardConnections = { read: DataSource; write: DataSource };

export class ShardConnectionManager {
    private readonly shards = new Map<string, ShardConnections>();

    registerShard(shardId: string, connections: ShardConnections): void {
        this.shards.set(shardId, connections);
    }

    getReadDataSource(shardId: string): DataSource {
        const shard = this.shards.get(shardId);
        if (!shard) throw new Error(`Unknown shard: ${shardId}`);
        return shard.read;
    }

    getWriteDataSource(shardId: string): DataSource {
        const shard = this.shards.get(shardId);
        if (!shard) throw new Error(`Unknown shard: ${shardId}`);
        return shard.write;
    }
}
