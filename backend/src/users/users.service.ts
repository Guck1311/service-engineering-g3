import {Injectable, NotFoundException} from '@nestjs/common';
import {InjectRepository} from '@nestjs/typeorm';
import {Repository} from 'typeorm';
import {Role} from '../common/role.enum.js';
import {User} from './user.entity.js';

/** Read access to the users; also used by `AuthGuard` to resolve the caller. */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /**
   * Lists all users.
   *
   * @returns All users, ordered by id.
   */
  findAll(): Promise<User[]> {
    return this.users.find({order: {id: 'ASC'}});
  }

  /**
   * Looks up a user without failing.
   *
   * @param id - User id.
   * @returns The user, or `null` if no user has this id.
   */
  findById(id: number): Promise<User | null> {
    return this.users.findOneBy({id});
  }

  /**
   * Loads a user that must exist.
   *
   * @param id - User id.
   * @returns The user.
   * @throws NotFoundException if no user has this id.
   */
  async getById(id: number): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return user;
  }

  /**
   * Resolves the local user for a Keycloak identity, creating it on first login.
   * The stored role is kept in step with the role from the token, because roles
   * are managed in Keycloak.
   *
   * @param keycloakId - The token's `sub` claim.
   * @param username - The token's `preferred_username` claim, used as name of a new user.
   * @param role - The role derived from the token's realm roles.
   * @returns The existing or newly created user.
   */
  async findOrCreateByKeycloakId(
    keycloakId: string,
    username: string,
    role: Role,
  ): Promise<User> {
    const existing = await this.users.findOneBy({keycloakId});
    if (existing) {
      if (existing.role !== role) {
        existing.role = role;
        await this.users.update(existing.id, {role});
      }
      return existing;
    }
    try {
      return await this.users.save(
        this.users.create({keycloakId, name: username, role}),
      );
    } catch {
      // Two first requests raced and the other insert won (unique constraint).
      const created = await this.users.findOneBy({keycloakId});
      if (!created) throw new Error('Could not create user');
      return created;
    }
  }
}
