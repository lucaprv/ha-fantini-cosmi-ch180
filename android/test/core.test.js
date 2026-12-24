// node --test android/test/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const C = require("../app/src/main/assets/www/core.js");

const EXAMPLE = "06:30-08:30, 17:00-22:30";
const FRAMES = "3601555501,360155A902,3601565503,3601555504,3601A5AA05,3601AA5606";
const fetcher = async (method, url, headers, body) => {
  const r = await fetch(url, { method, headers, body: method === "GET" ? undefined : body });
  return { status: r.status, body: await r.text() };
};

function server(state) {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c)).on("end", () => {
        const p = req.url.replace("/api/", "");
        const send = (o) => res.end(JSON.stringify(o));
        state.log.push(p.startsWith("user/") ? "login" : p);
        if (p.startsWith("user/login/")) {
          state.login = p;
          return send(state.badpw ? { status: "KO", error: "NO_PASSWORD" } : { status: "OK", token: "t", id: "9" });
        }
        if (p.startsWith("casa/")) return send({ status: "OK", houses: { 1: [{ id: "7" }, { id: "-1" }] } });
        if (state.expire) { state.expire--; return send({ status: "NO_AUTH" }); }
        if (req.headers.token !== "t") return send({ status: "NO_AUTH" });
        if (p.startsWith("sync/")) return send({ status: "OK", data: [{ ...state.dev, model: JSON.stringify({ modello: state.model }) }] });
        if (p.startsWith("programs2/list")) return send({ status: "OK", programs: Object.entries(state.prog).map(([d, v]) => ({ day: d, name: `P${d - 1}`, config: JSON.stringify({ values: v }) })) });
        if (p.includes("changetocrono")) { state.sent = JSON.parse(body); state.n = 0; return send({ status: state.refuse ? "KO" : "OK" }); }
        if (p.includes("changecheck")) return send({ status: state.checks[Math.min(state.n++, state.checks.length - 1)] });
        if (p.includes("changedaytodb")) { const j = JSON.parse(body); state.saved = j; if (!state.lost) state.prog[j.uid.split("-").pop()] = JSON.parse(j.profile); return send({ status: "OK" }); }
        const f = p.split("/").pop();
        state.frames.push(f);
        if (f.startsWith("TEMPS") && !state.lost) for (const x of f.split(",").slice(1)) state.dev[(x.startsWith("03") ? "t1" : "t2") + (x[7] === "1" ? "s" : "w")] = String(parseInt(x.slice(2, 4), 16) + parseInt(x.slice(4, 6), 16) / 10);
        if (f.startsWith("0C")) state.dev.tmanw = String(parseInt(f.slice(2, 4), 16) + parseInt(f.slice(4, 6), 16) / 10);
        if (f.startsWith("1B")) state.dev.c_mode = f[3];
        send({ status: "OK" });
      });
    }).listen(0, "127.0.0.1", () => ok(s));
  });
}
async function setup(t, over = {}) {
  const state = {
    log: [], frames: [], checks: ["WAIT", "KO", "PROGOK"], n: 0, model: "CH180WiFi",
    prog: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((d) => [d, Array(48).fill("1")])),
    dev: { id: "7", crono_sn: "ABC123", zone: "0", name: "Salotto", c_mode: "1", t_amb: "19.6", tset: "20.5", tmanw: "20.0", tmans: "26", rh: "255", ws: "0", relay: "1", online: "OK" }, ...over,
  };
  const s = await server(state);
  t.after(() => s.close());
  const client = new C.CloudClient(fetcher, { user: "mario rossi", hash: await C.sha256("x"), uuid: "U" },
    { base: `http://127.0.0.1:${s.address().port}/api/`, commandDelay: 0, poll: 1, timeout: 60, checkDelay: 0 });
  return { state, client };
}

test("comandi uguali all'integrazione", () => {
  assert.equal(C.dayFrames(C.buildLevels(EXAMPLE, ""), 1, 0, 0).join(), FRAMES);
  assert.equal(C.dayFrames(C.buildLevels("", ""), 8, 1, 2)[0], "3608555529");
  assert.equal(C.temperatureFrame(21.5, 0, 0), "0C15050000");
  assert.equal(C.temperatureFrame(25, 1, 2), "0C19000120");
  assert.equal(C.modeFrame(0, 1, 2), "1B00010020");
});
test("lettura e comandi", async (t) => {
  const { state, client } = await setup(t);
  const [d] = await client.list();
  assert.deepEqual([d.name, d.current, d.target, d.mode, d.humidity, d.relay, d.season], ["Salotto", 19.6, 20.5, "auto", null, true, "winter"]);
  assert.match(state.login, /^user\/login\/mario%20rossi\/[0-9a-f]{64}$/);
  await client.setTarget("ABC123", 21.5);
  assert.deepEqual(state.frames.splice(0), ["0C15050000", "1B00000000"]);
  assert.equal((await client.list())[0].target, 21.5);
  await client.setMode("ABC123", "off");
  assert.deepEqual(state.frames.splice(0), ["2600000000", "1B04000000"]);
  state.expire = 1;
  await client.setMode("ABC123", "auto");
  assert.deepEqual(state.frames, ["2600000000", "1B01000000"]);
  assert.equal(state.log.filter((x) => x === "login").length, 2);
});
test("credenziali errate e modello diverso", async (t) => {
  const { state, client } = await setup(t, { badpw: true });
  await assert.rejects(client.list(), { code: "auth" });
  Object.assign(state, { badpw: false, model: "C800WiFi" });
  assert.deepEqual(await client.list(), []);
});
test("scrittura del programma", async (t) => {
  const { state, client } = await setup(t);
  await client.list();
  const levels = C.buildLevels(EXAMPLE, "");
  await client.setProgram("ABC123", "monday", levels, "winter");
  assert.deepEqual(state.sent, { serial: "ABC123", comandi: `PROGS,${FRAMES}` });
  assert.equal(state.saved.uid, "7-0-1");
  assert.equal(state.saved.name, "P0");
  assert.deepEqual((await client.getProgram("ABC123", "winter")).levels.monday, levels);
});
for (const [name, over, code] of [["PROGERROR", { checks: ["PROGERROR"] }, "refused"], ["nessuna conferma", { checks: ["WAIT"] }, "refused"], ["invio rifiutato", { refuse: true }, "refused"]]) {
  test(`errore senza aggiornare l'app: ${name}`, async (t) => {
    const { state, client } = await setup(t, over);
    await client.list();
    await assert.rejects(client.setProgram("ABC123", "monday", C.buildLevels(EXAMPLE, ""), "winter"), { code });
    assert.equal(state.saved, undefined);
  });
}
test("programma diverso dopo la scrittura", async (t) => {
  const { client } = await setup(t, { lost: true });
  await client.list();
  await assert.rejects(client.setProgram("ABC123", "monday", C.buildLevels(EXAMPLE, ""), "winter"), { code: "mismatch" });
});
test("temperature comfort ed economy", async (t) => {
  const { state, client } = await setup(t);
  Object.assign(state.dev, { t1w: "17", t2w: "20.5", t1s: "28", t2s: "25" });
  await client.list();
  assert.deepEqual((await client.getProgram("ABC123", "summer")).temperatures, { economy: 28, comfort: 25 });
  await client.setPresets("ABC123", { economy: 17.5, comfort: 21 });
  assert.deepEqual(state.frames.splice(0), ["TEMPS,0311050000,0615000000"]);
  await client.setPresets("ABC123", { economy: 21, comfort: 23 });
  assert.deepEqual(state.frames.splice(0), ["TEMPS,0617000000,0315000000"]);
  await assert.rejects(client.setPresets("ABC123", { economy: 23, comfort: 23 }), { code: "refused" });
  assert.equal(state.frames.length, 0);
  assert.equal(C.presetsCommand({ economy: 28, comfort: 25 }, 1, 2, { economy: 27, comfort: 24 }), "TEMPS,0619000120,031C000120");
  assert.equal(C.presetsCommand({ economy: 30, comfort: 28 }, 1, 0, { economy: 27, comfort: 24 }), "TEMPS,031E000100,061C000100");
  state.lost = true;
  await assert.rejects(client.setPresets("ABC123", { economy: 17, comfort: 20 }), { code: "unconfirmed" });
});
test("rete assente", async () => {
  const client = new C.CloudClient(async () => { throw new Error("https://x/HASH"); }, { user: "a", hash: "HASH", uuid: "U" });
  await assert.rejects(client.list(), (e) => e.code === "network" && !e.message.includes("HASH"));
});
test("indirizzo di Home Assistant", () => {
  const n = C.HaClient.normalizeUrl;
  assert.equal(n("192.168.1.10:8123"), "http://192.168.1.10:8123");
  assert.equal(n(" https://casa.example.org/lovelace/0 "), "https://casa.example.org");
  for (const bad of ["", "ftp://a", "http://u:p@casa", "javascript:alert(1)", "http://"]) assert.equal(n(bad), null, bad);
});
