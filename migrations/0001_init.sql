-- Skema Database Cloudflare D1 untuk Simulasi CAT CPNS
-- Copyright (c) Ismail Husun

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profiles (
  name_key TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS formasi (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  jenjang TEXT NOT NULL DEFAULT 'Ahli Pertama / Terampil',
  deskripsi TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  durasi_menit INTEGER NOT NULL DEFAULT 90,
  total_soal INTEGER NOT NULL DEFAULT 100,
  max_skor INTEGER NOT NULL DEFAULT 500,
  kuota_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  kategori TEXT NOT NULL,
  formasi_id TEXT,
  subkategori TEXT NOT NULL,
  soal TEXT NOT NULL,
  gambar TEXT,
  opsi_json TEXT NOT NULL,
  pembahasan TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL,
  type TEXT NOT NULL,
  formasi_id TEXT,
  formasi_nama TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  scores_json TEXT NOT NULL,
  total INTEGER NOT NULL,
  max_skor INTEGER NOT NULL,
  skala100 REAL NOT NULL,
  passed INTEGER NOT NULL,
  answered_count INTEGER NOT NULL,
  total_soal INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  per_sub_json TEXT NOT NULL,
  items_json TEXT NOT NULL,
  FOREIGN KEY (profile_key) REFERENCES profiles(name_key) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_lookup
  ON questions (kategori, formasi_id, subkategori);

CREATE INDEX IF NOT EXISTS idx_attempts_profile_date
  ON attempts (profile_key, finished_at DESC);

CREATE INDEX IF NOT EXISTS idx_attempts_date
  ON attempts (finished_at DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_last_seen
  ON profiles (last_seen_at DESC);
