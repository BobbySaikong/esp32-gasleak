# Final Report Outline — Smart Safety & Gas Leakage Alert System

Submit as **PDF** through the LMS. Follow this structure (matches the assignment's
suggested report structure). Fill each section; insert screenshots + the Fritzing diagram.

## 1. Cover page
Title, your name/ID, course, lecturer, date.

## 2. Introduction
What the system is: an ESP32 IoT system that detects gas leaks and unsafe conditions,
stores readings in a database, and lets a user monitor/control it from a web dashboard.

## 3. Problem statement
Gas leaks (LPG, smoke) and unsafe indoor conditions can go unnoticed until dangerous.
Existing standalone detectors don't log data, give no remote view, and no analysis.

## 4. Project objectives
- Detect gas, temperature/humidity, and motion with an ESP32 and ≥3 sensors.
- Alert locally (buzzer + exhaust fan via relay) and remotely (dashboard status).
- Store timestamped data in a database; allow remote control + configurable settings.
- Provide insight/analysis (averages, peak, event counts, trend, classification).

## 5. System overview
Insert the data-flow diagram: **Sensors → ESP32 → WiFi → Flask → SQLite → Dashboard → Control**.
Briefly describe each stage.

## 6. Hardware components
Table of parts (ESP32, MQ-2, DHT11, PIR, HC-SR04, LDR, OLED/LCD, button/pot, buzzer,
relay) with purpose and pin. Note MQ-2 5 V + warm-up and ESP32 3.3 V ADC limit.

## 7. Circuit diagram
Insert the **Fritzing** diagram. Explain power rails and common ground.

## 8. Backend and database design
- Stack: Python Flask + SQLite (`backend/`).
- Three tables (`sensor_data`, `device_settings`, `commands`) — paste `schema.sql` + an ERD.
- API endpoints table (POST/GET /api/data, /api/settings, /api/command, /api/insight).
- Show how `status` is computed server-side from the gas threshold.

## 9. Application interface design
Dashboard screenshots: status banner, reading cards, trend chart, history table,
control switch, settings form, insight panel. Explain each.

## 10. WiFi and settings configuration
WiFiManager captive portal (no hardcoded credentials) + Preferences/NVS persistence.
Screenshot the `GasSafety-Setup` portal. List configurable settings (SSID, backend IP,
gas threshold, temp limit, upload interval, alarm enable).

## 11. Insight and analysis
List the ≥3 analyses (we provide more): average gas/temp/humidity; highest & lowest gas
with peak time; warning/danger event counts; gas trend chart; rule-based SAFE/WARNING/
DANGER classification + recommendation. Include the chart + insight-panel screenshot.

## 12. Testing and results
- Backend/API test (curl or browser) — paste request/response.
- Simulated danger payload flips the status badge → DANGER.
- Hardware test: gas near MQ-2 → buzzer + fan + dashboard react.
- Include the database export showing 20+ records.

## 13. Challenges and solutions
e.g. ESP32 ADC 3.3 V vs 5 V sensors (voltage divider); DHT11 read timing; WiFi
reconnection (handled by WiFiManager + saved settings); MQ-2 warm-up drift.

## 14. Conclusion
Summary of what was achieved against the objectives + possible improvements
(SMS/Telegram alerts, calibration to ppm, multiple devices, cloud hosting).

## 15. References
Datasheets (MQ-2, DHT11), Flask docs, WiFiManager, Chart.js.

## 16. Appendices
Printed source code (ESP32 + backend + web), full screenshots, database export.

---

# Demo script (assignment §7 — what to explain live)
1. **Problem it solves** — undetected gas leaks / unsafe rooms.
2. **Sensors used & why** — MQ-2 (gas), DHT11 (temp/humidity), PIR (intrusion/occupancy).
3. **How the ESP32 reads data** — `readSensors()` each loop (analogRead/digitalRead/DHT).
4. **How data is sent** — `POST /api/data` JSON every `upload_interval` over WiFi.
5. **How the DB stores it** — Flask inserts into `sensor_data` with server-computed status + timestamp.
6. **How the app retrieves/displays** — dashboard polls `/api/data` + `/api/insight` every 5 s.
7. **How the app controls the device** — toggle fan / arm-disarm → `/api/command` queue →
   ESP32 polls `/api/command/<id>` → relay/buzzer change.
8. **How WiFi/settings are configured** — WiFiManager portal + Preferences; change the
   gas threshold in the settings form and show the ESP32 adopting it.
9. **Insight generated** — averages, peak time, warning/danger counts, trend, classification.
10. **Limitations & improvements** — MQ-2 not calibrated to ppm; add notifications; cloud host.

## Live demo checklist
- [ ] `python app.py` running; dashboard open.
- [ ] ESP32 powered, WiFi connected (OLED shows IP).
- [ ] Gas source (lighter, unlit) near MQ-2 → status → WARNING/DANGER, buzzer + fan on.
- [ ] Toggle fan from dashboard → relay clicks.
- [ ] Change gas threshold in settings → ESP32 picks it up on next upload.
- [ ] Show database has 20+ records (insight panel sample count, or DB export).
