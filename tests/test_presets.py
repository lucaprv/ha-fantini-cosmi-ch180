"""Temperature comfort (T2) ed economy (T1) del programma."""
import pytest
import voluptuous as vol
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from test_all import _en, cloud, setup
from test_program import run

from custom_components.fantini_ch180.api import presets_command


def test_command_order():
    # inverno: T1 prima, salvo che superi la vecchia T2
    assert presets_command(17, 20.5, 0, 0, 16, 20) == "TEMPS,0311000000,0614050000"
    assert presets_command(21, 23, 0, 0, 16, 20) == "TEMPS,0617000000,0315000000"
    # estate: T2 prima, salvo che superi la vecchia T1
    assert presets_command(28, 25, 1, 2, 27, 24) == "TEMPS,0619000120,031C000120"
    assert presets_command(30, 28, 1, 0, 27, 24) == "TEMPS,031E000100,061C000100"


async def test_set(hass, cloud):
    cloud.dev.update(t1w="17", t2w="20.5", t1s="28", t2s="25")
    await setup(hass)
    assert (await run(hass, "get_program"))["temperatures"] == {"economy": 17, "comfort": 20.5}
    assert (await run(hass, "get_program", season="summer"))["temperatures"] == {"economy": 28, "comfort": 25}
    cloud.frames.clear()
    result = await run(hass, "set_program_temperatures", economy=17.5, comfort=21)
    assert cloud.frames == ["TEMPS,0311050000,0615000000"]
    assert result == {"temperatures": {"economy": 17.5, "comfort": 21}, "previous": {"economy": 17, "comfort": 20.5}}
    cloud.frames.clear()
    with pytest.raises(ServiceValidationError):
        await run(hass, "set_program_temperatures", economy=21, comfort=21)
    with pytest.raises(vol.Invalid):
        await run(hass, "set_program_temperatures", economy=3, comfort=21)
    assert not cloud.frames


async def test_unconfirmed(hass, cloud):
    cloud.dev.update(t1w="17", t2w="20.5")
    cloud.lost = True
    await setup(hass)
    with pytest.raises(HomeAssistantError, match="display"):
        await run(hass, "set_program_temperatures", economy=17.5, comfort=21)


async def test_online(hass, cloud):
    cloud.dev["online"] = "ONLINE"
    hass.config.language = "it"
    entry = await setup(hass)
    assert hass.states.get("binary_sensor.salotto_connessione").state == "on"
    cloud.dev["online"] = "OFFLINE"
    await entry.runtime_data.async_refresh()
    await hass.async_block_till_done()
    assert hass.states.get("binary_sensor.salotto_connessione").state == "off"
