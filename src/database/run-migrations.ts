import 'reflect-metadata';
import { runShardMigrations, shardDataSources } from './shards.js';

runShardMigrations()
    .then(async () => {
        await Promise.all(shardDataSources.map(({ write }) => write.destroy()));

        console.log('Migrations completed on all shards');
    })
    .catch(async (error: unknown) => {
        await Promise.all(
            shardDataSources.map(({ write }) => (write.isInitialized ? write.destroy() : Promise.resolve())),
        );

        console.error('Failed to run shard migrations', error);
        process.exit(1);
    });
