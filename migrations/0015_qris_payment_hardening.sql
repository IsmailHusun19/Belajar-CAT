-- Migrasi 0015: Hardening pembayaran QRIS Mandiri Dinamis
-- 1. Partial unique index menjamin mustahil 2 order pending QRIS memiliki nominal total_pay yang sama (anti race condition).
-- 2. Indeks lookup cepat untuk cooldown 30 menit kode unik & pemulihan order terlambat bayar.
-- Copyright (c) Ismail Husun

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_qris_pending_total
  ON orders (total_pay)
  WHERE status = 'pending' AND method = 'qris_dynamic';

CREATE INDEX IF NOT EXISTS idx_orders_qris_recent_total
  ON orders (method, created_at DESC, total_pay);
