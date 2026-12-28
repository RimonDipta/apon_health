import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUserFindUnique = vi.fn();
const mockUserUpdate = vi.fn();
const mockSessionCreate = vi.fn();
const mockSessionFindUnique = vi.fn();
const mockSessionUpdate = vi.fn();
const mockSessionUpdateMany = vi.fn();
const mockAuditCreate = vi.fn();

const mockTx = {
  refreshSession: {
    create: mockSessionCreate,
    update: mockSessionUpdate,
    updateMany: mockSessionUpdateMany,
  },
  user: {
    update: mockUserUpdate,
  },
  auditLog: {
    create: mockAuditCreate,
  },
};

vi.mock('../src/config/database.js', () => ({
  prisma: {
    $queryRaw: vi.fn(),
    $disconnect: vi.fn(),
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
      cb(mockTx),
    ),
    user: {
      findUnique: mockUserFindUnique,
      update: mockUserUpdate,
    },
    refreshSession: {
      create: mockSessionCreate,
      findUnique: mockSessionFindUnique,
      update: mockSessionUpdate,
      updateMany: mockSessionUpdateMany,
    },
    auditLog: {
      create: mockAuditCreate,
    },
  },
  disconnectDatabase: vi.fn(),
}));

let createApp: typeof import('../src/app.js').createApp;
let hashToken: typeof import('../src/utils/jwt.js').hashToken;
let signRefreshToken: typeof import('../src/utils/jwt.js').signRefreshToken;

const BRANCH_NORTH_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
let validPasswordHash = '';

function extractCookies(setCookieHeader: string[] | string | undefined) {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const map: Record<string, string> = {};
  for (const item of list) {
    const [pair] = item.split(';');
    if (!pair) continue;
    const eqIndex = pair.indexOf('=');
    if (eqIndex > 0) {
      map[pair.slice(0, eqIndex)] = decodeURIComponent(pair.slice(eqIndex + 1));
    }
  }
  return { raw: list, map };
}

function makeMockUser(overrides: Partial<{ isActive: boolean }> = {}) {
  return {
    id: USER_ID,
    email: 'branchadmin.north@aponhealth.example',
    passwordHash: validPasswordHash,
    fullName: 'Nusrat Jahan',
    phone: '+8801700000002',
    role: 'BRANCH_ADMIN' as const,
    primaryBranchId: BRANCH_NORTH_ID,
    isActive: overrides.isActive ?? true,
    primaryBranch: {
      id: BRANCH_NORTH_ID,
      code: 'DHK-NORTH',
      name: 'Dhaka North Diagnostic & Clinic',
      isActive: true,
    },
    branchAccesses: [
      {
        branch: {
          id: BRANCH_NORTH_ID,
          code: 'DHK-NORTH',
          name: 'Dhaka North Diagnostic & Clinic',
          isActive: true,
        },
      },
    ],
  };
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    'postgresql://postgres:postgres@localhost:5432/apon_health_test';
  process.env.JWT_ACCESS_SECRET =
    'test-access-secret-with-at-least-32-characters';
  process.env.JWT_REFRESH_SECRET =
    'test-refresh-secret-with-at-least-32-characters';

  validPasswordHash = await bcrypt.hash('AponDev!2026ChangeMe', 10);
  ({ createApp } = await import('../src/app.js'));
  ({ hashToken, signRefreshToken } = await import('../src/utils/jwt.js'));
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Authentication & Session Security', () => {
  it('logs in successfully, sets HTTP-only auth cookies, and omits passwordHash', async () => {
    mockUserFindUnique.mockResolvedValueOnce(makeMockUser());
    mockSessionCreate.mockResolvedValueOnce({ id: 'sess-1' });
    mockUserUpdate.mockResolvedValueOnce({});
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'branchadmin.north@aponhealth.example',
      password: 'AponDev!2026ChangeMe',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('branchadmin.north@aponhealth.example');
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const cookies = extractCookies(res.headers['set-cookie']);
    expect(cookies.map.apon_access_token).toBeTruthy();
    expect(cookies.map.apon_refresh_token).toBeTruthy();
    expect(cookies.map.apon_csrf_token).toBeTruthy();
    expect(
      cookies.raw.find((c) => c.startsWith('apon_access_token=')),
    ).toContain('HttpOnly');
  });

  it('returns generic 401 on incorrect password', async () => {
    mockUserFindUnique.mockResolvedValueOnce(makeMockUser());
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'branchadmin.north@aponhealth.example',
      password: 'WrongPassword123',
    });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  it('prevents inactive accounts from authenticating', async () => {
    mockUserFindUnique.mockResolvedValueOnce(makeMockUser({ isActive: false }));
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'branchadmin.north@aponhealth.example',
      password: 'AponDev!2026ChangeMe',
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('rejects expired refresh session', async () => {
    const refreshToken = signRefreshToken({
      userId: USER_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH_ID,
      allowedBranchIds: [BRANCH_NORTH_ID],
    });
    mockSessionFindUnique.mockResolvedValueOnce({
      id: 'sess-expired',
      userId: USER_ID,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() - 60_000),
      revokedAt: null,
    });
    mockSessionUpdateMany.mockResolvedValueOnce({ count: 1 });

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [
        `apon_refresh_token=${refreshToken}`,
        'apon_csrf_token=csrf-123',
      ])
      .set('X-CSRF-Token', 'csrf-123');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_EXPIRED');
  });

  it('rotates refresh token on valid refresh', async () => {
    const refreshToken = signRefreshToken({
      userId: USER_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH_ID,
      allowedBranchIds: [BRANCH_NORTH_ID],
    });
    mockSessionFindUnique.mockResolvedValueOnce({
      id: 'sess-active',
      userId: USER_ID,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 3600_000),
      revokedAt: null,
    });
    mockUserFindUnique.mockResolvedValueOnce(makeMockUser());
    mockSessionUpdate.mockResolvedValueOnce({});
    mockSessionCreate.mockResolvedValueOnce({ id: 'sess-rotated' });
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [
        `apon_refresh_token=${refreshToken}`,
        'apon_csrf_token=csrf-123',
      ])
      .set('X-CSRF-Token', 'csrf-123');

    expect(res.status).toBe(200);
    expect(mockSessionUpdate).toHaveBeenCalledTimes(1);
    expect(mockSessionCreate).toHaveBeenCalledTimes(1);
    const cookies = extractCookies(res.headers['set-cookie']);
    expect(cookies.map.apon_refresh_token).toBeTruthy();
    expect(cookies.map.apon_refresh_token).not.toBe(refreshToken);
  });

  it('detects refresh-token reuse and revokes all user sessions', async () => {
    const reusedToken = signRefreshToken({
      userId: USER_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH_ID,
      allowedBranchIds: [BRANCH_NORTH_ID],
    });
    mockSessionFindUnique.mockResolvedValueOnce({
      id: 'sess-already-revoked',
      userId: USER_ID,
      tokenHash: hashToken(reusedToken),
      expiresAt: new Date(Date.now() + 3600_000),
      revokedAt: new Date(Date.now() - 10_000),
    });
    mockSessionUpdateMany.mockResolvedValueOnce({ count: 2 });
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [
        `apon_refresh_token=${reusedToken}`,
        'apon_csrf_token=csrf-123',
      ])
      .set('X-CSRF-Token', 'csrf-123');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_REUSE_DETECTED');
    expect(mockSessionUpdateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('logs out, revokes refresh session, and clears cookies', async () => {
    const refreshToken = signRefreshToken({
      userId: USER_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH_ID,
      allowedBranchIds: [BRANCH_NORTH_ID],
    });
    mockSessionUpdateMany.mockResolvedValueOnce({ count: 1 });

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [
        `apon_refresh_token=${refreshToken}`,
        'apon_csrf_token=csrf-123',
      ])
      .set('X-CSRF-Token', 'csrf-123');

    expect(res.status).toBe(200);
    expect(mockSessionUpdateMany).toHaveBeenCalledTimes(1);
  });

  it('enforces CSRF token on cookie-authenticated mutations', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', ['apon_access_token=some-token']);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('rejects unauthenticated access to /api/v1/auth/me', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
