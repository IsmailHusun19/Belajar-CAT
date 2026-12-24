-- Migrasi 0011: Integrasi Cek Formasi SSCASN & Pelamar Instansi (Premium)
-- Copyright (c) Ismail Husun

CREATE TABLE IF NOT EXISTS sscasn_formasi (
  uid TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  nama_event TEXT NOT NULL DEFAULT '',
  instansi TEXT NOT NULL,
  jenis_pengadaan TEXT NOT NULL DEFAULT '',
  jenis_formasi TEXT NOT NULL DEFAULT '',
  jabatan_kode TEXT NOT NULL DEFAULT '',
  nama_jabatan TEXT NOT NULL,
  rumpun TEXT NOT NULL DEFAULT 'Lainnya',
  group_pendidikan TEXT NOT NULL DEFAULT '',
  nama_pendidikan TEXT NOT NULL DEFAULT '',
  jenjang_tokens TEXT NOT NULL DEFAULT '',
  pendidikan_tokens TEXT NOT NULL DEFAULT '',
  lokasi_formasi TEXT NOT NULL DEFAULT '',
  provinsi TEXT NOT NULL,
  kabkota TEXT NOT NULL DEFAULT '',
  jumlah INTEGER NOT NULL DEFAULT 0,
  usia_min INTEGER,
  usia_max INTEGER,
  gaji_min INTEGER,
  gaji_max INTEGER,
  is_butuh_str INTEGER NOT NULL DEFAULT 0,
  is_disabilitas INTEGER NOT NULL DEFAULT 0,
  jurusan_count INTEGER NOT NULL DEFAULT 1000,
  pesaing_count INTEGER,
  jobdesc TEXT NOT NULL DEFAULT '',
  persyaratan_ids_json TEXT NOT NULL DEFAULT '[]',
  search_text TEXT NOT NULL DEFAULT '',
  import_batch_id TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sscasn_persyaratan (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  mandatory INTEGER NOT NULL DEFAULT 0,
  jenis_formasi_nama TEXT,
  wajib_label TEXT
);

CREATE TABLE IF NOT EXISTS sscasn_pelamar (
  id TEXT PRIMARY KEY,
  instansi TEXT NOT NULL,
  pelamar INTEGER NOT NULL,
  submit INTEGER,
  tanggal TEXT NOT NULL,
  jam TEXT NOT NULL DEFAULT '',
  sumber TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE(instansi, tanggal, jam)
);

CREATE INDEX IF NOT EXISTS idx_sscasn_instansi ON sscasn_formasi (instansi);
CREATE INDEX IF NOT EXISTS idx_sscasn_provinsi ON sscasn_formasi (provinsi);
CREATE INDEX IF NOT EXISTS idx_sscasn_jabatan ON sscasn_formasi (nama_jabatan);
CREATE INDEX IF NOT EXISTS idx_sscasn_jenis ON sscasn_formasi (jenis_formasi);
CREATE INDEX IF NOT EXISTS idx_sscasn_event ON sscasn_formasi (event_id);
CREATE INDEX IF NOT EXISTS idx_sscasn_jumlah ON sscasn_formasi (jumlah DESC);
CREATE INDEX IF NOT EXISTS idx_sscasn_gaji ON sscasn_formasi (gaji_max DESC);
CREATE INDEX IF NOT EXISTS idx_sscasn_batch ON sscasn_formasi (import_batch_id);
CREATE INDEX IF NOT EXISTS idx_sscasn_pelamar_instansi ON sscasn_pelamar (instansi, tanggal, jam);
