from homeassistant.loader import async_get_integration
from homeassistant.setup import async_setup_component
async def test_icon(hass, enable_custom_integrations, hass_client):
    assert await async_setup_component(hass,"brands",{})
    assert (await async_get_integration(hass,"fantini_ch180")).has_branding
    r=await (await hass_client()).get("/api/brands/integration/fantini_ch180/icon.png")
    assert r.status==200 and await r.read()==open("custom_components/fantini_ch180/brand/icon.png","rb").read()
