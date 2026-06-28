"""Seed the database with 20+ realistic timestamped records for the demo.

Run once:  python seed.py
Produces a populated iot.db so the dashboard, chart, and insight panel are full
before any hardware is connected (assignment deliverable 4.3 — 20+ sample records).
"""

import random
from datetime import datetime, timedelta

import db

DEVICE_ID = db.DEFAULT_DEVICE_ID
GAS_THRESHOLD = 1800  # keep in sync with default device_settings


def status_for(gas, motion):
    warn = int(GAS_THRESHOLD * 0.7)
    if gas >= GAS_THRESHOLD:
        return "DANGER"
    if gas >= warn or motion:
        return "WARNING"
    return "SAFE"


def main():
    db.init_db()
    conn = db.get_conn()
    try:
        # Start clean so re-running doesn't pile up duplicates.
        conn.execute("DELETE FROM sensor_data WHERE device_id = ?", (DEVICE_ID,))
        conn.commit()
    finally:
        conn.close()

    # 30 readings, one per ~2 minutes, with a gas spike in the middle so the
    # data shows SAFE -> WARNING -> DANGER -> recovery (good for insight + chart).
    now = datetime.now()
    n = 30
    rows = []
    for i in range(n):
        ts = now - timedelta(minutes=2 * (n - i))
        # Build a believable gas curve: calm, rising spike, then settling.
        if 12 <= i <= 18:
            base = 1500 + (i - 12) * 120          # climb into DANGER
        else:
            base = 600 + random.randint(-120, 180)  # normal indoor noise
        gas = max(120, base + random.randint(-60, 60))
        motion = 1 if random.random() < 0.25 else 0
        temp = round(28 + random.uniform(-1.5, 6.0) + (3 if gas > 1700 else 0), 1)
        hum = round(55 + random.uniform(-8, 8), 1)
        dist = round(random.uniform(20, 200), 1)
        light = random.randint(200, 3500)
        rows.append((
            DEVICE_ID, gas, motion, temp, hum, dist, light,
            status_for(gas, motion), ts.strftime("%Y-%m-%d %H:%M:%S"),
        ))

    conn = db.get_conn()
    try:
        conn.executemany(
            """INSERT INTO sensor_data
                 (device_id, gas_value, motion_status, temperature, humidity,
                  distance_cm, light_level, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            rows,
        )
        conn.commit()
    finally:
        conn.close()

    print(f"Seeded {len(rows)} readings for {DEVICE_ID}.")
    print("Run:  python app.py   then open http://localhost:5000")


if __name__ == "__main__":
    main()
