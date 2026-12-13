import {Column, Entity, PrimaryGeneratedColumn} from 'typeorm';
import {Role} from '../common/role.enum.js';

/**
 * A user of the application. Accounts live in Keycloak; this row links a
 * Keycloak identity to the user's data (collection, comments, ratings) and is
 * created on the user's first request.
 */
@Entity()
export class User {
  /** Primary key, used in URLs such as `/users/{id}/collection`. */
  @PrimaryGeneratedColumn()
  id: number;

  /** Display name. */
  @Column()
  name: string;

  /** Copy of the role from the last access token; Keycloak decides access. */
  @Column({type: 'simple-enum', enum: Role, default: Role.USER})
  role: Role;

  /** Keycloak user id (the token's `sub` claim); `null` until linked. */
  @Column({type: 'varchar', unique: true, nullable: true})
  keycloakId!: string | null;
}
