import { type MigrationInterface, type QueryRunner, Table, TableForeignKey } from 'typeorm';

export class CreateTodosTable1791800400000 implements MigrationInterface {
    name = 'CreateTodosTable1791800400000';

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(
            new Table({
                name: 'todos',
                columns: [
                    {
                        name: 'id',
                        type: 'integer',
                        isPrimary: true,
                        isGenerated: true,
                        generationStrategy: 'increment',
                    },
                    {
                        name: 'user_id',
                        type: 'integer',
                        isNullable: false,
                    },
                    {
                        name: 'title',
                        type: 'varchar',
                        length: '255',
                        isNullable: false,
                    },
                    {
                        name: 'completed',
                        type: 'boolean',
                        isNullable: false,
                        default: false,
                    },
                ],
            }),
            true,
        );

        await queryRunner.createForeignKey(
            'todos',
            new TableForeignKey({
                columnNames: ['user_id'],
                referencedTableName: 'users',
                referencedColumnNames: ['id'],
                onDelete: 'CASCADE',
            }),
        );
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable('todos', true);
    }
}
