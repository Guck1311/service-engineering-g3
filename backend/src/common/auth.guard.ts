import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {createRemoteJWKSet, jwtVerify, type JWTPayload} from 'jose';
import {UsersService} from '../users/users.service.js';
import {ROLES_KEY} from './auth.decorators.js';
import {Role} from './role.enum.js';

/** The claims of a Keycloak access token that the API reads. */
interface KeycloakPayload extends JWTPayload {
  preferred_username?: string;
  realm_access?: {roles?: string[]};
}

/**
 * Authenticates every request with a Keycloak access token and enforces the
 * roles declared with {@link Roles}.
 *
 * The token is a JWT signed by Keycloak. Its signature is checked with
 * Keycloak's public keys (JWKS, fetched once and cached by `jose`), so no call
 * to Keycloak is needed per request. Configured by `KEYCLOAK_URL` (default
 * `http://localhost:8081`) and `KEYCLOAK_REALM` (default `music`).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly reflector: Reflector,
    private readonly usersService: UsersService,
  ) {
    const url = process.env.KEYCLOAK_URL ?? 'http://localhost:8081';
    const realm = process.env.KEYCLOAK_REALM ?? 'music';
    this.issuer = `${url}/realms/${realm}`;
    this.jwks = createRemoteJWKSet(
      new URL(`${this.issuer}/protocol/openid-connect/certs`),
    );
  }

  /**
   * Verifies the bearer token, stores the caller as `request.user` and checks
   * the roles declared with {@link Roles}.
   *
   * @param context - Execution context of the current request.
   * @returns `true` if the request may proceed.
   * @throws UnauthorizedException if the token is missing, invalid or expired.
   * @throws ForbiddenException if the caller lacks a required role.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Missing bearer token');

    let payload: KeycloakPayload;
    try {
      // Checks signature, expiry and that the token was issued by our realm.
      ({payload} = await jwtVerify<KeycloakPayload>(token, this.jwks, {
        issuer: this.issuer,
      }));
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    if (!payload.sub) throw new UnauthorizedException('Token has no subject');

    // The roles in the token are authoritative; the stored role mirrors them
    // so that lists of users show the right role.
    const roles = payload.realm_access?.roles ?? [];
    const user = await this.usersService.findOrCreateByKeycloakId(
      payload.sub,
      payload.preferred_username ?? payload.sub,
      roles.includes(Role.ADMIN) ? Role.ADMIN : Role.USER,
    );
    request.user = {...user, roles};

    const required = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (required && !required.some(r => roles.includes(r))) {
      throw new ForbiddenException(`Requires role ${required.join(' or ')}`);
    }
    return true;
  }
}
