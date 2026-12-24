-- Tambah kolom rumpun & rumpun_id pada tabel formasi untuk mendukung 100+ formasi SKB
-- dengan kombinasi bank soal kompetensi khusus jabatan + bank soal kompetensi umum rumpun.

ALTER TABLE formasi ADD COLUMN rumpun TEXT NOT NULL DEFAULT 'Teknologi Informasi & Digital';
ALTER TABLE formasi ADD COLUMN rumpun_id TEXT NOT NULL DEFAULT 'rumpun-it';

UPDATE formasi
SET rumpun = 'Teknologi Informasi & Digital',
    rumpun_id = 'rumpun-it'
WHERE id = 'pranata-komputer';

CREATE INDEX IF NOT EXISTS idx_formasi_rumpun ON formasi (rumpun_id, nama);
