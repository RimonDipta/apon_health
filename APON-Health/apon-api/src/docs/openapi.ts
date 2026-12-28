export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'APON Health API',
    version: '1.0.0',
    description:
      'Multi-branch healthcare and diagnostic center management platform REST API.',
  },
  servers: [
    { url: '/api/v1', description: 'API v1 Base Path' },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'apon_access_token',
      },
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      csrfHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'X-CSRF-Token',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string' },
            },
          },
          requestId: { type: 'string' },
        },
      },
    },
  },
  security: [{ cookieAuth: [] }, { bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'System & PostgreSQL health check',
        security: [],
        responses: {
          '200': { description: 'Healthy (DB connected)' },
          '503': { description: 'Degraded (DB unreachable)' },
        },
      },
    },
    '/auth/csrf': {
      get: {
        tags: ['Authentication'],
        summary: 'Issue or retrieve CSRF token cookie',
        security: [],
        responses: { '200': { description: 'CSRF token returned' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Authenticate with email and password',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: {
                    type: 'string',
                    example: 'branchadmin.north@aponhealth.example',
                  },
                  password: { type: 'string', example: 'AponDev!2026ChangeMe' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Authenticated; HTTP-only cookies set' },
          '401': { description: 'Invalid credentials' },
          '403': { description: 'Inactive account' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh token session',
        responses: {
          '200': { description: 'Session rotated' },
          '401': { description: 'Expired or replayed token' },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Revoke refresh session and clear cookies',
        responses: { '200': { description: 'Signed out' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Authentication'],
        summary: 'Current authenticated user profile & permissions',
        responses: {
          '200': { description: 'Sanitized user profile' },
          '401': { description: 'Unauthorized' },
        },
      },
    },
    '/users': {
      get: {
        tags: ['Users & Branches'],
        summary: 'List users (branch-scoped for Branch Admin)',
        responses: { '200': { description: 'User list' }, '403': { description: 'Forbidden' } },
      },
      post: {
        tags: ['Users & Branches'],
        summary: 'Create staff/user account with privilege escalation guards',
        responses: { '201': { description: 'User created' }, '403': { description: 'Privilege escalation denied' } },
      },
    },
    '/users/branches': {
      get: {
        tags: ['Users & Branches'],
        summary: 'List branches authorized for current user',
        responses: { '200': { description: 'Branch list' } },
      },
    },
    '/patients': {
      get: {
        tags: ['Patients'],
        summary: 'Search centralized patients (paginated, branch-scoped)',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated patient list' } },
      },
      post: {
        tags: ['Patients'],
        summary: 'Register centralized patient with duplicate detection',
        responses: {
          '201': { description: 'Patient registered with MRN' },
          '409': { description: 'Duplicate patient detected' },
        },
      },
    },
    '/patients/{id}': {
      get: {
        tags: ['Patients'],
        summary: 'Get patient profile',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Patient detail' }, '403': { description: 'Access denied' } },
      },
      patch: {
        tags: ['Patients'],
        summary: 'Update patient profile',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Patient updated' } },
      },
    },
    '/doctors': {
      get: {
        tags: ['Doctors'],
        summary: 'List doctors and branch schedules',
        responses: { '200': { description: 'Doctor list' } },
      },
      post: {
        tags: ['Doctors'],
        summary: 'Create doctor profile',
        responses: { '201': { description: 'Doctor created' } },
      },
    },
    '/doctors/{id}/schedules': {
      post: {
        tags: ['Doctors'],
        summary: 'Add branch schedule (checks cross-branch overlap)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '201': { description: 'Schedule added' }, '409': { description: 'Schedule overlap' } },
      },
    },
    '/doctors/{id}/exceptions': {
      post: {
        tags: ['Doctors'],
        summary: 'Record unavailability exception & flag affected appointments',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '201': { description: 'Exception recorded' } },
      },
    },
    '/doctors/{id}/slots': {
      get: {
        tags: ['Doctors'],
        summary: 'Compute available Asia/Dhaka appointment slots',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'branchId', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'date', in: 'query', required: true, schema: { type: 'string', example: '2026-12-28' } },
        ],
        responses: { '200': { description: 'Slot list' } },
      },
    },
    '/appointments': {
      get: {
        tags: ['Appointments'],
        summary: 'List appointments (paginated, role/branch-scoped)',
        responses: { '200': { description: 'Appointment list' } },
      },
      post: {
        tags: ['Appointments'],
        summary: 'Book appointment (PostgreSQL EXCLUDE USING gist overlap protection)',
        responses: { '201': { description: 'Booked' }, '409': { description: 'Slot conflict' } },
      },
    },
    '/appointments/{id}/cancel': {
      post: {
        tags: ['Appointments'],
        summary: 'Cancel appointment with reason and status history',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Cancelled' } },
      },
    },
    '/appointments/{id}/reschedule': {
      post: {
        tags: ['Appointments'],
        summary: 'Transactionally reschedule appointment',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Rescheduled' }, '409': { description: 'Slot conflict' } },
      },
    },
    '/queue': {
      get: {
        tags: ['Queue'],
        summary: 'List daily branch queue entries',
        responses: { '200': { description: 'Queue list' } },
      },
    },
    '/queue/check-in': {
      post: {
        tags: ['Queue'],
        summary: 'Check in patient and issue atomic serial token',
        responses: { '201': { description: 'Token issued' }, '409': { description: 'Duplicate appointment token' } },
      },
    },
    '/queue/call-next': {
      post: {
        tags: ['Queue'],
        summary: 'Atomically call next waiting patient',
        responses: { '200': { description: 'Patient called' }, '409': { description: 'Concurrent call conflict' } },
      },
    },
    '/diagnostics/catalog': {
      get: {
        tags: ['Diagnostics'],
        summary: 'List active diagnostic tests and branch pricing',
        responses: { '200': { description: 'Test catalog' } },
      },
    },
    '/diagnostics/orders': {
      get: {
        tags: ['Diagnostics'],
        summary: 'List diagnostic orders',
        responses: { '200': { description: 'Order list' } },
      },
      post: {
        tags: ['Diagnostics'],
        summary: 'Create multi-test diagnostic order',
        responses: { '201': { description: 'Order created' } },
      },
    },
    '/diagnostics/items/{itemId}/collect': {
      post: {
        tags: ['Diagnostics'],
        summary: 'Collect sample and assign barcode',
        parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Sample collected' } },
      },
    },
    '/diagnostics/items/{itemId}/result': {
      post: {
        tags: ['Diagnostics'],
        summary: 'Enter lab result and optional PDF/image report',
        parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Result saved' }, '400': { description: 'Rejected/uncollected sample or invalid file' } },
      },
    },
    '/diagnostics/items/{itemId}/approve': {
      post: {
        tags: ['Diagnostics'],
        summary: 'Approve processed diagnostic report',
        parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Report approved' } },
      },
    },
    '/diagnostics/items/{itemId}/release': {
      post: {
        tags: ['Diagnostics'],
        summary: 'Release approved report to patient',
        parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Report released' } },
      },
    },
    '/diagnostics/items/{itemId}/report-download': {
      get: {
        tags: ['Diagnostics'],
        summary: 'Authenticated private report download',
        parameters: [{ name: 'itemId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Binary report stream' }, '403': { description: 'Forbidden' } },
      },
    },
    '/billing/invoices': {
      get: {
        tags: ['Billing'],
        summary: 'List invoices',
        responses: { '200': { description: 'Invoice list' } },
      },
      post: {
        tags: ['Billing'],
        summary: 'Create invoice with server-calculated BDT totals',
        responses: { '201': { description: 'Invoice created' } },
      },
    },
    '/billing/invoices/{id}/payments': {
      post: {
        tags: ['Billing'],
        summary: 'Post partial or full payment with idempotencyKey',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '201': { description: 'Payment posted' }, '200': { description: 'Idempotent replay' } },
      },
    },
    '/billing/invoices/{id}/refunds': {
      post: {
        tags: ['Billing'],
        summary: 'Process refund within paid amount limit',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '201': { description: 'Refund processed' }, '400': { description: 'Exceeds paid amount' } },
      },
    },
    '/analytics/overview': {
      get: {
        tags: ['Analytics'],
        summary: 'Server-aggregated operational & financial metrics',
        parameters: [
          { name: 'range', in: 'query', schema: { type: 'string', enum: ['today', '7d', '30d', 'custom'] } },
        ],
        responses: { '200': { description: 'Analytics summary' } },
      },
    },
    '/audit': {
      get: {
        tags: ['Audit'],
        summary: 'Read-only branch-scoped audit trail',
        responses: { '200': { description: 'Audit logs' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List current user notifications',
        responses: { '200': { description: 'Notifications list' } },
      },
    },
  },
} as const;
