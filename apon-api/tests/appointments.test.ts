import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockDoctorFindMany = vi.fn();
const mockDoctorFindUnique = vi.fn();
const mockScheduleFindMany = vi.fn();
const mockExceptionFindMany = vi.fn();
const mockExceptionFindFirst = vi.fn();
const mockExceptionCreate = vi.fn();
const mockAppointmentFindMany = vi.fn();
const mockAppointmentFindFirst = vi.fn();
const mockAppointmentFindUnique = vi.fn();
const mockAppointmentCount = vi.fn();
const mockAppointmentCreate = vi.fn();
const mockAppointmentUpdate = vi.fn();
const mockAppointmentUpdateMany = vi.fn();
const mockHistoryCreate = vi.fn();
const mockBranchFindUnique = vi.fn();
const mockPatientFindUnique = vi.fn();
const mockUserFindMany = vi.fn();
const mockAuditCreate = vi.fn();
const mockNotificationCreate = vi.fn();

const mockTx = {
  appointment: {
    count: mockAppointmentCount,
    create: mockAppointmentCreate,
    update: mockAppointmentUpdate,
    findMany: mockAppointmentFindMany,
    updateMany: mockAppointmentUpdateMany,
  },
  appointmentStatusHistory: {
    create: mockHistoryCreate,
  },
  doctorScheduleException: {
    create: mockExceptionCreate,
  },
  user: {
    findMany: mockUserFindMany,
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
    doctor: {
      findMany: mockDoctorFindMany,
      findUnique: mockDoctorFindUnique,
    },
    doctorBranchSchedule: {
      findMany: mockScheduleFindMany,
    },
    doctorScheduleException: {
      findMany: mockExceptionFindMany,
      findFirst: mockExceptionFindFirst,
    },
    appointment: {
      findMany: mockAppointmentFindMany,
      findFirst: mockAppointmentFindFirst,
      findUnique: mockAppointmentFindUnique,
      count: mockAppointmentCount,
    },
    branch: {
      findUnique: mockBranchFindUnique,
    },
    patient: {
      findUnique: mockPatientFindUnique,
    },
    auditLog: {
      create: mockAuditCreate,
    },
    notification: {
      create: mockNotificationCreate,
    },
  },
  disconnectDatabase: vi.fn(),
}));

let createApp: typeof import('../src/app.js').createApp;
let signAccessToken: typeof import('../src/utils/jwt.js').signAccessToken;

const BRANCH_NORTH = '11111111-1111-4111-8111-111111111111';
const DOCTOR_ID = '22222222-2222-4222-8222-222222222222';
const PATIENT_ID = '33333333-3333-4333-8333-333333333333';
const RECEPTION_ID = '44444444-4444-4444-8444-444444444444';
const APPOINTMENT_ID = '55555555-5555-4555-8555-555555555555';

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

describe('Doctor Schedules & Appointment Booking', () => {
  it('prevents overlapping doctor schedule across branches', async () => {
    const adminToken = signAccessToken({
      userId: RECEPTION_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockDoctorFindUnique.mockResolvedValueOnce({
      id: DOCTOR_ID,
      user: { fullName: 'Dr. Farhana' },
    });
    mockScheduleFindMany.mockResolvedValueOnce([
      { startTime: '09:00', endTime: '13:00' },
    ]);

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/doctors/${DOCTOR_ID}/schedules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: BRANCH_NORTH,
        dayOfWeek: 1,
        startTime: '12:00',
        endTime: '15:00',
        slotDurationMinutes: 15,
        consultationFee: 1200,
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SCHEDULE_OVERLAP');
  });

  it('computes available slots excluding break windows and booked slots', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockDoctorFindUnique.mockResolvedValueOnce({
      id: DOCTOR_ID,
      user: { fullName: 'Dr. Farhana' },
    });
    mockScheduleFindMany.mockResolvedValueOnce([
      {
        startTime: '09:00',
        endTime: '10:00',
        breakStartTime: '09:30',
        breakEndTime: '09:45',
        slotDurationMinutes: 15,
        consultationFee: '1200.00',
        roomNumber: 'Room 204',
      },
    ]);
    mockExceptionFindMany.mockResolvedValueOnce([]);
    mockAppointmentFindMany.mockResolvedValueOnce([
      {
        startsAt: new Date('2026-12-28T09:00:00.000+06:00'),
        endsAt: new Date('2026-12-28T09:15:00.000+06:00'),
      },
    ]);

    const app = createApp();
    const res = await request(app)
      .get(
        `/api/v1/doctors/${DOCTOR_ID}/slots?branchId=${BRANCH_NORTH}&date=2026-12-28`,
      )
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.slots).toHaveLength(3);
    expect(res.body.data.slots[0].localTime).toBe('09:00');
    expect(res.body.data.slots[0].available).toBe(false);
    expect(res.body.data.slots[1].localTime).toBe('09:15');
    expect(res.body.data.slots[1].available).toBe(true);
    expect(res.body.data.slots[2].localTime).toBe('09:45');
    expect(res.body.data.slots[2].available).toBe(true);
  });

  it('handles simultaneous booking race by catching PostgreSQL exclusion violation as 409', async () => {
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
    mockPatientFindUnique.mockResolvedValueOnce({
      id: PATIENT_ID,
      userId: null,
      isActive: true,
    });
    mockDoctorFindUnique.mockResolvedValueOnce({
      id: DOCTOR_ID,
      isActive: true,
      user: { fullName: 'Dr. Farhana' },
    });
    mockExceptionFindFirst.mockResolvedValueOnce(null);
    mockAppointmentFindFirst.mockResolvedValueOnce(null);
    mockAppointmentCount.mockResolvedValueOnce(0);
    mockAppointmentCreate.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError(
        'conflicting key value violates exclusion constraint "appointments_no_doctor_overlap"',
        { code: 'P2004', clientVersion: '6.19.3' },
      ),
    );

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: BRANCH_NORTH,
        patientId: PATIENT_ID,
        doctorId: DOCTOR_ID,
        startsAt: '2026-12-28T03:15:00.000Z',
        endsAt: '2026-12-28T03:30:00.000Z',
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_CONFLICT');
  });

  it('rejects invalid appointment status transitions', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockAppointmentFindUnique.mockResolvedValueOnce({
      id: APPOINTMENT_ID,
      branchId: BRANCH_NORTH,
      status: 'COMPLETED',
      patient: { userId: null },
    });

    const app = createApp();
    const res = await request(app)
      .patch(`/api/v1/appointments/${APPOINTMENT_ID}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'CONFIRMED' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('flags affected appointments and notifies patients when doctor schedule exception is recorded', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockDoctorFindUnique.mockResolvedValueOnce({
      id: DOCTOR_ID,
      user: { fullName: 'Dr. Farhana' },
    });
    mockExceptionCreate.mockResolvedValueOnce({ id: 'exc-1' });
    mockAppointmentFindMany.mockResolvedValueOnce([
      {
        id: APPOINTMENT_ID,
        appointmentNo: 'APT-DHK-N-0001',
        branchId: BRANCH_NORTH,
        patient: { id: PATIENT_ID, userId: 'patient-user-1', fullName: 'Arif' },
      },
    ]);
    mockAppointmentUpdateMany.mockResolvedValueOnce({ count: 1 });
    mockUserFindMany.mockResolvedValueOnce([{ id: RECEPTION_ID }]);
    mockAuditCreate.mockResolvedValueOnce({});
    mockNotificationCreate.mockResolvedValue({});

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/doctors/${DOCTOR_ID}/exceptions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: BRANCH_NORTH,
        exceptionType: 'UNAVAILABLE',
        startsAt: '2026-12-28T03:00:00.000Z',
        endsAt: '2026-12-28T07:00:00.000Z',
        reason: 'Emergency surgical duty',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.affectedAppointmentsCount).toBe(1);
    expect(mockAppointmentUpdateMany).toHaveBeenCalledTimes(1);
    expect(mockNotificationCreate).toHaveBeenCalledTimes(2);
  });
});
