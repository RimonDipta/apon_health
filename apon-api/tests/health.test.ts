import { beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const mockQueryRaw = vi.fn();

vi.mock('../src/config/database.js', () => ({
  prisma: {
    $queryRaw: mockQueryRaw,
    $disconnect: vi.fn(),
  },
  disconnectDatabase: vi.fn(),
}));

let createApp: typeof import('../src/app.js').createApp;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    'postgresql://postgres:postgres@localhost:5432/apon_health_test';
  process.env.JWT_ACCESS_SECRET =
    'test-access-secret-with-at-least-32-characters';
  process.env.JWT_REFRESH_SECRET =
    'test-refresh-secret-with-at-least-32-characters';

  ({ createApp } = await import('../src/app.js'));
});

describe('GET /api/v1/health', () => {
  it('returns 200 and database status up when database check succeeds', async () => {
    mockQueryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
    const app = createApp();

    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.checks.database.status).toBe('up');
    expect(typeof response.body.data.checks.database.latencyMs).toBe('number');
  });

  it('returns 503 and degraded status when database check fails', async () => {
    mockQueryRaw.mockRejectedValueOnce(new Error('Connection refused'));
    const app = createApp();

    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.data.status).toBe('degraded');
    expect(response.body.data.checks.database.status).toBe('down');
    expect(response.body.data.checks.database.latencyMs).toBeNull();
  });
});

describe('404 Not Found handler', () => {
  it('returns structured 404 JSON for unknown routes', async () => {
    const app = createApp();

    const response = await request(app).get('/api/v1/non-existent');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});

describe('OpenAPI / Swagger Documentation', () => {
  it('serves OpenAPI 3.0.3 specification JSON at /api/v1/openapi.json', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/openapi.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/auth/login']).toBeDefined();
    expect(res.body.paths['/appointments']).toBeDefined();
    expect(res.body.paths['/billing/invoices']).toBeDefined();
  });
});
