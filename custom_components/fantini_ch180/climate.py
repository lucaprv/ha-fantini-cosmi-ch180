"""Entità climate del CH180WiFi."""

from __future__ import annotations

import asyncio
from typing import Any

import voluptuous as vol

from homeassistant.components.climate import (
    ATTR_HVAC_MODE,
    ClimateEntity,
    ClimateEntityFeature,
    HVACAction,
    HVACMode,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import ATTR_TEMPERATURE, UnitOfTemperature
from homeassistant.core import HomeAssistant, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.entity_platform import (
    AddEntitiesCallback,
    async_get_current_platform,
)

from .api import (
    presets_command,
    MODE_AUTO,
    MODE_HOLIDAY,
    MODE_JOLLY,
    MODE_MANUAL,
    MODE_OFF,
    CloudError,
)
from .const import PRESET_CHECK_DELAY, PRESET_CHECKS, REFRESH_DELAY
from .entity import Ch180Entity, humidity, to_number
from .program import DAYS, SEASONS, build_levels, decode_days, describe, parse_programs

# Da Home Assistant 2026.11 le temperature usano i nomi native_*.
NATIVE_NAMES = hasattr(ClimateEntity, "native_current_temperature")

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

    platform = async_get_current_platform()
    platform.async_register_entity_service(
        "get_program",
        {vol.Optional("season"): vol.In(SEASONS)},
        "async_get_program",
        supports_response=SupportsResponse.ONLY,
    )
    platform.async_register_entity_service(
        "set_program",
        {
            vol.Required("days"): vol.All(
                cv.ensure_list, [vol.In(DAYS)], vol.Length(min=1)
            ),
            vol.Required("comfort"): cv.string,
            vol.Optional("antifreeze", default=""): cv.string,
            vol.Optional("season"): vol.In(SEASONS),
        },
        "async_set_program",
        supports_response=SupportsResponse.OPTIONAL,
    )
    preset = vol.All(vol.Coerce(float), vol.Range(min=5, max=30))
    platform.async_register_entity_service(
        "set_program_temperatures",
        {vol.Required("economy"): preset, vol.Required("comfort"): preset},
        "async_set_program_temperatures",
        supports_response=SupportsResponse.OPTIONAL,
    )


class Ch180Climate(Ch180Entity, ClimateEntity):
    """Cronotermostato CH180WiFi."""

    _attr_name = None
    _attr_native_temperature_unit = UnitOfTemperature.CELSIUS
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
    def native_current_temperature(self) -> float | None:
        return self._number("t_amb")

    @property
    def current_humidity(self) -> float | None:
        return humidity(self._device)

    @property
    def _manual_temperature(self) -> float | None:
        return self._number("tmans" if self._season else "tmanw")

    @property
    def native_target_temperature(self) -> float | None:
        if self._mode in (MODE_MANUAL, MODE_OFF):
            return self._manual_temperature
        if self._mode == MODE_JOLLY:
            return self._number("jts" if self._season else "jtw")
        return self._number("tset")

    if not NATIVE_NAMES:
        _attr_temperature_unit = UnitOfTemperature.CELSIUS
        current_temperature = native_current_temperature
        target_temperature = native_target_temperature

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

    def _season_number(self, season: str | None) -> int:
        return self._season if season is None else SEASONS[season]

    @property
    def _device_id(self) -> str:
        dev_id = str(self._device.get("id") or "")
        if not dev_id:
            raise HomeAssistantError("Identificativo del termostato non disponibile")
        return dev_id

    async def async_get_program(self, season: str | None = None) -> dict[str, Any]:
        """Restituisce il programma salvato nel termostato."""
        try:
            raw = await self.coordinator.client.read_program(
                self._device_id, self._season_number(season)
            )
        except CloudError as err:
            raise HomeAssistantError(f"Lettura non riuscita: {err}") from err
        levels = {
            day: program["levels"]
            for number, program in parse_programs(raw).items()
            for day, value in DAYS.items()
            if value == number
        }
        return {
            "days": decode_days(raw),
            "levels": levels,
            "temperatures": self._presets(self._season_number(season)),
            "raw": raw,
        }

    def _presets(self, season: int) -> dict[str, float | None]:
        """T1 e T2 della stagione indicata."""
        suffix = "s" if season else "w"
        return {
            "economy": self._number(f"t1{suffix}"),
            "comfort": self._number(f"t2{suffix}"),
        }

    async def async_set_program_temperatures(
        self, economy: float, comfort: float
    ) -> dict[str, Any]:
        """Cambia T1 e T2 della stagione in uso e verifica che siano arrivate."""
        economy, comfort = round(economy, 1), round(comfort, 1)
        season = self._season
        if (economy >= comfort) if season == 0 else (comfort >= economy):
            raise ServiceValidationError(
                "In inverno economy deve essere più bassa di comfort, in estate più alta"
            )
        previous = self._presets(season)
        wanted = {"economy": economy, "comfort": comfort}
        try:
            await self.coordinator.client.set_presets(
                self._serial,
                presets_command(
                    economy,
                    comfort,
                    season,
                    self._zone,
                    previous["economy"],
                    previous["comfort"],
                ),
            )
        except CloudError as err:
            raise HomeAssistantError(f"Temperature non inviate: {err}") from err
        for _ in range(PRESET_CHECKS):
            await asyncio.sleep(PRESET_CHECK_DELAY)
            await self.coordinator.async_refresh()
            if self._presets(season) == wanted:
                return {"temperatures": wanted, "previous": previous}
        raise HomeAssistantError(
            "Temperature inviate, ma il termostato non le ha ancora confermate: "
            "controlla il display"
        )

    async def async_set_program(
        self,
        days: list[str],
        comfort: str,
        antifreeze: str = "",
        season: str | None = None,
    ) -> dict[str, Any]:
        """Riscrive i giorni indicati nel programma del termostato."""
        try:
            levels = build_levels(comfort, antifreeze)
        except ValueError as err:
            raise ServiceValidationError(f"Programma non valido: {err}") from err
        season_number = self._season_number(season)
        # Senza una copia di quello attuale non si scrive nulla.
        previous = await self.async_get_program(season)
        current = parse_programs(previous["raw"])
        if missing := [day for day in days if DAYS[day] not in current]:
            raise HomeAssistantError(
                f"Programma attuale non leggibile per: {', '.join(missing)}"
            )
        written: list[str] = []
        for day in dict.fromkeys(days):
            try:
                await self.coordinator.client.write_program_day(
                    self._serial,
                    self._device_id,
                    levels,
                    DAYS[day],
                    season_number,
                    self._zone,
                    current[DAYS[day]]["name"],
                )
            except CloudError as err:
                done = ", ".join(written) or "nessuno"
                raise HomeAssistantError(
                    f"Programma non completato su {day}: {err}. Giorni scritti: {done}"
                ) from err
            written.append(day)
        return {"written": written, "program": describe(levels), "previous": previous}
