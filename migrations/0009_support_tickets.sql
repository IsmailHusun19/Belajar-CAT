-- Tabel log pesan dukungan / kontak kami (sekaligus untuk rate-limit anti-spam)
CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  profile_key TEXT,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  has_attachment INTEGER NOT NULL DEFAULT 0,
  attachment_name TEXT,
  email_sent INTEGER NOT NULL DEFAULT 0,
  email_error TEXT NOT NULL DEFAULT '',
  ip_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_support_created
  ON support_tickets (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_ip_time
  ON support_tickets (ip_hash, created_at DESC);
