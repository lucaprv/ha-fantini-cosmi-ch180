# Programma settimanale del CH180WiFi

[English](weekly-program.md) | **Italiano**

Il programma è gestito da Home Assistant, che invia al termostato la temperatura giusta a ogni cambio di fascia. **Non modifica il programma salvato nel CH180WiFi**. Per quello vedi le azioni sperimentali nel [README](../README.it.md#programma-interno-del-termostato-sperimentale).

## Come funziona

| Situazione | Temperatura |
|---|---|
| Dentro una fascia | Comfort, oppure quella propria della fascia |
| Fuori dalle fasce | Economy |
| Termostato spento | Nessun comando: resta spento |
| Stagione estiva (`cool`) | Nessun comando |

## Installazione

1. In `configuration.yaml` abilita i package, se non l'hai già fatto. Se la sezione `homeassistant:` esiste già, aggiungi solo la seconda riga:

```yaml
homeassistant:
  packages: !include_dir_named packages
```

2. In Impostazioni > Dispositivi e servizi > Aiutanti crea una **Pianificazione** chiamata `Programma riscaldamento` e disegna le fasce di comfort. L'entità deve chiamarsi `schedule.programma_riscaldamento`.
3. Copia [`programma_ch180.yaml`](../packages/programma_ch180.yaml) in `/config/packages/` e sostituisci ovunque `climate.ch180wifi` con la tua entità.
4. Verifica la configurazione in Strumenti per sviluppatori > YAML e riavvia Home Assistant.
5. Imposta le temperature comfort ed economy, poi accendi **Programma settimanale attivo**.

## Una temperatura diversa per una fascia

Apri la fascia nella Pianificazione e, nei dati aggiuntivi, scrivi:

```yaml
temperatura: 22
```

Quella fascia userà 22 °C al posto della temperatura comfort.

## Pianificazione in YAML (alternativa)

Puoi scrivere le fasce in YAML invece di crearle dall'interfaccia, ma poi si modificano solo dal file. Non usare entrambi i metodi: le due entità avrebbero lo stesso nome.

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

## Scheda per la dashboard

```yaml
type: entities
title: Riscaldamento
entities:
  - entity: climate.ch180wifi
  - entity: input_boolean.programma_ch180
    name: Programma attivo
  - entity: input_number.ch180_comfort
    name: Comfort
  - entity: input_number.ch180_economy
    name: Economy
  - entity: schedule.programma_riscaldamento
    name: Fascia comfort
  - type: attribute
    entity: schedule.programma_riscaldamento
    attribute: next_event
    name: Prossimo cambio
    format: datetime
```

Per modificare le fasce serve un utente amministratore.

## Codice completo

Copia di riferimento di `packages/programma_ch180.yaml`:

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

## Da sapere

- Il termostato lavora in **manuale**. Se lo metti in automatico, al cambio di fascia successivo torna in manuale.
- Una temperatura impostata a mano vale fino al cambio di fascia successivo.
- Per usare il programma interno del CH180WiFi, spegni **Programma settimanale attivo** e metti il termostato in automatico.
- Se Home Assistant, Internet o il cloud si fermano, resta l'ultima temperatura impostata. Leggi il [disclaimer](../README.it.md#disclaimer).

## Se non funziona

- **Nessun cambio di temperatura:** controlla che **Programma settimanale attivo** sia acceso, il termostato non sia spento e i nomi delle entità siano giusti. Le tracce dell'automazione *CH180 - Programma settimanale* mostrano quale condizione l'ha fermata.
- **Appena attivato non succede nulla:** se la temperatura è già quella giusta e il termostato è in manuale, non viene inviato alcun comando.
