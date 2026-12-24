-- Statistik pengunjung harian (agregasi 1 baris per hari WIB agar hemat kuota read/write D1)
CREATE TABLE IF NOT EXISTS visitor_daily_stats (
  date TEXT PRIMARY KEY,
  visits INTEGER NOT NULL DEFAULT 0,
  unique_visitors INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_visitor_daily_stats_date ON visitor_daily_stats(date);
