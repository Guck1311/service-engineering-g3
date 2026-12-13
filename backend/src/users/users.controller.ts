import {Controller, Get, Param, ParseIntPipe} from '@nestjs/common';
import {ApiOkResponse, ApiOperation, ApiTags} from '@nestjs/swagger';
import {ApiErrors} from '../common/api-error.dto.js';
import {CurrentUser} from '../common/auth.decorators.js';
import {UserDto} from './dto/user.dto.js';
import {User} from './user.entity.js';
import {UsersService} from './users.service.js';

/** Read-only endpoints under `/users`; accounts and roles are managed in Keycloak. */
@ApiTags('users')
@ApiErrors(401)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * `GET /users/me` - returns the caller, i.e. the user that belongs to the
   * Keycloak access token. Created on the first request of a new Keycloak user.
   *
   * @param caller - The caller, resolved by `AuthGuard`.
   * @returns The caller.
   */
  @Get('me')
  @ApiOperation({summary: 'Get the logged-in user'})
  @ApiOkResponse({type: UserDto})
  me(@CurrentUser() caller: User): UserDto {
    return UserDto.from(caller);
  }

  /**
   * `GET /users` - lists all users that have logged in at least once (and the seeded ones).
   *
   * @returns All users.
   */
  @Get()
  @ApiOperation({summary: 'List all users'})
  @ApiOkResponse({type: [UserDto]})
  async findAll(): Promise<UserDto[]> {
    const users = await this.usersService.findAll();
    return users.map(UserDto.from);
  }

  /**
   * `GET /users/{id}` - returns one user.
   *
   * @param id - User id from the path.
   * @returns The user.
   * @throws NotFoundException if the user does not exist.
   */
  @Get(':id')
  @ApiOperation({summary: 'Get one user'})
  @ApiOkResponse({type: UserDto})
  @ApiErrors(404)
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<UserDto> {
    return UserDto.from(await this.usersService.getById(id));
  }
}
