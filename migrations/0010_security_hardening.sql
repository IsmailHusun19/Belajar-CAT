-- Migrasi 0010: Security Hardening (SEC-05, SEC-08, SEC-10, OPS-02, OPS-03)
-- Copyright (c) Ismail Husun

-- 1. Revokasi sesi cookie (SEC-08): token_version per akun peserta
ALTER TABLE profiles ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;

-- 2. Revokasi sesi cookie Admin (SEC-08)
INSERT OR IGNORE INTO site_settings (key, value_json, updated_at)
VALUES ('admin_security', '{"tokenVersion":1}', datetime('now'));

-- 3. Anti race-condition double-withdraw (SEC-05): maks 1 pengajuan 'proses' aktif per mitra
CREATE UNIQUE INDEX IF NOT EXISTS idx_wd_one_pending
  ON referral_withdrawals (profile_key)
  WHERE status = 'proses';

-- 4. Rate-limiter berbasis IP hash di D1 (SEC-10)
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window
  ON rate_limits (window_start);

-- 5. Reset password mandiri via token email 15 menit (OPS-02)
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (profile_key) REFERENCES profiles(name_key) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_password_resets_profile
  ON password_resets (profile_key, created_at DESC);

-- 6. Indeks bantu pembersihan otomatis sesi lama (OPS-03)
CREATE INDEX IF NOT EXISTS idx_exam_srv_prune
  ON exam_sessions_server (status, updated_at);
