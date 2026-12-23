# Fantini Cosmi CH180WiFi per Home Assistant

[English](README.md) | **Italiano**

Integrazione **non ufficiale** per il cronotermostato Fantini Cosmi CH180WiFi, tramite il cloud Intelliclima+.

> **Stato:** funzionante su un CH180WiFi reale, con valori sincronizzati nei due sensi tra Home Assistant e l'app Intelliclima+ per Android. Altri modelli non sono supportati. Superati anche i test automatici su Home Assistant 2026.2 e 2026.10; avvio e comandi provati anche su 2026.12.3 con un cloud simulato.

> **Attenzione:** software non ufficiale che comanda un impianto di riscaldamento. Leggi il [disclaimer](#disclaimer) prima di usarlo.

## Funzioni

- Entità `climate`: spento, manuale (caldo o freddo secondo la stagione), automatico; setpoint da 5 a 30 °C a passi di 0,5 °C.
- Sensori: temperatura, umidità, setpoint attivo, modalità, stagione, relè, connessione, temperature T1/T2/T3, manuale e antigelo. Vengono creati solo quelli per cui il termostato invia un valore.
- Sensori grezzi disattivati di base: firmware, ultimo contatto, allarmi, qualità Wi-Fi.
- Diagnostica scaricabile senza seriali, password o dati Wi-Fi.

## Installazione

**HACS:** menu ⋮ > Repository personalizzati > aggiungi `https://github.com/lucaprv/ha-fantini-cosmi-ch180`, categoria Integrazione, poi scarica e riavvia Home Assistant.

**Versioni precedenti:** in HACS apri l'integrazione, menu ⋮ > Scarica di nuovo, poi scegli la versione e riavvia Home Assistant. Le novità di ogni versione sono nel [changelog](CHANGELOG.md).

**Manuale:** copia `custom_components/fantini_ch180` in `/config/custom_components/` e riavvia.

Poi: Impostazioni > Dispositivi e servizi > Aggiungi integrazione > **Fantini Cosmi CH180WiFi**. Inserisci il **nome utente** (non l'email) e la password di Intelliclima+.

## Programma settimanale

`packages/programma_ch180.yaml` contiene un programma settimanale gestito da Home Assistant. Segui la [guida](docs/programma-settimanale.md), che contiene anche il codice completo e una scheda per la dashboard. Non modifica il programma salvato nel termostato.

### Programma interno del termostato (sperimentale)

Le azioni `get_program` e `set_program` leggono e riscrivono il programma salvato nel CH180WiFi. Provato su un CH180WiFi reale modificando un singolo giorno del programma invernale, con display e app allineati. **Non ancora provati:** programma estivo, più giorni insieme, profilo vacanza e fasce antigelo. Prima leggi il programma attuale e conserva il risultato:

```yaml
action: fantini_ch180.get_program
target:
  entity_id: climate.ch180wifi
data: {}
```

Poi modifica un solo giorno e confrontalo con l'app:

```yaml
action: fantini_ch180.set_program
target:
  entity_id: climate.ch180wifi
data:
  days: [monday]
  comfort: "06:30-08:30, 17:00-22:30"
```

Gli orari vanno a passi di mezz'ora; fuori dai periodi indicati vale economy (T1). Servono circa 30 secondi per giorno (al massimo 90 di attesa); al termine il componente rilegge il programma e segnala un errore se non coincide. Dopo un errore controlla il display: il termostato potrebbe aver ricevuto comunque la modifica. Per usare il programma interno il termostato deve essere in automatico e il programma di Home Assistant spento.

## Limiti

- Servono Internet e il cloud del produttore. Le API non sono documentate e possono cambiare.
- Lo stato si aggiorna ogni 60 secondi.
- Cambiare temperatura in automatico porta il termostato in manuale.
- La stagione si cambia solo dall'app o dal termostato.
- Secondo quanto riferito da un altro utente, il produttore prevede aggiornamenti che potrebbero interrompere le integrazioni di terze parti.

Non pubblicare credenziali nelle segnalazioni.

## Disclaimer

- Il software è fornito **"così com'è", senza garanzie** di alcun tipo, esplicite o implicite. Lo usi a tuo rischio.
- Nei limiti consentiti dalla legge, l'autore e i collaboratori non rispondono di guasti o danni a termostato, caldaia, impianto o abitazione, di consumi anomali, mancato riscaldamento, congelamento delle tubazioni, perdita di dati, sospensione dell'account Intelliclima+ o altri danni derivanti dall'uso, dall'uso improprio o dal mancato funzionamento.
- **Non è un dispositivo di sicurezza.** Non usarlo come unica protezione antigelo o contro il surriscaldamento, né dove un malfunzionamento può mettere in pericolo persone, animali o cose. Mantieni attive le protezioni del termostato e della caldaia.
- Internet, il cloud del produttore o Home Assistant possono interrompersi: il termostato può restare sull'ultima impostazione ricevuta.
- Usalo solo con dispositivi e account tuoi, o per cui hai l'autorizzazione, e verifica le condizioni d'uso del servizio Intelliclima+ e della garanzia.
- Gli interventi sull'impianto elettrico o termico spettano a personale qualificato.

Valgono inoltre le sezioni 7 e 8 della licenza Apache-2.0 (esclusione di garanzia e limitazione di responsabilità).

## Crediti e licenza

Formato del programma settimanale documentato da [mrc-labs](https://github.com/ruizmarc/homebridge-intelliclima/issues/4).

Protocollo ricavato da [ruizmarc/homebridge-intelliclima](https://github.com/ruizmarc/homebridge-intelliclima) (Apache-2.0). Licenza: Apache-2.0, vedi `LICENSE` e `NOTICE`.

Progetto indipendente, non affiliato a Fantini Cosmi. I marchi appartengono ai rispettivi proprietari.
