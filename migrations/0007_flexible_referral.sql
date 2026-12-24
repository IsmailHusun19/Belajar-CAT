-- Dukungan persentase bagi hasil referral yang fleksibel (global default di site_settings + custom per mitra di profiles)

ALTER TABLE profiles ADD COLUMN referral_pct REAL;

INSERT OR IGNORE INTO site_settings (key, value_json, updated_at)
VALUES ('referral', '{"partnerPct":40}', datetime('now'));
