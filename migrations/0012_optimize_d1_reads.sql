-- Migrasi 0012: Optimasi Index Komposit D1 untuk memangkas Rows Read secara drastis
-- Menggantikan idx_sscasn_instansi tunggal dengan index komposit (instansi, nama_jabatan, uid)
-- agar urutan default & filter instansi cukup membaca ~20 baris (bukan full-scan 28.683 baris),
-- sekaligus tidak menambah beban write saat import karena jumlah index tetap sama.

DROP INDEX IF EXISTS idx_sscasn_instansi;

CREATE INDEX IF NOT EXISTS idx_sscasn_default_sort
  ON sscasn_formasi (instansi ASC, nama_jabatan ASC, uid ASC);
