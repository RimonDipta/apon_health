import {
  AppointmentStatus,
  DiagnosticOrderStatus,
  Gender,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  QueueStatus,
  SampleStatus,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from './database.js';
import { logger } from './logger.js';

const DEV_DEFAULT_PASSWORD = 'AponDev!2026ChangeMe';

function dhakaSlot(dateStr: string, hour: number, minute: number): Date {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:${mm}:00+06:00`);
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

/**
 * Idempotently populates multi-branch doctors, schedules, patients,
 * 3 weeks of appointments, today's queue, diagnostics, and billing records.
 */
export async function ensureHospitalDemoData(): Promise<void> {
  const existingDoctors = await prisma.doctor.count();
  const existingEarlyDec = await prisma.appointment.count({
    where: { startsAt: { lt: new Date('2026-12-26T00:00:00+06:00') } },
  });
  if (existingDoctors >= 5 && existingEarlyDec >= 6) {
    return;
  }

  logger.info('Bootstrapping extended 3-week hospital demo dataset');

  const passwordHash = await bcrypt.hash(DEV_DEFAULT_PASSWORD, 10);

  const branchNorth = await prisma.branch.upsert({
    where: { code: 'DHK-NORTH' },
    update: {},
    create: {
      code: 'DHK-NORTH',
      name: 'Dhaka North Diagnostic & Clinic',
      phone: '+8801700000100',
      email: 'dhk-north@aponhealth.example',
      address: 'Plot 14, Road 7, Uttara Sector 4, Dhaka',
      timezone: 'Asia/Dhaka',
    },
  });

  const branchSouth = await prisma.branch.upsert({
    where: { code: 'DHK-SOUTH' },
    update: {},
    create: {
      code: 'DHK-SOUTH',
      name: 'Dhaka South Diagnostic & Clinic',
      phone: '+8801700000200',
      email: 'dhk-south@aponhealth.example',
      address: 'House 22, Satmasjid Road, Dhanmondi, Dhaka',
      timezone: 'Asia/Dhaka',
    },
  });

  const receptionist = await prisma.user.upsert({
    where: { email: 'reception.north@aponhealth.example' },
    update: {},
    create: {
      email: 'reception.north@aponhealth.example',
      passwordHash,
      fullName: 'Sajib Ahmed',
      phone: '+8801700000003',
      role: UserRole.RECEPTIONIST,
      primaryBranchId: branchNorth.id,
    },
  });

  const labTech = await prisma.user.upsert({
    where: { email: 'lab.north@aponhealth.example' },
    update: {},
    create: {
      email: 'lab.north@aponhealth.example',
      passwordHash,
      fullName: 'Kamrul Hasan',
      phone: '+8801700000005',
      role: UserRole.LAB_TECHNICIAN,
      primaryBranchId: branchNorth.id,
    },
  });

  // Doctors across multiple specialties and all 7 days of the week
  const doctorSpecs = [
    {
      email: 'dr.farhana@aponhealth.example',
      fullName: 'Dr. Farhana Rahman',
      phone: '+8801700000004',
      bmdcRegNo: 'BMDC-A-99001',
      specialization: 'Internal Medicine',
      qualification: 'MBBS, FCPS (Medicine)',
      fee: '1200.00',
      primaryBranchId: branchNorth.id,
      schedules: [
        { branchId: branchNorth.id, dayOfWeek: 1, startTime: '09:00', endTime: '13:00', room: 'Room 204', fee: '1200.00' },
        { branchId: branchNorth.id, dayOfWeek: 2, startTime: '09:00', endTime: '13:00', room: 'Room 204', fee: '1200.00' },
        { branchId: branchSouth.id, dayOfWeek: 3, startTime: '15:00', endTime: '19:00', room: 'Room 102', fee: '1400.00' },
        { branchId: branchNorth.id, dayOfWeek: 4, startTime: '09:00', endTime: '13:00', room: 'Room 204', fee: '1200.00' },
        { branchId: branchNorth.id, dayOfWeek: 6, startTime: '10:00', endTime: '14:00', room: 'Room 204', fee: '1200.00' },
      ],
    },
    {
      email: 'dr.tanvir@aponhealth.example',
      fullName: 'Dr. Tanvir Ahmed',
      phone: '+8801700000014',
      bmdcRegNo: 'BMDC-A-99014',
      specialization: 'Cardiology',
      qualification: 'MBBS, MD (Cardiology)',
      fee: '1500.00',
      primaryBranchId: branchNorth.id,
      schedules: [
        { branchId: branchNorth.id, dayOfWeek: 0, startTime: '10:00', endTime: '14:00', room: 'Room 301', fee: '1500.00' },
        { branchId: branchNorth.id, dayOfWeek: 2, startTime: '10:00', endTime: '14:00', room: 'Room 301', fee: '1500.00' },
        { branchId: branchSouth.id, dayOfWeek: 3, startTime: '10:00', endTime: '14:00', room: 'Room 201', fee: '1500.00' },
        { branchId: branchNorth.id, dayOfWeek: 5, startTime: '16:00', endTime: '20:00', room: 'Room 301', fee: '1500.00' },
      ],
    },
    {
      email: 'dr.nusrat@aponhealth.example',
      fullName: 'Dr. Nusrat Chowdhury',
      phone: '+8801700000015',
      bmdcRegNo: 'BMDC-A-99015',
      specialization: 'Pediatrics',
      qualification: 'MBBS, DCH, FCPS (Pediatrics)',
      fee: '1100.00',
      primaryBranchId: branchNorth.id,
      schedules: [
        { branchId: branchNorth.id, dayOfWeek: 0, startTime: '09:00', endTime: '13:00', room: 'Room 105', fee: '1100.00' },
        { branchId: branchNorth.id, dayOfWeek: 1, startTime: '15:00', endTime: '19:00', room: 'Room 105', fee: '1100.00' },
        { branchId: branchNorth.id, dayOfWeek: 2, startTime: '15:00', endTime: '19:00', room: 'Room 105', fee: '1100.00' },
        { branchId: branchNorth.id, dayOfWeek: 4, startTime: '15:00', endTime: '19:00', room: 'Room 105', fee: '1100.00' },
      ],
    },
    {
      email: 'dr.kamrul@aponhealth.example',
      fullName: 'Dr. Kamrul Islam',
      phone: '+8801700000016',
      bmdcRegNo: 'BMDC-A-99016',
      specialization: 'Orthopedics',
      qualification: 'MBBS, MS (Ortho)',
      fee: '1300.00',
      primaryBranchId: branchSouth.id,
      schedules: [
        { branchId: branchSouth.id, dayOfWeek: 1, startTime: '10:00', endTime: '14:00', room: 'Room 108', fee: '1300.00' },
        { branchId: branchNorth.id, dayOfWeek: 2, startTime: '14:00', endTime: '18:00', room: 'Room 209', fee: '1300.00' },
        { branchId: branchSouth.id, dayOfWeek: 4, startTime: '10:00', endTime: '14:00', room: 'Room 108', fee: '1300.00' },
        { branchId: branchSouth.id, dayOfWeek: 5, startTime: '10:00', endTime: '14:00', room: 'Room 108', fee: '1300.00' },
      ],
    },
    {
      email: 'dr.tasnim@aponhealth.example',
      fullName: 'Dr. Tasnim Akter',
      phone: '+8801700000017',
      bmdcRegNo: 'BMDC-A-99017',
      specialization: 'Dermatology',
      qualification: 'MBBS, DDV, FCPS',
      fee: '1000.00',
      primaryBranchId: branchNorth.id,
      schedules: [
        { branchId: branchNorth.id, dayOfWeek: 0, startTime: '15:00', endTime: '19:00', room: 'Room 202', fee: '1000.00' },
        { branchId: branchSouth.id, dayOfWeek: 2, startTime: '16:00', endTime: '20:00', room: 'Room 104', fee: '1000.00' },
        { branchId: branchNorth.id, dayOfWeek: 3, startTime: '09:00', endTime: '13:00', room: 'Room 202', fee: '1000.00' },
        { branchId: branchNorth.id, dayOfWeek: 6, startTime: '15:00', endTime: '19:00', room: 'Room 202', fee: '1000.00' },
      ],
    },
  ];

  const doctors: Array<{ id: string; fullName: string; fee: string }> = [];
  for (const spec of doctorSpecs) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {},
      create: {
        email: spec.email,
        passwordHash,
        fullName: spec.fullName,
        phone: spec.phone,
        role: UserRole.DOCTOR,
        primaryBranchId: spec.primaryBranchId,
      },
    });
    const branchIds = Array.from(new Set(spec.schedules.map((s) => s.branchId)));
    for (const branchId of branchIds) {
      await prisma.userBranchAccess.upsert({
        where: { userId_branchId: { userId: user.id, branchId } },
        update: {},
        create: {
          userId: user.id,
          branchId,
          isDefault: branchId === spec.primaryBranchId,
        },
      });
    }
    const doc = await prisma.doctor.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        bmdcRegNo: spec.bmdcRegNo,
        specialization: spec.specialization,
        qualification: spec.qualification,
        defaultConsultationFee: spec.fee,
      },
    });
    for (const s of spec.schedules) {
      await prisma.doctorBranchSchedule.upsert({
        where: {
          doctorId_branchId_dayOfWeek_startTime: {
            doctorId: doc.id,
            branchId: s.branchId,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
          },
        },
        update: {},
        create: {
          doctorId: doc.id,
          branchId: s.branchId,
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
          slotDurationMinutes: 15,
          consultationFee: s.fee,
          roomNumber: s.room,
        },
      });
    }
    doctors.push({ id: doc.id, fullName: spec.fullName, fee: spec.fee });
  }

  // Diagnostic Tests
  const testSpecs = [
    { code: 'CBC-01', name: 'Complete Blood Count (CBC)', category: 'Hematology', sampleType: 'EDTA Whole Blood', turnaroundHours: 6, basePrice: '450.00' },
    { code: 'LIPID-01', name: 'Fasting Lipid Profile', category: 'Biochemistry', sampleType: 'Serum', turnaroundHours: 12, basePrice: '900.00' },
    { code: 'HBA1C-01', name: 'HbA1c (Glycated Hemoglobin)', category: 'Biochemistry', sampleType: 'EDTA Whole Blood', turnaroundHours: 8, basePrice: '800.00' },
    { code: 'LFT-01', name: 'Liver Function Test (LFT)', category: 'Biochemistry', sampleType: 'Serum', turnaroundHours: 12, basePrice: '1100.00' },
    { code: 'THY-01', name: 'TSH Thyroid Panel', category: 'Endocrinology', sampleType: 'Serum', turnaroundHours: 24, basePrice: '900.00' },
    { code: 'ECG-01', name: '12-Lead Resting ECG', category: 'Cardiology', sampleType: 'Non-invasive', turnaroundHours: 1, basePrice: '600.00' },
  ];

  const tests: Array<{ id: string; code: string; name: string; price: string }> = [];
  for (const t of testSpecs) {
    const test = await prisma.diagnosticTest.upsert({
      where: { code: t.code },
      update: {},
      create: t,
    });
    await prisma.branchDiagnosticPricing.upsert({
      where: { branchId_testId: { branchId: branchNorth.id, testId: test.id } },
      update: {},
      create: { branchId: branchNorth.id, testId: test.id, price: t.basePrice },
    });
    tests.push({ id: test.id, code: t.code, name: t.name, price: t.basePrice });
  }

  // Patients (ensure 12 fictional patients exist)
  const patientSpecs = [
    { mrn: 'APON-2026-000001', fullName: 'Arifur Chowdhury', phone: '+8801700000006', gender: Gender.MALE, dob: '1989-04-12', bloodGroup: 'O+', branchId: branchNorth.id },
    { mrn: 'APON-2026-000002', fullName: 'Nadia Rahman', phone: '+8801711000201', gender: Gender.FEMALE, dob: '1992-05-14', bloodGroup: 'A+', branchId: branchNorth.id },
    { mrn: 'APON-2026-000003', fullName: 'Tariqul Islam', phone: '+8801811000202', gender: Gender.MALE, dob: '1986-11-03', bloodGroup: 'B+', branchId: branchNorth.id },
    { mrn: 'APON-2026-000004', fullName: 'Farida Yasmin', phone: '+8801711000204', gender: Gender.FEMALE, dob: '1978-03-21', bloodGroup: 'AB+', branchId: branchNorth.id },
    { mrn: 'APON-2026-000005', fullName: 'Mahmudul Hasan', phone: '+8801811000205', gender: Gender.MALE, dob: '1995-08-10', bloodGroup: 'O+', branchId: branchNorth.id },
    { mrn: 'APON-2026-000006', fullName: 'Sabina Khatun', phone: '+8801911000206', gender: Gender.FEMALE, dob: '1969-12-05', bloodGroup: 'A-', branchId: branchNorth.id },
    { mrn: 'APON-2026-000007', fullName: 'Rashedul Karim', phone: '+8801711000207', gender: Gender.MALE, dob: '1982-07-19', bloodGroup: 'B+', branchId: branchNorth.id },
    { mrn: 'APON-2026-000008', fullName: 'Mehnaz Tabassum', phone: '+8801811000208', gender: Gender.FEMALE, dob: '1998-01-27', bloodGroup: 'O-', branchId: branchNorth.id },
    { mrn: 'APON-2026-000009', fullName: 'Shafiqur Rahman', phone: '+8801911000209', gender: Gender.MALE, dob: '1974-09-15', bloodGroup: 'A+', branchId: branchSouth.id },
    { mrn: 'APON-2026-000010', fullName: 'Tania Sultana', phone: '+8801711000210', gender: Gender.FEMALE, dob: '1990-06-08', bloodGroup: 'B-', branchId: branchNorth.id },
    { mrn: 'APON-2026-000011', fullName: 'Imran Hossain', phone: '+8801811000211', gender: Gender.MALE, dob: '1993-10-30', bloodGroup: 'AB-', branchId: branchSouth.id },
    { mrn: 'APON-2026-000012', fullName: 'Zarin Tasnim', phone: '+8801911000212', gender: Gender.FEMALE, dob: '2001-02-11', bloodGroup: 'O+', branchId: branchNorth.id },
  ];

  const patients: Array<{ id: string; fullName: string }> = [];
  for (const p of patientSpecs) {
    const patient = await prisma.patient.upsert({
      where: { mrn: p.mrn },
      update: {},
      create: {
        mrn: p.mrn,
        registeredBranchId: p.branchId,
        fullName: p.fullName,
        dateOfBirth: new Date(p.dob),
        gender: p.gender,
        phone: p.phone,
        bloodGroup: p.bloodGroup,
        address: 'Dhaka Metropolitan Area',
      },
    });
    await prisma.patientBranchProfile.upsert({
      where: { patientId_branchId: { patientId: patient.id, branchId: p.branchId } },
      update: {},
      create: { patientId: patient.id, branchId: p.branchId },
    });
    patients.push({ id: patient.id, fullName: p.fullName });
  }

  // 3+ Weeks of Appointments (2026-12-26 through 2027-01-18)
  const appointmentPlan: Array<{
    no: string;
    date: string;
    hour: number;
    minute: number;
    doctorIdx: number;
    patientIdx: number;
    branchId: string;
    status: AppointmentStatus;
    reason: string;
  }> = [
    // Past days (Dec 23 - Dec 27) to populate full 7-day Clinical Activity graph
    { no: 'APT-DHK-N-20261223-001', date: '2026-12-23', hour: 9, minute: 30, doctorIdx: 4, patientIdx: 1, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Dermatology consultation' },
    { no: 'APT-DHK-N-20261223-002', date: '2026-12-23', hour: 10, minute: 30, doctorIdx: 1, patientIdx: 6, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Hypertension checkup' },
    { no: 'APT-DHK-N-20261224-001', date: '2026-12-24', hour: 9, minute: 15, doctorIdx: 0, patientIdx: 3, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Diabetes screening' },
    { no: 'APT-DHK-N-20261224-002', date: '2026-12-24', hour: 15, minute: 30, doctorIdx: 2, patientIdx: 7, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Pediatric wellness check' },
    { no: 'APT-DHK-N-20261224-003', date: '2026-12-24', hour: 11, minute: 0, doctorIdx: 3, patientIdx: 8, branchId: branchSouth.id, status: AppointmentStatus.CANCELLED, reason: 'Orthopedic follow-up' },
    { no: 'APT-DHK-N-20261225-001', date: '2026-12-25', hour: 10, minute: 30, doctorIdx: 3, patientIdx: 9, branchId: branchSouth.id, status: AppointmentStatus.COMPLETED, reason: 'Joint pain consult' },
    { no: 'APT-DHK-N-20261225-002', date: '2026-12-25', hour: 16, minute: 15, doctorIdx: 1, patientIdx: 10, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Cardiac evaluation' },
    { no: 'APT-DHK-N-20261226-001', date: '2026-12-26', hour: 10, minute: 0, doctorIdx: 0, patientIdx: 6, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Hypertension review' },
    { no: 'APT-DHK-N-20261226-002', date: '2026-12-26', hour: 15, minute: 30, doctorIdx: 4, patientIdx: 7, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Skin rash evaluation' },
    { no: 'APT-DHK-N-20261226-003', date: '2026-12-26', hour: 11, minute: 30, doctorIdx: 0, patientIdx: 2, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'General checkup' },
    { no: 'APT-DHK-N-20261227-001', date: '2026-12-27', hour: 10, minute: 15, doctorIdx: 1, patientIdx: 8, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Chest tightness & ECG review' },
    { no: 'APT-DHK-N-20261227-002', date: '2026-12-27', hour: 9, minute: 30, doctorIdx: 2, patientIdx: 11, branchId: branchNorth.id, status: AppointmentStatus.NO_SHOW, reason: 'Pediatric immunization consult' },
    { no: 'APT-DHK-N-20261227-003', date: '2026-12-27', hour: 15, minute: 15, doctorIdx: 4, patientIdx: 9, branchId: branchNorth.id, status: AppointmentStatus.CANCELLED, reason: 'Allergy follow-up' },
    { no: 'APT-DHK-N-20261227-004', date: '2026-12-27', hour: 11, minute: 0, doctorIdx: 1, patientIdx: 4, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Lipid review' },

    // Today (Dec 29 - Tuesday)
    { no: 'APT-DHK-N-20261229-001', date: '2026-12-29', hour: 9, minute: 15, doctorIdx: 0, patientIdx: 3, branchId: branchNorth.id, status: AppointmentStatus.COMPLETED, reason: 'Diabetes & HbA1c review' },
    { no: 'APT-DHK-N-20261229-002', date: '2026-12-29', hour: 9, minute: 45, doctorIdx: 0, patientIdx: 4, branchId: branchNorth.id, status: AppointmentStatus.IN_CONSULTATION, reason: 'Persistent fever & CBC review' },
    { no: 'APT-DHK-N-20261229-003', date: '2026-12-29', hour: 10, minute: 30, doctorIdx: 1, patientIdx: 5, branchId: branchNorth.id, status: AppointmentStatus.WAITING, reason: 'Lipid & cardiac risk checkup' },
    { no: 'APT-DHK-N-20261229-004', date: '2026-12-29', hour: 11, minute: 0, doctorIdx: 1, patientIdx: 6, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'ECG & blood pressure consult' },
    { no: 'APT-DHK-N-20261229-005', date: '2026-12-29', hour: 15, minute: 30, doctorIdx: 2, patientIdx: 7, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Seasonal respiratory checkup' },
    { no: 'APT-DHK-N-20261229-006', date: '2026-12-29', hour: 14, minute: 30, doctorIdx: 3, patientIdx: 9, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Knee pain assessment' },

    // Next 3 weeks (Dec 30 - Jan 18)
    { no: 'APT-DHK-N-20261230-001', date: '2026-12-30', hour: 9, minute: 30, doctorIdx: 4, patientIdx: 1, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Dermatology consultation' },
    { no: 'APT-DHK-S-20261230-002', date: '2026-12-30', hour: 15, minute: 15, doctorIdx: 0, patientIdx: 8, branchId: branchSouth.id, status: AppointmentStatus.CONFIRMED, reason: 'Annual physical exam' },
    { no: 'APT-DHK-N-20261231-001', date: '2026-12-31', hour: 9, minute: 30, doctorIdx: 0, patientIdx: 2, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Thyroid panel follow-up' },
    { no: 'APT-DHK-S-20261231-002', date: '2026-12-31', hour: 10, minute: 30, doctorIdx: 3, patientIdx: 10, branchId: branchSouth.id, status: AppointmentStatus.CONFIRMED, reason: 'Post-fracture review' },
    { no: 'APT-DHK-N-20270101-001', date: '2027-01-01', hour: 16, minute: 15, doctorIdx: 1, patientIdx: 0, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Cardiac follow-up' },
    { no: 'APT-DHK-N-20270102-001', date: '2027-01-02', hour: 10, minute: 30, doctorIdx: 0, patientIdx: 5, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Lipid follow-up' },
    { no: 'APT-DHK-N-20270103-001', date: '2027-01-03', hour: 10, minute: 15, doctorIdx: 1, patientIdx: 6, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Echocardiogram review' },
    { no: 'APT-DHK-N-20270104-001', date: '2027-01-04', hour: 9, minute: 30, doctorIdx: 0, patientIdx: 7, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'General medicine checkup' },
    { no: 'APT-DHK-N-20270105-001', date: '2027-01-05', hour: 9, minute: 30, doctorIdx: 0, patientIdx: 9, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Liver panel consultation' },
    { no: 'APT-DHK-N-20270106-001', date: '2027-01-06', hour: 9, minute: 45, doctorIdx: 4, patientIdx: 11, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Acne treatment review' },
    { no: 'APT-DHK-N-20270107-001', date: '2027-01-07', hour: 10, minute: 0, doctorIdx: 0, patientIdx: 3, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Glucose monitoring review' },
    { no: 'APT-DHK-N-20270108-001', date: '2027-01-08', hour: 16, minute: 30, doctorIdx: 1, patientIdx: 4, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'BP checkup' },
    { no: 'APT-DHK-N-20270109-001', date: '2027-01-09', hour: 10, minute: 45, doctorIdx: 0, patientIdx: 1, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Wellness checkup' },
    { no: 'APT-DHK-N-20270110-001', date: '2027-01-10', hour: 9, minute: 30, doctorIdx: 2, patientIdx: 2, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Family consult' },
    { no: 'APT-DHK-N-20270111-001', date: '2027-01-11', hour: 10, minute: 0, doctorIdx: 0, patientIdx: 5, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Medication refill' },
    { no: 'APT-DHK-N-20270112-001', date: '2027-01-12', hour: 10, minute: 30, doctorIdx: 1, patientIdx: 8, branchId: branchNorth.id, status: AppointmentStatus.REQUESTED, reason: 'Cardiology consult' },
    { no: 'APT-DHK-N-20270113-001', date: '2027-01-13', hour: 10, minute: 0, doctorIdx: 4, patientIdx: 10, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Dermatology follow-up' },
    { no: 'APT-DHK-N-20270114-001', date: '2027-01-14', hour: 9, minute: 30, doctorIdx: 0, patientIdx: 6, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Chronic care review' },
    { no: 'APT-DHK-N-20270115-001', date: '2027-01-15', hour: 17, minute: 0, doctorIdx: 1, patientIdx: 7, branchId: branchNorth.id, status: AppointmentStatus.REQUESTED, reason: 'Cardiac screening' },
    { no: 'APT-DHK-N-20270116-001', date: '2027-01-16', hour: 11, minute: 0, doctorIdx: 0, patientIdx: 9, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Lab results review' },
    { no: 'APT-DHK-N-20270117-001', date: '2027-01-17', hour: 10, minute: 30, doctorIdx: 1, patientIdx: 11, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Follow-up consultation' },
    { no: 'APT-DHK-N-20270118-001', date: '2027-01-18', hour: 9, minute: 30, doctorIdx: 0, patientIdx: 0, branchId: branchNorth.id, status: AppointmentStatus.CONFIRMED, reason: 'Monthly health check' },
  ];

  const createdAppointments = new Map<string, string>();
  for (const a of appointmentPlan) {
    const startsAt = dhakaSlot(a.date, a.hour, a.minute);
    const endsAt = addMinutes(startsAt, 15);
    const apt = await prisma.appointment.upsert({
      where: { appointmentNo: a.no },
      update: {},
      create: {
        appointmentNo: a.no,
        branchId: a.branchId,
        patientId: patients[a.patientIdx]!.id,
        doctorId: doctors[a.doctorIdx]!.id,
        bookedByUserId: receptionist.id,
        startsAt,
        endsAt,
        status: a.status,
        reason: a.reason,
      },
    });
    createdAppointments.set(a.no, apt.id);
  }

  // Today's Live Queue (2026-12-29)
  const todayQueueDate = new Date('2026-12-29');
  const queueEntries = [
    { dept: 'MEDICINE', serial: 1, token: 'DHK-N-MED-001', patientIdx: 4, doctorIdx: 0, aptNo: 'APT-DHK-N-20261229-002', status: QueueStatus.IN_PROGRESS },
    { dept: 'MEDICINE', serial: 2, token: 'DHK-N-MED-002', patientIdx: 7, doctorIdx: 2, aptNo: 'APT-DHK-N-20261229-005', status: QueueStatus.WAITING },
    { dept: 'CARDIOLOGY', serial: 1, token: 'DHK-N-CAR-001', patientIdx: 5, doctorIdx: 1, aptNo: 'APT-DHK-N-20261229-003', status: QueueStatus.CALLED },
    { dept: 'CARDIOLOGY', serial: 2, token: 'DHK-N-CAR-002', patientIdx: 6, doctorIdx: 1, aptNo: 'APT-DHK-N-20261229-004', status: QueueStatus.WAITING },
  ];

  for (const dept of ['MEDICINE', 'CARDIOLOGY']) {
    const maxSerial = queueEntries.filter((q) => q.dept === dept).length;
    await prisma.branchQueueCounter.upsert({
      where: {
        branchId_queueDate_departmentCode: {
          branchId: branchNorth.id,
          queueDate: todayQueueDate,
          departmentCode: dept,
        },
      },
      update: {},
      create: {
        branchId: branchNorth.id,
        queueDate: todayQueueDate,
        departmentCode: dept,
        lastSerial: maxSerial,
      },
    });
  }

  for (const q of queueEntries) {
    await prisma.queueEntry.upsert({
      where: {
        branchId_queueDate_departmentCode_serialNumber: {
          branchId: branchNorth.id,
          queueDate: todayQueueDate,
          departmentCode: q.dept,
          serialNumber: q.serial,
        },
      },
      update: {},
      create: {
        branchId: branchNorth.id,
        queueDate: todayQueueDate,
        departmentCode: q.dept,
        serialNumber: q.serial,
        tokenCode: q.token,
        patientId: patients[q.patientIdx]!.id,
        doctorId: doctors[q.doctorIdx]!.id,
        appointmentId: createdAppointments.get(q.aptNo),
        status: q.status,
      },
    });
  }

  // Diagnostic Orders across all pipeline stages (Dec 23 - Dec 29)
  const orderSpecs = [
    {
      orderNo: 'LAB-DHK-N-20261223-001',
      patientIdx: 6,
      doctorIdx: 1,
      status: DiagnosticOrderStatus.RELEASED,
      sampleStatus: SampleStatus.PROCESSED,
      testIdx: 5,
      createdAt: new Date('2026-12-23T05:00:00Z'),
      result: 'Normal resting ECG',
      released: true,
    },
    {
      orderNo: 'LAB-DHK-N-20261224-001',
      patientIdx: 3,
      doctorIdx: 0,
      status: DiagnosticOrderStatus.RELEASED,
      sampleStatus: SampleStatus.PROCESSED,
      testIdx: 2,
      createdAt: new Date('2026-12-24T04:00:00Z'),
      result: 'HbA1c: 6.1% (Good control)',
      released: true,
    },
    {
      orderNo: 'LAB-DHK-N-20261225-001',
      patientIdx: 10,
      doctorIdx: 1,
      status: DiagnosticOrderStatus.RELEASED,
      sampleStatus: SampleStatus.PROCESSED,
      testIdx: 1,
      createdAt: new Date('2026-12-25T10:30:00Z'),
      result: 'Total Cholesterol 182 mg/dL, LDL 108 mg/dL',
      released: true,
    },
    {
      orderNo: 'LAB-DHK-N-20261225-002',
      patientIdx: 9,
      doctorIdx: 3,
      status: DiagnosticOrderStatus.RELEASED,
      sampleStatus: SampleStatus.PROCESSED,
      testIdx: 0,
      createdAt: new Date('2026-12-25T05:15:00Z'),
      result: 'CBC within normal limits',
      released: true,
    },
    {
      orderNo: 'LAB-DHK-N-20261226-001',
      patientIdx: 6,
      doctorIdx: 0,
      status: DiagnosticOrderStatus.RELEASED,
      sampleStatus: SampleStatus.PROCESSED,
      testIdx: 2,
      createdAt: new Date('2026-12-26T04:30:00Z'),
      result: 'HbA1c: 6.4% (Borderline controlled)',
      released: true,
    },
    {
      orderNo: 'LAB-DHK-N-20261227-001',
      patientIdx: 8,
      doctorIdx: 1,
      status: DiagnosticOrderStatus.APPROVED,
      sampleStatus: SampleStatus.PROCESSED,
      testIdx: 5,
      createdAt: new Date('2026-12-27T04:45:00Z'),
      result: 'Normal sinus rhythm, HR 74 bpm',
      released: false,
    },
    {
      orderNo: 'LAB-DHK-N-20261229-001',
      patientIdx: 3,
      doctorIdx: 0,
      status: DiagnosticOrderStatus.PENDING_APPROVAL,
      sampleStatus: SampleStatus.PROCESSED,
      testIdx: 3,
      createdAt: new Date('2026-12-29T03:45:00Z'),
      result: 'ALT 28 U/L, AST 24 U/L, Bilirubin 0.8 mg/dL',
      released: false,
    },
    {
      orderNo: 'LAB-DHK-N-20261229-002',
      patientIdx: 5,
      doctorIdx: 1,
      status: DiagnosticOrderStatus.SAMPLE_COLLECTED,
      sampleStatus: SampleStatus.COLLECTED,
      testIdx: 1,
      createdAt: new Date('2026-12-29T04:15:00Z'),
      result: null,
      released: false,
    },
    {
      orderNo: 'LAB-DHK-N-20261229-003',
      patientIdx: 6,
      doctorIdx: 1,
      status: DiagnosticOrderStatus.ORDERED,
      sampleStatus: SampleStatus.PENDING,
      testIdx: 4,
      createdAt: new Date('2026-12-29T04:40:00Z'),
      result: null,
      released: false,
    },
  ];

  for (const o of orderSpecs) {
    const test = tests[o.testIdx]!;
    const order = await prisma.diagnosticOrder.upsert({
      where: { orderNo: o.orderNo },
      update: {},
      create: {
        orderNo: o.orderNo,
        branchId: branchNorth.id,
        patientId: patients[o.patientIdx]!.id,
        orderedByDoctorId: doctors[o.doctorIdx]!.id,
        status: o.status,
        clinicalNotes: 'Hospital clinical workflow sample',
        createdAt: o.createdAt,
      },
    });
    await prisma.diagnosticOrderItem.upsert({
      where: { orderId_testId: { orderId: order.id, testId: test.id } },
      update: {},
      create: {
        orderId: order.id,
        testId: test.id,
        unitPrice: test.price,
        sampleBarcode: `SMP-${o.orderNo.slice(-8)}`,
        sampleStatus: o.sampleStatus,
        collectedAt: o.sampleStatus !== SampleStatus.PENDING ? o.createdAt : null,
        collectedByUserId: o.sampleStatus !== SampleStatus.PENDING ? labTech.id : null,
        resultSummary: o.result,
        approvedAt: o.status === DiagnosticOrderStatus.APPROVED || o.released ? o.createdAt : null,
        releasedAt: o.released ? o.createdAt : null,
      },
    });
  }

  // Invoices & Payments across Paid, Partially Paid, and Issued (Dec 23 - Dec 29)
  const invoiceSpecs = [
    {
      invoiceNo: 'INV-DHK-N-20261223-001',
      patientIdx: 6,
      total: '2100.00',
      paid: '2100.00',
      status: InvoiceStatus.PAID,
      method: PaymentMethod.CASH,
      issuedAt: new Date('2026-12-23T05:10:00Z'),
      desc: 'Cardiology Consult + 12-Lead ECG',
    },
    {
      invoiceNo: 'INV-DHK-N-20261224-001',
      patientIdx: 3,
      total: '2000.00',
      paid: '2000.00',
      status: InvoiceStatus.PAID,
      method: PaymentMethod.CARD,
      issuedAt: new Date('2026-12-24T04:15:00Z'),
      desc: 'Internal Medicine Consult + HbA1c',
    },
    {
      invoiceNo: 'INV-DHK-N-20261225-001',
      patientIdx: 10,
      total: '2450.00',
      paid: '2450.00',
      status: InvoiceStatus.PAID,
      method: PaymentMethod.MOBILE_BANKING,
      issuedAt: new Date('2026-12-25T10:45:00Z'),
      desc: 'Cardiology Consult + Fasting Lipid Profile',
    },
    {
      invoiceNo: 'INV-DHK-N-20261226-001',
      patientIdx: 6,
      total: '2000.00',
      paid: '2000.00',
      status: InvoiceStatus.PAID,
      method: PaymentMethod.CARD,
      issuedAt: new Date('2026-12-26T04:50:00Z'),
      desc: 'Internal Medicine Consult + HbA1c Panel',
    },
    {
      invoiceNo: 'INV-DHK-N-20261227-001',
      patientIdx: 8,
      total: '2100.00',
      paid: '2100.00',
      status: InvoiceStatus.PAID,
      method: PaymentMethod.MOBILE_BANKING,
      issuedAt: new Date('2026-12-27T05:00:00Z'),
      desc: 'Cardiology Consult + 12-Lead ECG',
    },
    {
      invoiceNo: 'INV-DHK-N-20261229-001',
      patientIdx: 3,
      total: '2300.00',
      paid: '2300.00',
      status: InvoiceStatus.PAID,
      method: PaymentMethod.CASH,
      issuedAt: new Date('2026-12-29T03:50:00Z'),
      desc: 'Internal Medicine Consult + Liver Function Test',
    },
    {
      invoiceNo: 'INV-DHK-N-20261229-002',
      patientIdx: 5,
      total: '2450.00',
      paid: '1200.00',
      status: InvoiceStatus.PARTIALLY_PAID,
      method: PaymentMethod.CARD,
      issuedAt: new Date('2026-12-29T04:20:00Z'),
      desc: 'Cardiology Consult + Fasting Lipid Profile',
    },
    {
      invoiceNo: 'INV-DHK-N-20261229-003',
      patientIdx: 6,
      total: '2400.00',
      paid: '0.00',
      status: InvoiceStatus.ISSUED,
      method: PaymentMethod.CASH,
      issuedAt: new Date('2026-12-29T04:45:00Z'),
      desc: 'Cardiology Consult + TSH Thyroid Panel',
    },
  ];

  for (const inv of invoiceSpecs) {
    const invoice = await prisma.invoice.upsert({
      where: { invoiceNo: inv.invoiceNo },
      update: {},
      create: {
        invoiceNo: inv.invoiceNo,
        branchId: branchNorth.id,
        patientId: patients[inv.patientIdx]!.id,
        status: inv.status,
        subtotalAmount: inv.total,
        discountAmount: '0.00',
        taxAmount: '0.00',
        totalAmount: inv.total,
        paidAmount: inv.paid,
        refundedAmount: '0.00',
        issuedAt: inv.issuedAt,
        createdByUserId: receptionist.id,
        items: {
          create: [
            {
              itemType: 'CLINICAL_PACKAGE',
              referenceId: inv.invoiceNo,
              description: inv.desc,
              quantity: 1,
              unitPrice: inv.total,
              lineTotal: inv.total,
            },
          ],
        },
      },
    });
    if (Number(inv.paid) > 0) {
      await prisma.payment.upsert({
        where: { paymentNo: `PAY-${inv.invoiceNo.slice(4)}` },
        update: {},
        create: {
          paymentNo: `PAY-${inv.invoiceNo.slice(4)}`,
          invoiceId: invoice.id,
          branchId: branchNorth.id,
          amount: inv.paid,
          method: inv.method,
          status: PaymentStatus.COMPLETED,
          receivedByUserId: receptionist.id,
          paidAt: inv.issuedAt,
        },
      });
    }
  }

  logger.info('Extended 3-week hospital demo dataset ready');
}
