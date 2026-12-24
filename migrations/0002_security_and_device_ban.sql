-- Migrasi 0002: Blokir perangkat/IP (anti buat akun baru) & proteksi brute-force admin
-- Copyright (c) Ismail Husun

ALTER TABLE profiles ADD COLUMN last_ip_hash TEXT;
ALTER TABLE profiles ADD COLUMN last_device_id TEXT;
ALTER TABLE profiles ADD COLUMN last_device_fp TEXT;

CREATE TABLE IF NOT EXISTS blocked_devices (
  id TEXT PRIMARY KEY,
  profile_key TEXT,
  profile_name TEXT,
  device_id TEXT,
  device_fp TEXT,
  ip_hash TEXT,
  reason TEXT NOT NULL DEFAULT 'Diblokir oleh admin',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_login_guard (
  ip_hash TEXT PRIMARY KEY,
  fail_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blocked_device_id ON blocked_devices (device_id);
CREATE INDEX IF NOT EXISTS idx_blocked_device_fp ON blocked_devices (device_fp);
CREATE INDEX IF NOT EXISTS idx_blocked_ip_hash ON blocked_devices (ip_hash);
CREATE INDEX IF NOT EXISTS idx_blocked_profile ON blocked_devices (profile_key);
