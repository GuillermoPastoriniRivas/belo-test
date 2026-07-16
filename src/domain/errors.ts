export type ErrorCode =
  | 'VALIDATION'
  | 'USER_NOT_FOUND'
  | 'TRANSACTION_NOT_FOUND'
  | 'INSUFFICIENT_BALANCE'
  | 'INVALID_AMOUNT'
  | 'INSUFFICIENT_RESERVE'
  | 'TRANSACTION_NOT_PENDING'
  | 'ORIGIN_EQUALS_DESTINATION'
  | 'EMAIL_ALREADY_REGISTERED'
  | 'INVARIANT_VIOLATED';

export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly details: Record<string, string> = {},
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class UserNotFound extends DomainError {
  constructor(userId: string) {
    super('USER_NOT_FOUND', 404, `User ${userId} does not exist.`, { userId });
  }
}

export class TransactionNotFound extends DomainError {
  constructor(transactionId: string) {
    super('TRANSACTION_NOT_FOUND', 404, `Transaction ${transactionId} does not exist.`, {
      transactionId,
    });
  }
}

export class InsufficientBalance extends DomainError {
  constructor(available: bigint, requested: bigint) {
    super(
      'INSUFFICIENT_BALANCE',
      422,
      'The origin does not have enough available balance.',
      {
        availableCents: available.toString(),
        requestedCents: requested.toString(),
      },
    );
  }
}

export class InvalidAmount extends DomainError {
  constructor(amount: bigint) {
    super('INVALID_AMOUNT', 422, 'The amount must be strictly positive.', {
      amountCents: amount.toString(),
    });
  }
}

export class InsufficientReserve extends DomainError {
  constructor(reserved: bigint, requested: bigint) {
    super(
      'INSUFFICIENT_RESERVE',
      409,
      'The account does not have that amount reserved.',
      {
        reservedCents: reserved.toString(),
        requestedCents: requested.toString(),
      },
    );
  }
}

export class TransactionNotPending extends DomainError {
  constructor(transactionId: string, currentStatus: string) {
    super(
      'TRANSACTION_NOT_PENDING',
      409,
      `Transaction ${transactionId} is ${currentStatus} and can no longer be resolved.`,
      { transactionId, currentStatus },
    );
  }
}

export class OriginEqualsDestination extends DomainError {
  constructor(userId: string) {
    super('ORIGIN_EQUALS_DESTINATION', 422, 'The origin and destination must be different.', {
      userId,
    });
  }
}

export class EmailAlreadyRegistered extends DomainError {
  constructor(email: string) {
    super('EMAIL_ALREADY_REGISTERED', 409, `A user with email ${email} already exists.`, { email });
  }
}

export class InvariantViolated extends DomainError {
  constructor() {
    super(
      'INVARIANT_VIOLATED',
      409,
      'The operation would leave an account in an invalid state.',
    );
  }
}
