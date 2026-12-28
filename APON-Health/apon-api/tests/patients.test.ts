import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPatientFindFirst = vi.fn();
const mockPatientFindMany = vi.fn();
const mockPatientFindUnique = vi.fn();
const mockPatientFindUniqueOrThrow = vi.fn();
const mockPatientCount = vi.fn();
const mockPatientCreate = vi.fn();
const mockPatientUpdate = vi.fn();
const mockBranchProfileCreate = vi.fn();
const mockBranchProfileUpsert = vi.fn();
const mockAuditCreate = vi.fn();

const mockTx = {
  patient: {
    count: mockPatientCount,
    create: mockPatientCreate,
    findUniqueOrThrow: mockPatientFindUniqueOrThrow,
  },
  patientBranchProfile: {
    create: mockBranchProfileCreate,
  },
};

vi.mock('../src/config/database.js', () => ({
  prisma: {
    $queryRaw: vi.fn(),
    $disconnect: vi.fn(),
    $transaction: vi.fn(async (arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (tx: typeof mockTx) => Promise<unknown>)(mockTx);
      }
      return Promise.all(arg as Promise<unknown>[]);
    }),
    patient: {
      findFirst: mockPatientFindFirst,
      findMany: mockPatientFindMany,
      findUnique: mockPatientFindUnique,
      findUniqueOrThrow: mockPatientFindUniqueOrThrow,
      count: mockPatientCount,
      update: mockPatientUpdate,
    },
    patientBranchProfile: {
      upsert: mockBranchProfileUpsert,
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
const RECEPTION_ID = '33333333-3333-4333-8333-333333333333';
const LAB_TECH_ID = '44444444-4444-4444-8444-444444444444';
const PATIENT_ID = '55555555-5555-4555-8555-555555555555';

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

describe('Patient Management API', () => {
  it('registers a centralized patient and creates branch profile', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockPatientFindFirst.mockResolvedValueOnce(null);
    mockPatientCount.mockResolvedValueOnce(5);
    mockPatientCreate.mockResolvedValueOnce({ id: PATIENT_ID });
    mockBranchProfileCreate.mockResolvedValueOnce({});
    mockPatientFindUniqueOrThrow.mockResolvedValueOnce({
      id: PATIENT_ID,
      mrn: 'APON-2026-000006',
      fullName: 'Tasnim Akter',
      registeredBranchId: BRANCH_NORTH,
      branchProfiles: [{ branchId: BRANCH_NORTH }],
    });
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/patients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Tasnim Akter',
        dateOfBirth: '1993-08-20',
        gender: 'FEMALE',
        phone: '+8801700000055',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.patient.mrn).toBe('APON-2026-000006');
  });

  it('detects duplicate patient registration and returns 409', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockPatientFindFirst.mockResolvedValueOnce({
      id: PATIENT_ID,
      mrn: 'APON-2026-000001',
      fullName: 'Arifur Chowdhury',
      registeredBranchId: BRANCH_SOUTH,
    });

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/patients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Arifur Chowdhury',
        dateOfBirth: '1989-04-12',
        gender: 'MALE',
        phone: '+8801700000006',
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_PATIENT');
  });

  it('blocks unauthorized role from registering patients', async () => {
    const token = signAccessToken({
      userId: LAB_TECH_ID,
      role: 'LAB_TECHNICIAN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/patients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Test Patient',
        dateOfBirth: '1990-01-01',
        gender: 'MALE',
        phone: '+8801700000099',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks cross-branch patient record access', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockPatientFindUnique.mockResolvedValueOnce({
      id: PATIENT_ID,
      mrn: 'APON-2026-000002',
      userId: null,
      registeredBranchId: BRANCH_SOUTH,
      branchProfiles: [{ branchId: BRANCH_SOUTH }],
    });

    const app = createApp();
    const res = await request(app)
      .get(`/api/v1/patients/${PATIENT_ID}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BRANCH_ACCESS_DENIED');
  });
});
