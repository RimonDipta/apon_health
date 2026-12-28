import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockBranchFindUnique = vi.fn();
const mockTestFindMany = vi.fn();
const mockOrderCount = vi.fn();
const mockOrderCreate = vi.fn();
const mockOrderUpdate = vi.fn();
const mockOrderFindMany = vi.fn();
const mockItemFindUnique = vi.fn();
const mockItemUpdate = vi.fn();
const mockDoctorFindUnique = vi.fn();
const mockAuditCreate = vi.fn();
const mockNotificationCreate = vi.fn();

const mockTx = {
  diagnosticTest: {
    findMany: mockTestFindMany,
  },
  diagnosticOrder: {
    count: mockOrderCount,
    create: mockOrderCreate,
    update: mockOrderUpdate,
  },
  diagnosticOrderItem: {
    update: mockItemUpdate,
  },
};

vi.mock('../src/config/database.js', () => ({
  prisma: {
    $queryRaw: vi.fn(),
    $disconnect: vi.fn(),
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
      cb(mockTx),
    ),
    branch: { findUnique: mockBranchFindUnique },
    diagnosticOrder: { findMany: mockOrderFindMany },
    diagnosticOrderItem: { findUnique: mockItemFindUnique },
    doctor: { findUnique: mockDoctorFindUnique },
    auditLog: { create: mockAuditCreate },
    notification: { create: mockNotificationCreate },
  },
  disconnectDatabase: vi.fn(),
}));

let createApp: typeof import('../src/app.js').createApp;
let signAccessToken: typeof import('../src/utils/jwt.js').signAccessToken;

const BRANCH_NORTH = '11111111-1111-4111-8111-111111111111';
const PATIENT_ID = '22222222-2222-4222-8222-222222222222';
const PATIENT_USER_A = '33333333-3333-4333-8333-333333333333';
const PATIENT_USER_B = '44444444-4444-4444-8444-444444444444';
const LAB_TECH_ID = '55555555-5555-4555-8555-555555555555';
const DOCTOR_USER_ID = '66666666-6666-4666-8666-666666666666';
const TEST_ID = '77777777-7777-4777-8777-777777777777';
const ORDER_ID = '88888888-8888-4888-8888-888888888888';
const ITEM_ID = '99999999-9999-4999-8999-999999999999';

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

describe('Diagnostic Workflow & Report Security', () => {
  it('creates multi-test diagnostic order using server-side pricing', async () => {
    const token = signAccessToken({
      userId: DOCTOR_USER_ID,
      role: 'DOCTOR',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockBranchFindUnique.mockResolvedValueOnce({
      id: BRANCH_NORTH,
      code: 'DHK-NORTH',
      isActive: true,
    });
    mockTestFindMany.mockResolvedValueOnce([
      {
        id: TEST_ID,
        basePrice: '450.00',
        branchPricings: [{ price: '500.00' }],
      },
    ]);
    mockOrderCount.mockResolvedValueOnce(0);
    mockOrderCreate.mockResolvedValueOnce({
      id: ORDER_ID,
      orderNo: 'LAB-DHK-NORTH-0001',
      status: 'ORDERED',
      items: [{ id: ITEM_ID, unitPrice: '500.00' }],
    });
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/diagnostics/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: BRANCH_NORTH,
        patientId: PATIENT_ID,
        testIds: [TEST_ID],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.order.orderNo).toBe('LAB-DHK-NORTH-0001');
  });

  it('blocks result entry for rejected or uncollected samples', async () => {
    const token = signAccessToken({
      userId: LAB_TECH_ID,
      role: 'LAB_TECHNICIAN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockItemFindUnique.mockResolvedValueOnce({
      id: ITEM_ID,
      sampleStatus: 'REJECTED',
      order: { id: ORDER_ID, branchId: BRANCH_NORTH, patient: { userId: null } },
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/diagnostics/items/${ITEM_ID}/result`)
      .set('Authorization', `Bearer ${token}`)
      .send({ resultSummary: 'Hemoglobin 13.5 g/dL' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SAMPLE_NOT_COLLECTED');
  });

  it('blocks executable MIME types when uploading report attachments', async () => {
    const token = signAccessToken({
      userId: LAB_TECH_ID,
      role: 'LAB_TECHNICIAN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockItemFindUnique.mockResolvedValueOnce({
      id: ITEM_ID,
      sampleStatus: 'COLLECTED',
      order: { id: ORDER_ID, branchId: BRANCH_NORTH, patient: { userId: null } },
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/diagnostics/items/${ITEM_ID}/result`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        resultSummary: 'Complete',
        attachment: {
          fileName: 'payload.exe',
          mimeType: 'application/x-msdownload',
          base64Content: Buffer.from('MZ').toString('base64'),
        },
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('prevents releasing an unapproved report', async () => {
    const token = signAccessToken({
      userId: LAB_TECH_ID,
      role: 'LAB_TECHNICIAN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockItemFindUnique.mockResolvedValueOnce({
      id: ITEM_ID,
      sampleStatus: 'PROCESSED',
      approvedAt: null,
      test: { name: 'CBC' },
      order: {
        id: ORDER_ID,
        orderNo: 'LAB-1',
        branchId: BRANCH_NORTH,
        patient: { userId: PATIENT_USER_A },
      },
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/diagnostics/items/${ITEM_ID}/release`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('REPORT_NOT_APPROVED');
  });

  it('prevents a patient from downloading another patient report', async () => {
    const patientBToken = signAccessToken({
      userId: PATIENT_USER_B,
      role: 'PATIENT',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockItemFindUnique.mockResolvedValueOnce({
      id: ITEM_ID,
      releasedAt: new Date(),
      reportFileKey: 'sample.pdf',
      order: {
        id: ORDER_ID,
        branchId: BRANCH_NORTH,
        patient: { userId: PATIENT_USER_A },
      },
    });

    const app = createApp();
    const res = await request(app)
      .get(`/api/v1/diagnostics/items/${ITEM_ID}/report-download`)
      .set('Authorization', `Bearer ${patientBToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});
