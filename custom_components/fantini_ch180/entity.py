"""Base comune delle entità."""

from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN


def to_number(value) -> float | None:
    """Converte i valori testuali del cloud."""
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def humidity(device: dict) -> float | None:
    """Umidità; 255 significa sensore assente."""
    value = to_number(device.get("rh"))
    return value if value is not None and 0 < value <= 100 else None


class Ch180Entity(CoordinatorEntity):
    """Entità legata a un termostato."""

    _attr_has_entity_name = True

    def __init__(self, coordinator, serial: str) -> None:
        super().__init__(coordinator)
        self._serial = serial
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, serial)},
            manufacturer="Fantini Cosmi",
            model="CH180WiFi",
            name=self._device.get("name") or "CH180WiFi",
        )

    @property
    def _device(self) -> dict:
        return (self.coordinator.data or {}).get(self._serial, {})

    @property
    def available(self) -> bool:
        return super().available and bool(self._device)
