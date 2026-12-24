-- Migrasi 0013: SQLite FTS5 Full-Text Search untuk Cek Formasi SSCASN
-- Memangkas Rows Read pada pencarian kata kunci bebas (q), filter pendidikan, dan filter jenjang
-- dari full-scan 28.683 baris menjadi hanya baris yang cocok lewat inverted index FTS5.

CREATE VIRTUAL TABLE IF NOT EXISTS sscasn_formasi_fts USING fts5(
  search_text,
  pendidikan_tokens,
  jenjang_tokens,
  content='sscasn_formasi',
  content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS trg_sscasn_fts_ai AFTER INSERT ON sscasn_formasi BEGIN
  INSERT INTO sscasn_formasi_fts(rowid, search_text, pendidikan_tokens, jenjang_tokens)
  VALUES (new.rowid, new.search_text, new.pendidikan_tokens, new.jenjang_tokens);
END;

CREATE TRIGGER IF NOT EXISTS trg_sscasn_fts_ad AFTER DELETE ON sscasn_formasi BEGIN
  INSERT INTO sscasn_formasi_fts(sscasn_formasi_fts, rowid, search_text, pendidikan_tokens, jenjang_tokens)
  VALUES ('delete', old.rowid, old.search_text, old.pendidikan_tokens, old.jenjang_tokens);
END;

CREATE TRIGGER IF NOT EXISTS trg_sscasn_fts_au AFTER UPDATE ON sscasn_formasi BEGIN
  INSERT INTO sscasn_formasi_fts(sscasn_formasi_fts, rowid, search_text, pendidikan_tokens, jenjang_tokens)
  VALUES ('delete', old.rowid, old.search_text, old.pendidikan_tokens, old.jenjang_tokens);
  INSERT INTO sscasn_formasi_fts(rowid, search_text, pendidikan_tokens, jenjang_tokens)
  VALUES (new.rowid, new.search_text, new.pendidikan_tokens, new.jenjang_tokens);
END;

-- Bangun indeks FTS5 untuk seluruh data formasi SSCASN yang sudah ada
INSERT INTO sscasn_formasi_fts(sscasn_formasi_fts) VALUES('rebuild');
