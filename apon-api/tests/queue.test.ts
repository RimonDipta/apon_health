import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockBranchFindUnique = vi.fn();
const mockQueueFindMany = vi.fn();
const mockQueueFindFirst = vi.fn();
const mockQueueFindUnique = vi.fn();
const mockQueueFindUniqueOrThrow = vi.fn();
const mockQueueCreate = vi.fn();
const mockQueueUpdateMany = vi.fn();
const mockCounterUpsert = vi.fn();
const mockAppointmentUpdate = vi.fn();
const mockAuditCreate = vi.fn();

const mockTx = {
  branchQueueCounter: {
    upsert: mockCounterUpsert,
  },
  queueEntry: {
    findFirst: mockQueueFindFirst,
    findUniqueOrThrow: mockQueueFindUniqueOrThrow,
    create: mockQueueCreate,
    updateMany: mockQueueUpdateMany,
  },
  appointment: {
    update: mockAppointmentUpdate,
  },
};

vi.mock('../src/config/database.js', () => ({
  prisma: {
    $queryRaw: vi.fn(),
    $disconnect: vi.fn(),
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
      cb(mockTx),
    ),
    branch: {
      findUnique: mockBranchFindUnique,
    },
    queueEntry: {
      findMany: mockQueueFindMany,
      findUnique: mockQueueFindUnique,
    },
    auditLog: {
      create: mockAuditCreate,
    },
  },
  disconnectDatabase: vi.fn(),
}));

let createApp: typeof import('../src/app.js').createApp;
let signAccessToken: typeof import('../src/utils/jwt.js').signAccessToken;

const BRANCH_NORTH = '11111111-1111-4111-8111-111111111111';
const PATIENT_ID = '22222222-2222-4222-8222-222222222222';
const RECEPTION_ID = '33333333-3333-4333-8333-333333333333';
const APPOINTMENT_ID = '44444444-4444-4444-8444-444444444444';
const QUEUE_ID = '55555555-5555-4555-8555-555555555555';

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

describe('Real-Time Queue Management', () => {
  it('generates atomic serial token on check-in', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockBranchFindUnique.mockResolvedValueOnce({
      id: BRANCH_NORTH,
      code: 'DHK-NORTH',
      isActive: true,
    });
    mockCounterUpsert.mockResolvedValueOnce({ lastSerial: 7 });
    mockQueueCreate.mockResolvedValueOnce({
      id: QUEUE_ID,
      serialNumber: 7,
      tokenCode: 'DHK-NORTH-GEN-007',
      status: 'WAITING',
      patient: { userId: null },
    });
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/queue/check-in')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: BRANCH_NORTH,
        patientId: PATIENT_ID,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.entry.serialNumber).toBe(7);
    expect(res.body.data.entry.tokenCode).toBe('DHK-NORTH-GEN-007');
  });

  it('prevents duplicate queue entry for the same appointment', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockQueueFindUnique.mockResolvedValueOnce({
      id: QUEUE_ID,
      tokenCode: 'DHK-NORTH-GEN-001',
      status: 'WAITING',
    });

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/queue/check-in')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: BRANCH_NORTH,
        patientId: PATIENT_ID,
        appointmentId: APPOINTMENT_ID,
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_QUEUE_ENTRY');
  });

  it('returns 409 QUEUE_CONFLICT when two staff call the same patient simultaneously', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockQueueFindFirst.mockResolvedValueOnce({ id: QUEUE_ID });
    mockQueueUpdateMany.mockResolvedValueOnce({ count: 0 });

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/queue/call-next')
      .set('Authorization', `Bearer ${token}`)
      .send({ branchId: BRANCH_NORTH });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('QUEUE_CONFLICT');
  });

  it('rejects invalid state transition (completing a WAITING entry directly)', async () => {
    const doctorToken = signAccessToken({
      userId: RECEPTION_ID,
      role: 'DOCTOR',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockQueueFindUnique.mockResolvedValueOnce({
      id: QUEUE_ID,
      branchId: BRANCH_NORTH,
      status: 'WAITING',
      patient: { userId: null },
    });
    mockQueueUpdateMany.mockResolvedValueOnce({ count: 0 });

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/queue/${QUEUE_ID}/complete`)
      .set('Authorization', `Bearer ${doctorToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_QUEUE_TRANSITION');
  });
});
