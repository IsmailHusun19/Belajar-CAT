-- Tabel permintaan penarikan (withdraw) komisi referral khusus DANA
CREATE TABLE IF NOT EXISTS referral_withdrawals (
  id TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL,
  profile_name TEXT NOT NULL,
  profile_email TEXT,
  method TEXT NOT NULL DEFAULT 'DANA',
  dana_number TEXT NOT NULL,
  dana_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'proses', -- proses | sukses | ditolak
  admin_note TEXT NOT NULL DEFAULT '',
  email_sent INTEGER NOT NULL DEFAULT 0,
  email_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  processed_at TEXT,
  FOREIGN KEY (profile_key) REFERENCES profiles(name_key) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_withdrawals_profile
  ON referral_withdrawals (profile_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_withdrawals_status
  ON referral_withdrawals (status, created_at DESC);

-- Simpan email tujuan default notifikasi withdraw di site_settings
UPDATE site_settings
SET value_json = json_set(
  value_json,
  '$.notifyEmail', COALESCE(json_extract(value_json, '$.notifyEmail'), ''),
  '$.emailProvider', COALESCE(json_extract(value_json, '$.emailProvider'), 'resend')
)
WHERE key = 'referral';
