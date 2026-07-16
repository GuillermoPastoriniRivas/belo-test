ALTER TYPE "transaction_status" RENAME VALUE 'PENDIENTE' TO 'PENDING';
ALTER TYPE "transaction_status" RENAME VALUE 'CONFIRMADA' TO 'CONFIRMED';
ALTER TYPE "transaction_status" RENAME VALUE 'RECHAZADA' TO 'REJECTED';

ALTER TYPE "ledger_entry_type" RENAME VALUE 'RESERVA' TO 'RESERVE';
ALTER TYPE "ledger_entry_type" RENAME VALUE 'LIBERACION' TO 'RELEASE';
ALTER TYPE "ledger_entry_type" RENAME VALUE 'DEBITO' TO 'DEBIT';
ALTER TYPE "ledger_entry_type" RENAME VALUE 'CREDITO' TO 'CREDIT';

ALTER TABLE "users" RENAME CONSTRAINT "users_balance_no_negativo" TO "users_balance_non_negative";
ALTER TABLE "users" RENAME CONSTRAINT "users_reserved_no_negativo" TO "users_reserved_non_negative";
ALTER TABLE "users" RENAME CONSTRAINT "users_reserved_no_excede_balance" TO "users_reserved_within_balance";
ALTER TABLE "transactions" RENAME CONSTRAINT "transactions_amount_positivo" TO "transactions_amount_positive";
ALTER TABLE "transactions" RENAME CONSTRAINT "transactions_origen_distinto_destino" TO "transactions_origin_not_destination";
ALTER TABLE "transactions" RENAME CONSTRAINT "transactions_resolved_at_coherente" TO "transactions_resolved_at_consistent";
ALTER TABLE "ledger_entries" RENAME CONSTRAINT "ledger_entries_amount_positivo" TO "ledger_entries_amount_positive";
