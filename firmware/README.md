# ESP32 Firmware — Smart Safety & Gas Leak Alert

Arduino sketch: `gas_safety_esp32.ino`

## Board setup (Arduino IDE)
1. **Boards Manager** → install **esp32 by Espressif Systems**.
2. Select your board (e.g. *ESP32 Dev Module*), correct COM port, 115200 baud.

## Libraries (Library Manager)
- **WiFiManager** (tzapu) — captive-portal WiFi + settings
- **ArduinoJson** (Benoit Blanchon)
- **Adafruit SSD1306** + **Adafruit GFX** — OLED display
- **DHT sensor library** (Adafruit) + **Adafruit Unified Sensor**
- *(LCD mode only)* **LiquidCrystal_I2C**

## Choose your input + display (top of the sketch)
```cpp
#define INPUT_MODE   INPUT_BUTTON   // or INPUT_POT
#define DISPLAY_MODE DISPLAY_OLED   // or DISPLAY_LCD
```
- **Button** → GPIO15 (INPUT_PULLUP): short press = cycle screens / silence alarm,
  long press (>1.5 s) = open the WiFi/settings portal.
- **Potentiometer** → GPIO32: turning it sets the gas threshold live.

## Wiring (BCM/GPIO)
| Component | ESP32 | Notes |
|---|---|---|
| MQ-2 AOUT | GPIO34 | VCC 5V, GND common |
| DHT11 DATA | GPIO4 | 10k pull-up to 3V3 if bare sensor |
| PIR OUT | GPIO27 | VCC 5V |
| HC-SR04 TRIG/ECHO | GPIO5 / GPIO18 | ECHO via divider to 3V3 |
| LDR (divider) | GPIO35 | 10k divider to 3V3 |
| OLED/LCD SDA/SCL | GPIO21 / GPIO22 | I2C |
| Button / Pot | GPIO15 / GPIO32 | one of the two |
| Active buzzer | GPIO13 | |
| Relay IN | GPIO12 | fan/exhaust |

> ESP32 ADC pins are 3.3 V max — divide any 5 V analog/echo lines.

## First run
1. Set the backend IP: edit `serverHost` default, **or** enter it in the WiFiManager
   portal "Backend IP" field on first boot.
2. Flash. On first boot the ESP32 starts a WiFi AP **`GasSafety-Setup`** — join it,
   pick your WiFi, set the backend IP, save.
3. Open the dashboard (`http://<backend-ip>:5000`) — readings appear within one
   `upload_interval`. Toggle the fan / arm-disarm from the dashboard and watch the
   relay + buzzer respond.

WiFi credentials and settings persist in NVS (Preferences), so it reconnects on reboot.
