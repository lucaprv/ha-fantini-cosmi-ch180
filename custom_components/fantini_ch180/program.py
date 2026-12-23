"""Programma settimanale salvato nel CH180WiFi.

Formato documentato da mrc-labs in ruizmarc/homebridge-intelliclima, issue 4.
Un giorno ha 48 fasce da mezz'ora: 0 antigelo (spento in estate),
1 economy (T1), 2 comfort (T2).
"""

from __future__ import annotations

import json
import re
from typing import Any

SLOTS = 48
FROST, ECONOMY, COMFORT = 0, 1, 2
LEVEL_NAMES = {FROST: "antifreeze", ECONOMY: "economy", COMFORT: "comfort"}
DAYS = {
    "monday": 1,
    "tuesday": 2,
    "wednesday": 3,
    "thursday": 4,
    "friday": 5,
    "saturday": 6,
    "sunday": 7,
    "holiday": 8,
}
SEASONS = {"winter": 0, "summer": 1}

_PERIOD = re.compile(r"(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})")


def _slot(hours: str, minutes: str) -> int:
    if minutes not in ("00", "30"):
        raise ValueError("gli orari devono finire con :00 o :30")
    slot = int(hours) * 2 + (minutes == "30")
    if slot > SLOTS:
        raise ValueError("orario oltre le 24:00")
    return slot


def parse_periods(text: str) -> list[tuple[int, int]]:
    """Legge "06:30-08:30, 17:00-22:30"."""
    periods = []
    for part in filter(None, (piece.strip() for piece in (text or "").split(","))):
        match = _PERIOD.fullmatch(part)
        if not match:
            raise ValueError(f"periodo non valido: {part}")
        start, end = _slot(*match.group(1, 2)), _slot(*match.group(3, 4))
        if start >= end:
            raise ValueError(f"la fine deve seguire l'inizio nello stesso giorno: {part}")
        periods.append((start, end))
    return periods


def build_levels(comfort: str, antifreeze: str = "") -> list[int]:
    """Costruisce le 48 fasce; dove non è indicato nulla vale economy."""
    levels = [ECONOMY] * SLOTS
    for text, level in ((comfort, COMFORT), (antifreeze, FROST)):
        for start, end in parse_periods(text):
            if any(value != ECONOMY for value in levels[start:end]):
                raise ValueError("periodi sovrapposti")
            levels[start:end] = [level] * (end - start)
    return levels


def day_frames(levels: list[int], day: int, season: int, zone: int) -> list[str]:
    """Sei comandi da quattro ore, 2 bit per fascia, la prima nei bit bassi."""
    if len(levels) != SLOTS or any(level not in LEVEL_NAMES for level in levels):
        raise ValueError("programma non valido")
    frames = []
    for block in range(6):
        data = ""
        for start in (block * 8, block * 8 + 4):
            byte = sum(levels[start + i] << (2 * i) for i in range(4))
            data += f"{byte:02X}"
        frames.append(f"36{day:02X}{data}{zone * 16 + season * 8 + block + 1:02X}")
    return frames


def _time(slot: int) -> str:
    return f"{slot // 2:02d}:{slot % 2 * 30:02d}"


def describe(levels: list[int]) -> list[str]:
    """Riassume le fasce: "06:30-08:30 comfort"."""
    result, start = [], 0
    for slot in range(1, SLOTS + 1):
        if slot == SLOTS or levels[slot] != levels[start]:
            result.append(f"{_time(start)}-{_time(slot)} {LEVEL_NAMES[levels[start]]}")
            start = slot
    return result


def parse_programs(raw: Any) -> dict[int, dict[str, Any]]:
    """Estrae nome e fasce di ogni giorno dalla risposta del cloud.

    Ogni voce ha "day" (1-8), "name" e "config": '{"values":["1", ...]}'.
    """
    programs = raw.get("programs") if isinstance(raw, dict) else None
    result: dict[int, dict[str, Any]] = {}
    for item in programs if isinstance(programs, list) else []:
        try:
            config = item["config"]
            if isinstance(config, str):
                config = json.loads(config)
            levels = [int(value) for value in config["values"]]
            day = int(item["day"])
        except (KeyError, TypeError, ValueError):
            continue
        if (
            day in DAYS.values()
            and len(levels) == SLOTS
            and all(level in LEVEL_NAMES for level in levels)
        ):
            result[day] = {"name": str(item.get("name") or ""), "levels": levels}
    return result


def decode_days(raw: Any) -> dict[str, list[str]]:
    """Riassume i giorni letti: {"monday": ["00:00-24:00 economy"]}."""
    programs = parse_programs(raw)
    return {
        name: describe(programs[number]["levels"])
        for name, number in DAYS.items()
        if number in programs
    }
