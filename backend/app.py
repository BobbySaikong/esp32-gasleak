"""Flask backend + dashboard server for the Smart Safety / Gas Leak Alert system.

Run:
    pip install -r requirements.txt
    python seed.py        # optional: load 20+ demo records
    python app.py         # serves API + dashboard at http://localhost:5000

Data flow:  ESP32 --POST /api/data--> SQLite  <--GET-- web dashboard
            web dashboard --POST /api/command--> queue --GET--> ESP32
"""

import os
from functools import wraps

from flask import (Flask, jsonify, request, render_template, session,
                   redirect, url_for, flash)

import db
from insight import compute_insight

WEB_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")

app = Flask(
    __name__,
    template_folder=os.path.join(WEB_DIR, "templates"),
    static_folder=os.path.join(WEB_DIR, "static"),
)

app.secret_key = os.environ.get("SECRET_KEY", "gas-safety-secret-change-me")

DEFAULT_DEVICE_ID = db.DEFAULT_DEVICE_ID


# ── auth ─────────────────────────────────────────────────────────────────────

def login_required(view):
    """Redirect to the login page if the user has no active session."""
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not session.get("user"):
            return redirect(url_for("login"))
        return view(*args, **kwargs)
    return wrapped


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "")
        password = request.form.get("password", "")
        user = db.verify_user(username, password)
        if user:
            session["user"] = user["username"]
            session["role"] = user["role"]
            return redirect(url_for("index"))
        flash("Invalid username or password.")
    return render_template("login.html")


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


# ── dashboard ────────────────────────────────────────────────────────────────

@app.route("/")
@login_required
def index():
    return render_template(
        "index.html", default_device=DEFAULT_DEVICE_ID, user=session.get("user")
    )


# ── readings ─────────────────────────────────────────────────────────────────

@app.route("/api/data", methods=["POST"])
def post_data():
    """ESP32 uploads a reading. Server computes the safety status from settings."""
    data = request.get_json(silent=True) or {}
    device_id = data.get("device_id", DEFAULT_DEVICE_ID)

    settings = db.get_settings(device_id)
    status = db.classify(
        int(data.get("gas_value", 0)),
        int(data.get("motion_status", 0)),
        settings["gas_threshold"],
        settings["alarm_enabled"],
    )

    reading = {
        "device_id": device_id,
        "gas_value": data.get("gas_value", 0),
        "motion_status": data.get("motion_status", 0),
        "temperature": data.get("temperature"),
        "humidity": data.get("humidity"),
        "distance_cm": data.get("distance_cm"),
        "light_level": data.get("light_level"),
        "status": status,
    }
    new_id = db.insert_reading(reading)

    # Reflect connection + report the device's effective config back to it.
    db.update_settings(device_id, {"wifi_status": "connected"})
    return jsonify({
        "ok": True,
        "id": new_id,
        "status": status,
        "settings": db.get_settings(device_id),
    }), 201


@app.route("/api/data", methods=["GET"])
def get_data():
    device_id = request.args.get("device_id", DEFAULT_DEVICE_ID)
    limit = int(request.args.get("limit", 50))
    return jsonify({
        "device_id": device_id,
        "latest": db.get_latest(device_id),
        "readings": db.get_readings(device_id, limit),
    })


# ── settings ─────────────────────────────────────────────────────────────────

@app.route("/api/settings/<device_id>", methods=["GET", "POST"])
def settings(device_id):
    if request.method == "POST":
        fields = request.get_json(silent=True) or {}
        return jsonify(db.update_settings(device_id, fields))
    return jsonify(db.get_settings(device_id))


# ── control commands ─────────────────────────────────────────────────────────

@app.route("/api/command", methods=["POST"])
def post_command():
    """Web app queues a control command for the device."""
    data = request.get_json(silent=True) or {}
    device_id = data.get("device_id", DEFAULT_DEVICE_ID)
    actuator = data.get("actuator", "fan")
    command = data.get("command", "OFF")

    cmd_id = db.queue_command(device_id, actuator, command)

    # Keep settings in sync so the dashboard reflects intent immediately.
    if actuator == "fan":
        db.update_settings(device_id, {"actuator_status": command})
    elif actuator == "system":
        db.update_settings(
            device_id, {"alarm_enabled": 1 if command == "ARM" else 0}
        )
    return jsonify({"ok": True, "id": cmd_id}), 201


@app.route("/api/command/<device_id>", methods=["GET"])
def get_command(device_id):
    """ESP32 polls for the next pending command (and consumes it)."""
    cmd = db.pop_command(device_id)
    return jsonify(cmd or {})


# ── insight ──────────────────────────────────────────────────────────────────

@app.route("/api/insight")
def insight():
    device_id = request.args.get("device_id", DEFAULT_DEVICE_ID)
    return jsonify(compute_insight(device_id))


db.init_db()  # ensure schema (incl. users table + default admin) exists

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
