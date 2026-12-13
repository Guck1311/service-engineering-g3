import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {jwtVerify} from 'jose';
import type {User} from '../users/user.entity.js';
import type {UsersService} from '../users/users.service.js';
import {AuthGuard} from './auth.guard.js';
import {Role} from './role.enum.js';

vi.mock('jose', () => ({
  createRemoteJWKSet: vi.fn(() => 'jwks'),
  jwtVerify: vi.fn(),
}));

const anna: User = {
  id: 2,
  name: 'Anna',
  role: Role.USER,
  keycloakId: 'kc-anna',
};

function contextFor(headers: Record<string, string>) {
  const request: Record<string, any> = {headers};
  const context = {
    switchToHttp: () => ({getRequest: () => request}),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
  return {context, request};
}

/** Makes the mocked token verification succeed with the given realm roles. */
function tokenWithRoles(roles: string[]) {
  vi.mocked(jwtVerify).mockResolvedValue({
    payload: {
      sub: 'kc-anna',
      preferred_username: 'anna',
      realm_access: {roles},
    },
  } as any);
}

describe('AuthGuard', () => {
  let reflector: Reflector;
  let usersService: UsersService;
  let guard: AuthGuard;

  beforeEach(() => {
    vi.mocked(jwtVerify).mockReset();
    reflector = new Reflector();
    usersService = {
      findOrCreateByKeycloakId: vi.fn(async () => anna),
    } as unknown as UsersService;
    guard = new AuthGuard(reflector, usersService);
  });

  it('rejects a missing bearer token', async () => {
    const {context} = contextFor({});
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects an invalid or expired token', async () => {
    vi.mocked(jwtVerify).mockRejectedValue(new Error('bad token'));
    const {context} = contextFor({authorization: 'Bearer broken'});
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('attaches the caller with the token roles to the request', async () => {
    tokenWithRoles([Role.USER]);
    const {context, request} = contextFor({authorization: 'Bearer valid'});

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(usersService.findOrCreateByKeycloakId).toHaveBeenCalledWith(
      'kc-anna',
      'anna',
      Role.USER,
    );
    expect(request.user).toEqual({...anna, roles: [Role.USER]});
  });

  it('stores ADMIN as role when the token has the ADMIN realm role', async () => {
    tokenWithRoles(['offline_access', Role.ADMIN]);
    await guard.canActivate(
      contextFor({authorization: 'Bearer valid'}).context,
    );

    expect(usersService.findOrCreateByKeycloakId).toHaveBeenCalledWith(
      'kc-anna',
      'anna',
      Role.ADMIN,
    );
  });

  it('rejects an authorization header that is not a bearer token', async () => {
    const {context} = contextFor({authorization: 'Basic YWRtaW46YWRtaW4='});
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(jwtVerify).not.toHaveBeenCalled();
  });

  it('enforces @Roles using the roles from the token', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.ADMIN]);

    tokenWithRoles([Role.USER]);
    await expect(
      guard.canActivate(contextFor({authorization: 'Bearer valid'}).context),
    ).rejects.toThrow(ForbiddenException);

    tokenWithRoles([Role.ADMIN]);
    await expect(
      guard.canActivate(contextFor({authorization: 'Bearer valid'}).context),
    ).resolves.toBe(true);
  });
});
