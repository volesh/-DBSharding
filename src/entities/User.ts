import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'users' })
export class User {
    // Not DB-generated: the id must be picked by the app *before* insert, since
    @PrimaryColumn({ type: 'varchar', length: 255 })
    id!: string;

    @Column({ type: 'varchar', length: 255 })
    name!: string;

    @Column({ type: 'integer' })
    age!: number;

    @Column({ type: 'varchar', length: 32 })
    phone!: string;
}
