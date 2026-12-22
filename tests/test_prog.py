import yaml
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import async_mock_service, MockConfigEntry
from test_all import cloud, setup, _en
from custom_components.fantini_ch180.diagnostics import async_get_config_entry_diagnostics as diag

async def test_diag(hass,cloud):
    cloud.dev.update(programs="0011",wifi_ssid="casa",password="1234"); e=await setup(hass)
    s=str(await diag(hass,e)); assert "0011" in s and "ABC123" not in s and "casa" not in s and "1234" not in s

async def test_prog(hass):
    cfg=yaml.safe_load(open("packages/programma_ch180.yaml"))
    S="schedule.programma_riscaldamento"; C="climate.ch180wifi"; B="input_boolean.programma_ch180"
    calls=async_mock_service(hass,"climate","set_temperature")
    hass.states.async_set(S,"off"); hass.states.async_set(C,"auto",{"temperature":20})
    for d in ("input_boolean","input_number","automation"): assert await async_setup_component(hass,d,cfg)
    await hass.async_block_till_done(); assert hass.states.get("automation.ch180_programma_settimanale").state=="on"
    async def num(n,v): await hass.services.async_call("input_number","set_value",{"entity_id":"input_number.ch180_"+n,"value":v},blocking=True)
    async def s(e,v,a=None): hass.states.async_set(e,v,a or {}); await hass.async_block_till_done()
    await num("comfort",20.5); await num("economy",17)
    await s(S,"on"); assert not calls
    await s(S,"off"); await hass.services.async_call("input_boolean","turn_on",{"entity_id":B},blocking=True); await hass.async_block_till_done()
    assert calls[-1].data["temperature"]==17 and calls[-1].data["hvac_mode"]=="heat"
    await s(C,"heat",{"temperature":17}); n=len(calls)
    await s(S,"on"); assert calls[-1].data["temperature"]==20.5 and len(calls)==n+1
    await s(S,"on",{"temperatura":22}); assert calls[-1].data["temperature"]==22
    await s(C,"off",{"temperature":17}); n=len(calls); await s(S,"off"); assert len(calls)==n
    await s(S,"on"); await s(C,"heat",{"temperature":17}); assert len(calls)==n+1 and calls[-1].data["temperature"]==20.5
