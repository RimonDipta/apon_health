import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockBranchFindUnique = vi.fn();
const mockInvoiceCount = vi.fn();
const mockInvoiceCreate = vi.fn();
const mockInvoiceFindUnique = vi.fn();
const mockInvoiceUpdate = vi.fn();
const mockPaymentFindUnique = vi.fn();
const mockPaymentCount = vi.fn();
const mockPaymentCreate = vi.fn();
const mockRefundCount = vi.fn();
const mockRefundCreate = vi.fn();
const mockAuditCreate = vi.fn();

const mockTx = {
  invoice: {
    count: mockInvoiceCount,
    create: mockInvoiceCreate,
    findUnique: mockInvoiceFindUnique,
    update: mockInvoiceUpdate,
  },
  payment: {
    count: mockPaymentCount,
    create: mockPaymentCreate,
  },
  refund: {
    count: mockRefundCount,
    create: mockRefundCreate,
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
    invoice: { findUnique: mockInvoiceFindUnique },
    payment: { findUnique: mockPaymentFindUnique },
    auditLog: { create: mockAuditCreate },
  },
  disconnectDatabase: vi.fn(),
}));

let createApp: typeof import('../src/app.js').createApp;
let signAccessToken: typeof import('../src/utils/jwt.js').signAccessToken;

const BRANCH_NORTH = '11111111-1111-4111-8111-111111111111';
const PATIENT_ID = '22222222-2222-4222-8222-222222222222';
const RECEPTION_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const INVOICE_ID = '55555555-5555-4555-8555-555555555555';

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

describe('Billing, Partial Payments & Refunds', () => {
  it('calculates invoice totals server-side using exact decimal/paisa math', async () => {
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
    mockInvoiceCount.mockResolvedValueOnce(0);
    mockInvoiceCreate.mockImplementationOnce(async ({ data }) => ({
      id: INVOICE_ID,
      ...data,
    }));
    mockAuditCreate.mockResolvedValueOnce({});

    const app = createApp();
    const res = await request(app)
      .post('/api/v1/billing/invoices')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: BRANCH_NORTH,
        patientId: PATIENT_ID,
        discountAmount: 100,
        taxPercent: 5,
        items: [
          {
            itemType: 'CONSULTATION',
            description: 'Medicine Consultation',
            quantity: 1,
            unitPrice: 1200.5,
          },
          {
            itemType: 'DIAGNOSTIC',
            description: 'CBC',
            quantity: 2,
            unitPrice: 450,
          },
        ],
      });

    expect(res.status).toBe(201);
    // Subtotal = 1200.50 + 900.00 = 2100.50; minus 100 = 2000.50; +5% tax (100.03) = 2100.53
    expect(res.body.data.invoice.subtotalAmount).toBe('2100.50');
    expect(res.body.data.invoice.discountAmount).toBe('100.00');
    expect(res.body.data.invoice.taxAmount).toBe('100.03');
    expect(res.body.data.invoice.totalAmount).toBe('2100.53');
  });

  it('prevents duplicate payment when idempotencyKey is replayed', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockInvoiceFindUnique.mockResolvedValueOnce({
      id: INVOICE_ID,
      invoiceNo: 'INV-1',
      branchId: BRANCH_NORTH,
      totalAmount: '1650.00',
      paidAmount: '1000.00',
      patient: { userId: null },
    });
    mockPaymentFindUnique.mockResolvedValueOnce({
      id: 'pay-existing',
      amount: '500.00',
      idempotencyKey: 'idem-key-12345',
    });

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/billing/invoices/${INVOICE_ID}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 500,
        method: 'CARD',
        idempotencyKey: 'idem-key-12345',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.idempotentReplay).toBe(true);
    expect(mockPaymentCreate).not.toHaveBeenCalled();
  });

  it('rejects payment exceeding outstanding balance', async () => {
    const token = signAccessToken({
      userId: RECEPTION_ID,
      role: 'RECEPTIONIST',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockInvoiceFindUnique
      .mockResolvedValueOnce({
        id: INVOICE_ID,
        invoiceNo: 'INV-1',
        branchId: BRANCH_NORTH,
        totalAmount: '1650.00',
        paidAmount: '1000.00',
        patient: { userId: null },
      })
      .mockResolvedValueOnce({
        id: INVOICE_ID,
        branchId: BRANCH_NORTH,
        status: 'PARTIALLY_PAID',
        totalAmount: '1650.00',
        paidAmount: '1000.00',
        branch: { code: 'DHK-NORTH' },
      });

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/billing/invoices/${INVOICE_ID}/payments`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 800,
        method: 'CASH',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PAYMENT_EXCEEDS_BALANCE');
  });

  it('rejects refund exceeding eligible paid amount', async () => {
    const adminToken = signAccessToken({
      userId: ADMIN_ID,
      role: 'BRANCH_ADMIN',
      branchId: BRANCH_NORTH,
      allowedBranchIds: [BRANCH_NORTH],
    });

    mockInvoiceFindUnique
      .mockResolvedValueOnce({
        id: INVOICE_ID,
        invoiceNo: 'INV-1',
        branchId: BRANCH_NORTH,
        paidAmount: '1000.00',
        refundedAmount: '400.00',
        patient: { userId: null },
      })
      .mockResolvedValueOnce({
        id: INVOICE_ID,
        branchId: BRANCH_NORTH,
        paidAmount: '1000.00',
        refundedAmount: '400.00',
        branch: { code: 'DHK-NORTH' },
      });

    const app = createApp();
    const res = await request(app)
      .post(`/api/v1/billing/invoices/${INVOICE_ID}/refunds`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        amount: 700,
        reason: 'Duplicate test cancelled',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('REFUND_EXCEEDS_PAID_AMOUNT');
  });
});
