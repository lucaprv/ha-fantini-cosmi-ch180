"""Entità climate del CH180WiFi."""

from __future__ import annotations

import asyncio
from typing import Any

from homeassistant.components.climate import (
    ATTR_HVAC_MODE,
    ClimateEntity,
    ClimateEntityFeature,
    HVACAction,
    HVACMode,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import ATTR_TEMPERATURE, UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .api import (
    MODE_AUTO,
    MODE_HOLIDAY,
    MODE_JOLLY,
    MODE_MANUAL,
    MODE_OFF,
    CloudError,
)
from .const import REFRESH_DELAY
from .entity import Ch180Entity, humidity, to_number

MODE_NAMES = {
    MODE_MANUAL: "manuale",
    MODE_AUTO: "automatico",
    MODE_HOLIDAY: "vacanza",
    MODE_JOLLY: "jolly",
    MODE_OFF: "spento",
}


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Crea un'entità per ogni termostato."""
    coordinator = entry.runtime_data
    async_add_entities(Ch180Climate(coordinator, serial) for serial in coordinator.data)


class Ch180Climate(Ch180Entity, ClimateEntity):
    """Cronotermostato CH180WiFi."""

    _attr_name = None
    _attr_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_min_temp = 5
    _attr_max_temp = 30
    _attr_target_temperature_step = 0.5
    _attr_supported_features = (
        ClimateEntityFeature.TARGET_TEMPERATURE
        | ClimateEntityFeature.TURN_ON
        | ClimateEntityFeature.TURN_OFF
    )

    def __init__(self, coordinator, serial: str) -> None:
        super().__init__(coordinator, serial)
        self._attr_unique_id = serial

    def _number(self, key: str) -> float | None:
        return to_number(self._device.get(key))

    @property
    def _season(self) -> int:
        """0 inverno (riscaldamento), 1 estate (raffrescamento)."""
        return 1 if self._number("ws") == 1 else 0

    @property
    def _zone(self) -> int:
        return int(self._number("zone") or 0)

    @property
    def _mode(self) -> int | None:
        value = self._number("c_mode")
        return None if value is None else int(value)

    @property
    def _manual_mode(self) -> HVACMode:
        return HVACMode.COOL if self._season else HVACMode.HEAT

    @property
    def hvac_modes(self) -> list[HVACMode]:
        return [HVACMode.OFF, self._manual_mode, HVACMode.AUTO]

    @property
    def hvac_mode(self) -> HVACMode | None:
        if self._mode in (MODE_MANUAL, MODE_JOLLY):
            return self._manual_mode
        if self._mode in (MODE_AUTO, MODE_HOLIDAY):
            return HVACMode.AUTO
        return HVACMode.OFF if self._mode == MODE_OFF else None

    @property
    def hvac_action(self) -> HVACAction | None:
        relay = self._number("relay")
        if relay == 1:
            return HVACAction.COOLING if self._season else HVACAction.HEATING
        if self._mode == MODE_OFF:
            return HVACAction.OFF
        return HVACAction.IDLE if relay == 0 else None

    @property
    def current_temperature(self) -> float | None:
        return self._number("t_amb")

    @property
    def current_humidity(self) -> float | None:
        return humidity(self._device)

    @property
    def _manual_temperature(self) -> float | None:
        return self._number("tmans" if self._season else "tmanw")

    @property
    def target_temperature(self) -> float | None:
        if self._mode in (MODE_MANUAL, MODE_OFF):
            return self._manual_temperature
        if self._mode == MODE_JOLLY:
            return self._number("jts" if self._season else "jtw")
        return self._number("tset")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {
            "modalita_termostato": MODE_NAMES.get(self._mode),
            "stagione": "estate" if self._season else "inverno",
        }

    async def _run(self, command) -> None:
        try:
            await command
        except CloudError as err:
            raise HomeAssistantError(f"Comando non riuscito: {err}") from err
        finally:
            await asyncio.sleep(REFRESH_DELAY)
            await self.coordinator.async_refresh()

    async def _set_manual(self, temperature: float) -> None:
        await self._run(
            self.coordinator.client.set_manual(
                self._serial, temperature, self._season, self._zone
            )
        )

    async def async_set_hvac_mode(self, hvac_mode: HVACMode) -> None:
        if hvac_mode == self._manual_mode:
            temperature = self._manual_temperature
            if temperature is None:
                raise HomeAssistantError("Setpoint manuale non disponibile")
            await self._set_manual(temperature)
            return
        if hvac_mode not in (HVACMode.OFF, HVACMode.AUTO):
            raise ServiceValidationError(
                "Modalità non disponibile: la stagione si cambia da Intelliclima+"
            )
        mode = MODE_OFF if hvac_mode == HVACMode.OFF else MODE_AUTO
        await self._run(
            self.coordinator.client.set_mode(
                self._serial, mode, self._season, self._zone
            )
        )

    async def async_turn_on(self) -> None:
        """All'accensione riprende il programma settimanale."""
        await self.async_set_hvac_mode(HVACMode.AUTO)

    async def async_turn_off(self) -> None:
        await self.async_set_hvac_mode(HVACMode.OFF)

    async def async_set_temperature(self, **kwargs: Any) -> None:
        """Imposta la temperatura; dal programma passa in manuale."""
        requested = kwargs.get(ATTR_HVAC_MODE)
        if requested in (HVACMode.OFF, HVACMode.AUTO):
            await self.async_set_hvac_mode(requested)
            return
        if requested is not None and requested != self._manual_mode:
            raise ServiceValidationError(
                "Modalità non disponibile: la stagione si cambia da Intelliclima+"
            )
        if self.hvac_mode == HVACMode.OFF and requested is None:
            raise ServiceValidationError(
                "Termostato spento: accendilo prima di cambiare temperatura"
            )
        await self._set_manual(kwargs[ATTR_TEMPERATURE])
