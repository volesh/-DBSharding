import { randomInt } from 'crypto';

export class UserIdResolver {
    private static readonly LOGICAL_SHARD_BITS = 16;
    private static readonly SEQUENCE_BITS = 7;

    private static readonly LOGICAL_SHARD_COUNT = 2 ** UserIdResolver.LOGICAL_SHARD_BITS;
    private static readonly SEQUENCE_COUNT = 2 ** UserIdResolver.SEQUENCE_BITS;

    generateUserId(): string {
        const timestamp = BigInt(Date.now());
        const logicalShardId = randomInt(UserIdResolver.LOGICAL_SHARD_COUNT);
        const sequence = randomInt(UserIdResolver.SEQUENCE_COUNT);

        const userId =
            (timestamp << BigInt(UserIdResolver.LOGICAL_SHARD_BITS + UserIdResolver.SEQUENCE_BITS)) |
            (BigInt(logicalShardId) << BigInt(UserIdResolver.SEQUENCE_BITS)) |
            BigInt(sequence);

        return userId.toString();
    }

    getLogicalShardForUser(userId: string): number {
        const numericId = this.parseUserId(userId);

        return this.getLogicalShardId(numericId);
    }

    getPhysicalShardForUser(userId: string): string {
        const numericId = this.parseUserId(userId);
        const logicalShardId = this.getLogicalShardId(numericId);

        return this.getPhysicalShard(logicalShardId);
    }

    private getLogicalShardId(userId: bigint): number {
        return Number((userId >> BigInt(UserIdResolver.SEQUENCE_BITS)) & BigInt(UserIdResolver.LOGICAL_SHARD_COUNT - 1));
    }

    private getPhysicalShard(logicalShardId: number): string {
        const range = logicalShardRanges.find(({ start, end }) => logicalShardId >= start && logicalShardId <= end);

        if (!range) {
            throw new Error(`Cannot resolve physical shard for logical shard: ${logicalShardId}`);
        }

        return range.physicalShard;
    }

    private parseUserId(userId: string): bigint {
        try {
            return BigInt(userId);
        } catch {
            throw new Error(`Cannot resolve shard for userId: ${userId}`);
        }
    }
}

type LogicalShardRange = {
    start: number;
    end: number;
    physicalShard: string;
};

const logicalShardRanges: LogicalShardRange[] = [
    {
        start: 0,
        end: 32767,
        physicalShard: 'shard1',
    },
    {
        start: 32768,
        end: 65535,
        physicalShard: 'shard2',
    },
];
