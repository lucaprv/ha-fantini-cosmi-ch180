import json, pytest
from unittest.mock import patch
from homeassistant.config_entries import ConfigEntryState
from homeassistant.exceptions import ServiceValidationError
from pytest_homeassistant_custom_component.common import MockConfigEntry
from custom_components.fantini_ch180 import api
D="fantini_ch180"; CRED={"username":"mario rossi","password":"x"}

@pytest.fixture(autouse=True)
def _en(enable_custom_integrations):
    with patch.object(api,"COMMAND_DELAY",0), patch.object(api,"PROGRAM_POLL",0), patch.object(api,"PROGRAM_TIMEOUT",0.3), patch("custom_components.fantini_ch180.climate.PRESET_CHECK_DELAY",0), patch("custom_components.fantini_ch180.climate.REFRESH_DELAY",0): yield

class Cloud:
    def __init__(s):
        s.frames=[]; s.logins=0; s.expire=0; s.badpw=False; s.model="CH180WiFi"; s.prog=[]; s.checks=["WAIT","KO","PROGOK"]; s.send="OK"; s.n=0; s.listfail=False; s.lost=False; s.saved={d:["1"]*48 for d in range(1,9)}
        s.dev=dict(id="7",crono_sn="ABC123",zone="0",name="Salotto",c_mode="1",t_amb="19.6",tset="20.5",tmanw="20.0",tmans="26",jtw="21",jts="25",rh="255",ws="0",relay="1",config=None)
    def days(s): return [{"id":str(d),"uid":f"7-0-{d}","name":f"P{d-1}","day":str(d),"ws":"0","config":json.dumps({"values":v}),"zones_id":"7"} for d,v in s.saved.items()]
    async def post(s, method, url, data):
        from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMockResponse as R
        p=url.raw_path.split("/api/")[1]
        def r(o): return R(method,url,json=o)
        if p.startswith("user/login/"):
            assert p.startswith("user/login/mario%20rossi/")
            s.logins+=1
            return r({"status":"KO","error":"NO_PASSWORD"} if s.badpw else {"status":"OK","token":"t","id":"9"})
        if p.startswith("casa/"): return r({"status":"OK","houses":{"1":[{"id":"7"},{"id":"-1"}]}})
        if s.expire: s.expire-=1; return r({"status":"NO_AUTH"})
        if p.startswith("sync/"): return r({"status":"OK","data":[{**s.dev,"model":json.dumps({"modello":s.model})}]})
        if p.startswith("programs2/"):
            s.prog.append((p,data))
            if "list/" in p:
                return r({"status":"KO"} if s.listfail else {"status":"OK","programs":s.days()})
            if "changedaytodb" in p and not s.lost: s.saved[int(data["uid"].rsplit("-",1)[1])]=json.loads(data["profile"])
            if "changetocrono" in p: s.n=0
            if "changecheck" in p:
                c=s.checks[min(s.n,len(s.checks)-1)]; s.n+=1; return r({"status":c})
            if "changetocrono" in p: return r({"status":s.send,"error":"X1"})
            return r({"status":"OK"})
        f=p.rsplit("/",1)[1]; s.frames.append(f)
        if f.startswith("TEMPS"):
            for x in f.split(",")[1:]:
                if not s.lost: s.dev[{"03":"t1","06":"t2"}[x[:2]]+("s" if x[7]=="1" else "w")]=str(int(x[2:4],16)+int(x[4:6],16)/10)
        if f[:2]=="0C": s.dev["tmanw"]=str(int(f[2:4],16)+int(f[4:6],16)/10)
        if f[:2]=="1B": s.dev["c_mode"]=f[3]
        return r({"status":"OK"})

@pytest.fixture
def cloud(aioclient_mock):
    import re; c=Cloud(); aioclient_mock.post(re.compile("https://intelliclima.*"),side_effect=c.post); return c

async def setup(hass):
    e=MockConfigEntry(domain=D,data=CRED); e.add_to_hass(hass)
    await hass.config_entries.async_setup(e.entry_id); await hass.async_block_till_done(); return e
async def call(hass,s,**k):
    await hass.services.async_call("climate",s,{"entity_id":"climate.salotto",**k},blocking=True)
def st(hass): return hass.states.get("climate.salotto")

async def test_flow(hass,cloud):
    r=await hass.config_entries.flow.async_init(D,context={"source":"user"})
    cloud.badpw=True
    r=await hass.config_entries.flow.async_configure(r["flow_id"],CRED); assert r["errors"]=={"base":"invalid_auth"}
    cloud.badpw=False; cloud.model="C800WiFi"
    r=await hass.config_entries.flow.async_configure(r["flow_id"],CRED); assert r["errors"]=={"base":"no_devices"}
    cloud.model="CH180WiFi"
    r=await hass.config_entries.flow.async_configure(r["flow_id"],CRED); assert r["type"]=="create_entry"
    await hass.async_block_till_done(); assert st(hass).state=="auto"

async def test_control(hass,cloud):
    e=await setup(hass); a=st(hass).attributes
    assert (st(hass).state,a["temperature"],a["current_temperature"],a["hvac_action"])==("auto",20.5,19.6,"heating")
    assert "current_humidity" not in a or a["current_humidity"] is None
    await call(hass,"set_temperature",temperature=21.5)
    assert cloud.frames==["0C15050000","1B00000000"]; assert st(hass).state=="heat" and st(hass).attributes["temperature"]==21.5
    cloud.frames.clear(); await call(hass,"turn_off")
    assert cloud.frames==["2600000000","1B04000000"]; assert st(hass).state=="off"
    cloud.frames.clear()
    with pytest.raises(ServiceValidationError): await call(hass,"set_temperature",temperature=22)
    assert not cloud.frames
    await call(hass,"set_temperature",temperature=22,hvac_mode="heat"); assert st(hass).state=="heat"
    cloud.frames.clear(); cloud.expire=1; n=cloud.logins
    await call(hass,"set_hvac_mode",hvac_mode="auto")
    assert cloud.logins==n+1 and cloud.frames==["2600000000","1B01000000"] and st(hass).state=="auto"
    assert await hass.config_entries.async_unload(e.entry_id)

async def test_summer(hass,cloud):
    cloud.dev.update(ws="1",c_mode="0",zone="2"); await setup(hass)
    assert st(hass).state=="cool" and st(hass).attributes["temperature"]==26
    await call(hass,"set_temperature",temperature=25); assert cloud.frames==["0C19000120","1B00010020"]

async def test_reauth(hass,cloud):
    cloud.badpw=True; e=await setup(hass); assert e.state is ConfigEntryState.SETUP_ERROR
    f=hass.config_entries.flow.async_progress(); assert f[0]["step_id"]=="reauth_confirm"
    cloud.badpw=False
    r=await hass.config_entries.flow.async_configure(f[0]["flow_id"],{"password":"y"}); assert r["reason"]=="reauth_successful"
    await hass.async_block_till_done(); assert e.state is ConfigEntryState.LOADED
