# Fantini Cosmi CH180WiFi for Home Assistant

**English** | [Italiano](README.it.md)

**Unofficial** integration for the Fantini Cosmi CH180WiFi programmable thermostat, using the Intelliclima+ cloud.

> **Status:** working on a real CH180WiFi, with values synced both ways between Home Assistant and the Intelliclima+ Android app. Other models are not supported. Automated tests also pass on Home Assistant 2026.2 and 2026.10.

> **Warning:** this is unofficial software that controls a heating system. Read the [disclaimer](#disclaimer) before using it.

## Features

- `climate` entity: off, manual (heat or cool depending on the season), auto; target temperature from 5 to 30 °C in 0.5 °C steps.
- Sensors: temperature, humidity, active setpoint, mode, season, relay, connection, T1/T2/T3, manual and antifreeze temperatures. Only those the thermostat reports a value for are created.
- Raw sensors, disabled by default: firmware, last contact, alarms, Wi-Fi quality.
- Downloadable diagnostics without serial numbers, passwords or Wi-Fi details.

## Installation

**HACS:** ⋮ menu > Custom repositories > add `https://github.com/lucaprv/ha-fantini-cosmi-ch180`, category Integration, then download it and restart Home Assistant.

**Manual:** copy `custom_components/fantini_ch180` to `/config/custom_components/` and restart.

Then: Settings > Devices & services > Add integration > **Fantini Cosmi CH180WiFi**. Enter your Intelliclima+ **username** (not your email address) and password.

## Weekly program

`packages/programma_ch180.yaml` contains a weekly program run by Home Assistant. Follow the [guide](docs/weekly-program.md), which also includes the full code and a dashboard card. It does not change the program stored in the thermostat.

## Limitations

- Requires Internet access and the manufacturer's cloud. The API is undocumented and may change.
- The state is updated every 60 seconds.
- Changing the temperature in auto mode switches the thermostat to manual.
- The season and the built-in program can only be changed from the app or the thermostat.

Never post your credentials in issues.

## Disclaimer

- The software is provided **"as is", without warranties** of any kind, express or implied. Use it at your own risk.
- To the extent permitted by law, the author and contributors are not liable for faults in or damage to the thermostat, boiler, heating system or home, abnormal energy use, loss of heating, frozen pipes, data loss, suspension of the Intelliclima+ account, or any other damage arising from use, misuse or malfunction.
- **This is not a safety device.** Do not use it as the only protection against freezing or overheating, or where a malfunction could endanger people, animals or property. Keep the thermostat's and boiler's own protections active.
- The Internet connection, the manufacturer's cloud or Home Assistant may fail: the thermostat may stay on the last setting it received.
- Use it only with devices and accounts that are yours or that you are authorised to use, and check the terms of the Intelliclima+ service and of your warranty.
- Work on electrical or heating systems must be done by qualified personnel.

Sections 7 and 8 of the Apache-2.0 licence (disclaimer of warranty and limitation of liability) also apply.

## Credits and licence

Protocol derived from [ruizmarc/homebridge-intelliclima](https://github.com/ruizmarc/homebridge-intelliclima) (Apache-2.0). Licence: Apache-2.0, see `LICENSE` and `NOTICE`.

Independent project, not affiliated with Fantini Cosmi. Trademarks belong to their respective owners.
