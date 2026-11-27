import { type MigrationInterface, type QueryRunner, Table } from 'typeorm';

// Runs against every shard's own database (same as every other migration here),
// so each shard ends up with an identical small copy of the shard registry.
export class CreateShardsTable1791800700000 implements MigrationInterface {
    name = 'CreateShardsTable1791800700000';

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(
            new Table({
                name: 'shards',
                columns: [
                    {
                        name: 'id',
                        type: 'uuid',
                        isPrimary: true,
                        default: 'gen_random_uuid()',
                    },
                    {
                        name: 'name',
                        type: 'varchar',
                        length: '255',
                        isNullable: false,
                        isUnique: true,
                    },
                ],
            }),
            true,
        );

        await queryRunner.query(`INSERT INTO "shards" ("name") VALUES ('shard1'), ('shard2')`);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable('shards', true);
    }
}
