const errorResponse = {
  type: 'object',
  properties: {
    error: {
      type: 'object',
      properties: {
        code: { type: 'string', example: 'INSUFFICIENT_BALANCE' },
        message: { type: 'string' },
        details: { type: 'object', additionalProperties: { type: 'string' } },
      },
      required: ['code', 'message'],
    },
  },
} as const;

const user = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string', example: 'Ana Gómez' },
    email: { type: 'string', format: 'email', example: 'ana@belo.app' },
    balance: { type: 'string', example: '100000.00' },
    reservedBalance: { type: 'string', example: '60000.00' },
    availableBalance: { type: 'string', example: '40000.00' },
    createdAt: { type: 'string', format: 'date-time' },
  },
} as const;

const transaction = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    origin: { type: 'string', format: 'uuid' },
    destination: { type: 'string', format: 'uuid' },
    amount: { type: 'string', example: '60000.00' },
    status: { type: 'string', enum: ['pending', 'confirmed', 'rejected'] },
    createdAt: { type: 'string', format: 'date-time' },
    resolvedAt: { type: 'string', format: 'date-time', nullable: true },
  },
} as const;

const ledgerEntry = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    user: { type: 'string', format: 'uuid' },
    type: { type: 'string', enum: ['reserve', 'release', 'debit', 'credit'] },
    amount: { type: 'string', example: '60000.00' },
    balanceAfter: { type: 'string', example: '40000.00' },
    reservedAfter: { type: 'string', example: '0.00' },
    createdAt: { type: 'string', format: 'date-time' },
  },
} as const;

export const openapiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Mini Fintech Platform',
    version: '1.0.0',
    description: [
      'API for virtual accounts in pesos and internal payments between users.',
      '',
      '### Business rules',
      '- Transactions up to **$50,000** are confirmed automatically and move the money instantly.',
      '- Transactions above **$50,000** stay `pending` and **reserve** the origin balance until they are approved or rejected.',
      "- A user's available balance is `balance - reservedBalance`. It can never be negative.",
      '- Approving a pending transaction moves the funds; rejecting it releases the reserve without moving money.',
      '- Every operation is atomic and takes row locks, so two simultaneous transactions from the same origin can never exceed its available balance.',
      '',
      'Amounts are expressed in pesos as a decimal string with 2 decimals (`"60000.00"`) to avoid losing precision.',
    ].join('\n'),
  },
  servers: [{ url: 'http://localhost:3000', description: 'Local' }],
  tags: [
    { name: 'Users', description: 'Creation and lookup of virtual accounts' },
    { name: 'Transactions', description: 'Internal payments between users' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Users'],
        summary: 'Service and database status',
        responses: { '200': { description: 'Service operational' } },
      },
    },
    '/users': {
      post: {
        tags: ['Users'],
        summary: 'Creates a user with an initial balance',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email'],
                properties: {
                  name: { type: 'string', example: 'Ana Gómez' },
                  email: { type: 'string', format: 'email', example: 'ana@belo.app' },
                  initialBalance: {
                    oneOf: [{ type: 'string' }, { type: 'number' }],
                    example: '100000.00',
                    description: 'Pesos. Defaults to 0.',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'User created',
            content: { 'application/json': { schema: user } },
          },
          '400': {
            description: 'Invalid data',
            content: { 'application/json': { schema: errorResponse } },
          },
          '409': {
            description: 'The email is already registered',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
      get: {
        tags: ['Users'],
        summary: 'Lists all users',
        responses: {
          '200': {
            description: 'User listing',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total: { type: 'integer' },
                    users: { type: 'array', items: user },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/users/{id}': {
      get: {
        tags: ['Users'],
        summary: 'Gets a user and their balances',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': { description: 'User', content: { 'application/json': { schema: user } } },
          '404': {
            description: 'User does not exist',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions': {
      post: {
        tags: ['Transactions'],
        summary: 'Creates a transaction between two users',
        description: [
          'Validates that the origin and destination exist, that they are different, and that the origin has enough available balance.',
          '',
          'If the amount is **greater than $50,000** the transaction stays `pending` and the amount is reserved.',
          'If it is **$50,000 or less** it is confirmed on the spot: the origin is debited and the destination is credited.',
        ].join('\n'),
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['origin', 'destination', 'amount'],
                properties: {
                  origin: { type: 'string', format: 'uuid' },
                  destination: { type: 'string', format: 'uuid' },
                  amount: {
                    oneOf: [{ type: 'string' }, { type: 'number' }],
                    example: '60000.00',
                    description: 'Pesos, up to 2 decimals. Must be greater than zero.',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Transaction created (confirmed or pending depending on the amount)',
            content: { 'application/json': { schema: transaction } },
          },
          '400': {
            description: 'Invalid data',
            content: { 'application/json': { schema: errorResponse } },
          },
          '404': {
            description: 'Origin or destination does not exist',
            content: { 'application/json': { schema: errorResponse } },
          },
          '422': {
            description: 'Insufficient balance, non-positive amount, or origin equal to destination',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
      get: {
        tags: ['Transactions'],
        summary: "Lists a user's transactions, ordered by date",
        description: 'Includes the transactions where the user is the origin or the destination.',
        parameters: [
          {
            name: 'userId',
            in: 'query',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            name: 'order',
            in: 'query',
            required: false,
            schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          },
        ],
        responses: {
          '200': {
            description: 'Transaction listing',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    userId: { type: 'string', format: 'uuid' },
                    total: { type: 'integer' },
                    transactions: { type: 'array', items: transaction },
                  },
                },
              },
            },
          },
          '404': {
            description: 'User does not exist',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions/{id}': {
      get: {
        tags: ['Transactions'],
        summary: 'Transaction detail with its ledger entries',
        description:
          'Returns the audit trail: every entry that touched a balance and how the account ended up afterwards.',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Transaction with ledger entries',
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    transaction,
                    {
                      type: 'object',
                      properties: { entries: { type: 'array', items: ledgerEntry } },
                    },
                  ],
                },
              },
            },
          },
          '404': {
            description: 'Transaction does not exist',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions/{id}/approve': {
      patch: {
        tags: ['Transactions'],
        summary: 'Approves a pending transaction and moves the funds',
        description:
          'Can only be used while the status is `pending`. The amount was already reserved, so approval never fails for lack of balance.',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Transaction confirmed',
            content: { 'application/json': { schema: transaction } },
          },
          '404': {
            description: 'Transaction does not exist',
            content: { 'application/json': { schema: errorResponse } },
          },
          '409': {
            description: 'The transaction is no longer pending',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions/{id}/reject': {
      patch: {
        tags: ['Transactions'],
        summary: 'Rejects a pending transaction and releases the reserve',
        description: 'Does not modify balances: it only returns the reserved amount to the available balance.',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Transaction rejected',
            content: { 'application/json': { schema: transaction } },
          },
          '404': {
            description: 'Transaction does not exist',
            content: { 'application/json': { schema: errorResponse } },
          },
          '409': {
            description: 'The transaction is no longer pending',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
  },
} as const;
