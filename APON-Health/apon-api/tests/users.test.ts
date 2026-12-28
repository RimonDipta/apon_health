import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUserFindMany = vi.fn();
const mockUserFindUnique = vi.fn();
const mockUserFindUniqueOrThrow = vi.fn();
const mockUserCreate = vi.fn();
const mockUserUpdate = vi.fn();
const mockUserBranchAccessCreateMany = vi.fn();
const mockPatientFindUnique = vi.fn();
const mockAuditCreate = vi.fn();

const mockTx = {
  user: {
    create: mockUserCreate,
    update: mockUserUpdate,
    findUniqueOrThrow: mockUserFindUniqueOrThrow,
  },
  userBranchAccess: {
    createMany: mockUserBranchAccessCreateMany,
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
      findMany: mockUserFindMany,
      findUnique: mockUserFindUnique,
      update: mockUserUpdate,
    },
    patient: {
      findUnique: mockPatientFindUnique,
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
const BRANCH_SOUTH = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '33333333-3333-4333-8333-333333333333';
const TARGET_USER_ID = '44444444-4444-4444-8444-444444444444';
const PATIENT_USER_A = '55555555-5555-4555-8555-555555555555';
const PATIENT_USER_B = '66666666-6666-4666-8666-666666666666';
const PATIENT_REC_A = '77777777-7777-4777-8777-777777777777';
const PATIENT_REC_B = '88888888-8888-4888-8888-888888888888';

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

describe('Role-Based & Branch-Level Authorization', () => {
  it('blocks unauthorized role from listing users', async () => {
    const receptionistToken = signAccessToken({
      userId: TARGET_USER_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    const app = createApp();
    const res = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${receptionistToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks cross-branch user listing by Branch Admin', async () => {
    const branchAdminToken = signAccessToken({
      userId: ADMIN_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    const app = createApp();
    const res = await request(app)
      .get(`/api/v1/users?branchId=${BRANCH_SOUTH}`)
      .set('Authorization', `Bearer ${branchAdminToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BRANCH_ACCESS_DENIED');
  });

  it('prevents Branch Admin from creating SUPER_ADMIN (privilege escalation)', async () => {
    const branchAdminToken = signAccessToken({
      userId: ADMIN_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${branchAdminToken}`)
      .send({
        email: 'rogue.admin@aponhealth.example',
        password: 'StrongPassword123',
        fullName: 'Rogue Admin',
        role: 'SUPER_ADMIN',
        primaryBranchId: BRANCH_NORTH,
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PRIVILEGE_ESCALATION_DENIED');
  });

  it('prevents Branch Admin from escalating an employee to SUPER_ADMIN', async () => {
    const branchAdminToken = signAccessToken({
      userId: ADMIN_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockUserFindUnique.mockResolvedValueOnce({
      id: TARGET_USER_ID,
      role: 'RECEPTIONIST',
      primaryBranchId: BRANCH_NORTH,
      branchAccesses: [{ branchId: BRANCH_NORTH }],
    });

    const app = createApp();
    const res = await request(app)
      .patch(`/api/v1/users/${TARGET_USER_ID}/role`)
      .set('Authorization', `Bearer ${branchAdminToken}`)
      .send({ role: 'SUPER_ADMIN' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PRIVILEGE_ESCALATION_DENIED');
  });

  it('allows Super Admin to create Branch Admin and writes audit log', async () => {
    const superAdminToken = signAccessToken({
      userId: ADMIN_ID,
      role: 'SUPER_ADMIN',
      branchId: null,
      allowedBranchIds: [],
    });

    mockUserFindUnique.mockResolvedValueOnce(null);
    mockUserCreate.mockResolvedValueOnce({ id: TARGET_USER_ID });
    mockUserBranchAccessCreateMany.mockResolvedValueOnce({ count: 1 });
    mockUserFindUniqueOrThrow.mockResolvedValueOnce({
      id: TARGET_USER_ID,
      email: 'new.admin@aponhealth.example',
      fullName: 'New Branch Admin',
      role: 'BRANCH_ADMIN',
      primaryBranchId: BRANCH_SOUTH,
      isActive: true,
    });
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: 'new.admin@aponhealth.example',
        password: 'StrongPassword123',
        fullName: 'New Branch Admin',
        role: 'BRANCH_ADMIN',
        primaryBranchId: BRANCH_SOUTH,
        branchIds: [BRANCH_SOUTH],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('BRANCH_ADMIN');
    expect(mockAuditCreate).toHaveBeenCalledTimes(1);
  });

  it('prevents a Patient from accessing another patient record', async () => {
    const patientAToken = signAccessToken({
      userId: PATIENT_USER_A,
      role: 'PATIENT',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockPatientFindUnique.mockResolvedValueOnce({
      id: PATIENT_REC_B,
      mrn: 'APON-2026-000002',
      userId: PATIENT_USER_B,
      registeredBranchId: BRANCH_NORTH,
      fullName: 'Other Patient',
      isActive: true,
      branchProfiles: [],
    });

    const app = createApp();
    const res = await request(app)
      .get(`/api/v1/users/patients/${PATIENT_REC_B}`)
      .set('Authorization', `Bearer ${patientAToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows a Patient to access their own patient record', async () => {
    const patientAToken = signAccessToken({
      userId: PATIENT_USER_A,
      role: 'PATIENT',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockPatientFindUnique.mockResolvedValueOnce({
      id: PATIENT_REC_A,
      mrn: 'APON-2026-000001',
      userId: PATIENT_USER_A,
      registeredBranchId: BRANCH_NORTH,
      fullName: 'Arifur Chowdhury',
      isActive: true,
      branchProfiles: [],
    });

    const app = createApp();
    const res = await request(app)
      .get(`/api/v1/users/patients/${PATIENT_REC_A}`)
      .set('Authorization', `Bearer ${patientAToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.patient.mrn).toBe('APON-2026-000001');
  });
});
