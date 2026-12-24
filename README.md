# Fantini Cosmi CH180WiFi for Home Assistant

**English** | [Italiano](README.it.md)

**Unofficial** integration for the Fantini Cosmi CH180WiFi programmable thermostat, using the Intelliclima+ cloud.

> **Status:** working on a real CH180WiFi, with values synced both ways between Home Assistant and the Intelliclima+ Android app. Other models are not supported. Automated tests also pass on Home Assistant 2026.2 and 2026.10; setup and commands were also checked on 2026.12.3 with a simulated cloud.

> **Warning:** this is unofficial software that controls a heating system. Read the [disclaimer](#disclaimer) before using it.

## Features

- `climate` entity: off, manual (heat or cool depending on the season), auto; target temperature from 5 to 30 °C in 0.5 °C steps.
- Sensors: temperature, humidity, active setpoint, mode, season, relay, connection, T1/T2/T3, manual and antifreeze temperatures. Only those the thermostat reports a value for are created.
- Raw sensors, disabled by default: firmware, last contact, alarms, Wi-Fi quality.
- [Card](#weekly-program-card) to edit the thermostat's own program and the comfort and economy temperatures.
- Downloadable diagnostics without serial numbers, passwords or Wi-Fi details.

## Requirements

**You need an Intelliclima+ account: the integration does not work without registering**, because it reads and controls the thermostat through the Fantini Cosmi cloud. Before installing it:

1. Download the **Intelliclima+** app and register.
2. Connect the CH180WiFi to your Wi-Fi network and add it to a home in the app.
3. Check that you can control it from the app.
4. Have your **username** (not your email address) and password ready: you will enter them in Home Assistant.

## Installation

**Marketplace (Home Assistant 2026.11 or later):**

1. Settings > Marketplace > **Add from link**.
2. Paste `https://github.com/lucaprv/ha-fantini-cosmi-ch180` and select **Add**. A connected GitHub account is required. If asked for the type, choose Integration.
3. Open the project, install it and restart Home Assistant.

**HACS (before 2026.11):** ⋮ menu > Custom repositories > add the same address, category Integration, then download it and restart.

**Going back to an earlier version:** open the project in the Marketplace, ⋮ menu > **Install another version** (in HACS: Redownload), choose the version and restart. Make a backup first. See the [changelog](CHANGELOG.md) for what changed in each one.

**Manual:** copy `custom_components/fantini_ch180` to `/config/custom_components/` and restart.

Then: Settings > Devices & services > Add integration > **Fantini Cosmi CH180WiFi**. Enter your Intelliclima+ **username** (not your email address) and password.

## Weekly program card

![Weekly program card](docs/images/card-en.png)

The card shows and edits the program **stored in the thermostat**. It is included in the integration: there is nothing else to download and no resource to add.

### Adding it to a dashboard

1. Install or update the integration to version 0.6.0 or later and restart Home Assistant.
2. Reload the page with an empty cache (in the app: close and reopen it).
3. Open the dashboard, tap the pencil, then **Add card**.
4. Open **By card** and search for **CH180**. Or, in **By entity**, choose the thermostat: the card is among the suggestions.
5. Check the selected thermostat and save.

In YAML:

```yaml
type: custom:ch180-program-card
entity: climate.ch180wifi
title: Heating  # optional
```

### Editing the program

1. Choose **Winter** or **Summer** and tap the day to change.
2. Choose **Comfort** (T2), **Economy** (T1) or **Antifreeze** (in summer: Off).
3. Tap or drag across the hours. Each box is half an hour, each row six hours.
4. To use the same periods on other days, select them under **Save the same periods to**.
5. Tap **Save to thermostat**, check the list of days and confirm.
6. Keep the page open: it takes about 30 seconds per day.

Nothing is sent before you confirm. **Undo changes** goes back to the program read from the thermostat.

### Setting the comfort and economy temperatures

1. At the bottom of the card, under **Temperatures**, use **−** and **+** for comfort (T2) and economy (T1), in half-degree steps from 5 to 30 °C.
2. Tap **Save temperatures**, check the values and confirm.
3. Wait for the confirmation: the card reads the values back from the thermostat and reports an error if they don't change.

They apply to every day. In winter comfort must be higher than economy, in summer lower. They can be changed only for the current season. Tested on a real CH180WiFi in winter; summer has not been tested yet.

### Good to know

- The thermostat follows this program only in **auto** mode. If you use the Home Assistant program described below, turn it off: the two conflict.
- The first time, change a single day and compare it with the display.
- If an error appears, check the display before trying again: the change may have arrived anyway.
- If the card is not listed or you see "Custom element doesn't exist", clear the browser or app cache.

## Weekly program run by Home Assistant

`packages/programma_ch180.yaml` contains a weekly program run by Home Assistant. Follow the [guide](docs/weekly-program.md), which also includes the full code and a dashboard card. It does not change the program stored in the thermostat.

### The thermostat's own program (experimental)

The `get_program` and `set_program` actions read and rewrite the program stored in the CH180WiFi. Tested on a real CH180WiFi by changing a single day of the winter program, with display and app in agreement. **Not tested yet:** summer program, several days at once, holiday profile and antifreeze periods. First read the current program and keep the result:

```yaml
action: fantini_ch180.get_program
target:
  entity_id: climate.ch180wifi
data: {}
```

Then change a single day and compare it with the app:

```yaml
action: fantini_ch180.set_program
target:
  entity_id: climate.ch180wifi
data:
  days: [monday]
  comfort: "06:30-08:30, 17:00-22:30"
```

The `set_program_temperatures` action changes comfort (T2) and economy (T1) for the current season:

```yaml
action: fantini_ch180.set_program_temperatures
target:
  entity_id: climate.ch180wifi
data:
  comfort: 20.5
  economy: 17
```

Times are in half-hour steps; everything outside the given periods is economy (T1). It takes about 30 seconds per day (90 at most); the integration then reads the program back and reports an error if it doesn't match. After an error, check the display: the thermostat may have received the change anyway. To use the built-in program, the thermostat must be in auto mode and the Home Assistant program turned off.

## Limitations

- Requires Internet access and the manufacturer's cloud. The API is undocumented and may change.
- The state is updated every 60 seconds.
- Changing the temperature in auto mode switches the thermostat to manual.
- The season can only be changed from the app or the thermostat.
- According to another user, the manufacturer plans updates that may break third-party integrations.

Never post your credentials in issues.

## Android app

[Termo CH180](android/README.md) is this project's unofficial app: it controls the thermostat with an Intelliclima+ account or through Home Assistant, and edits the weekly program.

## Disclaimer

- The software is provided **"as is", without warranties** of any kind, express or implied. Use it at your own risk.
- To the extent permitted by law, the author and contributors are not liable for faults in or damage to the thermostat, boiler, heating system or home, abnormal energy use, loss of heating, frozen pipes, data loss, suspension of the Intelliclima+ account, or any other damage arising from use, misuse or malfunction.
- **This is not a safety device.** Do not use it as the only protection against freezing or overheating, or where a malfunction could endanger people, animals or property. Keep the thermostat's and boiler's own protections active.
- The Internet connection, the manufacturer's cloud or Home Assistant may fail: the thermostat may stay on the last setting it received.
- Use it only with devices and accounts that are yours or that you are authorised to use, and check the terms of the Intelliclima+ service and of your warranty.
- Work on electrical or heating systems must be done by qualified personnel.

Sections 7 and 8 of the Apache-2.0 licence (disclaimer of warranty and limitation of liability) also apply.

## Credits and licence

Developed with the help of Claude, Anthropic's AI assistant, and tested by the author on a real CH180WiFi.

Weekly program format documented by [mrc-labs](https://github.com/ruizmarc/homebridge-intelliclima/issues/4).

Protocol derived from [ruizmarc/homebridge-intelliclima](https://github.com/ruizmarc/homebridge-intelliclima) (Apache-2.0). Licence: Apache-2.0, see `LICENSE` and `NOTICE`.

Independent project, not affiliated with Fantini Cosmi. Trademarks belong to their respective owners.
