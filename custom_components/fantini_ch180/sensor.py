"""Sensori del CH180WiFi."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import PERCENTAGE, EntityCategory, UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .entity import Ch180Entity, humidity, to_number

MODES = {0: "manual", 1: "auto", 2: "holiday", 3: "jolly", 4: "off"}
SEASONS = {0: "winter", 1: "summer"}


@dataclass(frozen=True, kw_only=True)
class Ch180SensorDescription(SensorEntityDescription):
    """Descrizione con la funzione che legge il valore."""

    value_fn: Callable[[dict], float | str | None]


def _temperature(key: str, field: str, **kwargs) -> Ch180SensorDescription:
    return Ch180SensorDescription(
        key=key,
        translation_key=key,
        device_class=SensorDeviceClass.TEMPERATURE,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        suggested_display_precision=1,
        value_fn=lambda device: to_number(device.get(field)),
        **kwargs,
    )


def _raw(key: str, field: str) -> Ch180SensorDescription:
    """Valore grezzo di formato non documentato: disattivato di base."""
    return Ch180SensorDescription(
        key=key,
        translation_key=key,
        entity_category=EntityCategory.DIAGNOSTIC,
        entity_registry_enabled_default=False,
        value_fn=lambda device: str(device.get(field) or "")[:255] or None,
    )


def _preset(key: str, field: str) -> Ch180SensorDescription:
    return _temperature(key, field, entity_category=EntityCategory.DIAGNOSTIC)


SENSORS = (
    _temperature("temperature", "t_amb", state_class=SensorStateClass.MEASUREMENT),
    Ch180SensorDescription(
        key="humidity",
        translation_key="humidity",
        device_class=SensorDeviceClass.HUMIDITY,
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=humidity,
    ),
    _temperature("setpoint", "tset", state_class=SensorStateClass.MEASUREMENT),
    Ch180SensorDescription(
        key="mode",
        translation_key="mode",
        device_class=SensorDeviceClass.ENUM,
        options=list(MODES.values()),
        value_fn=lambda device: MODES.get(to_number(device.get("c_mode"))),
    ),
    Ch180SensorDescription(
        key="season",
        translation_key="season",
        device_class=SensorDeviceClass.ENUM,
        options=list(SEASONS.values()),
        value_fn=lambda device: SEASONS.get(to_number(device.get("ws"))),
    ),
    _preset("t1_winter", "t1w"),
    _preset("t2_winter", "t2w"),
    _preset("t3_winter", "t3w"),
    _preset("t1_summer", "t1s"),
    _preset("t2_summer", "t2s"),
    _preset("t3_summer", "t3s"),
    _preset("manual_winter", "tmanw"),
    _preset("manual_summer", "tmans"),
    _preset("antifreeze", "tafrost"),
    _raw("firmware", "version"),
    _raw("last_online", "last_online"),
    _raw("alarms", "alarms"),
    _raw("wifi_quality", "wifi_last_comm_quality"),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Crea solo i sensori per cui il termostato fornisce un valore."""
    coordinator = entry.runtime_data
    async_add_entities(
        Ch180Sensor(coordinator, serial, description)
        for serial, device in coordinator.data.items()
        for description in SENSORS
        if description.value_fn(device) is not None
    )


class Ch180Sensor(Ch180Entity, SensorEntity):
    """Sensore del termostato."""

    entity_description: Ch180SensorDescription

    def __init__(self, coordinator, serial, description) -> None:
        super().__init__(coordinator, serial)
        self.entity_description = description
        self._attr_unique_id = f"{serial}_{description.key}"

    @property
    def native_value(self) -> float | str | None:
        return self.entity_description.value_fn(self._device)
