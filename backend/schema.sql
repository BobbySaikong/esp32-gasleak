-- Smart Safety & Gas Leakage Alert System — database schema
-- SQLite. Submittable SQL script (assignment deliverable 4.3).
--
-- Three tables mirror the assignment's example design:
--   sensor_data      : every timestamped reading from the ESP32
--   device_settings  : current configuration / thresholds per device
--   commands         : control commands queued by the web app for the ESP32

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- sensor_data : one row per reading uploaded by the ESP32
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sensor_data (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id     TEXT    NOT NULL,                 -- ESP32 identifier
    gas_value     INTEGER NOT NULL,                 -- MQ-2 analog reading (0-4095)
    motion_status INTEGER NOT NULL DEFAULT 0,       -- PIR: 0 = none, 1 = motion
    temperature   REAL,                             -- DHT11 °C
    humidity      REAL,                             -- DHT11 %
    distance_cm   REAL,                             -- HC-SR04 (optional)
    light_level   INTEGER,                          -- LDR (optional, 0-4095)
    status        TEXT    NOT NULL DEFAULT 'SAFE',  -- SAFE | WARNING | DANGER
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sensor_data_device_time
    ON sensor_data (device_id, created_at);

-- ---------------------------------------------------------------------------
-- device_settings : one row per device (current config)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS device_settings (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id       TEXT    NOT NULL UNIQUE,
    wifi_status     TEXT    NOT NULL DEFAULT 'unknown',  -- connected | disconnected
    gas_threshold   INTEGER NOT NULL DEFAULT 1800,       -- DANGER above this
    temp_threshold  REAL    NOT NULL DEFAULT 45.0,        -- °C high-temp limit
    upload_interval INTEGER NOT NULL DEFAULT 10,          -- seconds between uploads
    actuator_status TEXT    NOT NULL DEFAULT 'OFF',        -- ON | OFF (fan/relay)
    alarm_enabled   INTEGER NOT NULL DEFAULT 1,            -- 1 = armed, 0 = disarmed
    updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------------
-- commands : control queue. The web app inserts; the ESP32 polls + consumes.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commands (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id  TEXT    NOT NULL,
    actuator   TEXT    NOT NULL,                 -- fan | buzzer | system
    command    TEXT    NOT NULL,                 -- ON | OFF | ARM | DISARM
    consumed   INTEGER NOT NULL DEFAULT 0,       -- 0 = pending, 1 = applied
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_commands_pending
    ON commands (device_id, consumed);

-- ---------------------------------------------------------------------------
-- users : dashboard login accounts (passwords stored hashed, never plain text)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'admin',
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
