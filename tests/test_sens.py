from homeassistant.helpers import entity_registry as er
from test_all import cloud, setup, _en, call
async def test_sensors(hass,cloud):
    hass.config.language="it"
    cloud.dev.update(online="OK",t1w="18",t2w="19",t3w="",tafrost="5",version="3.1",wifi_ssid="casa")
    await setup(hass); S=lambda i:hass.states.get(i)
    ids=sorted(hass.states.async_entity_ids()); print(ids)
    assert S("sensor.salotto_temperatura").state=="19.6" and S("sensor.salotto_setpoint_attivo").state=="20.5"
    assert S("sensor.salotto_modalita").state=="auto" and S("sensor.salotto_stagione").state=="winter"
    assert S("binary_sensor.salotto_rele").state=="on" and S("binary_sensor.salotto_connessione").state=="on"
    assert S("sensor.salotto_t1_inverno").state=="18.0"
    assert not S("sensor.salotto_umidita") and not S("sensor.salotto_t3_inverno")
    r=er.async_get(hass).async_get("sensor.salotto_firmware"); assert r and r.disabled_by
    cloud.dev.update(relay="0",online="OFFLINE"); await call(hass,"turn_off")
    assert S("binary_sensor.salotto_rele").state=="off" and S("binary_sensor.salotto_connessione").state=="off" and S("sensor.salotto_modalita").state=="off"
async def test_rh(hass,cloud):
    cloud.dev["rh"]="48"; hass.config.language="it"; await setup(hass)
    assert hass.states.get("sensor.salotto_umidita").state=="48.0" and hass.states.get("climate.salotto").attributes["current_humidity"]==48
