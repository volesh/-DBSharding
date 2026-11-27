import type { MigrationInterface, QueryRunner } from 'typeorm';
import { TableForeignKey } from 'typeorm';

export class ChangeUserIdToString1791800600000 implements MigrationInterface {
    name = 'ChangeUserIdToString1791800600000';

    async up(queryRunner: QueryRunner): Promise<void> {
        const todosTable = await queryRunner.getTable('todos');
        const userIdForeignKey = todosTable?.foreignKeys.find((fk) => fk.columnNames.includes('user_id'));
        if (userIdForeignKey) {
            await queryRunner.dropForeignKey('todos', userIdForeignKey);
        }

        await queryRunner.query('ALTER TABLE "users" ALTER COLUMN "id" TYPE varchar(255) USING "id"::varchar(255)');
        await queryRunner.query('ALTER TABLE "todos" ALTER COLUMN "user_id" TYPE varchar(255) USING "user_id"::varchar(255)');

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
        const todosTable = await queryRunner.getTable('todos');
        const userIdForeignKey = todosTable?.foreignKeys.find((fk) => fk.columnNames.includes('user_id'));
        if (userIdForeignKey) {
            await queryRunner.dropForeignKey('todos', userIdForeignKey);
        }

        await queryRunner.query('ALTER TABLE "users" ALTER COLUMN "id" TYPE integer USING "id"::integer');
        await queryRunner.query('ALTER TABLE "todos" ALTER COLUMN "user_id" TYPE integer USING "user_id"::integer');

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
}
