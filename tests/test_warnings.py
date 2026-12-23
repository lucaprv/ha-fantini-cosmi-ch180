"""L'integrazione non deve usare API deprecate di Home Assistant."""
from test_all import _en, call, cloud, setup


async def test_no_deprecations(hass, cloud, caplog):
    await setup(hass)
    await call(hass, "set_temperature", temperature=21)
    attributes = hass.states.get("climate.salotto").attributes
    assert attributes["current_temperature"] == 19.6 and attributes["temperature"] == 21
    assert not [
        r for r in caplog.records if "fantini_ch180" in r.getMessage() and "deprecated" in r.getMessage()
    ]
