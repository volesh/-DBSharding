import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from './User.js';

@Entity({ name: 'todos' })
export class Todo {
    @PrimaryGeneratedColumn({ type: 'integer' })
    id!: number;

    @Column({ name: 'user_id', type: 'varchar', length: 255 })
    userId!: string;

    @Column({ type: 'varchar', length: 255 })
    title!: string;

    @Column({ type: 'boolean', default: false })
    completed!: boolean;

    @ManyToOne(() => User)
    @JoinColumn({ name: 'user_id' })
    user?: User;
}
