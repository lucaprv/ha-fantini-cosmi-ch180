/* Interfaccia dell'app. Licenza Apache-2.0. */
(() => {
  "use strict";
  const { CloudClient, HaClient, DemoClient, AppError, sha256 } = window.CH180;
  const N = window.Android; // Parte nativa: rete, archivio cifrato, accesso a Home Assistant
  const REPO = "https://github.com/lucaprv/ha-fantini-cosmi-ch180";
  const MIN = 5, MAX = 30, STEP = 0.5;
  const $ = (s) => document.querySelector(s);
  const app = $("#app");

  /* ---------- rete tramite Android ---------- */
  const waiting = new Map();
  let nextId = 0;
  window.onHttp = (id, status, body) => {
    const w = waiting.get(id);
    if (!w) return;
    waiting.delete(id);
    if (status > 0) w.ok({ status, body }); else w.no(new Error(body || "network"));
  };
  const http = (method, url, headers, body, timeout) => new Promise((ok, no) => {
    const id = ++nextId;
    waiting.set(id, { ok, no });
    N.request(id, method, url, Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join("\n"), body === null || body === undefined ? null : body, timeout);
  });

  /* ---------- dati salvati ---------- */
  const DEFAULTS = { theme: "system", lang: "system", interval: 60, awake: false, confirmOff: true };
  let store = {};
  try { store = JSON.parse(N.load() || "{}"); } catch (e) { store = {}; }
  store.settings = { ...DEFAULTS, ...store.settings };
  store.device = store.device || {};
  const save = () => N.save(JSON.stringify(store));

  const lang = () => (store.settings.lang !== "system" ? store.settings.lang : (navigator.language || "en").startsWith("it") ? "it" : "en");
  const t = (key) => window.CH180_TEXT[lang()][key];
  const dark = () => (store.settings.theme === "system" ? matchMedia("(prefers-color-scheme: dark)").matches : store.settings.theme === "dark");

  /* ---------- stato ---------- */
  let client = null, devices = [], error = null, loading = false, updated = null;
  let page = null, form = {}, draft = null, sending = false, timer = 0, sendTimer = 0, loadId = 0;
  let card = null, cardKey = "";
  const log = [];

  const clean = (e) => {
    const texts = t("errors");
    const code = e instanceof AppError && texts[e.code] ? e.code : "server";
    log.unshift(`${new Date().toISOString()} ${store.active || "-"} ${code} ${(e.detail || "").slice(0, 80)}`);
    log.length = Math.min(log.length, 20);
    return texts[code] + (e.detail && ["refused", "server", "ha"].includes(code) ? ` (${e.detail})` : "");
  };

  function connect() {
    clearTimeout(sendTimer);
    draft = null; sending = false; devices = []; error = null; updated = null; card = null; cardKey = "";
    loadId++;
    loading = false;
    client = store.active === "cloud" && store.cloud ? new CloudClient(http, store.cloud)
      : store.active === "ha" && store.ha ? new HaClient(http, store.ha)
        : store.active === "demo" ? new DemoClient("Demo") : null;
    if (client) refresh();
  }
  const device = () => devices.find((d) => d.id === store.device[store.active]) || devices[0];
  const programBusy = () => !!card && card._phase === "saving";

  async function refresh(quiet) {
    if (!client || loading) return;
    const id = ++loadId, c = client;
    loading = true;
    if (!quiet) render();
    try {
      if (c.kind === "ha") c.known = store.device.ha;
      const list = await c.list();
      if (id !== loadId) return;
      devices = list; error = null; updated = new Date();
    } catch (e) {
      if (id !== loadId) return;
      error = clean(e);
    }
    loading = false;
    render();
  }
  function schedule() {
    clearInterval(timer);
    timer = setInterval(() => { if (!document.hidden && !sending && draft === null && !programBusy()) refresh(true); }, store.settings.interval * 1000);
  }

  async function command(job) {
    const c = client;
    sending = true;
    render();
    try {
      await job(c);
      if (c !== client) return;
      toast(t("sent"));
    } catch (e) {
      if (c !== client) return;
      toast(clean(e));
    }
    await new Promise((r) => setTimeout(r, c.kind === "cloud" ? 3000 : 300));
    if (c !== client) return;
    // Una lettura già in corso potrebbe riportare i valori vecchi.
    loadId++; loading = false;
    await refresh(true);
    if (c !== client) return;
    sending = false; draft = null;
    render();
  }
  function nudge(step) {
    const d = device();
    const from = draft === null ? d.target : draft;
    draft = Math.min(MAX, Math.max(MIN, Math.round(((from === null ? 20 : from) + step) / STEP) * STEP));
    clearTimeout(sendTimer);
    const value = draft;
    sendTimer = setTimeout(() => command((c) => c.setTarget(d.id, value, d)), 1200);
    render();
  }
  async function setMode(mode) {
    const d = device();
    if (mode === d.mode || sending) return;
    if (mode === "off" && store.settings.confirmOff && !(await ask(t("askOff"), t("askOffText"), t("yesOff")))) return;
    clearTimeout(sendTimer);
    draft = null;
    command((c) => c.setMode(d.id, mode, d));
  }

  /* ---------- elementi ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "value" || k === "checked") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  }
  const NS = "http://www.w3.org/2000/svg";
  function svg(attrs, ...paths) {
    const el = document.createElementNS(NS, "svg");
    Object.entries({ "aria-hidden": "true", ...attrs }).forEach(([k, v]) => el.setAttribute(k, v));
    paths.forEach((p) => {
      const node = document.createElementNS(NS, p.r !== undefined ? "circle" : "path");
      Object.entries(typeof p === "string" ? { d: p } : p).forEach(([k, v]) => node.setAttribute(k, v));
      el.append(node);
    });
    return el;
  }
  const ICONS = {
    home: ["M3 11l9-8 9 8", "M5 10v10h14V10"], program: ["M4 5h16v16H4z", "M4 10h16M8 3v4M16 3v4"],
    settings: ["M4 7h10M18 7h2M4 17h2M10 17h10", { cx: 16, cy: 7, r: 2 }, { cx: 8, cy: 17, r: 2 }], back: ["M15 5l-7 7 7 7"], next: ["M9 5l7 7-7 7"],
    minus: ["M5 12h14"], plus: ["M5 12h14M12 5v14"], refresh: ["M20 11a8 8 0 1 0-2 6", "M20 5v6h-6"],
    off: ["M12 3v9", "M7 6a8 8 0 1 0 10 0"], manual: ["M14 14.8V5a2 2 0 0 0-4 0v9.800a4 4 0 1 0 4 0z"], auto: [{ cx: 12, cy: 12, r: 9 }, "M12 7v5l3 2"],
    cloud: ["M7 18a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.500 3.500 0 0 1 0 7z"], demo: ["M7 4l13 8-13 8z"],
  };
  const icon = (name) => svg({ viewBox: "0 0 24 24", class: "i" }, ...ICONS[name]);
  const polar = (deg, r = 88) => { const a = (deg * Math.PI) / 180; return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`; };
  const angle = (v) => 135 + ((Math.min(MAX, Math.max(MIN, v)) - MIN) / (MAX - MIN)) * 270;
  const arc = (a, b) => `M${polar(a)}A88 88 0 ${b - a > 180 ? 1 : 0} 1 ${polar(b)}`;
  const logo = () => svg({ viewBox: "0 0 200 200", class: "logo" },
    { d: arc(135, 405), fill: "none", stroke: "#3d5e6c", "stroke-width": 18, "stroke-linecap": "round" },
    { d: arc(135, 320), fill: "none", stroke: "#ff9a3d", "stroke-width": 18, "stroke-linecap": "round" },
    { d: "M86 62a14 14 0 0 1 28 0v58a28 28 0 1 1-28 0z", fill: "#fff" }, { cx: 100, cy: 143, r: 15, fill: "#ff9a3d" });
  const degrees = (v) => (v === null || v === undefined ? "–" : v.toLocaleString(lang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const link = (label, url) => h("button", { class: "row", onclick: () => N.openUrl(url) }, label, icon("next"));
  const rich = (parts) => h("div", { class: "text" }, parts.map(([kind, body]) =>
    kind === "ul" ? h("ul", null, body.map((x) => h("li", null, x))) : h(kind === "h" ? "h2" : "p", null, body)));

  let toastTimer = 0;
  function toast(text) {
    const el = $("#toast");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 4500);
  }
  let answer = null;
  function ask(title, text, yes) {
    if (answer) answer(false);
    const focused = document.activeElement;
    return new Promise((ok) => {
      const done = (v) => { answer = null; box.remove(); if (focused && focused.isConnected) focused.focus(); ok(v); };
      const no = h("button", { class: "second", onclick: () => done(false) }, t("cancel"));
      const box = h("div", { class: "ask" }, h("div", { role: "alertdialog", "aria-modal": "true", "aria-label": title },
        h("h2", null, title), h("p", null, text), h("div", { class: "btns" }, no, h("button", { class: "main", id: "yes", onclick: () => done(true) }, yes))));
      answer = done;
      document.body.append(box);
      no.focus();
    });
  }

  /* ---------- pagine ---------- */
  const TABS = ["home", "program", "settings"];
  function open(next) { page = next; form = {}; render(); const s = $(".scroll"); if (s) s.scrollTop = 0; }
  function back() {
    if (answer) { answer(false); return true; }
    if (page === "home" || page === "welcome" || (page === "connect" && !client)) return false;
    if (form.busy) return true;
    open(TABS.includes(page) ? "home" : page === "cloud" || page === "ha" ? (client ? "settings" : "connect") : store.accepted ? (client ? "settings" : "connect") : "welcome");
    return true;
  }
  window.appBack = back;

  const shell = (title, ...body) => [h("div", { class: "bar" }, h("button", { onclick: back, "aria-label": t("back") }, icon("back")), h("h2", null, title)),
    h("div", { class: "scroll" }, h("div", { class: "page" }, ...body))];

  const PAGES = {
    welcome: () => {
      const go = h("button", { class: "main", id: "go", disabled: true, onclick: () => { store.accepted = 1; save(); open("connect"); } }, t("go"));
      return [h("div", { class: "scroll" }, h("div", { class: "page" },
        h("div", { class: "hero" }, logo(), h("h1", null, t("app")), h("p", null, t("unofficial"))),
        h("h2", null, t("welcome")), rich(t("disclaimerBody")),
        h("label", { class: "check" }, h("input", { type: "checkbox", id: "accept", onchange: (e) => { go.disabled = !e.target.checked; } }), h("span", null, t("accept"))),
        h("div", { class: "stack" }, go, h("button", { class: "second", onclick: () => N.exit() }, t("close")))))];
    },
    connect: () => {
      const choice = (ic, title, sub, act, id) => h("button", { class: "choice", id, onclick: act }, icon(ic), h("span", null, title, h("small", null, sub)));
      const body = [h("p", { class: "soft" }, t("connectText")), h("div", { class: "stack" },
        !store.cloud && choice("cloud", t("cloud"), t("cloudSub"), () => open("cloud"), "c-cloud"),
        !store.ha && choice("home", t("ha"), t("haSub"), () => open("ha"), "c-ha"),
        store.active !== "demo" && choice("demo", t("demo"), t("demoSub"), () => activate("demo"), "c-demo"))];
      return client ? shell(t("connectTitle"), ...body) : [h("div", { class: "scroll" }, h("div", { class: "page" }, h("h1", null, t("connectTitle")), ...body,
        h("div", { class: "list" }, ["help", "disclaimer", "privacy", "info"].map(menu)))) ];
    },
    cloud: () => {
      const user = h("input", { type: "text", id: "user", autocomplete: "username", autocapitalize: "none", spellcheck: "false", value: form.user || "" });
      const pass = h("input", { type: "password", id: "pass", autocomplete: "current-password", value: form.pass || "" });
      const eye = h("button", { type: "button", onclick: () => { const s = pass.type === "password"; pass.type = s ? "text" : "password"; eye.textContent = t(s ? "hide" : "show"); } }, t("show"));
      return shell(t("cloudTitle"), h("p", { class: "note" }, t("cloudNote")),
        h("form", { class: "stack", novalidate: true, onsubmit: (e) => { e.preventDefault(); form.user = user.value.trim(); form.pass = pass.value; loginCloud(); } },
          h("label", { class: "f" }, t("user"), user), h("label", { class: "f" }, t("password"), h("span", { class: "pw" }, pass, eye)),
          form.error && h("p", { class: "err", role: "alert" }, form.error),
          h("button", { class: "main", id: "login", disabled: form.busy }, t(form.busy ? "wait" : "login"))),
        h("p", { class: "soft small" }, t("cloudNeed")));
    },
    ha: () => {
      const url = h("input", { type: "url", id: "url", inputmode: "url", autocapitalize: "none", spellcheck: "false", placeholder: "http://homeassistant.local:8123", value: form.url || "" });
      const token = h("input", { type: "password", id: "token", autocomplete: "off", value: form.token || "" });
      const keep = () => { form.url = url.value; form.token = token.value; };
      return shell(t("haTitle"), h("p", { class: "note" }, t("haNote")),
        h("form", { class: "stack", novalidate: true, onsubmit: (e) => { e.preventDefault(); keep(); loginHa(false); } },
          h("label", { class: "f" }, t("haUrl"), url), h("p", { class: "soft small" }, t("haHttp")),
          form.error && h("p", { class: "err", role: "alert" }, form.error),
          h("button", { class: "main", id: "halogin", disabled: form.busy }, t(form.busy ? "wait" : "haLogin"))),
        form.advanced ? h("form", { class: "panel", onsubmit: (e) => { e.preventDefault(); keep(); loginHa(true); } },
          h("label", { class: "f" }, t("token"), token), h("button", { class: "second", id: "usetoken", disabled: form.busy }, t("useToken")))
          : h("button", { class: "second", id: "advanced", onclick: () => { keep(); form.advanced = true; render(); } }, t("advanced")),
        h("button", { class: "second", onclick: () => N.openUrl(REPO) }, t("guide")));
    },
    home: () => {
      const d = device();
      if (!d) {
        return [h("div", { class: "scroll" }, h("div", { class: "page" }, h("h1", null, loading ? t("loading") : error ? t("home") : t("noDevice")),
          !loading && h("p", { class: error ? "err" : "" }, error || t(store.active === "ha" ? "noDeviceHa" : "noDeviceCloud")),
          !loading && h("div", { class: "stack" }, h("button", { class: "main", onclick: () => refresh() }, t("retry")), h("button", { class: "second", onclick: () => open("settings") }, t("settings")))))];
      }
      const target = draft === null ? d.target : draft;
      const active = d.relay === true;
      const state = d.mode === null ? "unknown" : active ? (d.season === "summer" ? "cooling" : "heating") : d.mode === "off" ? "offState" : "idle";
      const locked = sending || d.mode === "off" || d.mode === null;
      const line = (from, to, color) => ({ d: arc(from, to), fill: "none", stroke: color, "stroke-width": 9, "stroke-linecap": "round" });
      const marks = [line(135, 405, "rgba(255,255,255,.24)")];
      if (target !== null) marks.push(line(135, Math.max(135.1, angle(target)), "#fff"));
      if (d.current !== null) { const [x, y] = polar(angle(d.current), 72).split(" "); marks.push({ cx: x, cy: y, r: 4.500, fill: "#ffd8a8" }); }
      const head = devices.length > 1
        ? h("select", { "aria-label": t("thermostat"), id: "pick", onchange: (e) => pick(e.target.value) }, devices.map((x) => h("option", { value: x.id, selected: x.id === d.id }, x.name)))
        : h("span", { class: "name" }, d.name);
      const known = ["off", "manual", "auto"];
      return [h("div", { class: "scroll" }, h("div", { class: "home" },
        h("section", { class: `stage ${active ? (d.season === "summer" ? "cool" : "on") : d.mode === "off" ? "off" : ""}` },
          h("div", { class: "top" }, head, h("button", { onclick: () => refresh(), disabled: loading || sending, "aria-label": t("refresh") }, icon("refresh"))),
          h("div", { class: "dial" }, svg({ viewBox: "0 0 200 200" }, ...marks),
            h("div", { class: "in" }, h("div", { class: "now", id: "now" }, `${degrees(d.current)}°`), h("div", { class: "state", id: "state" }, t(state)))),
          h("div", { class: `set${sending || draft !== null ? " wait" : ""}` },
            h("button", { id: "minus", disabled: locked || (target !== null && target <= MIN), onclick: () => nudge(-STEP), "aria-label": t("minus") }, icon("minus")),
            h("div", { "aria-live": "polite" }, h("b", { id: "target" }, `${degrees(target)}°`), t(sending ? "sending" : "target")),
            h("button", { id: "plus", disabled: locked || (target !== null && target >= MAX), onclick: () => nudge(STEP), "aria-label": t("plus") }, icon("plus")))),
        h("section", { class: "under" },
          h("div", { class: "modes", role: "group" }, known.map((m) => h("button", { id: `m-${m}`, "aria-pressed": String(d.mode === m), disabled: sending || d.mode === null, onclick: () => setMode(m) }, icon(m), t(m)))),
          (d.mode === "holiday" || d.mode === "jolly") && h("p", { class: "note" }, t("special")(t(d.mode))),
          error && h("p", { class: "note err", role: "alert" }, error), d.online === false && h("p", { class: "note err" }, t("offline")),
          h("div", { class: "facts" }, d.humidity !== null && h("span", null, `${t("humidity")} `, h("b", null, `${Math.round(d.humidity)}%`)),
            h("span", null, `${t("season")} `, h("b", null, t(d.season))),
            updated && h("span", null, `${t("updated")} `, h("b", null, updated.toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" })))),
          h("p", { class: "soft small" }, d.mode === "off" ? t("offHint") : d.mode === "auto" ? t("autoHint") : ""))))];
    },
    program: () => {
      const d = device();
      if (!d) return PAGES.home();
      return [h("div", { class: "scroll" }, h("div", { class: "page wide" }, programCard(d), h("p", { class: "soft small" }, t("saveWarn"))))];
    },
    settings: () => {
      const s = store.settings;
      const select = (key, options) => h("select", { id: `s-${key}`, onchange: (e) => { s[key] = key === "interval" ? Number(e.target.value) : e.target.value; save(); look(); schedule(); render(); } },
        options.map(([v, label]) => h("option", { value: v, selected: s[key] === v }, label)));
      const flag = (key, label) => h("label", { class: "row" }, label, h("input", { type: "checkbox", id: `s-${key}`, checked: s[key], onchange: (e) => { s[key] = e.target.checked; save(); look(); } }));
      const conn = (kind) => h("div", { class: "row" }, h("span", null, kind === "demo" ? "Demo" : t(kind), h("br"), h("span", { class: "soft small" }, store.active === kind ? t("inUse") : "")),
        h("span", null, store.active !== kind && h("button", { onclick: () => activate(kind), id: `use-${kind}` }, t("use")), " ", h("button", { class: "danger", id: `out-${kind}`, onclick: () => logout(kind) }, t("logout"))));
      return [h("div", { class: "scroll" }, h("div", { class: "page" }, h("h1", null, t("settings")),
        h("h2", null, t("connections")), h("div", { class: "list" }, store.cloud && conn("cloud"), store.ha && conn("ha"), store.active === "demo" && conn("demo"),
          (!store.cloud || !store.ha) && h("button", { class: "row", id: "add", onclick: () => open("connect") }, t("add"), icon("next"))),
        h("h2", null, t("display")), h("div", { class: "list" },
          h("label", { class: "row" }, t("theme"), select("theme", [["system", t("system")], ["light", t("light")], ["dark", t("dark")]])),
          h("label", { class: "row" }, t("language"), select("lang", [["system", t("system")], ["it", "Italiano"], ["en", "English"]])),
          h("label", { class: "row" }, t("interval"), select("interval", [30, 60, 300].map((n) => [n, t("seconds")(n)]))),
          flag("awake", t("awake")), flag("confirmOff", t("confirmOff"))),
        h("h2", null, t("about")), h("div", { class: "list" }, ["help", "info", "disclaimer", "privacy", "diagnostics"].map(menu)),
        h("button", { class: "second danger", id: "reset", onclick: reset }, t("reset"))))];
    },
    help: () => shell(t("help"), rich(t("helpBody"))),
    disclaimer: () => shell(t("disclaimer"), rich(t("disclaimerBody"))),
    privacy: () => shell(t("privacy"), rich(t("privacyBody"))),
    info: () => shell(t("info"), h("div", { class: "hero" }, logo(), h("h1", null, t("app")), h("p", null, t("unofficial")), h("p", null, `${t("version")} ${N.version()}`)),
      rich(t("infoBody")), h("div", { class: "list" }, link(t("project"), REPO), link(t("report"), `${REPO}/issues`))),
    diagnostics: () => {
      const text = [`Termo CH180 ${N.version()}`, navigator.userAgent, `connection: ${store.active || "-"} (cloud ${store.cloud ? "yes" : "no"}, ha ${store.ha ? "yes" : "no"})`,
        `devices: ${devices.length}`, ...log].join("\n");
      return shell(t("diagnostics"), h("p", null, t("diagText")), h("pre", { class: "note small", style: "white-space:pre-wrap;overflow-wrap:anywhere;margin:0" }, text),
        h("button", { class: "main", onclick: () => { N.copy(text); toast(t("copied")); } }, t("copy")));
    },
  };
  const menu = (key) => h("button", { class: "row", id: `p-${key}`, onclick: () => open(key) }, t(key), icon("next"));

  /* La stessa card della dashboard, collegata al client dell'app. */
  if (!customElements.get("ha-card")) customElements.define("ha-card", class extends HTMLElement {
    connectedCallback() { Object.assign(this.style, { display: "block", background: "var(--panel)", borderRadius: "18px" }); }
  });
  function programCard(d) {
    const key = `${store.active}|${d.id}`;
    if (!card || (cardKey !== key && !programBusy())) {
      card = document.createElement("ch180-program-card");
      card.setConfig({ entity: d.id });
      cardKey = key;
    }
    const c = client;
    card.hass = {
      language: lang(), entities: {},
      states: { [d.id]: { state: d.mode === null ? "unavailable" : d.mode, attributes: { stagione: d.season === "summer" ? "estate" : "inverno" } } },
      connection: {
        sendMessagePromise: async ({ service, service_data: a }) => {
          try {
            if (service === "get_program") return { response: { [d.id]: await c.getProgram(d.id, a.season) } };
            N.keepAwake(true);
            if (service === "set_program_temperatures") {
              try { await c.setPresets(d.id, a); } finally { look(); }
              setTimeout(() => { if (c === client) refresh(true); }, 500);
              return { response: { [d.id]: {} } };
            }
            try { await c.setProgram(d.id, a.days[0], window.CH180.buildLevels(a.comfort, a.antifreeze), a.season); } finally { look(); }
            return { response: { [d.id]: { written: a.days } } };
          } catch (e) { throw new Error(clean(e)); }
        },
      },
    };
    return card;
  }

  /* ---------- azioni ---------- */
  function free() { if (!programBusy()) return true; toast(t("busyProgram")); return false; }
  function pick(id) { if (!free()) { render(); return; } clearTimeout(sendTimer); draft = null; store.device[store.active] = id; save(); render(); }
  function activate(kind) { if (!free()) return; store.active = kind; save(); connect(); open("home"); }
  async function attempt(job) {
    form.busy = true; form.error = null;
    const mine = form;
    render();
    try { await job(); } catch (e) { mine.error = e.code === "auth" && page === "cloud" ? clean(e).split(". ")[0] : clean(e); }
    mine.busy = false;
    if (mine === form) render();
  }
  function loginCloud() {
    if (form.busy) return;
    if (!form.user || !form.pass) { form.error = t("errors").empty; render(); return; }
    attempt(async () => {
      const account = { user: form.user, hash: await sha256(form.pass), uuid: crypto.randomUUID().toUpperCase() };
      const list = await new CloudClient(http, account).list();
      if (!list.length) throw new AppError("nodevice");
      store.cloud = account;
      form.pass = "";
      if (free()) activate("cloud"); else save();
    });
  }
  let haWait = null;
  window.onHaLogin = (code, state, problem) => { if (haWait) { const w = haWait; haWait = null; w({ code, state, problem }); } };
  function loginHa(useToken) {
    if (form.busy) return;
    const url = HaClient.normalizeUrl(form.url);
    if (!url || (useToken && !form.token.trim())) { form.error = t("errors")[url ? "empty" : "url"]; render(); return; }
    attempt(async () => {
      let auth;
      if (useToken) auth = { url, token: form.token.trim() };
      else {
        const state = crypto.randomUUID();
        const { authorize, redirect } = HaClient.loginUrls(url, state);
        const result = await new Promise((ok) => { haWait = ok; N.haLogin(authorize, redirect); });
        if (!result.code || result.state !== state) throw new AppError(["network", "ssl"].includes(result.problem) ? result.problem : "cancelled");
        auth = await HaClient.exchange(http, url, result.code);
      }
      const probe = new HaClient(http, auth);
      const list = await probe.list();
      if (!list.length) { probe.revoke().catch(() => {}); form.error = t("noDeviceHa"); return; }
      store.ha = auth;
      if (free()) activate("ha"); else save();
    });
  }
  async function logout(kind) {
    if (!free() || !(await ask(t("askLogout"), t("askLogoutText"), t("remove")))) return;
    if (kind === "ha") new HaClient(http, store.ha).revoke().catch(() => {});
    delete store[kind]; delete store.device[kind];
    if (store.active === kind) store.active = store.cloud ? "cloud" : store.ha ? "ha" : null;
    save(); connect(); open(client ? "settings" : "connect");
  }
  async function reset() {
    if (!free() || !(await ask(t("askReset"), t("askResetText"), t("erase")))) return;
    if (store.ha) new HaClient(http, store.ha).revoke().catch(() => {});
    store = { settings: { ...DEFAULTS }, device: {} };
    log.length = 0;
    N.clear(); connect(); look(); open("welcome");
  }

  /* ---------- disegno ---------- */
  function look() {
    const d = dark();
    document.documentElement.dataset.theme = d ? "dark" : "light";
    document.documentElement.lang = lang();
    N.look(d);
    N.keepAwake(store.settings.awake);
  }
  function render() {
    // Non ridisegna mentre si scrive o si trascina sulla card.
    if (page === "program" && card && card.isConnected && device() && cardKey === `${store.active}|${device().id}`) { programCard(device()); return; }
    const old = $(".scroll"), top = old && old.dataset.page === page ? old.scrollTop : 0;
    const focus = document.activeElement && document.activeElement.id;
    const tabs = TABS.includes(page) && client;
    app.className = tabs ? "tabs" : "";
    app.replaceChildren(...PAGES[page]());
    if (tabs) app.append(h("nav", null, TABS.map((k) => h("button", { id: `t-${k}`, "aria-current": page === k ? "page" : undefined, onclick: () => open(k) }, icon(k), t(k)))));
    const now = $(".scroll");
    if (now) { now.dataset.page = page; now.scrollTop = top; }
    const again = focus && document.getElementById(focus);
    if (again) again.focus({ preventScroll: true });
  }

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", look);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !sending && draft === null && !programBusy()) refresh(true); });
  page = !store.accepted ? "welcome" : "home";
  look();
  schedule();
  connect();
  if (store.accepted && !client) page = "connect";
  render();
})();
