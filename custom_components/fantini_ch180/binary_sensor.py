"""Sensori binari del CH180WiFi."""

from __future__ import annotations

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .entity import Ch180Entity

# Chiave del cloud -> funzione che dice se è "acceso".
# Come nell'app ufficiale, solo "OFFLINE" indica un termostato scollegato.
SENSORS = (
    (
        BinarySensorEntityDescription(
            key="relay",
            translation_key="relay",
            device_class=BinarySensorDeviceClass.RUNNING,
        ),
        lambda value: value == "1",
    ),
    (
        BinarySensorEntityDescription(
            key="online",
            translation_key="online",
            device_class=BinarySensorDeviceClass.CONNECTIVITY,
            entity_category=EntityCategory.DIAGNOSTIC,
        ),
        lambda value: value != "OFFLINE",
    ),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Crea i sensori binari disponibili."""
    coordinator = entry.runtime_data
    async_add_entities(
        Ch180BinarySensor(coordinator, serial, description, on_value)
        for serial, device in coordinator.data.items()
        for description, on_value in SENSORS
        if device.get(description.key) not in (None, "")
    )


class Ch180BinarySensor(Ch180Entity, BinarySensorEntity):
    """Relè e connessione al cloud."""

    def __init__(self, coordinator, serial, description, on_value) -> None:
        super().__init__(coordinator, serial)
        self.entity_description = description
        self._on_value = on_value
        self._attr_unique_id = f"{serial}_{description.key}"

    @property
    def is_on(self) -> bool | None:
        value = self._device.get(self.entity_description.key)
        return None if value in (None, "") else self._on_value(str(value))
