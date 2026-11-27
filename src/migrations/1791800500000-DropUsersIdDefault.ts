import type { MigrationInterface, QueryRunner } from 'typeorm';

// users.id is picked by the app (UserIdResolver needs it before it knows which
// shard to write to), so the per-shard serial default would just produce
// colliding ids across shards and must not be used.
export class DropUsersIdDefault1791800500000 implements MigrationInterface {
    name = 'DropUsersIdDefault1791800500000';

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "users" ALTER COLUMN "id" DROP DEFAULT');
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('CREATE SEQUENCE IF NOT EXISTS "users_id_seq" OWNED BY "users"."id"');
        await queryRunner.query('ALTER TABLE "users" ALTER COLUMN "id" SET DEFAULT nextval(\'users_id_seq\')');
    }
}
