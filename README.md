# Smart Safety & Gas Leakage Alert System (ESP32 IoT)

Complete IoT system for the *Full IoT System Development* final project.
Data flow: **Sensors → ESP32 → WiFi → Flask backend → SQLite → Web dashboard → Control & Analysis**.

```
esp32-gas-safety/
  firmware/   ESP32 Arduino sketch (sensors, OLED, WiFiManager, HTTP)
  backend/    Flask API + SQLite database + insight analysis
  web/        HTML/CSS/JS dashboard (Chart.js)
  docs/       Report outline + demo script
```

## Hardware
ESP32 · MQ-2 gas · DHT11 temp/humidity · PIR motion (+ optional HC-SR04, LDR) ·
I²C OLED/LCD · button **or** potentiometer · active buzzer · relay (exhaust fan).
See [firmware/README.md](firmware/README.md) for wiring + the Fritzing diagram reference.

## Run the backend + dashboard (no hardware needed)
```bash
cd backend
pip install -r requirements.txt
python seed.py          # loads 30 demo readings (20+ required)
python app.py           # http://localhost:5000
```
Open `http://localhost:5000` — live cards, gas trend chart, history table,
insight panel, fan/alarm control, and a settings form.

## Connect the ESP32
1. Flash `firmware/gas_safety_esp32.ino` (see firmware README for libraries).
2. Join the `GasSafety-Setup` WiFi AP, choose your network, set the **Backend IP**
   to the PC running `app.py`.
3. Readings stream to the dashboard; dashboard controls drive the relay/buzzer.

## Features mapped to the rubric
| Rubric component | Where |
|---|---|
| Hardware integration | `firmware/` |
| WiFi & settings config | WiFiManager + Preferences (NVS) |
| Backend & database | `backend/app.py`, `schema.sql`, `db.py` |
| Web application | `web/` |
| Insight & analysis | `backend/insight.py` + dashboard panel/chart |
| Report & demo | `docs/REPORT_OUTLINE.md` |
