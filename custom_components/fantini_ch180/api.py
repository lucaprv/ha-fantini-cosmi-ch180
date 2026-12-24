"""Client per il cloud Intelliclima+ (API non documentata).

Protocollo CH180WiFi ricavato da ruizmarc/homebridge-intelliclima
(licenza Apache-2.0), riscritto in Python per Home Assistant.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from typing import Any
from urllib.parse import quote
import uuid

import aiohttp
from yarl import URL

from .const import (
    API_URL,
    COMMAND_DELAY,
    PROGRAM_POLL,
    PROGRAM_TIMEOUT,
    SUPPORTED_MODELS,
)
from .program import day_frames, parse_programs

_LOGGER = logging.getLogger(__name__)

MODE_MANUAL = 0
MODE_AUTO = 1
MODE_HOLIDAY = 2
MODE_JOLLY = 3
MODE_OFF = 4

PRE_MODE_FRAME = "2600000000"


class CloudError(Exception):
    """Errore del cloud o risposta inattesa."""


class AuthError(CloudError):
    """Nome utente o password errati."""


def mode_frame(mode: int, season: int, zone: int) -> str:
    """Comando di cambio modalità."""
    return f"1B0{mode}0{season}00{zone:X}0"


def temperature_frame(celsius: float, season: int, zone: int) -> str:
    """Comando di setpoint manuale: gradi e decimi in due byte distinti."""
    whole, tenths = divmod(round(celsius * 10), 10)
    return f"0C{whole:02X}{tenths:02X}0{season}{zone:X}0"


def presets_command(
    economy: float,
    comfort: float,
    season: int,
    zone: int,
    old_economy: float | None,
    old_comfort: float | None,
) -> str:
    """Comando per T1 (economy) e T2 (comfort), come lo compone l'app ufficiale.

    In inverno T1 < T2, in estate T2 < T1: i due valori partono nell'ordine che
    mantiene questa regola anche tra un comando e l'altro.
    """
    t1 = "03" + temperature_frame(economy, season, zone)[2:]
    t2 = "06" + temperature_frame(comfort, season, zone)[2:]
    if season == 0:
        t2_first = old_comfort is not None and economy >= old_comfort
    else:
        t2_first = old_economy is None or comfort < old_economy
    return ",".join(["TEMPS", *((t2, t1) if t2_first else (t1, t2))])


def describe_answer(data: Any) -> str:
    """Riassume una risposta per i messaggi d'errore, senza dati personali."""
    if not isinstance(data, dict):
        return f"risposta di tipo {type(data).__name__}"
    parts = [f"{key}={str(data[key])[:60]}" for key in ("status", "error") if key in data]
    return ", ".join(parts) or "campi: " + ", ".join(sorted(map(str, data)))[:120]


class IntelliclimaClient:
    """Sessione verso il cloud."""

    def __init__(
        self, session: aiohttp.ClientSession, username: str, password: str
    ) -> None:
        self._session = session
        self._username = username
        self._password = password
        self._token = ""
        self._user_id = ""
        self._ids: list[str] = []
        self._lock = asyncio.Lock()
        self._program_lock = asyncio.Lock()

    async def _request(self, path: str, body: Any = None, auth: bool = True) -> Any:
        headers = {}
        if auth:
            headers = {
                "Token": self._token,
                "Tokenid": self._user_id,
                "Reqid": "xxx",
            }
        try:
            async with asyncio.timeout(20):
                async with self._session.post(
                    URL(API_URL + path, encoded=True), json=body, headers=headers
                ) as resp:
                    if resp.status in (401, 403):
                        raise CloudError("Sessione rifiutata")
                    resp.raise_for_status()
                    return json.loads(await resp.text())
        except (aiohttp.ClientError, TimeoutError, ValueError) as err:
            # Il percorso di login contiene l'hash della password: non esporlo.
            raise CloudError(f"Cloud non raggiungibile ({type(err).__name__})") from None

    async def _post(self, path: str, body: Any = None, auth: bool = True) -> dict:
        data = await self._request(path, body, auth)
        if not isinstance(data, dict):
            raise CloudError("Risposta inattesa")
        return data

    async def _login(self) -> None:
        digest = hashlib.sha256(self._password.encode()).hexdigest()
        data = await self._post(
            f"user/login/{quote(self._username, safe='')}/{digest}",
            {
                "manufacturer": "Home Assistant",
                "model": "Home Assistant",
                "platform": "Home Assistant",
                "version": "1.0.0",
                "serial": "unknown",
                "uuid": str(uuid.uuid4()).upper(),
                "language": "english",
            },
            auth=False,
        )
        if data.get("status") != "OK":
            if data.get("error") in ("NO_USERNAME", "NO_PASSWORD"):
                raise AuthError("Credenziali errate")
            raise CloudError("Accesso rifiutato dal cloud")
        if not data.get("token") or not data.get("id"):
            raise CloudError("Accesso senza token")
        self._token = str(data["token"])
        self._user_id = str(data["id"])

        homes = await self._post(f"casa/elenco2/{self._user_id}")
        houses = homes.get("houses")
        if homes.get("status") != "OK":
            raise CloudError("Elenco case non disponibile")
        ids: list[str] = []
        for devices in houses.values() if isinstance(houses, dict) else []:
            for device in devices:
                dev_id = str(device.get("id", ""))
                if dev_id.isdigit() and int(dev_id) > 0 and dev_id not in ids:
                    ids.append(dev_id)
        self._ids = ids

    async def _read(self) -> dict[str, dict]:
        found: dict[str, dict] = {}
        for dev_id in self._ids:
            data = await self._post(
                "sync/cronos380",
                {
                    "IDs": dev_id,
                    "ECOs": "",
                    "includi_eco": True,
                    "includi_ledot": True,
                },
            )
            if data.get("status") != "OK" or not isinstance(data.get("data"), list):
                raise CloudError("Lettura non riuscita")
            for item in data["data"]:
                model = item.get("model")
                if isinstance(model, str):
                    try:
                        model = json.loads(model)
                    except ValueError:
                        model = None
                name = str(model.get("modello", "")) if isinstance(model, dict) else ""
                if name.lower() in SUPPORTED_MODELS and item.get("crono_sn"):
                    found[str(item["crono_sn"])] = item
                else:
                    _LOGGER.debug("Dispositivo ignorato, modello: %s", name or "?")
        return found

    async def read(self) -> dict[str, dict]:
        """Legge i termostati; se la sessione è scaduta rifà il login una volta."""
        async with self._lock:
            if self._token:
                try:
                    return await self._read()
                except CloudError:
                    _LOGGER.debug("Lettura fallita, rinnovo la sessione")
            await self._login()
            return await self._read()

    async def _send(self, serial: str, frame: str) -> None:
        path = f"crono/send/{quote(serial, safe='')}/{frame}"
        if self._token:
            try:
                if (await self._post(path)).get("status") == "OK":
                    return
            except CloudError:
                pass
            _LOGGER.debug("Comando rifiutato, rinnovo la sessione")
        await self._login()
        if (await self._post(path)).get("status") != "OK":
            raise CloudError("Comando non accettato")

    async def set_manual(
        self, serial: str, celsius: float, season: int, zone: int
    ) -> None:
        """Imposta il setpoint e passa in manuale."""
        async with self._lock:
            await self._send(serial, temperature_frame(celsius, season, zone))
            await asyncio.sleep(COMMAND_DELAY)
            await self._send(serial, mode_frame(MODE_MANUAL, season, zone))

    async def set_mode(self, serial: str, mode: int, season: int, zone: int) -> None:
        """Passa in automatico o spento."""
        async with self._lock:
            await self._send(serial, PRE_MODE_FRAME)
            await self._send(serial, mode_frame(mode, season, zone))

    async def set_presets(self, serial: str, command: str) -> None:
        """Invia T1 e T2."""
        async with self._lock:
            await self._send(serial, command)

    async def _program_call(
        self, step: str, path: str, body: Any = None, any_status: bool = False
    ) -> Any:
        """Chiamata ai programmi, con un solo rinnovo della sessione.

        Con any_status la risposta è restituita qualunque sia lo stato: durante
        l'attesa della conferma il cloud usa stati non documentati.
        """
        detail = "nessuna risposta"
        async with self._lock:
            for attempt in range(2):
                if attempt or not self._token:
                    await self._login()
                try:
                    data = await self._request(path, body)
                except CloudError as err:
                    detail = str(err)
                    continue
                status = data.get("status") if isinstance(data, dict) else None
                if any_status or status in (None, "OK"):
                    return data
                detail = describe_answer(data)
        raise CloudError(f"{step}: {detail}")

    async def read_program(self, dev_id: str, season: int) -> Any:
        """Legge il programma salvato, nella forma restituita dal cloud."""
        return await self._program_call("lettura", f"programs2/list/{dev_id}/{season}")

    async def write_program_day(
        self,
        serial: str,
        dev_id: str,
        levels: list[int],
        day: int,
        season: int,
        zone: int,
        name: str,
    ) -> None:
        """Scrive un giorno e attende la conferma del termostato."""
        frames = day_frames(levels, day, season, zone)
        async with self._program_lock:
            await self._program_call(
                "invio al termostato",
                "programs2/changetocrono/",
                {"serial": serial, "comandi": ",".join(["PROGS", *frames])},
            )
            last = "nessuna risposta"
            try:
                async with asyncio.timeout(PROGRAM_TIMEOUT):
                    while True:
                        await asyncio.sleep(PROGRAM_POLL)
                        data = await self._program_call(
                            "attesa conferma",
                            f"programs2/changecheck/{quote(serial, safe='')}",
                            any_status=True,
                        )
                        answer = json.dumps(data)
                        last = describe_answer(data)
                        if "PROGERROR" in answer:
                            raise CloudError("Il termostato ha rifiutato il programma")
                        if "PROGOK" in answer:
                            break
            except TimeoutError:
                raise CloudError(
                    "Nessuna conferma dal termostato, che potrebbe comunque aver "
                    f"ricevuto il programma. Ultima risposta: {last}"
                ) from None
            # Allinea il programma mostrato dall'app.
            await self._program_call(
                "aggiornamento dell'app",
                "programs2/changedaytodb/",
                {
                    "uid": f"{dev_id}-{season}-{day}",
                    # Il cloud conserva i livelli come testo: "1", "2"...
                    "profile": json.dumps(
                        [str(level) for level in levels], separators=(",", ":")
                    ),
                    "name": name,
                },
            )
            saved = parse_programs(await self.read_program(dev_id, season)).get(day)
            if saved is None or saved["levels"] != levels:
                raise CloudError(
                    "Il termostato ha confermato, ma l'app mostra un programma diverso"
                )
