"""Le guide devono contenere YAML valido e la copia esatta del package."""
import re

import pytest
import yaml
from homeassistant.components.schedule import CONFIG_SCHEMA


@pytest.mark.parametrize("path", ["docs/programma-settimanale.md", "docs/weekly-program.md"])
def test_guide(path):
    blocks = re.findall(r"```yaml\n(.*?)\n```", open(path).read(), re.S)
    package = open("packages/programma_ch180.yaml").read().rstrip()
    assert package in blocks
    schedules = [b for b in blocks if b.startswith("schedule:")]
    assert len(schedules) == 1
    CONFIG_SCHEMA(yaml.safe_load(schedules[0]))
    for block in blocks:
        if "!include" not in block:
            assert yaml.safe_load(block)
