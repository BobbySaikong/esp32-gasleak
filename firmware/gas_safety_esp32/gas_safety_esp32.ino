/*
 * Smart Safety & Gas Leakage Alert System — ESP32 firmware
 * ---------------------------------------------------------
 * Sensors : MQ-2 gas (analog), DHT11 temp/humidity, PIR motion
 *           (optional) HC-SR04 distance, LDR light
 * Display : I2C SSD1306 OLED  (set DISPLAY_MODE to LCD16x2 for an LCD)
 * Input   : Push BUTTON  or  POTENTIOMETER  (set INPUT_MODE below)
 * Output  : Active buzzer (alarm) + Relay (exhaust fan)
 *
 * Data flow: sensors -> ESP32 -> WiFi -> Flask backend -> SQLite -> dashboard
 *   - POST  /api/data            every upload_interval seconds
 *   - GET   /api/command/<id>    poll for fan/alarm control from the dashboard
 *   - GET   /api/settings/<id>   pull threshold / interval changes
 *
 * WiFi & settings are NOT hardcoded: WiFiManager provides a captive-portal
 * config page, and thresholds/interval persist in NVS via Preferences.
 *
 * Required libraries (Library Manager):
 *   WiFiManager (tzapu), ArduinoJson, Adafruit SSD1306, Adafruit GFX, DHT sensor library
 *   (for LCD mode: LiquidCrystal_I2C)
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiManager.h>      // tzapu/WiFiManager
#include <Preferences.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <Wire.h>

// ── Build-time options ──────────────────────────────────────────────────────
#define INPUT_BUTTON   1
#define INPUT_POT      2
#define INPUT_MODE     INPUT_BUTTON   // change to INPUT_POT if you wire a pot

#define DISPLAY_OLED   1
#define DISPLAY_LCD    2
#define DISPLAY_MODE   DISPLAY_OLED   // change to DISPLAY_LCD for a 16x2 I2C LCD

// Optional extra sensors — comment out if not wired
//#define USE_HCSR04
//#define USE_LDR

// Optional relay/fan actuator — the active buzzer is the primary actuator and
// already satisfies the requirement. Uncomment USE_RELAY only if you wire a relay.
//#define USE_RELAY

// ── Pin map (see plan / Fritzing diagram) ───────────────────────────────────
const int PIN_MQ2     = 35;   // ADC1 — MQ-2 analog out (GPIO34 avoided)
const int PIN_DHT     = 4;
const int PIN_PIR     = 27;
const int PIN_BUZZER  = 13;   // active buzzer
const int PIN_RELAY   = 12;   // relay -> exhaust fan
const int PIN_INPUT   = (INPUT_MODE == INPUT_BUTTON) ? 15 : 32; // button=15, pot=32
const int PIN_TRIG    = 5;
const int PIN_ECHO    = 18;
const int PIN_LDR     = 35;   // ADC1

#define DHTTYPE DHT11
DHT dht(PIN_DHT, DHTTYPE);

// ── Display ─────────────────────────────────────────────────────────────────
#if DISPLAY_MODE == DISPLAY_OLED
  #include <Adafruit_GFX.h>
  #include <Adafruit_SSD1306.h>
  Adafruit_SSD1306 display(128, 64, &Wire, -1);
#else
  #include <LiquidCrystal_I2C.h>
  LiquidCrystal_I2C lcd(0x27, 16, 2);
#endif

// ── Backend config ──────────────────────────────────────────────────────────
// Set this to your Flask server's LAN IP (run `ipconfig` on the PC running app.py).
// Also editable at runtime through the WiFiManager portal custom field.
char serverHost[40] = "172.20.10.3";
const int  serverPort = 5000;

// ── Persisted settings (NVS) ────────────────────────────────────────────────
Preferences prefs;
String deviceId      = "ESP32-GAS-01";
int    gasThreshold  = 1800;   // DANGER at/above
float  tempThreshold = 45.0;
int    uploadInterval = 10;    // seconds
bool   alarmEnabled  = true;
bool   fanOn         = false;

// ── Runtime state ───────────────────────────────────────────────────────────
unsigned long lastUpload = 0;
unsigned long lastPoll   = 0;
unsigned long lastScreenSwitch = 0;
unsigned long lastButtonTouch  = 0;   // pause auto-cycle right after a button press
unsigned long lastWarnBeep = 0;       // WARNING-state chirp timing
bool   warnBeepOn = false;
int    displayScreen = 0;
String currentStatus = "SAFE";

// Latest readings
int   gasValue = 0;
int   motionStatus = 0;
float temperature = 0, humidity = 0, distanceCm = -1;
int   lightLevel = -1;

// ── Helpers ─────────────────────────────────────────────────────────────────
void loadSettings() {
  prefs.begin("gassafety", false);
  deviceId       = prefs.getString("device_id", deviceId);
  gasThreshold   = prefs.getInt("gas_thr", gasThreshold);
  tempThreshold  = prefs.getFloat("temp_thr", tempThreshold);
  uploadInterval = prefs.getInt("interval", uploadInterval);
  alarmEnabled   = prefs.getBool("alarm_en", alarmEnabled);
  String host    = prefs.getString("host", serverHost);
  host.toCharArray(serverHost, sizeof(serverHost));
  prefs.end();
}

void saveSettings() {
  prefs.begin("gassafety", false);
  prefs.putString("device_id", deviceId);
  prefs.putInt("gas_thr", gasThreshold);
  prefs.putFloat("temp_thr", tempThreshold);
  prefs.putInt("interval", uploadInterval);
  prefs.putBool("alarm_en", alarmEnabled);
  prefs.putString("host", String(serverHost));
  prefs.end();
}

String classify() {
  int warnBand = (int)(gasThreshold * 0.7);
  if (gasValue >= gasThreshold) return "DANGER";
  if (gasValue >= warnBand || (motionStatus && alarmEnabled)) return "WARNING";
  return "SAFE";
}

// ── Display ─────────────────────────────────────────────────────────────────
void showDisplay() {
  String l1, l2, l3, l4;
  switch (displayScreen) {
    case 0:
      l1 = "Status: " + currentStatus;
      l2 = "Gas: " + String(gasValue);
      l3 = "Thr: " + String(gasThreshold);
      l4 = "Alarm: " + String(alarmEnabled ? "ARMED" : "OFF");
      break;
    case 1:
      l1 = "Temp: " + String(temperature, 1) + " C";
      l2 = "Hum : " + String(humidity, 1) + " %";
      l3 = "Motion: " + String(motionStatus ? "YES" : "no");
      l4 = "";
      break;
    default:
      l1 = "WiFi:" + String(WiFi.status() == WL_CONNECTED ? "OK" : "X");
      l2 = WiFi.localIP().toString();
      l3 = "ID:" + deviceId;
      l4 = "Host:" + String(serverHost);
      break;
  }
#if DISPLAY_MODE == DISPLAY_OLED
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  int y = 0;
  for (String s : {l1, l2, l3, l4}) { display.setCursor(0, y); display.println(s); y += 16; }
  display.display();
#else
  lcd.clear();
  lcd.setCursor(0, 0); lcd.print(l1.substring(0, 16));
  lcd.setCursor(0, 1); lcd.print(l2.substring(0, 16));
#endif
}

// ── Sensors ─────────────────────────────────────────────────────────────────
float readDistance() {
#ifdef USE_HCSR04
  digitalWrite(PIN_TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  long dur = pulseIn(PIN_ECHO, HIGH, 30000);  // 30 ms timeout
  if (dur == 0) return -1;
  return dur * 0.0343 / 2.0;
#else
  return -1;
#endif
}

void readSensors() {
  gasValue     = analogRead(PIN_MQ2);
  motionStatus = digitalRead(PIN_PIR) ? 1 : 0;
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t)) temperature = t;
  if (!isnan(h)) humidity = h;
  distanceCm = readDistance();
#ifdef USE_LDR
  lightLevel = analogRead(PIN_LDR);
#endif

#if INPUT_MODE == INPUT_POT
  // Map the pot (0-4095) onto a usable gas-threshold range live.
  gasThreshold = map(analogRead(PIN_INPUT), 0, 4095, 800, 3500);
#endif
}

// ── Actuators ───────────────────────────────────────────────────────────────
void applyActuators() {
  currentStatus = classify();
  bool danger = (currentStatus == "DANGER");

  // Buzzer behaviour (only when armed):
  //   DANGER  -> continuous tone + fan on
  //   WARNING -> a short chirp every 2 s (early heads-up)
  //   SAFE    -> silent
  bool warning = (currentStatus == "WARNING");
  unsigned long now = millis();
  if (alarmEnabled && danger) {
    digitalWrite(PIN_BUZZER, HIGH);
    fanOn = true;
    warnBeepOn = false;
  } else if (alarmEnabled && warning) {
    // non-blocking chirp: ~80 ms beep, then quiet until 2 s have passed
    if (warnBeepOn) {
      if (now - lastWarnBeep >= 80) { digitalWrite(PIN_BUZZER, LOW); warnBeepOn = false; }
    } else if (now - lastWarnBeep >= 2000) {
      digitalWrite(PIN_BUZZER, HIGH); warnBeepOn = true; lastWarnBeep = now;
    }
  } else {
    digitalWrite(PIN_BUZZER, LOW);
    warnBeepOn = false;
  }

#ifdef USE_RELAY
  digitalWrite(PIN_RELAY, fanOn ? HIGH : LOW);
#endif
}

// ── Networking ──────────────────────────────────────────────────────────────
String baseUrl() { return "http://" + String(serverHost) + ":" + String(serverPort); }

void uploadReading() {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(baseUrl() + "/api/data");
  http.addHeader("Content-Type", "application/json");

  StaticJsonDocument<256> doc;
  doc["device_id"]     = deviceId;
  doc["gas_value"]     = gasValue;
  doc["motion_status"] = motionStatus;
  doc["temperature"]   = temperature;
  doc["humidity"]      = humidity;
  if (distanceCm >= 0) doc["distance_cm"] = distanceCm;
  if (lightLevel >= 0) doc["light_level"] = lightLevel;

  String body; serializeJson(doc, body);
  int code = http.POST(body);
  if (code == 201) {
    // Server echoes effective settings — adopt threshold/interval changes.
    StaticJsonDocument<384> resp;
    if (!deserializeJson(resp, http.getString())) {
      JsonObject s = resp["settings"];
      if (!s.isNull()) {
        gasThreshold   = s["gas_threshold"]   | gasThreshold;
        tempThreshold  = s["temp_threshold"]  | tempThreshold;
        uploadInterval = s["upload_interval"] | uploadInterval;
        alarmEnabled   = (int)(s["alarm_enabled"] | (alarmEnabled ? 1 : 0));
        saveSettings();
      }
    }
  }
  http.end();
}

void pollCommand() {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(baseUrl() + "/api/command/" + deviceId);
  int code = http.GET();
  if (code == 200) {
    StaticJsonDocument<256> doc;
    if (!deserializeJson(doc, http.getString()) && doc.containsKey("command")) {
      String actuator = doc["actuator"] | "";
      String command  = doc["command"]  | "";
      if (actuator == "fan")     fanOn = (command == "ON");
      else if (actuator == "system") alarmEnabled = (command == "ARM");
      saveSettings();
    }
  }
  http.end();
}

// ── Input handling ──────────────────────────────────────────────────────────
void handleInput() {
#if INPUT_MODE == INPUT_BUTTON
  static unsigned long pressStart = 0;
  static bool wasDown = false;
  bool down = (digitalRead(PIN_INPUT) == LOW);  // INPUT_PULLUP: pressed = LOW

  if (down && !wasDown) { pressStart = millis(); }
  if (!down && wasDown) {
    unsigned long held = millis() - pressStart;
    if (held > 1500) {
      // long press: re-open WiFi/settings portal
      WiFiManager wm; wm.startConfigPortal("GasSafety-Setup");
    } else {
      // short press: cycle screen + silence/re-arm
      displayScreen = (displayScreen + 1) % 3;
      lastButtonTouch = millis();   // hold this screen; pause auto-cycle briefly
      if (currentStatus == "DANGER") alarmEnabled = !alarmEnabled; // ack/silence
    }
  }
  wasDown = down;
#endif
}

// ── Setup / loop ────────────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  pinMode(PIN_PIR, INPUT);
  pinMode(PIN_BUZZER, OUTPUT);
#ifdef USE_RELAY
  pinMode(PIN_RELAY, OUTPUT);
#endif
#if INPUT_MODE == INPUT_BUTTON
  pinMode(PIN_INPUT, INPUT_PULLUP);
#endif
#ifdef USE_HCSR04
  pinMode(PIN_TRIG, OUTPUT); pinMode(PIN_ECHO, INPUT);
#endif
  digitalWrite(PIN_BUZZER, LOW);
#ifdef USE_RELAY
  digitalWrite(PIN_RELAY, LOW);
#endif

  Wire.begin(21, 22);
#if DISPLAY_MODE == DISPLAY_OLED
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay(); display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0); display.println("Gas Safety boot..."); display.display();
#else
  lcd.init(); lcd.backlight(); lcd.print("Gas Safety boot");
#endif

  dht.begin();
  loadSettings();

  // Configurable WiFi: captive portal with a custom server-host field.
  WiFiManager wm;
  wm.resetSettings();   // TEMP: forget saved WiFi so the setup portal always opens.
                        // Remove this line after you have joined the hotspot once.
  WiFiManagerParameter hostParam("host", "Backend IP", serverHost, 40);
  wm.addParameter(&hostParam);
  wm.setConfigPortalTimeout(180);
  if (wm.autoConnect("GasSafety-Setup")) {
    strncpy(serverHost, hostParam.getValue(), sizeof(serverHost));
    saveSettings();
  }
}

void loop() {
  handleInput();
  readSensors();
  applyActuators();
  showDisplay();

  unsigned long now = millis();

  // Auto-cycle the OLED through its 3 screens every 4 s, but only when the button
  // has been untouched for 5 s (a press pauses auto-cycle so you can read a screen).
  if (now - lastButtonTouch >= 5000UL && now - lastScreenSwitch >= 4000UL) {
    lastScreenSwitch = now;
    displayScreen = (displayScreen + 1) % 3;
  }

  if (now - lastUpload >= (unsigned long)uploadInterval * 1000UL) {
    lastUpload = now;
    uploadReading();
  }
  if (now - lastPoll >= 3000UL) {   // poll control commands every 3 s
    lastPoll = now;
    pollCommand();
  }
  delay(200);
}
