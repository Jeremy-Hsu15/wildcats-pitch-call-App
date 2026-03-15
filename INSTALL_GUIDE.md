# Wildcats Baseball — Complete Setup Guide
## From VS Code Project → App on iPhone/iPad (Free, No App Store)

---

## PART 1 — Fix the Bundling Error & Run Locally

### What was broken
The original project had one bug: `metro.config.js` was missing
`unstable_enablePackageExports = true`. This caused Metro bundler to fail
resolving `findFocusedRoute.js` from `@react-navigation/core v7` (used by
expo-router 6). **Fixed in the updated `metro.config.js`.**

### Steps

1. **Close any running Expo terminal first**

2. **Delete old node_modules and reinstall:**
   ```bash
   cd "baseball-v4 2"
   rm -rf node_modules
   npm install --legacy-peer-deps
   ```
   > Use `--legacy-peer-deps` because react-native-ble-plx has a peer dep
   > declaration that conflicts with newer React versions — this flag tells npm
   > to ignore it (it still works fine).

3. **Start the development server:**
   ```bash
   npx expo start
   ```
   Press `w` to open in browser to verify it loads.
   Press `i` for iOS simulator (Bluetooth won't work in simulator — that's fine).

---

## PART 2 — Install on Real iPhone/iPad (FREE via Xcode)

This method uses your free Apple ID. You do NOT need a paid Apple Developer
account. Apps installed this way work for 7 days before needing a reinstall
(just plug in and re-run Xcode — takes 30 seconds).

### Requirements
- Mac with Xcode installed (free from Mac App Store)
- Apple ID (free — the one you use for iCloud/App Store is fine)
- USB cable to connect your iPhone/iPad

---

### Step 1 — Install Xcode
If not already installed:
```
Mac App Store → search "Xcode" → Get (it's free, ~15GB)
```
After installing, open Xcode once and accept the license:
```bash
sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept
```

---

### Step 2 — Generate the native iOS project
Expo projects need a "prebuild" step to generate the Xcode project files:

```bash
cd "baseball-v4 2"
npx expo prebuild --clean --platform ios
```

This creates an `ios/` folder. You only need to do this once, or whenever you
change `app.json` (like adding a plugin).

---

### Step 3 — Open in Xcode

```bash
open ios/WildcatsBaseball.xcworkspace
```

**Important: Open the `.xcworkspace` file, NOT the `.xcodeproj` file.**
The workspace includes CocoaPods dependencies (required for BLE to work).

If Xcode asks to install additional components — click Install.

---

### Step 4 — Add Your Apple ID to Xcode

1. In Xcode menu: **Xcode → Settings → Accounts**
2. Click the **+** button → **Apple ID** → sign in with your regular Apple ID
3. Close Settings

---

### Step 5 — Configure App Signing

1. In the left panel, click the blue **WildcatsBaseball** project (top item)
2. Under **TARGETS**, select **WildcatsBaseball**
3. Click the **Signing & Capabilities** tab
4. Check ✅ **Automatically manage signing**
5. Set **Team** to your Apple ID name (e.g. "Jeremy Hsu (Personal Team)")
6. The **Bundle Identifier** is already set to `com.wildcats.baseball.pitchapp`
   — if you get an error that it's taken, change it to something unique like
   `com.yourname.wildcats.baseball`

---

### Step 6 — Connect Your Device & Build

1. Connect iPhone/iPad via USB cable
2. If prompted on the device: tap **Trust This Computer** → enter passcode
3. In Xcode's top bar, click the device picker (where it says "Any iOS Device")
   and select your connected device
4. Press **▶ Run** (or Cmd+R)
5. Xcode will compile and install — first time takes 3-5 minutes
6. When it says "Build Succeeded" the app will open on your device

---

### Step 7 — Trust the Developer Certificate on Your Device

First time only:
1. On iPhone/iPad: **Settings → General → VPN & Device Management**
2. Find your Apple ID email under "Developer App"
3. Tap it → **Trust [your email]** → Trust

The app will now open normally every time.

---

### Step 8 — Open the App Without a Computer

After the first install, the app lives on your device like any other app.
Open it from your home screen anytime — no computer needed.

To update the app after making code changes:
1. Plug in device
2. In Xcode: press ▶ Run (Cmd+R)

**The 7-day limit:** Free Apple IDs can only run developer apps for 7 days.
After 7 days the app will refuse to open. Just plug in, press Run in Xcode,
done in 30 seconds. (Paid Apple Developer account = $99/year = no limit.)

---

## PART 3 — Enable Bluetooth + Connect to ESP32

### Step 1 — Upload the ESP32 sketch

1. Install Arduino IDE: https://www.arduino.cc/en/software (free)
2. In Arduino IDE: **File → Preferences → Additional Boards Manager URLs:**
   ```
   https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
   ```
3. **Tools → Board → Boards Manager** → search "esp32" → Install
4. Install ArduinoJson: **Tools → Manage Libraries** → search "ArduinoJson" → Install
5. Open `esp32/wildcats_esp32.ino` from this project folder
6. **Tools → Board → ESP32 Dev Module** (or your specific board)
7. **Tools → Port** → select your ESP32's COM/serial port
8. Press **Upload** (▶)
9. Open Serial Monitor (Ctrl+Shift+M) — you should see:
   ```
   [ESP32] Wildcats Pitch System starting...
   [BLE] Advertising as "WildcatsPitcher" — waiting for connection
   ```

### Step 2 — Wire ESP32 to Transmitter

Using **PC817 optocouplers** (about $0.10 each):

```
ESP32 3.3V ──────────────────────────── PC817 pin 2 (cathode, K)
ESP32 GPIO 4 ── 220Ω resistor ─────── PC817 pin 1 (anode, A)
PC817 pin 3 (emitter) ─────────────── Transmitter BEEP button contact (-side)
PC817 pin 4 (collector) ───────────── Transmitter BEEP button contact (+side)

(Repeat same circuit for GPIO 5 → PC817 → VIBE button contact)
```

The optocoupler electrically isolates the ESP32 from the transmitter to
protect both devices. When GPIO goes LOW, the optocoupler LED lights up,
the phototransistor conducts, and closes the button contact on the transmitter.

### Step 3 — Enable BLE in the App

Open `contexts/AppContext.tsx` and change line:
```typescript
const BLE_ENABLED = false;
```
to:
```typescript
const BLE_ENABLED = true;
```

Then rebuild and reinstall via Xcode (Step 6 above).

### Step 4 — Pair in the App

1. Open the app → Coach screen → tap ⚙️ Settings
2. Scroll to **BLUETOOTH CONNECTION**
3. Tap **Connect to ESP32**
4. App scans for a BLE device named "WildcatsPitcher" and connects automatically
5. Green "BLE" indicator appears in the game bar = connected ✅

---

## PART 4 — Hardware Summary

```
┌─────────────────────┐         BLE           ┌──────────────────────────┐
│  iPad / iPhone      │ ───────────────────►  │  ESP32 (in transmitter)  │
│  (this app)         │                        │                          │
│  Coach selects      │                        │  GPIO 4 → optocoupler    │
│  pitch + location   │                        │  GPIO 5 → optocoupler    │
│  taps SEND MESSAGE  │                        └──────────┬───────────────┘
└─────────────────────┘                                   │ button contacts
                                                          ▼
                                               ┌──────────────────────────┐
                                               │  Transmitter board       │
                                               │  (original hardware)     │
                                               └──────────┬───────────────┘
                                                          │ RF signal (original)
                                                          ▼
                                               ┌──────────────────────────┐
                                               │  Receiver (worn by       │
                                               │  pitcher on wrist/body)  │
                                               │  BEEPER ✓  VIBRATION ✓   │
                                               │  SHOCK removed ✗         │
                                               └──────────────────────────┘
```

## Signal Encoding

The app sends: `{"p":0,"l":5,"s":0,"i":3}` (base64-encoded over BLE)

| Field | Key | Values |
|-------|-----|--------|
| Pitch | `p` | 0=FASTBALL 1=2-SEAM 2=CHANGEUP 3=SLIDER 4=CURVE 5=OTHER |
| Location | `l` | 1-9 (zone grid), 10=UP, 11=DOWN, 12=OFF PLATE LEFT, 13=OFF PLATE RIGHT |
| Strategy | `s` | 0=none, 1=HOLD, 2=PICK L, 3=PICK R, 4=STEP OFF |
| Intensity | `i` | 1-5 (maps to GPIO pulse duration 50-250ms) |

## Pitch Signal Patterns on Receiver

| Pitch | Beeper Pattern |
|-------|----------------|
| FASTBALL | 1 long pulse |
| 2-SEAM | 2 short pulses |
| CHANGEUP | 3 short pulses |
| SLIDER | 1 short + 1 long |
| CURVE | 1 long + 1 short |
| OTHER | 4 short pulses |

Location is encoded separately on the VIBRATE channel:
- Zones 1-9: that many short vibration pulses
- Direction (10-13): 1 long vibration pulse

---

## Files Changed From Original

| File | What Changed |
|------|-------------|
| `metro.config.js` | Added `unstable_enablePackageExports = true` — **fixes the crash** |
| `package.json` | Added `react-native-ble-plx ^3.1.2` |
| `app.json` | Added BLE permissions (iOS infoPlist + Android permissions + plugin) |
| `contexts/AppContext.tsx` | Updated BLE code for ble-plx v3 API; added hardware comments |
| `constants/types.ts` | Added `ReceiverMode` type + `receiverMode` to `AppSettings` |
| `app/pitcher.tsx` | Changed from "pitcher's display screen" to "Receiver Status" monitor |
| `app/settings.tsx` | Added Receiver Mode picker (beep/vibe/both) + BLE hint |
| `esp32/wildcats_esp32.ino` | **NEW** — Full ESP32 Arduino sketch |

