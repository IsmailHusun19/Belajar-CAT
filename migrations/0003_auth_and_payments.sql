-- Migrasi 0003: Auth Email+Password, Sistem Tiket/VIP, Paywall 10 Soal Gratis & Transaksi Pembayaran
-- Copyright (c) Ismail Husun

ALTER TABLE profiles ADD COLUMN email TEXT;
ALTER TABLE profiles ADD COLUMN password_hash TEXT;
ALTER TABLE profiles ADD COLUMN password_salt TEXT;
ALTER TABLE profiles ADD COLUMN tickets INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN unlimited_until TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email
  ON profiles (email)
  WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS exam_sessions_server (
  id TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL,
  type TEXT NOT NULL,
  formasi_id TEXT,
  formasi_nama TEXT,
  full_items_json TEXT NOT NULL,
  free_count INTEGER NOT NULL DEFAULT 10,
  unlocked INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL,
  profile_name TEXT NOT NULL,
  package_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  tickets_grant INTEGER NOT NULL DEFAULT 0,
  unlimited_days INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL,
  unique_code INTEGER NOT NULL DEFAULT 0,
  total_pay INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'manual_qris',
  status TEXT NOT NULL DEFAULT 'pending',
  session_id TEXT,
  payment_url TEXT,
  qris_payload TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_profile ON orders (profile_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exam_srv_profile ON exam_sessions_server (profile_key, created_at DESC);
