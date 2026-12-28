import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPatientCount = vi.fn();
const mockAppointmentGroupBy = vi.fn();
const mockQueueCount = vi.fn();
const mockOrderCount = vi.fn();
const mockItemCount = vi.fn();
const mockPaymentAggregate = vi.fn();
const mockInvoiceAggregate = vi.fn();
const mockBranchFindMany = vi.fn();
const mockAuditFindMany = vi.fn();
const mockAuditCount = vi.fn();

vi.mock('../src/config/database.js', () => ({
  prisma: {
    $queryRaw: vi.fn(),
    $disconnect: vi.fn(),
    $transaction: vi.fn(async (arg: unknown) => {
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      return [];
    }),
    patient: { count: mockPatientCount },
    appointment: { groupBy: mockAppointmentGroupBy },
    queueEntry: { count: mockQueueCount },
    diagnosticOrder: { count: mockOrderCount },
    diagnosticOrderItem: { count: mockItemCount },
    payment: { aggregate: mockPaymentAggregate },
    invoice: { aggregate: mockInvoiceAggregate },
    branch: { findMany: mockBranchFindMany },
    auditLog: { findMany: mockAuditFindMany, count: mockAuditCount },
  },
  disconnectDatabase: vi.fn(),
}));

let createApp: typeof import('../src/app.js').createApp;
let signAccessToken: typeof import('../src/utils/jwt.js').signAccessToken;

const BRANCH_NORTH = '11111111-1111-4111-8111-111111111111';
const BRANCH_SOUTH = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '33333333-3333-4333-8333-333333333333';

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    'postgresql://postgres:postgres@localhost:5432/apon_health_test';
  process.env.JWT_ACCESS_SECRET =
    'test-access-secret-with-at-least-32-characters';
  process.env.JWT_REFRESH_SECRET =
    'test-refresh-secret-with-at-least-32-characters';

  ({ createApp } = await import('../src/app.js'));
  ({ signAccessToken } = await import('../src/utils/jwt.js'));
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Management Analytics & Audit Viewer', () => {
  it('computes server-side operational summary and rates', async () => {
    const token = signAccessToken({
      userId: ADMIN_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockPatientCount.mockResolvedValueOnce(12);
    mockAppointmentGroupBy.mockResolvedValueOnce([
      { status: 'COMPLETED', _count: { _all: 8 } },
      { status: 'CANCELLED', _count: { _all: 1 } },
      { status: 'NO_SHOW', _count: { _all: 1 } },
    ]);
    mockQueueCount.mockResolvedValueOnce(3);
    mockOrderCount.mockResolvedValueOnce(5);
    mockItemCount.mockResolvedValueOnce(2);
    mockPaymentAggregate.mockResolvedValueOnce({ _sum: { amount: '14500.00' } });
    mockInvoiceAggregate.mockResolvedValueOnce({
      _sum: { totalAmount: '20000.00', paidAmount: '14500.00' },
    });
    mockBranchFindMany.mockResolvedValueOnce([
      { id: BRANCH_NORTH, code: 'DHK-NORTH', name: 'Dhaka North' },
    ]);

    const app = createApp();
    const res = await request(app)
      .get('/api/v1/analytics/overview?range=7d')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary.totalPatients).toBe(12);
    expect(res.body.data.summary.appointmentsInPeriod).toBe(10);
    expect(res.body.data.summary.outstandingBalancesBdt).toBe('5500.00');
    expect(res.body.data.rates.completionRatePct).toBe(80);
  });

  it('blocks cross-branch audit log queries for Branch Admin', async () => {
    const token = signAccessToken({
      userId: ADMIN_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    const app = createApp();
    const res = await request(app)
      .get(`/api/v1/audit?branchId=${BRANCH_SOUTH}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BRANCH_ACCESS_DENIED');
  });
});
