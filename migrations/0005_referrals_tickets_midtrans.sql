-- Migrasi 0005: Sistem Referral (40/60), Audit Ledger Tiket Ketat, & Biaya Tiket per Ujian
-- Copyright (c) Ismail Husun

ALTER TABLE profiles ADD COLUMN referral_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN referral_code TEXT;
ALTER TABLE profiles ADD COLUMN referred_by TEXT;
ALTER TABLE profiles ADD COLUMN is_vip_buyer INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_referral_code
  ON profiles (referral_code)
  WHERE referral_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_referred_by
  ON profiles (referred_by)
  WHERE referred_by IS NOT NULL;

ALTER TABLE exam_sessions_server ADD COLUMN ticket_cost INTEGER NOT NULL DEFAULT 3;

CREATE TABLE IF NOT EXISTS referral_commissions (
  id TEXT PRIMARY KEY,
  referrer_key TEXT NOT NULL,
  referred_key TEXT NOT NULL,
  referred_name TEXT NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  package_name TEXT NOT NULL,
  order_amount INTEGER NOT NULL,
  commission_pct INTEGER NOT NULL DEFAULT 40,
  commission_amount INTEGER NOT NULL,
  platform_amount INTEGER NOT NULL,
  payout_status TEXT NOT NULL DEFAULT 'unpaid',
  paid_at TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ref_comm_referrer
  ON referral_commissions (referrer_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ref_comm_status
  ON referral_commissions (payout_status, created_at DESC);

CREATE TABLE IF NOT EXISTS ticket_ledger (
  id TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL,
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ticket_ledger_profile
  ON ticket_ledger (profile_key, created_at DESC);
