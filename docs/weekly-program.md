# CH180WiFi weekly program

**English** | [Italiano](programma-settimanale.md)

Home Assistant runs the program and sends the thermostat the right temperature at every time block change. **It does not change the program stored in the CH180WiFi**. For that, see the experimental actions in the [README](../README.md#the-thermostats-own-program-experimental).

Entity names and labels in the code are in Italian. You can translate the `name:` and `alias:` values, but keep the entity IDs unless you change them everywhere.

## How it works

| Situation | Temperature |
|---|---|
| Inside a time block | Comfort, or the block's own temperature |
| Outside the blocks | Economy |
| Thermostat off | No command: it stays off |
| Summer season (`cool`) | No command |

## Installation

1. Enable packages in `configuration.yaml`, if you haven't already. If the `homeassistant:` section already exists, add only the second line:

```yaml
homeassistant:
  packages: !include_dir_named packages
```

2. In Settings > Devices & services > Helpers create a **Schedule** named `Programma riscaldamento` and draw the comfort blocks. The entity must be `schedule.programma_riscaldamento`.
3. Copy [`programma_ch180.yaml`](../packages/programma_ch180.yaml) to `/config/packages/` and replace every `climate.ch180wifi` with your own entity.
4. Check the configuration in Developer tools > YAML and restart Home Assistant.
5. Set the comfort and economy temperatures, then turn on **Programma settimanale attivo** (weekly program active).

## A different temperature for one block

Open the block in the Schedule and enter this as additional data:

```yaml
temperatura: 22
```

That block will use 22 °C instead of the comfort temperature.

## Schedule in YAML (alternative)

You can write the blocks in YAML instead of creating them in the UI, but then they can only be edited in the file. Don't use both methods: the two entities would have the same name.

```yaml
schedule:
  programma_riscaldamento:
    name: Programma riscaldamento
    monday:
      - from: "06:30:00"
        to: "08:30:00"
      - from: "17:00:00"
        to: "22:30:00"
    tuesday:
      - from: "06:30:00"
        to: "08:30:00"
      - from: "17:00:00"
        to: "22:30:00"
    wednesday:
      - from: "06:30:00"
        to: "08:30:00"
      - from: "17:00:00"
        to: "22:30:00"
    thursday:
      - from: "06:30:00"
        to: "08:30:00"
      - from: "17:00:00"
        to: "22:30:00"
    friday:
      - from: "06:30:00"
        to: "08:30:00"
      - from: "17:00:00"
        to: "22:30:00"
    saturday:
      - from: "08:00:00"
        to: "19:00:00"
      - from: "19:00:00"
        to: "23:00:00"
        data:
          temperatura: 21.5
    sunday:
      - from: "08:00:00"
        to: "19:00:00"
      - from: "19:00:00"
        to: "23:00:00"
        data:
          temperatura: 21.5
```

## Dashboard card

```yaml
type: entities
title: Heating
entities:
  - entity: climate.ch180wifi
  - entity: input_boolean.programma_ch180
    name: Program active
  - entity: input_number.ch180_comfort
    name: Comfort
  - entity: input_number.ch180_economy
    name: Economy
  - entity: schedule.programma_riscaldamento
    name: Comfort block
  - type: attribute
    entity: schedule.programma_riscaldamento
    attribute: next_event
    name: Next change
    format: datetime
```

Editing the blocks requires an administrator user.

## Full code

Reference copy of `packages/programma_ch180.yaml`:

```yaml
# Programma settimanale del CH180WiFi gestito da Home Assistant.
# Salvare in /config/packages/ (serve "packages: !include_dir_named packages"
# sotto "homeassistant:" in configuration.yaml).
# Prima creare dall'interfaccia l'aiutante "Pianificazione" chiamato
# "Programma riscaldamento" -> schedule.programma_riscaldamento
# Sostituire climate.ch180wifi con il nome della propria entità.

input_boolean:
  programma_ch180:
    name: Programma settimanale attivo
    icon: mdi:calendar-clock

input_number:
  ch180_comfort:
    name: Temperatura comfort
    min: 15
    max: 25
    step: 0.5
    unit_of_measurement: "°C"
    icon: mdi:sun-thermometer
  ch180_economy:
    name: Temperatura economy
    min: 10
    max: 22
    step: 0.5
    unit_of_measurement: "°C"
    icon: mdi:weather-night

automation:
  - id: ch180_programma_settimanale
    alias: CH180 - Programma settimanale
    mode: queued
    triggers:
      - trigger: state
        entity_id:
          - schedule.programma_riscaldamento
          - input_boolean.programma_ch180
          - input_number.ch180_comfort
          - input_number.ch180_economy
      # Termostato riacceso o di nuovo raggiungibile
      - trigger: state
        entity_id: climate.ch180wifi
        from: ["off", unavailable, unknown]
    conditions:
      - condition: state
        entity_id: input_boolean.programma_ch180
        state: "on"
      - condition: state
        entity_id: schedule.programma_riscaldamento
        state: ["on", "off"]
      # Se è spento resta spento; in estate (cool) non interviene
      - condition: state
        entity_id: climate.ch180wifi
        state: [heat, auto]
    actions:
      - variables:
          # Una fascia può avere una temperatura propria: dato "temperatura"
          obiettivo: >-
            {% if is_state('schedule.programma_riscaldamento', 'on') %}
              {{ state_attr('schedule.programma_riscaldamento', 'temperatura')
                 | float(states('input_number.ch180_comfort') | float(20)) }}
            {% else %}
              {{ states('input_number.ch180_economy') | float(17) }}
            {% endif %}
      - condition: template
        value_template: >-
          {{ not is_state('climate.ch180wifi', 'heat')
             or state_attr('climate.ch180wifi', 'temperature') | float(0)
                != obiettivo | float }}
      - action: climate.set_temperature
        target:
          entity_id: climate.ch180wifi
        data:
          temperature: "{{ obiettivo | float }}"
          hvac_mode: heat
```

## Good to know

- The thermostat runs in **manual** mode. If you set it to auto, it goes back to manual at the next block change.
- A temperature set by hand lasts until the next block change.
- To use the CH180WiFi's built-in program, turn off **Programma settimanale attivo** and set the thermostat to auto.
- If Home Assistant, the Internet or the cloud stops working, the last temperature set remains. Read the [disclaimer](../README.md#disclaimer).

## Troubleshooting

- **The temperature never changes:** check that **Programma settimanale attivo** is on, the thermostat is not off and the entity names are right. The traces of the *CH180 - Programma settimanale* automation show which condition stopped it.
- **Nothing happens right after turning it on:** if the temperature is already right and the thermostat is in manual mode, no command is sent.
