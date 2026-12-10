import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {createRemoteJWKSet, jwtVerify} from 'jose';
import {UsersService} from '../users/users.service.js';
import {ROLES_KEY} from './auth.decorators.js';
import {Role} from './role.enum.js';

const ISSUER = 'http://localhost:8081/realms/music';
const jwks = createRemoteJWKSet(
  new URL(`${ISSUER}/protocol/openid-connect/certs`),
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = request.headers.authorization?.replace(/^Bearer /, '');
    if (!token) throw new UnauthorizedException('Missing bearer token');

    let payload;
    try {
      ({payload} = await jwtVerify(token, jwks, {issuer: ISSUER}));
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const kcRoles: string[] = (payload as any).realm_access?.roles ?? [];
    const user = await this.usersService.findOrCreateByKeycloakId(
      payload.sub!,
      payload.preferred_username as string,
    );
    request.user = {...user, roles: kcRoles};

    const required = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (required && !required.some((r) => kcRoles.includes(r))) {
      throw new ForbiddenException(`Requires role ${required.join(' or ')}`);
    }
    return true;
  }
}