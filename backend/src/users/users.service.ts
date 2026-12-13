import {Injectable, NotFoundException} from '@nestjs/common';
import {InjectRepository} from '@nestjs/typeorm';
import {Repository} from 'typeorm';
import {User} from './user.entity.js';

/** Read access to the users; also used by `AuthGuard` to resolve the caller. */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  findAll(): Promise<User[]> {
    return this.users.find({order: {id: 'ASC'}});
  }

  findById(id: number): Promise<User | null> {
    return this.users.findOneBy({id});
  }

  async getById(id: number): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return user;
  }

  /**
   * Resolves the local user for a Keycloak identity, creating it on first login.
   *
   * @param keycloakId - The token's `sub` claim.
   * @param username - The token's `preferred_username` claim.
   * @returns The existing or newly created user.
   */
  async findOrCreateByKeycloakId(
    keycloakId: string,
    username: string,
  ): Promise<User> {
    const existing = await this.users.findOneBy({keycloakId});
    if (existing) {
      return existing;
    }
    try {
      return await this.users.save(
        this.users.create({keycloakId, name: username}),
      );
    } catch {
      // Two first requests raced and the other insert won (unique constraint).
      const created = await this.users.findOneBy({keycloakId});
      if (!created) throw new Error('Could not create user');
      return created;
    }
  }
}
