// La card dell'app deve restare identica a quella dell'integrazione.
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

test("card identica all'integrazione", () => {
  const read = (p) => readFileSync(join(__dirname, p), "utf8");
  assert.equal(read("../app/src/main/assets/www/program-card.js"), read("../../custom_components/fantini_ch180/www/ch180-program-card.js"));
});
test("testi presenti in entrambe le lingue", () => {
  global.window = {};
  require("../app/src/main/assets/www/i18n.js");
  const { it, en } = global.window.CH180_TEXT;
  const keys = (o) => Object.entries(o).flatMap(([k, v]) => (v && v.constructor === Object ? keys(v).map((x) => `${k}.${x}`) : [k])).sort();
  assert.deepEqual(keys(it), keys(en));
});
