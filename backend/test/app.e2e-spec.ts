import {INestApplication} from '@nestjs/common';
import {Test, TestingModule} from '@nestjs/testing';
import request from 'supertest';
import {App} from 'supertest/types';
import {DataSource} from 'typeorm';
import {configureApp} from './../src/setup.js';
import {User} from './../src/users/user.entity.js';

// Replaces the Keycloak token check: the "token" is just the name of the caller.
vi.mock('jose', () => {
  const identities: Record<string, any> = {
    admin: {sub: 'kc-admin', preferred_username: 'admin', realm_access: {roles: ['ADMIN']}},
    anna: {sub: 'kc-anna', preferred_username: 'anna', realm_access: {roles: ['USER']}},
  };
  return {
    createRemoteJWKSet: vi.fn(() => 'jwks'),
    jwtVerify: vi.fn(async (token: string) => {
      const payload = identities[token];
      if (!payload) throw new Error('invalid token');
      return {payload};
    }),
  };
});

// Seeded users: 1 = Admin, 2 = Anna, 3 = Ben
const ADMIN = {Authorization: 'Bearer admin'};
const ANNA = {Authorization: 'Bearer anna'};

describe('Music Collection Manager API (e2e)', () => {
  let app: INestApplication<App>;
  let api: () => ReturnType<typeof request>;

  beforeEach(async () => {
    process.env.DB_PATH = ':memory:';
    // Imported after setting DB_PATH, because the module reads it at load time.
    const {AppModule} = await import('./../src/app.module.js');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    // Link the seeded users to the fake Keycloak identities above.
    const users = app.get(DataSource).getRepository(User);
    await users.update(1, {keycloakId: 'kc-admin'});
    await users.update(2, {keycloakId: 'kc-anna'});

    api = () => request(app.getHttpServer());
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects requests without a bearer token', () => {
    return api().get('/api/v1/music-items').expect(401);
  });

  it('rejects an invalid token', () => {
    return api()
      .get('/api/v1/music-items')
      .set({Authorization: 'Bearer nonsense'})
      .expect(401);
  });

  it('lists the catalogue with pagination and filters', async () => {
    const res = await api()
      .get('/api/v1/music-items?type=ALBUM')
      .set(ANNA)
      .expect(200);
    expect(res.body.meta).toEqual({page: 1, limit: 20, total: 1});
    // trackCount and durationSeconds are stored values; they must match the seed.
    expect(res.body.data[0]).toMatchObject({
      title: 'Abbey Road',
      trackCount: 3,
      durationSeconds: 626,
      averageRating: 4.5,
    });
  });

  it('only lets admins change the catalogue', async () => {
    const track = {type: 'TRACK', title: 'Yesterday', durationSeconds: 125};
    await api().post('/api/v1/music-items').set(ANNA).send(track).expect(403);
    await api().post('/api/v1/music-items').set(ADMIN).send(track).expect(201);
  });

  it('validates the body of new items', async () => {
    // title missing
    await api()
      .post('/api/v1/music-items')
      .set(ADMIN)
      .send({type: 'PLAYLIST'})
      .expect(400);
    // negative trackCount
    await api()
      .post('/api/v1/music-items')
      .set(ADMIN)
      .send({type: 'PLAYLIST', title: 'Mix', trackCount: -1})
      .expect(400);
  });

  it('manages the own collection and rejects DISLIKE + favourite', async () => {
    await api()
      .post('/api/v1/users/2/collection')
      .set(ANNA)
      .send({musicItemId: 5})
      .expect(201);
    await api()
      .post('/api/v1/users/2/collection')
      .set(ANNA)
      .send({musicItemId: 5})
      .expect(409);
    await api()
      .post('/api/v1/users/3/collection')
      .set(ANNA)
      .send({musicItemId: 5})
      .expect(403);

    await api()
      .patch('/api/v1/users/2/collection/5')
      .set(ANNA)
      .send({reaction: 'DISLIKE', favourite: true})
      .expect(400);
    const res = await api()
      .patch('/api/v1/users/2/collection/5')
      .set(ANNA)
      .send({reaction: 'LIKE', favourite: true})
      .expect(200);
    expect(res.body).toMatchObject({reaction: 'LIKE', favourite: true});

    await api().delete('/api/v1/users/2/collection/5').set(ANNA).expect(204);
  });

  it('creates a rating once and replaces it afterwards', async () => {
    await api()
      .put('/api/v1/music-items/1/ratings/2')
      .set(ANNA)
      .send({stars: 3})
      .expect(201);
    await api()
      .put('/api/v1/music-items/1/ratings/2')
      .set(ANNA)
      .send({stars: 5})
      .expect(200);
    const res = await api()
      .get('/api/v1/music-items/1/ratings')
      .set(ANNA)
      .expect(200);
    expect(res.body).toMatchObject({average: 5, count: 1});
  });

  it('removes a deleted item from all collections', async () => {
    await api().delete('/api/v1/music-items/6').set(ADMIN).expect(204);
    const res = await api()
      .get('/api/v1/users/2/collection')
      .set(ANNA)
      .expect(200);
    expect(res.body.data.map((e: any) => e.musicItem.id)).not.toContain(6);
  });
});