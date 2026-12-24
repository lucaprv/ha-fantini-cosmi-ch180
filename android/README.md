# Termo CH180 for Android

**English** | [Italiano](README.it.md)

**Unofficial** app for the Fantini Cosmi CH180WiFi thermostat. It works on its own with an Intelliclima+ account, or through Home Assistant.

![App screens in demo mode](../docs/images/app-en.png)

## Features

- **Sign in** with an Intelliclima+ account, with Home Assistant, or with both and switch between them. There is also a demo that needs no account.
- **Home:** current and target temperature, heating state, humidity; off, manual and auto modes.
- **Weekly program:** read and edit the program stored in the thermostat, for winter, summer and holiday, and the comfort (T2) and economy (T1) temperatures.
- **Settings:** theme, language (Italian and English), refresh interval, keep the screen on, ask before turning off.
- **Guide, disclaimer, privacy, credits and diagnostics** without personal data.
- Made for phones and tablets.

## Requirements

- Android 8 or later, with *Android System WebView* updated from the Play Store.
- A CH180WiFi already added in the official Intelliclima+ app.
- For Home Assistant: this project's [integration](../README.md), version 0.6.0 or later.

## Installation

1. On your phone, download **[termo-ch180-1.1.0.apk](https://github.com/lucaprv/ha-fantini-cosmi-ch180/raw/main/android/apk/termo-ch180-1.1.0.apk)** and open it.
2. If Android asks, allow your browser to install unknown apps. You can remove the permission right afterwards.
3. Open the app, read the disclaimer and choose how to connect.

It is not on the Play Store and does not update by itself. Play Protect may show a warning because the app does not come from the Play Store.

File SHA-256: `1fc44f349a513ff15dc319609cd66899eb3f952c4c95ff3fb04fbb145f8dad75`

## Connecting Home Assistant

1. Choose **Home Assistant** and enter the address, for example `http://192.168.1.10:8123` or the `https://` one you use away from home.
2. Your own Home Assistant sign-in page opens: sign in as usual. The app receives a token, not the password.
3. Or use a long-lived access token created in your Home Assistant profile.

With `http://` data is not encrypted: use it only on your home network. Self-signed HTTPS certificates are not supported.

## Privacy and security

- No data collection, ads, analytics or server of its own. The only permission is Internet access.
- The app talks only to `intelliclima.fantinicosmi.it` and to your own Home Assistant.
- Credentials and tokens are encrypted with an Android Keystore key and excluded from backups. Only the SHA-256 hash of the Intelliclima+ password is stored, but the cloud accepts it in place of the password.

## Limitations

- **Status:** installation, sign-in and changing the comfort and economy temperatures work on a real phone and CH180WiFi. The other commands and the program were tested with a simulated cloud and with a real Home Assistant 2026.12.3 in a test environment.
- No notifications, widgets or background features.
- The season is changed in the official app or on the thermostat. Comfort and economy can be changed only for the current season.
- The first time, change a single day of the program and compare it with the display.

## Building

Open the `android` folder in Android Studio, or:

```bash
cd android
./gradlew assembleDebug
```

Run the logic tests from the main folder with `node --test android/test/*.test.js`.

## Disclaimer

The app is provided "as is", without warranties, and **is not a safety device**. The [project disclaimer](../README.md#disclaimer) and the Apache-2.0 licence apply. It is not affiliated with Fantini Cosmi; trademarks belong to their respective owners.

Developed with the help of Claude, Anthropic's AI assistant. Protocol: [ruizmarc/homebridge-intelliclima](https://github.com/ruizmarc/homebridge-intelliclima). Program format: [mrc-labs](https://github.com/ruizmarc/homebridge-intelliclima/issues/4).
