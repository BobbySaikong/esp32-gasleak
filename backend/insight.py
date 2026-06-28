"""Insight & analysis over stored sensor_data (assignment rubric: Insight & Analysis).

Provides more than the required three forms of analysis:
  1. Averages (gas, temperature, humidity)
  2. Highest / lowest gas + the time the peak occurred
  3. Warning & Danger event counts
  4. Trend series (gas over time) for the dashboard chart
  5. Overall rule-based safety classification + a recommendation
"""

from db import get_conn


def _recommendation(classification, warning_count, danger_count):
    if classification == "DANGER":
        return "Gas at dangerous level — ventilate immediately, cut gas supply, do not ignite."
    if classification == "WARNING":
        return "Elevated readings detected — open windows and check for a possible leak."
    if danger_count or warning_count:
        return "Currently safe, but alerts occurred earlier — inspect the area and ventilation."
    return "Environment is safe. No action needed."


def compute_insight(device_id, window=200):
    """Return an analysis dict for the most recent `window` readings of a device."""
    conn = get_conn()
    try:
        rows = conn.execute(
            """SELECT gas_value, temperature, humidity, status, created_at
               FROM sensor_data WHERE device_id = ?
               ORDER BY id DESC LIMIT ?""",
            (device_id, window),
        ).fetchall()
    finally:
        conn.close()

    if not rows:
        return {
            "device_id": device_id,
            "sample_count": 0,
            "message": "No data yet.",
        }

    rows = [dict(r) for r in rows]
    gas = [r["gas_value"] for r in rows]
    temps = [r["temperature"] for r in rows if r["temperature"] is not None]
    hums = [r["humidity"] for r in rows if r["humidity"] is not None]

    peak = max(rows, key=lambda r: r["gas_value"])
    warning_count = sum(1 for r in rows if r["status"] == "WARNING")
    danger_count = sum(1 for r in rows if r["status"] == "DANGER")

    # Latest reading drives the "current" classification shown on the dashboard.
    current = rows[0]["status"]

    # Trend series in chronological order (oldest → newest) for charting.
    chrono = list(reversed(rows))
    trend = [
        {"t": r["created_at"], "gas": r["gas_value"]} for r in chrono
    ]

    return {
        "device_id": device_id,
        "sample_count": len(rows),
        "avg_gas": round(sum(gas) / len(gas), 1),
        "avg_temperature": round(sum(temps) / len(temps), 1) if temps else None,
        "avg_humidity": round(sum(hums) / len(hums), 1) if hums else None,
        "max_gas": peak["gas_value"],
        "max_gas_at": peak["created_at"],
        "min_gas": min(gas),
        "warning_count": warning_count,
        "danger_count": danger_count,
        "current_status": current,
        "recommendation": _recommendation(current, warning_count, danger_count),
        "trend": trend,
    }
