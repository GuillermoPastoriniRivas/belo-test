-- CreateEnum
CREATE TYPE "transaction_status" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "ledger_entry_type" AS ENUM ('RESERVA', 'LIBERACION', 'DEBITO', 'CREDITO');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "balance" BIGINT NOT NULL DEFAULT 0,
    "reserved" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL,
    "originId" UUID NOT NULL,
    "destinationId" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "transaction_status" NOT NULL DEFAULT 'PENDIENTE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL,
    "transactionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "ledger_entry_type" NOT NULL,
    "amount" BIGINT NOT NULL,
    "balanceAfter" BIGINT NOT NULL,
    "reservedAfter" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "transactions_originId_createdAt_idx" ON "transactions"("originId", "createdAt");

-- CreateIndex
CREATE INDEX "transactions_destinationId_createdAt_idx" ON "transactions"("destinationId", "createdAt");

-- CreateIndex
CREATE INDEX "transactions_status_idx" ON "transactions"("status");

-- CreateIndex
CREATE INDEX "ledger_entries_userId_createdAt_idx" ON "ledger_entries"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ledger_entries_transactionId_idx" ON "ledger_entries"("transactionId");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_originId_fkey" FOREIGN KEY ("originId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "users" ADD CONSTRAINT "users_balance_no_negativo" CHECK ("balance" >= 0);

ALTER TABLE "users" ADD CONSTRAINT "users_reserved_no_negativo" CHECK ("reserved" >= 0);

ALTER TABLE "users" ADD CONSTRAINT "users_reserved_no_excede_balance" CHECK ("reserved" <= "balance");

ALTER TABLE "transactions" ADD CONSTRAINT "transactions_amount_positivo" CHECK ("amount" > 0);

ALTER TABLE "transactions" ADD CONSTRAINT "transactions_origen_distinto_destino" CHECK ("originId" <> "destinationId");

ALTER TABLE "transactions" ADD CONSTRAINT "transactions_resolved_at_coherente"
  CHECK (("status" = 'PENDIENTE' AND "resolvedAt" IS NULL) OR ("status" <> 'PENDIENTE' AND "resolvedAt" IS NOT NULL));

ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_amount_positivo" CHECK ("amount" > 0);
