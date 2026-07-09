const errorResponse = {
  type: 'object',
  properties: {
    error: {
      type: 'object',
      properties: {
        codigo: { type: 'string', example: 'SALDO_INSUFICIENTE' },
        mensaje: { type: 'string' },
        detalle: { type: 'object', additionalProperties: { type: 'string' } },
      },
      required: ['codigo', 'mensaje'],
    },
  },
} as const;

const usuario = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    nombre: { type: 'string', example: 'Ana Gómez' },
    email: { type: 'string', format: 'email', example: 'ana@belo.app' },
    saldo: { type: 'string', example: '100000.00' },
    saldoReservado: { type: 'string', example: '60000.00' },
    saldoDisponible: { type: 'string', example: '40000.00' },
    creadoEn: { type: 'string', format: 'date-time' },
  },
} as const;

const transaccion = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    origen: { type: 'string', format: 'uuid' },
    destino: { type: 'string', format: 'uuid' },
    monto: { type: 'string', example: '60000.00' },
    estado: { type: 'string', enum: ['pendiente', 'confirmada', 'rechazada'] },
    fecha: { type: 'string', format: 'date-time' },
    resueltaEn: { type: 'string', format: 'date-time', nullable: true },
  },
} as const;

const movimiento = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    usuario: { type: 'string', format: 'uuid' },
    tipo: { type: 'string', enum: ['reserva', 'liberacion', 'debito', 'credito'] },
    monto: { type: 'string', example: '60000.00' },
    saldoResultante: { type: 'string', example: '40000.00' },
    saldoReservadoResultante: { type: 'string', example: '0.00' },
    fecha: { type: 'string', format: 'date-time' },
  },
} as const;

export const openapiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Mini Plataforma Fintech',
    version: '1.0.0',
    description: [
      'API de cuentas virtuales en pesos y pagos internos entre usuarios.',
      '',
      '### Reglas de negocio',
      '- Las transacciones de hasta **$50.000** se confirman automáticamente y mueven el dinero al instante.',
      '- Las transacciones de **más de $50.000** quedan `pendiente` y **reservan** el saldo del origen hasta que se aprueben o rechacen.',
      '- El saldo disponible de un usuario es `saldo - saldoReservado`. Nunca puede ser negativo.',
      '- Aprobar una transacción pendiente mueve los fondos; rechazarla libera la reserva sin mover dinero.',
      '- Todas las operaciones son atómicas y toman locks de fila, por lo que dos transacciones simultáneas del mismo origen nunca superan su saldo disponible.',
      '',
      'Los importes se expresan en pesos como string decimal con 2 decimales (`"60000.00"`) para no perder precisión.',
    ].join('\n'),
  },
  servers: [{ url: 'http://localhost:3000', description: 'Local' }],
  tags: [
    { name: 'Usuarios', description: 'Alta y consulta de cuentas virtuales' },
    { name: 'Transacciones', description: 'Pagos internos entre usuarios' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Usuarios'],
        summary: 'Estado del servicio y de la base de datos',
        responses: { '200': { description: 'Servicio operativo' } },
      },
    },
    '/users': {
      post: {
        tags: ['Usuarios'],
        summary: 'Crea un usuario con saldo inicial',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nombre', 'email'],
                properties: {
                  nombre: { type: 'string', example: 'Ana Gómez' },
                  email: { type: 'string', format: 'email', example: 'ana@belo.app' },
                  saldoInicial: {
                    oneOf: [{ type: 'string' }, { type: 'number' }],
                    example: '100000.00',
                    description: 'Pesos. Por defecto 0.',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Usuario creado',
            content: { 'application/json': { schema: usuario } },
          },
          '400': {
            description: 'Datos inválidos',
            content: { 'application/json': { schema: errorResponse } },
          },
          '409': {
            description: 'El email ya está registrado',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
      get: {
        tags: ['Usuarios'],
        summary: 'Lista todos los usuarios',
        responses: {
          '200': {
            description: 'Listado de usuarios',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total: { type: 'integer' },
                    usuarios: { type: 'array', items: usuario },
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
        tags: ['Usuarios'],
        summary: 'Obtiene un usuario y sus saldos',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': { description: 'Usuario', content: { 'application/json': { schema: usuario } } },
          '404': {
            description: 'Usuario inexistente',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions': {
      post: {
        tags: ['Transacciones'],
        summary: 'Crea una transacción entre dos usuarios',
        description: [
          'Valida que origen y destino existan, que sean distintos y que el origen tenga saldo disponible.',
          '',
          'Si el monto es **mayor a $50.000** la transacción queda `pendiente` y el importe se reserva.',
          'Si es **menor o igual a $50.000** se confirma en el acto: se debita del origen y se acredita al destino.',
        ].join('\n'),
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['origen', 'destino', 'monto'],
                properties: {
                  origen: { type: 'string', format: 'uuid' },
                  destino: { type: 'string', format: 'uuid' },
                  monto: {
                    oneOf: [{ type: 'string' }, { type: 'number' }],
                    example: '60000.00',
                    description: 'Pesos, hasta 2 decimales. Debe ser mayor a cero.',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Transacción creada (confirmada o pendiente según el monto)',
            content: { 'application/json': { schema: transaccion } },
          },
          '400': {
            description: 'Datos inválidos',
            content: { 'application/json': { schema: errorResponse } },
          },
          '404': {
            description: 'Origen o destino inexistente',
            content: { 'application/json': { schema: errorResponse } },
          },
          '422': {
            description: 'Saldo insuficiente, monto no positivo u origen igual a destino',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
      get: {
        tags: ['Transacciones'],
        summary: 'Lista las transacciones de un usuario, ordenadas por fecha',
        description: 'Incluye las transacciones en las que el usuario es origen o destino.',
        parameters: [
          {
            name: 'userId',
            in: 'query',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
          {
            name: 'orden',
            in: 'query',
            required: false,
            schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          },
        ],
        responses: {
          '200': {
            description: 'Listado de transacciones',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    userId: { type: 'string', format: 'uuid' },
                    total: { type: 'integer' },
                    transacciones: { type: 'array', items: transaccion },
                  },
                },
              },
            },
          },
          '404': {
            description: 'Usuario inexistente',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions/{id}': {
      get: {
        tags: ['Transacciones'],
        summary: 'Detalle de una transacción con su libro de movimientos',
        description:
          'Devuelve el rastro de auditoría: cada asiento que tocó un saldo y cómo quedó la cuenta después.',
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
            description: 'Transacción con movimientos',
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    transaccion,
                    {
                      type: 'object',
                      properties: { movimientos: { type: 'array', items: movimiento } },
                    },
                  ],
                },
              },
            },
          },
          '404': {
            description: 'Transacción inexistente',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions/{id}/approve': {
      patch: {
        tags: ['Transacciones'],
        summary: 'Aprueba una transacción pendiente y mueve los fondos',
        description:
          'Sólo puede usarse si el estado es `pendiente`. El importe ya estaba reservado, así que la aprobación nunca falla por saldo.',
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
            description: 'Transacción confirmada',
            content: { 'application/json': { schema: transaccion } },
          },
          '404': {
            description: 'Transacción inexistente',
            content: { 'application/json': { schema: errorResponse } },
          },
          '409': {
            description: 'La transacción ya no está pendiente',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
    '/transactions/{id}/reject': {
      patch: {
        tags: ['Transacciones'],
        summary: 'Rechaza una transacción pendiente y libera la reserva',
        description: 'No modifica saldos: sólo devuelve el importe reservado al saldo disponible.',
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
            description: 'Transacción rechazada',
            content: { 'application/json': { schema: transaccion } },
          },
          '404': {
            description: 'Transacción inexistente',
            content: { 'application/json': { schema: errorResponse } },
          },
          '409': {
            description: 'La transacción ya no está pendiente',
            content: { 'application/json': { schema: errorResponse } },
          },
        },
      },
    },
  },
} as const;
