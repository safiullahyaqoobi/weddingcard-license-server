CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY,
  customer TEXT NOT NULL DEFAULT '',
  hwid TEXT NOT NULL DEFAULT '',
  license_key TEXT NOT NULL,
  issued_utc TIMESTAMPTZ NOT NULL DEFAULT now(),
  expiry_utc TIMESTAMPTZ,
  perpetual BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS devices (
  hwid TEXT PRIMARY KEY,
  license_id TEXT NOT NULL DEFAULT '',
  computer TEXT NOT NULL DEFAULT '',
  app_user TEXT NOT NULL DEFAULT '',
  app TEXT NOT NULL DEFAULT '',
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE INDEX IF NOT EXISTS idx_devices_license_id ON devices(license_id);
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen DESC);
