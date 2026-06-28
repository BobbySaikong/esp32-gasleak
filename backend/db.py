"""SQLite helpers for the Smart Safety / Gas Leak Alert backend.

A single database file (iot.db) holds three tables (see schema.sql). These helpers
keep app.py thin: open a connection, init the schema, and run the common queries.
"""

import os
import sqlite3

from werkzeug.security import generate_password_hash, check_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "iot.db")
SCHEMA_PATH = os.path.join(BASE_DIR, "schema.sql")

DEFAULT_DEVICE_ID = "ESP32-GAS-01"


def get_conn():
    """Open a connection with row access by column name and FKs on."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    """Create tables from schema.sql (idempotent) and ensure a settings row exists."""
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        schema = f.read()
    conn = get_conn()
    try:
        conn.executescript(schema)
        # Make sure the default device has a settings row so the app has something
        # to read/update on first run.
        ensure_settings(conn, DEFAULT_DEVICE_ID)
        # Seed a default login account if none exists.
        if conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
            conn.execute(
                "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
                ("admin", generate_password_hash("admin123"), "admin"),
            )
        conn.commit()
    finally:
        conn.close()


# ── users / auth ────────────────────────────────────────────────────────────

def verify_user(username, password):
    """Return the user dict if username/password match, else None."""
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ?", (username,)
        ).fetchone()
    finally:
        conn.close()
    if row and check_password_hash(row["password_hash"], password):
        return {"id": row["id"], "username": row["username"], "role": row["role"]}
    return None


def create_user(username, password, role="admin"):
    conn = get_conn()
    try:
        conn.execute(
            "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
            (username, generate_password_hash(password), role),
        )
        conn.commit()
    finally:
        conn.close()


# ── settings ────────────────────────────────────────────────────────────────

def ensure_settings(conn, device_id):
    """Insert a default settings row for a device if it doesn't exist yet."""
    row = conn.execute(
        "SELECT id FROM device_settings WHERE device_id = ?", (device_id,)
    ).fetchone()
    if row is None:
        conn.execute(
            "INSERT INTO device_settings (device_id) VALUES (?)", (device_id,)
        )


def get_settings(device_id):
    conn = get_conn()
    try:
        ensure_settings(conn, device_id)
        conn.commit()
        row = conn.execute(
            "SELECT * FROM device_settings WHERE device_id = ?", (device_id,)
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def update_settings(device_id, fields):
    """Update only the columns provided in `fields`. Returns the new settings dict."""
    allowed = {
        "wifi_status", "gas_threshold", "temp_threshold",
        "upload_interval", "actuator_status", "alarm_enabled",
    }
    sets = {k: v for k, v in fields.items() if k in allowed}
    conn = get_conn()
    try:
        ensure_settings(conn, device_id)
        if sets:
            assignments = ", ".join(f"{k} = ?" for k in sets)
            params = list(sets.values()) + [device_id]
            conn.execute(
                f"UPDATE device_settings SET {assignments}, "
                f"updated_at = datetime('now') WHERE device_id = ?",
                params,
            )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM device_settings WHERE device_id = ?", (device_id,)
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


# ── readings ────────────────────────────────────────────────────────────────

def insert_reading(reading):
    """Insert one sensor_data row. `reading` is a dict; missing keys use defaults."""
    conn = get_conn()
    try:
        cur = conn.execute(
            """INSERT INTO sensor_data
                 (device_id, gas_value, motion_status, temperature, humidity,
                  distance_cm, light_level, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                reading["device_id"],
                int(reading.get("gas_value", 0)),
                int(reading.get("motion_status", 0)),
                reading.get("temperature"),
                reading.get("humidity"),
                reading.get("distance_cm"),
                reading.get("light_level"),
                reading.get("status", "SAFE"),
            ),
        )
        conn.commit()
        return cur.lastrowid
    finally:
        conn.close()


def get_readings(device_id, limit=50):
    conn = get_conn()
    try:
        rows = conn.execute(
            """SELECT * FROM sensor_data WHERE device_id = ?
               ORDER BY id DESC LIMIT ?""",
            (device_id, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_latest(device_id):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM sensor_data WHERE device_id = ? ORDER BY id DESC LIMIT 1",
            (device_id,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


# ── commands ────────────────────────────────────────────────────────────────

def queue_command(device_id, actuator, command):
    conn = get_conn()
    try:
        cur = conn.execute(
            "INSERT INTO commands (device_id, actuator, command) VALUES (?, ?, ?)",
            (device_id, actuator, command),
        )
        conn.commit()
        return cur.lastrowid
    finally:
        conn.close()


def pop_command(device_id):
    """Return the oldest pending command for a device and mark it consumed."""
    conn = get_conn()
    try:
        row = conn.execute(
            """SELECT * FROM commands
               WHERE device_id = ? AND consumed = 0
               ORDER BY id ASC LIMIT 1""",
            (device_id,),
        ).fetchone()
        if row is None:
            return None
        conn.execute("UPDATE commands SET consumed = 1 WHERE id = ?", (row["id"],))
        conn.commit()
        return dict(row)
    finally:
        conn.close()


def classify(gas_value, motion_status, gas_threshold, alarm_enabled):
    """Rule-based safety status used by the server when a reading arrives.

    DANGER  : gas at/above the danger threshold.
    WARNING : gas in the upper warning band, or motion while the alarm is armed.
    SAFE    : otherwise.
    """
    warn_band = int(gas_threshold * 0.7)
    if gas_value >= gas_threshold:
        return "DANGER"
    if gas_value >= warn_band or (motion_status and alarm_enabled):
        return "WARNING"
    return "SAFE"
