# Termo CH180 per Android

[English](README.md) | **Italiano**

App **non ufficiale** per il cronotermostato Fantini Cosmi CH180WiFi. Funziona da sola con l'account Intelliclima+ oppure tramite Home Assistant.

![Schermate dell'app in modalità demo](../docs/images/app-it.png)

## Funzioni

- **Accesso** con account Intelliclima+, con Home Assistant o con entrambi, passando dall'uno all'altro. C'è anche una demo senza account.
- **Casa:** temperatura attuale e impostata, stato del riscaldamento, umidità; modalità spento, manuale e automatico.
- **Programma settimanale:** lettura e modifica del programma salvato nel termostato, per inverno, estate e vacanza, e delle temperature comfort (T2) ed economy (T1).
- **Impostazioni:** tema, lingua (italiano e inglese), frequenza di aggiornamento, schermo sempre acceso, conferma prima di spegnere.
- **Guida, disclaimer, privacy, crediti e diagnostica** senza dati personali.
- Adatta a telefoni e tablet.

## Requisiti

- Android 8 o successivo, con *Android System WebView* aggiornato dal Play Store.
- Un CH180WiFi già aggiunto nell'app ufficiale Intelliclima+.
- Per Home Assistant: l'[integrazione](../README.it.md) di questo progetto, versione 0.6.0 o successiva.

## Installazione

1. Dal telefono scarica **[termo-ch180-1.1.0.apk](https://github.com/lucaprv/ha-fantini-cosmi-ch180/raw/main/android/apk/termo-ch180-1.1.0.apk)** e aprilo.
2. Se Android lo chiede, consenti al browser di installare app sconosciute. Puoi togliere il permesso subito dopo.
3. Apri l'app, leggi il disclaimer e scegli come collegarti.

Non è sul Play Store e non si aggiorna da sola. Play Protect può mostrare un avviso, perché l'app non proviene dal Play Store.

SHA-256 del file: `1fc44f349a513ff15dc319609cd66899eb3f952c4c95ff3fb04fbb145f8dad75`

## Collegare Home Assistant

1. Scegli **Home Assistant** e scrivi l'indirizzo, per esempio `http://192.168.1.10:8123` o quello `https://` che usi da fuori casa.
2. Si apre la pagina di accesso del tuo Home Assistant: entra come sempre. L'app riceve un token, non la password.
3. In alternativa usa un token di lunga durata, creato nel tuo profilo di Home Assistant.

Con `http://` i dati viaggiano in chiaro: usalo solo nella rete di casa. I certificati HTTPS autofirmati non sono supportati.

## Privacy e sicurezza

- Nessuna raccolta dati, pubblicità, statistica o server proprio. L'unico permesso è l'accesso a Internet.
- L'app comunica solo con `intelliclima.fantinicosmi.it` e con il tuo Home Assistant.
- Credenziali e token sono cifrati con una chiave dell'Android Keystore ed esclusi dai backup. Della password Intelliclima+ viene salvata solo l'impronta SHA-256, che però il cloud accetta al suo posto.

## Limiti

- **Stato:** installazione, accesso e modifica delle temperature comfort ed economy funzionano su un telefono e un CH180WiFi reali. Gli altri comandi e il programma sono stati provati con un cloud simulato e con un vero Home Assistant 2026.12.3 in ambiente di prova.
- Nessuna notifica, widget o funzione in background.
- La stagione si cambia dall'app ufficiale o dal termostato. Comfort ed economy si modificano solo per la stagione in uso.
- La prima volta modifica un solo giorno del programma e confrontalo con il display.

## Compilare

Apri la cartella `android` con Android Studio, oppure:

```bash
cd android
./gradlew assembleDebug
```

I test della logica si avviano dalla cartella principale con `node --test android/test/*.test.js`.

## Disclaimer

L'app è fornita "così com'è", senza garanzie, e **non è un dispositivo di sicurezza**. Valgono il [disclaimer del progetto](../README.it.md#disclaimer) e la licenza Apache-2.0. Non è affiliata a Fantini Cosmi; i marchi appartengono ai rispettivi proprietari.

Sviluppata con l'aiuto di Claude, l'assistente AI di Anthropic. Protocollo: [ruizmarc/homebridge-intelliclima](https://github.com/ruizmarc/homebridge-intelliclima). Formato del programma: [mrc-labs](https://github.com/ruizmarc/homebridge-intelliclima/issues/4).
