// Generates Final_Report.docx for the Smart Safety & Gas Leak Alert project.
// Run:  npm install -g docx   (or local)   then   node build_report.js
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, LevelFormat, HeadingLevel, BorderStyle, WidthType,
  ShadingType, TableOfContents, PageBreak, PageNumber, Header, Footer,
} = require("docx");

const BLUE = "1F4E79", LIGHT = "D5E8F0", GREY = "CCCCCC";
const CW = 9360; // content width (US Letter, 1" margins)

const border = { style: BorderStyle.SINGLE, size: 1, color: GREY };
const borders = { top: border, bottom: border, left: border, right: border };

// ---- helpers ---------------------------------------------------------------
const P = (text, opts = {}) =>
  new Paragraph({ children: [new TextRun({ text, ...opts })], spacing: { after: 120 }, ...opts.p });

const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });

const bullet = (t) => new Paragraph({ numbering: { reference: "b", level: 0 }, children: [new TextRun(t)], spacing: { after: 60 } });
const fill = (t) => new TextRun({ text: t, bold: true, color: "C00000" }); // placeholder style

function cell(text, { head = false, w = CW / 2, bold = false } = {}) {
  return new TableCell({
    borders, width: { size: w, type: WidthType.DXA },
    shading: head ? { fill: LIGHT, type: ShadingType.CLEAR } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({ children: [new TextRun({ text, bold: head || bold })] })],
  });
}

function table(rows, widths) {
  return new Table({
    width: { size: CW, type: WidthType.DXA }, columnWidths: widths,
    rows: rows.map((r, i) =>
      new TableRow({ children: r.map((c, j) => cell(c, { head: i === 0, w: widths[j] })) })),
  });
}

// placeholder paragraph: label + fill-in line
const ph = (label) => new Paragraph({
  spacing: { after: 120 },
  children: [new TextRun({ text: label + ": ", bold: true }), fill("________________________")],
});

// ---- document --------------------------------------------------------------
const children = [];

// Cover page
children.push(
  new Paragraph({ spacing: { before: 1200, after: 240 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "Smart Safety & Gas Leakage Alert System", bold: true, size: 44, color: BLUE })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 600 },
    children: [new TextRun({ text: "An ESP32-Based Internet of Things System", italics: true, size: 28 })] }),
  ph("Student Name"), ph("Student ID"), ph("Course"), ph("Lecturer"),
  ph("Submission Date"),
  new Paragraph({ children: [new PageBreak()] }),
);

// TOC
children.push(
  new Paragraph({ children: [new TextRun({ text: "Table of Contents", bold: true, size: 28, color: BLUE })], spacing: { after: 200 } }),
  new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-2" }),
  new Paragraph({ children: [new PageBreak()] }),
);

// 1 Introduction
children.push(H1("1. Introduction"),
  P("This project presents a complete Internet of Things (IoT) system built around an ESP32 microcontroller: the Smart Safety & Gas Leakage Alert System. The system continuously monitors for combustible gas, environmental conditions, and motion, stores every reading in a database, and lets a user monitor and control the device remotely through a web dashboard. It demonstrates the full IoT data flow required by the assignment: Sensors → ESP32 → WiFi → Backend → Database → Web Application → Control and Analysis."));

// 2 Problem statement
children.push(H1("2. Problem Statement"),
  P("Gas leaks from LPG cylinders, stoves, and heaters are a serious household and industrial hazard. Traditional standalone gas detectors only sound a local alarm: they keep no history, offer no remote visibility, and provide no analysis of how conditions change over time. If no one is nearby to hear the alarm, the danger goes unnoticed. There is a need for an affordable connected detector that not only alarms locally but also logs data, alerts remotely, and helps a user understand trends and risk."));

// 3 Objectives
children.push(H1("3. Project Objectives"),
  bullet("Detect gas concentration, temperature, humidity, and motion using an ESP32 and at least three sensors."),
  bullet("Alert locally through a buzzer (continuous tone on danger, short chirps on warning) and remotely through a live web dashboard."),
  bullet("Transmit readings over WiFi to a backend server and store them in a database with timestamps."),
  bullet("Allow remote control of the actuator and configurable settings/thresholds from the application."),
  bullet("Provide meaningful insight and analysis (averages, peak, event counts, trend, and safety classification)."));

// 4 System overview
children.push(H1("4. System Overview"),
  P("The system is organised into four layers. The ESP32 reads the sensors and drives the display and actuators. It connects to WiFi and sends JSON readings to a Python Flask backend over HTTP. The backend stores readings in an SQLite database and computes a safety status. A web dashboard polls the backend to display live and historical data, and sends control commands back down to the ESP32."),
  P("Data flow:", { bold: true }),
  P("Sensors → ESP32 → WiFi → Flask Backend → SQLite Database → Web Dashboard → Control & Analysis", { italics: true }),
  new Paragraph({ children: [fill("[ Insert your system / data-flow diagram here ]")], spacing: { after: 120 } }));

// 4.1 How the system works (A-Z explanation)
children.push(H2("4.1 How the System Works (Step by Step)"),
  P("In one sentence: the sensors measure the air, the ESP32 reads them and decides a safety level, sends the data over WiFi to a server that stores it in a database, and a web dashboard shows the data and sends control commands back to the device — forming a closed feedback loop (device → server → user → server → device)."),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Sensing: the MQ-2 outputs a voltage proportional to gas concentration; the DHT11 outputs temperature and humidity; the PIR outputs HIGH when motion is detected.")], spacing: { after: 60 } }),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Reading: every loop the ESP32 reads the MQ-2 through its analog-to-digital converter (a number 0–4095), and reads the DHT11 and PIR.")], spacing: { after: 60 } }),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Local decision: the ESP32 classifies the situation as SAFE, WARNING, or DANGER from the gas threshold, sounds the buzzer (chirp on warning, continuous on danger) and updates the OLED immediately — so safety does not depend on the network.")], spacing: { after: 60 } }),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Transmission: every upload interval (10 s) the ESP32 sends a JSON packet of the readings to the Flask server using an HTTP POST over WiFi.")], spacing: { after: 60 } }),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Storage: Flask recomputes the status from the stored threshold and inserts a timestamped row into the SQLite sensor_data table.")], spacing: { after: 60 } }),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Display: the web dashboard polls the server every 5 s and renders the live readings, status banner, trend chart, history table, and insight panel.")], spacing: { after: 60 } }),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Control (reverse path): when the user clicks ARM or DISARM on the dashboard, the server queues a command; the ESP32 polls for it every 3 s and applies it (e.g. silences the alarm).")], spacing: { after: 60 } }),
  new Paragraph({ numbering: { reference: "num", level: 0 }, children: [new TextRun("Configuration: thresholds and interval set on the dashboard are stored in the database, pulled by the ESP32 on its next upload, and saved to its flash (NVS) so they persist across reboots.")], spacing: { after: 120 } }));

// 4.2 Use cases, novelty, advantages, limitations
children.push(H2("4.2 Use Cases, Novelty and Evaluation"),
  P("Use cases:", { bold: true }),
  bullet("Home kitchens and restaurants — LPG cylinder and stove leak detection."),
  bullet("Hostels and rental units — landlords monitor remotely; standalone alarms cannot."),
  bullet("Workshops, boiler/generator rooms and chemical stores — combustible gas buildup."),
  bullet("Garages — fuel vapour detection combined with motion/intrusion sensing."),
  P("Novelty:", { bold: true }),
  bullet("Combines gas, environment and motion into a single tiered safety classification, instead of a single on/off alarm."),
  bullet("A full IoT loop: remote monitoring AND remote control, with historical logging and analytics that a normal detector does not keep."),
  bullet("Hybrid edge + cloud: decisions are made locally (reliable) while data and control live on the server (convenient)."),
  P("Advantages:", { bold: true }),
  bullet("Low cost (~RM50 in parts) versus commercial networked detectors."),
  bullet("Remote visibility and control, historical data and trend analysis."),
  bullet("Continues to protect locally even if WiFi or the server is down."),
  bullet("Easily extensible — more sensors, more devices, or push notifications."),
  P("Limitations (and future work):", { bold: true }),
  bullet("The MQ-2 is not calibrated to exact ppm — it gives relative readings suitable for threshold alerts; calibration is future work."),
  bullet("It is a prototype, not a safety-certified detector, so it complements rather than replaces a certified unit."),
  bullet("It depends on mains power (no battery backup yet) and on the device and server sharing a network; campus/guest WiFi isolation and captive portals require a hotspot or cloud hosting."),
  bullet("Security is basic (login with hashed passwords over HTTP); HTTPS and device authentication would be added for production."),
  P("Scalability:", { bold: true }),
  P("Every database record is keyed by device_id and the APIs are per-device, so additional ESP32 units can join with no schema change. Scaling to large fleets would involve migrating SQLite to a client-server database (such as PostgreSQL), replacing HTTP polling with MQTT publish/subscribe, hosting the backend in the cloud, and adding per-user device grouping (multi-tenancy)."));

// 5 Hardware components
children.push(H1("5. Hardware Components"),
  P("The table below lists the components used. Fill in the GPIO column with the pins you actually wired."),
  table([
    ["Component", "Purpose", "ESP32 GPIO"],
    ["ESP32 Dev Board", "Main microcontroller", "—"],
    ["MQ-2 gas sensor", "Sensor 1 — combustible gas / smoke (analog)", "[GPIO __]"],
    ["DHT11", "Sensor 2 — temperature & humidity", "[GPIO __]"],
    ["PIR sensor", "Sensor 3 — motion / occupancy", "[GPIO __]"],
    ["HC-SR04 (optional)", "Extra sensor — distance", "[GPIO __ / __]"],
    ["LDR (optional)", "Extra sensor — light level", "[GPIO __]"],
    ["I2C OLED / LCD", "Display — live status", "SDA [GPIO __] / SCL [GPIO __]"],
    ["Push button / Potentiometer", "Input component", "[GPIO __]"],
    ["Active buzzer", "Actuator — audible alarm", "[GPIO __]"],
    ["Relay module (optional)", "Optional actuator — can drive an exhaust fan", "[GPIO __]"],
  ], [2600, 4360, 2400]),
  P(""),
  P("Note: The MQ-2 is powered at 3.3 V so its analog output interfaces directly with the ESP32 ADC (which accepts a maximum of 3.3 V) without a level shifter; this slightly reduces sensitivity but is sufficient for demonstration. The MQ-2 requires a short warm-up period (1–2 minutes) before readings stabilise. The OLED automatically cycles through three information screens (status, environment, network) every few seconds, and the push button can also switch screens manually.", { italics: true }));

// 6 Circuit diagram
children.push(H1("6. Circuit Diagram"),
  P("The circuit was designed in Fritzing. All modules share a common ground; 5 V modules are powered from the 5 V/VIN rail and logic-level signals connect to the GPIOs listed above."),
  new Paragraph({ children: [fill("[ Insert your Fritzing circuit diagram here ]")], spacing: { after: 120 } }));

// 7 Backend and database
children.push(H1("7. Backend and Database Design"),
  P("The backend is a Python Flask application using an SQLite database (a single file, easy to submit and demo). The ESP32 uploads readings; the backend computes the safety status from the configured threshold and stores the record. The database has four tables:"),
  table([
    ["Table", "Purpose"],
    ["sensor_data", "Every timestamped reading (gas, motion, temperature, humidity, optional distance/light, status)"],
    ["device_settings", "Per-device configuration (thresholds, upload interval, actuator status, alarm enabled, WiFi status)"],
    ["commands", "Control queue: the web app inserts commands; the ESP32 polls and consumes them"],
    ["users", "Dashboard login accounts; passwords stored as salted hashes (never plain text)"],
  ], [2800, 6560]),
  P(""),
  H2("7.1 API Endpoints"),
  table([
    ["Method & Path", "Description"],
    ["POST /api/data", "ESP32 uploads a reading; server computes and stores the status"],
    ["GET /api/data", "Returns latest + historical readings for the dashboard"],
    ["GET/POST /api/settings/<id>", "Read or update thresholds and upload interval"],
    ["POST /api/command", "Dashboard queues an actuator/alarm command"],
    ["GET /api/command/<id>", "ESP32 polls and consumes the next pending command"],
    ["GET /api/insight", "Returns the analysis JSON (averages, peak, counts, trend)"],
  ], [3200, 6160]),
  P(""),
  P("The safety status is computed on the server: gas at or above the danger threshold = DANGER; gas in the upper warning band, or motion while the alarm is armed = WARNING; otherwise SAFE."));

// 8 Application interface
children.push(H1("8. Application Interface Design"),
  P("The monitoring and control application is a web dashboard (HTML, CSS, JavaScript with Chart.js) served by the Flask backend. Access is protected by a login page: users authenticate with a username and password (stored as a salted hash in the users table), and a session keeps them logged in until they log out. After logging in, a navigation menu bar switches between five views — Dashboard, History, Insight, Control, and Settings. The dashboard polls the backend every five seconds and includes:"),
  bullet("A login screen with session-based authentication and a logout option."),
  bullet("A navigation menu (Dashboard / History / Insight / Control / Settings)."),
  bullet("A large safety status banner (SAFE / WARNING / DANGER) with a recommendation."),
  bullet("Latest reading cards: gas value, temperature, humidity, and motion."),
  bullet("Device connection status, derived from the freshness of the last reading."),
  bullet("A gas trend chart over time and a scrollable history table."),
  bullet("ARM / DISARM buttons to enable or silence the alarm remotely."),
  bullet("A settings form for the gas threshold, temperature limit, and upload interval."),
  bullet("An insight panel showing averages, peak, and event counts."),
  new Paragraph({ children: [fill("[ Insert login page + dashboard + menu screenshots here ]")], spacing: { after: 120 } }));

// 9 WiFi and settings
children.push(H1("9. WiFi and Settings Configuration"),
  P("WiFi credentials are not hardcoded. On first boot the ESP32 starts a configuration access point (\"GasSafety-Setup\") using the WiFiManager library, presenting a captive portal where the user selects the WiFi network and enters the backend server IP address. Credentials and settings are stored in non-volatile storage (Preferences/NVS), so the device automatically reconnects and reloads its settings after a restart."),
  P("Configurable settings include: WiFi SSID and password, backend server IP, device ID, gas danger threshold, temperature limit, data upload interval, and alarm enable/disable. Threshold and interval changes made on the dashboard are pulled by the ESP32 on its next upload."),
  new Paragraph({ children: [fill("[ Insert WiFiManager captive-portal screenshot here ]")], spacing: { after: 120 } }));

// 10 Insight and analysis
children.push(H1("10. Insight and Analysis"),
  P("The system provides more than the required three forms of analysis, computed from the stored readings:"),
  bullet("Average gas, temperature, and humidity over the recent window."),
  bullet("Highest and lowest gas reading, including the time the peak occurred."),
  bullet("Count of WARNING and DANGER events."),
  bullet("Gas trend over time, visualised as a line chart on the dashboard."),
  bullet("Rule-based safety classification (SAFE / WARNING / DANGER) with an automatic recommendation, e.g. \"Elevated readings — open windows and check for a possible leak.\""),
  new Paragraph({ children: [fill("[ Insert insight panel + trend chart screenshot here ]")], spacing: { after: 120 } }));

// 11 Testing and results
children.push(H1("11. Testing and Results"),
  P("The system was tested in stages:"),
  bullet("Backend/API test: POST and GET requests confirmed readings are stored and returned, and that a danger-level payload is correctly classified as DANGER."),
  bullet("Database: the database holds more than 20 timestamped sample records (see database export in the appendix)."),
  bullet("Application: the dashboard displays live and historical data, the ARM/DISARM control changes the device alarm state, and the settings form updates the device configuration."),
  bullet("Hardware: presenting gas near the MQ-2 raised the reading, changed the status to WARNING/DANGER, and triggered the buzzer, with the event appearing on the dashboard."),
  new Paragraph({ children: [fill("[ Insert test screenshots / database export here ]")], spacing: { after: 120 } }));

// 12 Challenges
children.push(H1("12. Challenges and Solutions"),
  table([
    ["Challenge", "Solution"],
    ["ESP32 ADC is 3.3 V but the MQ-2 can output 5 V", "Powered the MQ-2 at 3.3 V so its output stays within the ADC range; noted the small sensitivity trade-off"],
    ["MQ-2 readings drift before warm-up", "Allowed a 1–2 minute warm-up; thresholds set after stabilisation"],
    ["Avoiding hardcoded WiFi credentials", "Used WiFiManager captive portal + Preferences (NVS) storage"],
    ["Campus WiFi blocked device-to-device traffic", "Used a phone hotspot so the ESP32 and backend share one network"],
    ["Securing dashboard access", "Added session-based login with hashed passwords in a users table"],
    ["Keeping device and dashboard in sync", "Server echoes effective settings; ESP32 polls a command queue"],
  ], [3600, 5760]));

// 13 Conclusion
children.push(H1("13. Conclusion"),
  P("The Smart Safety & Gas Leakage Alert System meets all the project objectives: it integrates an ESP32 with multiple sensors, a display, an input, and actuators; configures WiFi and settings without hardcoding; sends data to a Flask backend that stores it in an SQLite database; presents and controls the system through a web dashboard; and provides meaningful insight and analysis. Future improvements include SMS or Telegram notifications, calibrating the MQ-2 to true ppm values, supporting multiple devices, and hosting the backend in the cloud."));

// 14 References
children.push(H1("14. References"),
  bullet("Espressif Systems — ESP32 Technical Reference Manual."),
  bullet("Hanwei Electronics — MQ-2 Gas Sensor Datasheet."),
  bullet("Aosong — DHT11 Temperature and Humidity Sensor Datasheet."),
  bullet("Pallets Projects — Flask Documentation, flask.palletsprojects.com."),
  bullet("tzapu — WiFiManager library, github.com/tzapu/WiFiManager."),
  bullet("Chart.js Documentation, chartjs.org."));

// 15 Appendices
children.push(H1("15. Appendices"),
  P("Appendix A — ESP32 source code (firmware/gas_safety_esp32.ino)."),
  P("Appendix B — Backend source code (app.py, db.py, insight.py, schema.sql, seed.py)."),
  P("Appendix C — Web application source code (index.html, app.js, style.css)."),
  P("Appendix D — Full application screenshots."),
  P("Appendix E — Database export (20+ records)."));

const doc = new Document({
  creator: "Student",
  styles: {
    default: { document: { run: { font: "Arial", size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 30, bold: true, color: BLUE, font: "Arial" },
        paragraph: { spacing: { before: 280, after: 160 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 26, bold: true, color: BLUE, font: "Arial" },
        paragraph: { spacing: { before: 200, after: 120 }, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [
    { reference: "b", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    { reference: "num", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
  ] },
  sections: [{
    properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [new TextRun("Page "), new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
    children,
  }],
});

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(__dirname + "/Final_Report.docx", buf); console.log("Wrote Final_Report.docx"); });
