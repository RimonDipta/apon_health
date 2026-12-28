import {
  AppointmentStatus,
  DiagnosticOrderStatus,
  Gender,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  PrismaClient,
  QueueStatus,
  SampleStatus,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { ensureHospitalDemoData } from '../src/config/seedHospitalDemo.js';

const prisma = new PrismaClient();

const DEV_DEFAULT_PASSWORD = 'AponDev!2026ChangeMe';

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEV_DEFAULT_PASSWORD, 12);

  // 1. Branches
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

  // 2. Users across all 6 roles (fictional development identities)
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@aponhealth.example' },
    update: {},
    create: {
      email: 'superadmin@aponhealth.example',
      passwordHash,
      fullName: 'Tariq Mahmud',
      phone: '+8801700000001',
      role: UserRole.SUPER_ADMIN,
      primaryBranchId: null,
    },
  });

  const branchAdmin = await prisma.user.upsert({
    where: { email: 'branchadmin.north@aponhealth.example' },
    update: {},
    create: {
      email: 'branchadmin.north@aponhealth.example',
      passwordHash,
      fullName: 'Nusrat Jahan',
      phone: '+8801700000002',
      role: UserRole.BRANCH_ADMIN,
      primaryBranchId: branchNorth.id,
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

  const doctorUser = await prisma.user.upsert({
    where: { email: 'dr.farhana@aponhealth.example' },
    update: {},
    create: {
      email: 'dr.farhana@aponhealth.example',
      passwordHash,
      fullName: 'Dr. Farhana Rahman',
      phone: '+8801700000004',
      role: UserRole.DOCTOR,
      primaryBranchId: branchNorth.id,
    },
  });

  const labTechUser = await prisma.user.upsert({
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

  const patientPortalUser = await prisma.user.upsert({
    where: { email: 'patient.demo@aponhealth.example' },
    update: {},
    create: {
      email: 'patient.demo@aponhealth.example',
      passwordHash,
      fullName: 'Arifur Chowdhury',
      phone: '+8801700000006',
      role: UserRole.PATIENT,
      primaryBranchId: branchNorth.id,
    },
  });

  // 3. Branch Access Assignments (Doctor works across both branches)
  const accessGrants = [
    { userId: branchAdmin.id, branchId: branchNorth.id, isDefault: true },
    { userId: receptionist.id, branchId: branchNorth.id, isDefault: true },
    { userId: labTechUser.id, branchId: branchNorth.id, isDefault: true },
    { userId: doctorUser.id, branchId: branchNorth.id, isDefault: true },
    { userId: doctorUser.id, branchId: branchSouth.id, isDefault: false },
  ];

  for (const grant of accessGrants) {
    await prisma.userBranchAccess.upsert({
      where: {
        userId_branchId: {
          userId: grant.userId,
          branchId: grant.branchId,
        },
      },
      update: {},
      create: grant,
    });
  }

  // 4. Doctor Profile & Multi-Branch Schedules
  const doctor = await prisma.doctor.upsert({
    where: { userId: doctorUser.id },
    update: {},
    create: {
      userId: doctorUser.id,
      bmdcRegNo: 'BMDC-A-99001',
      specialization: 'Internal Medicine',
      qualification: 'MBBS, FCPS (Medicine)',
      defaultConsultationFee: '1200.00',
    },
  });

  await prisma.doctorBranchSchedule.upsert({
    where: {
      doctorId_branchId_dayOfWeek_startTime: {
        doctorId: doctor.id,
        branchId: branchNorth.id,
        dayOfWeek: 1, // Monday
        startTime: '09:00',
      },
    },
    update: {},
    create: {
      doctorId: doctor.id,
      branchId: branchNorth.id,
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '13:00',
      slotDurationMinutes: 15,
      consultationFee: '1200.00',
      roomNumber: 'Room 204',
    },
  });

  await prisma.doctorBranchSchedule.upsert({
    where: {
      doctorId_branchId_dayOfWeek_startTime: {
        doctorId: doctor.id,
        branchId: branchSouth.id,
        dayOfWeek: 3, // Wednesday
        startTime: '15:00',
      },
    },
    update: {},
    create: {
      doctorId: doctor.id,
      branchId: branchSouth.id,
      dayOfWeek: 3,
      startTime: '15:00',
      endTime: '19:00',
      slotDurationMinutes: 15,
      consultationFee: '1400.00',
      roomNumber: 'Room 102',
    },
  });

  // 5. Centralized Patient Identity (visited both branches)
  const patient = await prisma.patient.upsert({
    where: { mrn: 'APON-2026-000001' },
    update: {},
    create: {
      mrn: 'APON-2026-000001',
      userId: patientPortalUser.id,
      registeredBranchId: branchNorth.id,
      fullName: 'Arifur Chowdhury',
      dateOfBirth: new Date('1989-04-12'),
      gender: Gender.MALE,
      phone: '+8801700000006',
      email: 'patient.demo@aponhealth.example',
      address: 'Road 11, Uttara Sector 6, Dhaka',
      bloodGroup: 'O+',
      emergencyContactName: 'Samira Chowdhury',
      emergencyContactPhone: '+8801700000099',
    },
  });

  await prisma.patientBranchProfile.upsert({
    where: {
      patientId_branchId: { patientId: patient.id, branchId: branchNorth.id },
    },
    update: {},
    create: {
      patientId: patient.id,
      branchId: branchNorth.id,
      lastVisitAt: new Date('2026-12-28T09:30:00Z'),
    },
  });

  await prisma.patientBranchProfile.upsert({
    where: {
      patientId_branchId: { patientId: patient.id, branchId: branchSouth.id },
    },
    update: {},
    create: {
      patientId: patient.id,
      branchId: branchSouth.id,
    },
  });

  // 6. Diagnostic Catalog & Branch Pricing
  const cbcTest = await prisma.diagnosticTest.upsert({
    where: { code: 'CBC-01' },
    update: {},
    create: {
      code: 'CBC-01',
      name: 'Complete Blood Count (CBC)',
      category: 'Hematology',
      sampleType: 'EDTA Whole Blood',
      turnaroundHours: 6,
      basePrice: '450.00',
    },
  });

  const lipidTest = await prisma.diagnosticTest.upsert({
    where: { code: 'LIPID-01' },
    update: {},
    create: {
      code: 'LIPID-01',
      name: 'Fasting Lipid Profile',
      category: 'Biochemistry',
      sampleType: 'Serum',
      turnaroundHours: 12,
      basePrice: '900.00',
    },
  });

  await prisma.branchDiagnosticPricing.upsert({
    where: {
      branchId_testId: { branchId: branchNorth.id, testId: cbcTest.id },
    },
    update: {},
    create: {
      branchId: branchNorth.id,
      testId: cbcTest.id,
      price: '450.00',
    },
  });

  await prisma.branchDiagnosticPricing.upsert({
    where: {
      branchId_testId: { branchId: branchNorth.id, testId: lipidTest.id },
    },
    update: {},
    create: {
      branchId: branchNorth.id,
      testId: lipidTest.id,
      price: '950.00',
    },
  });

  // 7. Sample Appointment, Queue Counter, Queue Entry, Diagnostic Order & Partial Payment Invoice
  const queueDate = new Date('2026-12-28');

  const appointment = await prisma.appointment.upsert({
    where: { appointmentNo: 'APT-DHK-N-20261228-001' },
    update: {},
    create: {
      appointmentNo: 'APT-DHK-N-20261228-001',
      branchId: branchNorth.id,
      patientId: patient.id,
      doctorId: doctor.id,
      bookedByUserId: receptionist.id,
      startsAt: new Date('2026-12-28T03:30:00Z'), // 09:30 Asia/Dhaka
      endsAt: new Date('2026-12-28T03:45:00Z'),
      status: AppointmentStatus.CONFIRMED,
      reason: 'Routine follow-up consultation',
    },
  });

  await prisma.branchQueueCounter.upsert({
    where: {
      branchId_queueDate_departmentCode: {
        branchId: branchNorth.id,
        queueDate,
        departmentCode: 'MEDICINE',
      },
    },
    update: {},
    create: {
      branchId: branchNorth.id,
      queueDate,
      departmentCode: 'MEDICINE',
      lastSerial: 1,
    },
  });

  await prisma.queueEntry.upsert({
    where: {
      branchId_queueDate_departmentCode_serialNumber: {
        branchId: branchNorth.id,
        queueDate,
        departmentCode: 'MEDICINE',
        serialNumber: 1,
      },
    },
    update: {},
    create: {
      branchId: branchNorth.id,
      queueDate,
      departmentCode: 'MEDICINE',
      serialNumber: 1,
      tokenCode: 'DHK-N-MED-001',
      patientId: patient.id,
      doctorId: doctor.id,
      appointmentId: appointment.id,
      status: QueueStatus.WAITING,
    },
  });

  const diagnosticOrder = await prisma.diagnosticOrder.upsert({
    where: { orderNo: 'LAB-DHK-N-20261228-001' },
    update: {},
    create: {
      orderNo: 'LAB-DHK-N-20261228-001',
      branchId: branchNorth.id,
      patientId: patient.id,
      orderedByDoctorId: doctor.id,
      appointmentId: appointment.id,
      status: DiagnosticOrderStatus.SAMPLE_COLLECTED,
      clinicalNotes: 'Fasting sample collected at morning desk',
    },
  });

  await prisma.diagnosticOrderItem.upsert({
    where: {
      orderId_testId: { orderId: diagnosticOrder.id, testId: cbcTest.id },
    },
    update: {},
    create: {
      orderId: diagnosticOrder.id,
      testId: cbcTest.id,
      unitPrice: '450.00',
      sampleBarcode: 'SMP-20261228-0001',
      sampleStatus: SampleStatus.COLLECTED,
      collectedAt: new Date('2026-12-28T03:50:00Z'),
      collectedByUserId: labTechUser.id,
    },
  });

  const invoice = await prisma.invoice.upsert({
    where: { invoiceNo: 'INV-DHK-N-20261228-001' },
    update: {},
    create: {
      invoiceNo: 'INV-DHK-N-20261228-001',
      branchId: branchNorth.id,
      patientId: patient.id,
      appointmentId: appointment.id,
      diagnosticOrderId: diagnosticOrder.id,
      status: InvoiceStatus.PARTIALLY_PAID,
      subtotalAmount: '1650.00',
      discountAmount: '0.00',
      taxAmount: '0.00',
      totalAmount: '1650.00',
      paidAmount: '1000.00',
      refundedAmount: '0.00',
      issuedAt: new Date('2026-12-28T03:45:00Z'),
      createdByUserId: receptionist.id,
      items: {
        create: [
          {
            itemType: 'CONSULTATION',
            referenceId: appointment.id,
            description: 'Internal Medicine Consultation - Dr. Farhana Rahman',
            quantity: 1,
            unitPrice: '1200.00',
            lineTotal: '1200.00',
          },
          {
            itemType: 'DIAGNOSTIC',
            referenceId: cbcTest.id,
            description: 'Complete Blood Count (CBC)',
            quantity: 1,
            unitPrice: '450.00',
            lineTotal: '450.00',
          },
        ],
      },
    },
  });

  await prisma.payment.upsert({
    where: { paymentNo: 'PAY-DHK-N-20261228-001' },
    update: {},
    create: {
      paymentNo: 'PAY-DHK-N-20261228-001',
      invoiceId: invoice.id,
      branchId: branchNorth.id,
      amount: '1000.00',
      method: PaymentMethod.CASH,
      status: PaymentStatus.COMPLETED,
      receivedByUserId: receptionist.id,
      paidAt: new Date('2026-12-28T03:46:00Z'),
    },
  });

  // 8. Initial Audit Log
  const existingSeedAudit = await prisma.auditLog.findFirst({
    where: { action: 'DATABASE_SEED_INITIALIZED' },
  });

  if (!existingSeedAudit) {
    await prisma.auditLog.create({
      data: {
        branchId: branchNorth.id,
        actorUserId: superAdmin.id,
        actorRole: UserRole.SUPER_ADMIN,
        action: 'DATABASE_SEED_INITIALIZED',
        resourceType: 'SYSTEM',
        metadata: {
          branchesSeeded: 2,
          environment: 'development',
        },
      },
    });
  }
  await ensureHospitalDemoData();
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error('Database seed failed:', error);
    await prisma.$disconnect();
    process.exit(1);
  });
