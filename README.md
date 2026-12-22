# Fantini Cosmi CH180WiFi per Home Assistant

Integrazione **non ufficiale** per il cronotermostato Fantini Cosmi CH180WiFi, tramite il cloud Intelliclima+.

> **Stato: sperimentale.** Provata con test automatici su un cloud simulato (Home Assistant 2026.2 e 2026.10), non ancora verificata su un termostato reale.

## Funzioni

- Entità `climate`: spento, manuale (caldo o freddo secondo la stagione), automatico; setpoint da 5 a 30 °C a passi di 0,5 °C.
- Sensori: temperatura, umidità, setpoint attivo, modalità, stagione, relè, connessione, temperature T1/T2/T3, manuale e antigelo. Vengono creati solo quelli per cui il termostato invia un valore.
- Sensori grezzi disattivati di base: firmware, ultimo contatto, allarmi, qualità Wi-Fi.
- Diagnostica scaricabile senza seriali, password o dati Wi-Fi.

## Installazione

**HACS:** menu ⋮ > Repository personalizzati > aggiungi `https://github.com/lucaprv/ha-fantini-cosmi-ch180`, categoria Integrazione, poi scarica e riavvia Home Assistant.

**Manuale:** copia `custom_components/fantini_ch180` in `/config/custom_components/` e riavvia.

Poi: Impostazioni > Dispositivi e servizi > Aggiungi integrazione > **Fantini Cosmi CH180WiFi**. Inserisci il **nome utente** (non l'email) e la password di Intelliclima+.

## Programma settimanale

`packages/programma_ch180.yaml` contiene un programma settimanale gestito da Home Assistant. Le istruzioni sono nei commenti del file. Non modifica il programma salvato nel termostato.

## Limiti

- Servono Internet e il cloud del produttore. Le API non sono documentate e possono cambiare.
- Lo stato si aggiorna ogni 60 secondi.
- Cambiare temperatura in automatico porta il termostato in manuale.
- La stagione e il programma interno si modificano solo dall'app o dal termostato.

Non pubblicare credenziali nelle segnalazioni.

## Crediti e licenza

Protocollo ricavato da [ruizmarc/homebridge-intelliclima](https://github.com/ruizmarc/homebridge-intelliclima) (Apache-2.0). Licenza: Apache-2.0, vedi `LICENSE` e `NOTICE`.

Progetto indipendente, non affiliato a Fantini Cosmi. I marchi appartengono ai rispettivi proprietari.
