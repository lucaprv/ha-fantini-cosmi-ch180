"""Programma settimanale interno del CH180WiFi."""
import json

import pytest
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from test_all import _en, cloud, setup

from custom_components.fantini_ch180.program import build_levels, day_frames, describe

EXAMPLE = "06:30-08:30, 17:00-22:30"
FRAMES = "3601555501,360155A902,3601565503,3601555504,3601A5AA05,3601AA5606"


def test_frames():
    levels = build_levels(EXAMPLE)
    # Esempio pubblicato da mrc-labs
    assert ",".join(day_frames(levels, 1, 0, 0)) == FRAMES
    assert day_frames(levels, 8, 1, 2)[0] == "3608555529"
    assert describe(build_levels("00:00-24:00")) == ["00:00-24:00 comfort"]


@pytest.mark.parametrize("bad", ["6-8", "06:15-08:00", "22:00-06:00", "23:00-24:30", "06:00-09:00, 08:00-10:00"])
def test_invalid(bad):
    with pytest.raises(ValueError):
        build_levels(bad)


async def run(hass, name, **data):
    return (await hass.services.async_call("fantini_ch180", name, {"entity_id": "climate.salotto", **data}, blocking=True, return_response=True))["climate.salotto"]


async def test_write(hass, cloud):
    await setup(hass)
    result = await run(hass, "set_program", days=["monday", "tuesday"], comfort=EXAMPLE)
    assert result["written"] == ["monday", "tuesday"]
    assert result["previous"]["days"]["monday"] == ["00:00-24:00 economy"]
    assert (await run(hass, "get_program"))["days"]["tuesday"][1] == "06:30-08:30 comfort"
    paths = [path for path, _ in cloud.prog]
    assert paths[:6] == ["programs2/list/7/0", "programs2/changetocrono/", *["programs2/changecheck/ABC123"] * 3, "programs2/changedaytodb/"]
    assert cloud.logins == 1
    assert cloud.prog[1][1] == {"serial": "ABC123", "comandi": "PROGS," + FRAMES}
    saved = cloud.prog[5][1]
    assert saved["uid"] == "7-0-1" and json.loads(saved["profile"]) == [str(v) for v in build_levels(EXAMPLE)]
    assert saved["name"] == "P0"
    assert not cloud.frames


@pytest.mark.parametrize("checks", [["PROGERROR"], ["WAIT"]])
async def test_failure_does_not_touch_app(hass, cloud, checks):
    cloud.checks = checks
    await setup(hass)
    with pytest.raises(HomeAssistantError):
        await run(hass, "set_program", days=["monday"], comfort=EXAMPLE)
    assert not [p for p, _ in cloud.prog if "changedaytodb" in p]


async def test_no_write_without_backup(hass, cloud):
    cloud.listfail = True
    await setup(hass)
    with pytest.raises(HomeAssistantError):
        await run(hass, "set_program", days=["monday"], comfort=EXAMPLE)
    assert not [p for p, _ in cloud.prog if "changetocrono" in p]


async def test_bad_input(hass, cloud):
    await setup(hass)
    with pytest.raises(ServiceValidationError):
        await run(hass, "set_program", days=["monday"], comfort="06:15-08:00")
    assert not cloud.prog


async def test_app_mismatch_is_reported(hass, cloud):
    cloud.lost = True
    await setup(hass)
    with pytest.raises(HomeAssistantError, match="diverso"):
        await run(hass, "set_program", days=["monday"], comfort=EXAMPLE)


async def test_refused_send_names_step(hass, cloud):
    cloud.send = "KO"
    await setup(hass)
    with pytest.raises(HomeAssistantError, match="invio al termostato: status=KO, error=X1"):
        await run(hass, "set_program", days=["monday"], comfort=EXAMPLE)
    assert not [p for p, _ in cloud.prog if "changedaytodb" in p or "changecheck" in p]


async def test_timeout_shows_last_answer(hass, cloud):
    cloud.checks = ["WAIT"]
    await setup(hass)
    with pytest.raises(HomeAssistantError, match="status=WAIT"):
        await run(hass, "set_program", days=["monday"], comfort=EXAMPLE)
