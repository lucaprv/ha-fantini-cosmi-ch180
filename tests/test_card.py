"""La card viene servita e caricata nelle dashboard."""
from unittest.mock import patch

from homeassistant.setup import async_setup_component
from test_all import _en, cloud, setup
from test_program import run


async def test_card_is_served(hass, cloud, hass_client):
    hass.config.components.add("frontend")
    with patch("homeassistant.components.frontend.add_extra_js_url") as add:
        await setup(hass)
    url = add.call_args[0][1]
    assert url.startswith("/fantini_ch180/ch180-program-card.js?v=")
    response = await (await hass_client()).get(url)
    assert response.status == 200 and "ch180-program-card" in await response.text()
    levels = (await run(hass, "get_program"))["levels"]
    assert list(levels)[0] == "monday" and levels["monday"] == [1] * 48
