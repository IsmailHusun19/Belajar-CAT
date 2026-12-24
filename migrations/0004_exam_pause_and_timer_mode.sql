-- Migrasi 0004: Mode Waktu (Dengan/Tanpa Waktu) & Fitur Selesaikan Nanti (Pause/Resume Cloud D1)
-- Copyright (c) Ismail Husun

ALTER TABLE exam_sessions_server ADD COLUMN is_timed INTEGER NOT NULL DEFAULT 1;
ALTER TABLE exam_sessions_server ADD COLUMN duration_sec INTEGER NOT NULL DEFAULT 6000;
ALTER TABLE exam_sessions_server ADD COLUMN remaining_sec INTEGER NOT NULL DEFAULT 6000;
ALTER TABLE exam_sessions_server ADD COLUMN elapsed_sec INTEGER NOT NULL DEFAULT 0;
ALTER TABLE exam_sessions_server ADD COLUMN answers_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE exam_sessions_server ADD COLUMN flags_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE exam_sessions_server ADD COLUMN current_idx INTEGER NOT NULL DEFAULT 0;
ALTER TABLE exam_sessions_server ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE exam_sessions_server ADD COLUMN updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_exam_srv_status
  ON exam_sessions_server (profile_key, status, updated_at DESC);
