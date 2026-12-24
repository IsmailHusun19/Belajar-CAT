-- Migrasi 0014: Hardening atomisitas pembayaran & anti duplikasi kredit tiket per order
-- Copyright (c) Ismail Husun

CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_ledger_order_credit
  ON ticket_ledger (ref_id)
  WHERE ref_id IS NOT NULL AND delta > 0 AND ref_id LIKE 'ORD-%';
