export type CodigoDeError =
  | 'VALIDACION'
  | 'USUARIO_NO_ENCONTRADO'
  | 'TRANSACCION_NO_ENCONTRADA'
  | 'SALDO_INSUFICIENTE'
  | 'MONTO_INVALIDO'
  | 'RESERVA_INSUFICIENTE'
  | 'TRANSACCION_NO_PENDIENTE'
  | 'ORIGEN_IGUAL_A_DESTINO'
  | 'EMAIL_YA_REGISTRADO'
  | 'INVARIANTE_VIOLADA';

export class ErrorDeDominio extends Error {
  constructor(
    readonly codigo: CodigoDeError,
    readonly status: number,
    mensaje: string,
    readonly detalle: Record<string, string> = {},
  ) {
    super(mensaje);
    this.name = new.target.name;
  }
}

export class UsuarioNoEncontrado extends ErrorDeDominio {
  constructor(userId: string) {
    super('USUARIO_NO_ENCONTRADO', 404, `No existe el usuario ${userId}.`, { userId });
  }
}

export class TransaccionNoEncontrada extends ErrorDeDominio {
  constructor(transactionId: string) {
    super('TRANSACCION_NO_ENCONTRADA', 404, `No existe la transacción ${transactionId}.`, {
      transactionId,
    });
  }
}

export class SaldoInsuficiente extends ErrorDeDominio {
  constructor(disponible: bigint, solicitado: bigint) {
    super(
      'SALDO_INSUFICIENTE',
      422,
      'El origen no tiene saldo disponible suficiente.',
      {
        disponibleCentavos: disponible.toString(),
        solicitadoCentavos: solicitado.toString(),
      },
    );
  }
}

export class MontoInvalido extends ErrorDeDominio {
  constructor(monto: bigint) {
    super('MONTO_INVALIDO', 422, 'El monto debe ser estrictamente positivo.', {
      montoCentavos: monto.toString(),
    });
  }
}

export class ReservaInsuficiente extends ErrorDeDominio {
  constructor(reservado: bigint, solicitado: bigint) {
    super(
      'RESERVA_INSUFICIENTE',
      409,
      'La cuenta no tiene reservado ese importe.',
      {
        reservadoCentavos: reservado.toString(),
        solicitadoCentavos: solicitado.toString(),
      },
    );
  }
}

export class TransaccionNoPendiente extends ErrorDeDominio {
  constructor(transactionId: string, estadoActual: string) {
    super(
      'TRANSACCION_NO_PENDIENTE',
      409,
      `La transacción ${transactionId} está ${estadoActual} y ya no puede resolverse.`,
      { transactionId, estadoActual },
    );
  }
}

export class OrigenIgualADestino extends ErrorDeDominio {
  constructor(userId: string) {
    super('ORIGEN_IGUAL_A_DESTINO', 422, 'El origen y el destino deben ser distintos.', {
      userId,
    });
  }
}

export class EmailYaRegistrado extends ErrorDeDominio {
  constructor(email: string) {
    super('EMAIL_YA_REGISTRADO', 409, `Ya existe un usuario con el email ${email}.`, { email });
  }
}

export class InvarianteViolada extends ErrorDeDominio {
  constructor() {
    super(
      'INVARIANTE_VIOLADA',
      409,
      'La operación dejaría una cuenta en un estado inválido.',
    );
  }
}
