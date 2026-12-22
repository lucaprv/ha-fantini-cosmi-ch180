"""Diagnostica: esporta solo i campi utili a decodificare il programma."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

# Elenco chiuso: seriali, rete Wi-Fi, password e dati utente restano fuori.
FIELDS = (
    "programs",
    "lastprogramwinter",
    "lastprogramsummer",
    "c_mode",
    "ws",
    "zone",
    "day",
    "t_amb",
    "tset",
    "tmanw",
    "tmans",
    "t1w",
    "t2w",
    "t3w",
    "t1s",
    "t2s",
    "t3s",
    "tafrost",
    "relay",
    "rh",
    "online",
    "alarms",
    "last_online",
    "wifi_last_comm_quality",
    "version",
    "protocol_type",
)


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: ConfigEntry
) -> dict[str, Any]:
    """Restituisce i dati dei termostati senza informazioni personali."""
    return {
        "termostati": [
            {
                **{key: device.get(key) for key in FIELDS},
                # Solo i nomi dei campi compilati, senza i valori.
                "campi_presenti": sorted(
                    key for key, value in device.items() if value not in (None, "")
                ),
            }
            for device in (entry.runtime_data.data or {}).values()
        ]
    }
