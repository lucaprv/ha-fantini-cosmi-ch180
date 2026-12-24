# Fantini Cosmi CH180WiFi per Home Assistant

[English](README.md) | **Italiano**

Integrazione **non ufficiale** per il cronotermostato Fantini Cosmi CH180WiFi, tramite il cloud Intelliclima+.

> **Stato:** funzionante su un CH180WiFi reale, con valori sincronizzati nei due sensi tra Home Assistant e l'app Intelliclima+ per Android. Altri modelli non sono supportati. Superati anche i test automatici su Home Assistant 2026.2 e 2026.10; avvio e comandi provati anche su 2026.12.3 con un cloud simulato.

> **Attenzione:** software non ufficiale che comanda un impianto di riscaldamento. Leggi il [disclaimer](#disclaimer) prima di usarlo.

## Funzioni

- Entità `climate`: spento, manuale (caldo o freddo secondo la stagione), automatico; setpoint da 5 a 30 °C a passi di 0,5 °C.
- Sensori: temperatura, umidità, setpoint attivo, modalità, stagione, relè, connessione, temperature T1/T2/T3, manuale e antigelo. Vengono creati solo quelli per cui il termostato invia un valore.
- Sensori grezzi disattivati di base: firmware, ultimo contatto, allarmi, qualità Wi-Fi.
- [Card](#card-del-programma-settimanale) per modificare il programma interno del termostato e le temperature comfort ed economy.
- Diagnostica scaricabile senza seriali, password o dati Wi-Fi.

## Requisiti

**Serve un account Intelliclima+: senza registrazione l'integrazione non funziona**, perché legge e comanda il termostato tramite il cloud di Fantini Cosmi. Prima di installarla:

1. Scarica l'app **Intelliclima+** e registrati.
2. Collega il CH180WiFi alla rete Wi-Fi e aggiungilo a una casa nell'app.
3. Verifica di riuscire a comandarlo dall'app.
4. Tieni a portata di mano **nome utente** (non l'email) e password: sono quelli da inserire in Home Assistant.

## Installazione

**Marketplace (Home Assistant 2026.11 o successivo):**

1. Impostazioni > Marketplace > **Aggiungi dal collegamento**.
2. Incolla `https://github.com/lucaprv/ha-fantini-cosmi-ch180` e tocca **Aggiungi**. Serve un account GitHub collegato. Se viene chiesto il tipo, scegli Integrazione.
3. Apri il progetto, installalo e riavvia Home Assistant.

**HACS (versioni precedenti alla 2026.11):** menu ⋮ > Repository personalizzati > aggiungi lo stesso indirizzo, categoria Integrazione, poi scarica e riavvia.

**Tornare a una versione precedente:** nel Marketplace apri il progetto, menu ⋮ > **Installa un'altra versione** (in HACS: Scarica di nuovo), scegli la versione e riavvia. Prima fai un backup. Le novità di ogni versione sono nel [changelog](CHANGELOG.md).

**Manuale:** copia `custom_components/fantini_ch180` in `/config/custom_components/` e riavvia.

Poi: Impostazioni > Dispositivi e servizi > Aggiungi integrazione > **Fantini Cosmi CH180WiFi**. Inserisci il **nome utente** (non l'email) e la password di Intelliclima+.

## Card del programma settimanale

![Card del programma settimanale](docs/images/card-it.png)

La card mostra e modifica il programma **salvato nel termostato**. È inclusa nell'integrazione: non serve scaricarla a parte né aggiungere risorse.

### Aggiungerla alla dashboard

1. Installa o aggiorna l'integrazione alla versione 0.6.0 o successiva e riavvia Home Assistant.
2. Ricarica la pagina svuotando la cache (nell'app: chiudila e riaprila).
3. Apri la dashboard, tocca la matita, poi **Aggiungi scheda**.
4. Apri **Per scheda** e cerca **CH180**. In alternativa, in **Per entità** scegli il termostato: la card è tra i suggerimenti.
5. Controlla il termostato selezionato e salva.

In YAML:

```yaml
type: custom:ch180-program-card
entity: climate.ch180wifi
title: Riscaldamento  # facoltativo
```

### Modificare il programma

1. Scegli **Inverno** o **Estate** e tocca il giorno da cambiare.
2. Scegli **Comfort** (T2), **Economy** (T1) o **Antigelo** (in estate: Spento).
3. Tocca o trascina sulle ore. Ogni riquadro vale mezz'ora, ogni riga sei ore.
4. Per usare le stesse fasce in altri giorni, selezionali sotto **Salva le stesse fasce anche in**.
5. Tocca **Salva nel termostato**, controlla l'elenco dei giorni e conferma.
6. Lascia aperta la pagina: servono circa 30 secondi per giorno.

Nulla viene inviato prima della conferma. **Annulla modifiche** torna al programma letto dal termostato.

### Impostare le temperature comfort ed economy

1. In fondo alla card, sotto **Temperature**, usa **−** e **+** per comfort (T2) ed economy (T1), a passi di mezzo grado da 5 a 30 °C.
2. Tocca **Salva temperature**, controlla i valori e conferma.
3. Attendi la conferma: la card rilegge i valori dal termostato e segnala un errore se non cambiano.

Valgono per tutti i giorni. In inverno comfort deve essere più alta di economy, in estate più bassa. Si modificano solo per la stagione in uso. Provato su un CH180WiFi reale in inverno; l'estate non è ancora stata provata.

### Da sapere

- Il termostato segue questo programma solo in **automatico**. Se usi il programma di Home Assistant descritto sotto, spegnilo: i due si contrastano.
- La prima volta modifica un solo giorno e confrontalo con il display.
- Se compare un errore, controlla il display prima di riprovare: la modifica potrebbe essere arrivata comunque.
- Se la card non compare nell'elenco o dà "Custom element doesn't exist", svuota la cache del browser o dell'app.

## Programma settimanale gestito da Home Assistant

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

L'azione `set_program_temperatures` cambia comfort (T2) ed economy (T1) per la stagione in uso:

```yaml
action: fantini_ch180.set_program_temperatures
target:
  entity_id: climate.ch180wifi
data:
  comfort: 20.5
  economy: 17
```

Gli orari vanno a passi di mezz'ora; fuori dai periodi indicati vale economy (T1). Servono circa 30 secondi per giorno (al massimo 90 di attesa); al termine il componente rilegge il programma e segnala un errore se non coincide. Dopo un errore controlla il display: il termostato potrebbe aver ricevuto comunque la modifica. Per usare il programma interno il termostato deve essere in automatico e il programma di Home Assistant spento.

## Limiti

- Servono Internet e il cloud del produttore. Le API non sono documentate e possono cambiare.
- Lo stato si aggiorna ogni 60 secondi.
- Cambiare temperatura in automatico porta il termostato in manuale.
- La stagione si cambia solo dall'app o dal termostato.
- Secondo quanto riferito da un altro utente, il produttore prevede aggiornamenti che potrebbero interrompere le integrazioni di terze parti.

Non pubblicare credenziali nelle segnalazioni.

## App Android

[Termo CH180](android/README.it.md) è l'app non ufficiale di questo progetto: controlla il termostato con l'account Intelliclima+ o tramite Home Assistant, e modifica il programma settimanale.

## Disclaimer

- Il software è fornito **"così com'è", senza garanzie** di alcun tipo, esplicite o implicite. Lo usi a tuo rischio.
- Nei limiti consentiti dalla legge, l'autore e i collaboratori non rispondono di guasti o danni a termostato, caldaia, impianto o abitazione, di consumi anomali, mancato riscaldamento, congelamento delle tubazioni, perdita di dati, sospensione dell'account Intelliclima+ o altri danni derivanti dall'uso, dall'uso improprio o dal mancato funzionamento.
- **Non è un dispositivo di sicurezza.** Non usarlo come unica protezione antigelo o contro il surriscaldamento, né dove un malfunzionamento può mettere in pericolo persone, animali o cose. Mantieni attive le protezioni del termostato e della caldaia.
- Internet, il cloud del produttore o Home Assistant possono interrompersi: il termostato può restare sull'ultima impostazione ricevuta.
- Usalo solo con dispositivi e account tuoi, o per cui hai l'autorizzazione, e verifica le condizioni d'uso del servizio Intelliclima+ e della garanzia.
- Gli interventi sull'impianto elettrico o termico spettano a personale qualificato.

Valgono inoltre le sezioni 7 e 8 della licenza Apache-2.0 (esclusione di garanzia e limitazione di responsabilità).

## Crediti e licenza

Sviluppato con l'aiuto di Claude, l'assistente AI di Anthropic, e provato dall'autore su un CH180WiFi reale.

Formato del programma settimanale documentato da [mrc-labs](https://github.com/ruizmarc/homebridge-intelliclima/issues/4).

Protocollo ricavato da [ruizmarc/homebridge-intelliclima](https://github.com/ruizmarc/homebridge-intelliclima) (Apache-2.0). Licenza: Apache-2.0, vedi `LICENSE` e `NOTICE`.

Progetto indipendente, non affiliato a Fantini Cosmi. I marchi appartengono ai rispettivi proprietari.
