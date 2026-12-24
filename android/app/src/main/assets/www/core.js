/* Client per il cloud Intelliclima+ e per Home Assistant. Licenza Apache-2.0.
 * Protocollo CH180WiFi: ruizmarc/homebridge-intelliclima (Apache-2.0).
 * Formato del programma settimanale: mrc-labs. */
((root) => {
  "use strict";
  const CLOUD = "https://intelliclima.fantinicosmi.it/server_v1_mono/api/";
  const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "holiday"];
  const MODES = ["manual", "auto", "holiday", "jolly", "off"];
  const SLOTS = 48;

  /* code: auth | network | refused | mismatch | server | nodevice | unconfirmed */
  class AppError extends Error {
    constructor(code, detail = "") { super(detail || code); this.code = code; this.detail = detail; }
  }

  const hex = (n) => n.toString(16).toUpperCase().padStart(2, "0");
  const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const seasonNumber = (season) => (season === "summer" ? 1 : 0);

  const modeFrame = (mode, season, zone) => `1B0${mode}0${season}00${zone.toString(16).toUpperCase()}0`;
  function temperatureFrame(celsius, season, zone) {
    const tenths = Math.round(celsius * 10);
    return `0C${hex(Math.floor(tenths / 10))}${hex(tenths % 10)}0${season}${zone.toString(16).toUpperCase()}0`;
  }
  /* T1 (economy) e T2 (comfort): inviate nell'ordine che mantiene T1 < T2 in inverno e T2 < T1 in estate. */
  function presetsCommand({ economy, comfort }, season, zone, old) {
    const t1 = "03" + temperatureFrame(economy, season, zone).slice(2);
    const t2 = "06" + temperatureFrame(comfort, season, zone).slice(2);
    const t2First = season === 0 ? old.comfort !== null && economy >= old.comfort : old.economy === null || comfort < old.economy;
    return ["TEMPS", ...(t2First ? [t2, t1] : [t1, t2])].join(",");
  }
  function dayFrames(levels, day, season, zone) {
    if (levels.length !== SLOTS || levels.some((l) => ![0, 1, 2].includes(l))) throw new AppError("refused", "program");
    return Array.from({ length: 6 }, (_, block) => {
      const byte = (start) => hex([0, 1, 2, 3].reduce((sum, i) => sum + (levels[start + i] << (2 * i)), 0));
      return `36${hex(day)}${byte(block * 8)}${byte(block * 8 + 4)}${hex(zone * 16 + season * 8 + block + 1)}`;
    });
  }

  function parsePrograms(raw) {
    const out = {};
    for (const item of (raw && Array.isArray(raw.programs) && raw.programs) || []) {
      try {
        const config = typeof item.config === "string" ? JSON.parse(item.config) : item.config;
        const levels = config.values.map(Number);
        const day = Number(item.day);
        if (day >= 1 && day <= 8 && levels.length === SLOTS && levels.every((l) => [0, 1, 2].includes(l))) {
          out[day] = { name: String(item.name || ""), levels };
        }
      } catch (e) { /* voce illeggibile: ignorata */ }
    }
    return out;
  }
  const byDayName = (programs) =>
    Object.fromEntries(DAYS.map((d, i) => [d, programs[i + 1]]).filter(([, p]) => p).map(([d, p]) => [d, p.levels]));

  /* "06:30-08:30, 17:00-22:30" -> fasce, il resto economy */
  function buildLevels(comfort, frost) {
    const levels = Array(SLOTS).fill(1);
    const slot = (t) => { const [h, m] = t.split(":").map(Number); return h * 2 + (m === 30 ? 1 : 0); };
    for (const [text, level] of [[comfort, 2], [frost, 0]]) {
      for (const part of (text || "").split(",").map((x) => x.trim()).filter(Boolean)) {
        const [a, b] = part.split("-").map(slot);
        levels.fill(level, a, b);
      }
    }
    return levels;
  }
  const equal = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]);

  async function sha256(text) {
    const digest = await root.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /* Un'operazione alla volta. */
  function queue() {
    let last = Promise.resolve();
    return (job) => { const run = last.then(job, job); last = run.catch(() => {}); return run; };
  }

  /* http(method, url, headers, body, timeoutMs) -> {status, body}; rifiuta se la rete manca. */
  class CloudClient {
    constructor(http, account, options = {}) {
      this.http = http;
      this.account = account; // {user, hash, uuid}
      this.base = options.base || CLOUD;
      this.commandDelay = options.commandDelay === undefined ? 2000 : options.commandDelay;
      this.poll = options.poll === undefined ? 2000 : options.poll;
      this.timeout = options.timeout || 90000;
      this.checkDelay = options.checkDelay === undefined ? 3000 : options.checkDelay;
      this.kind = "cloud";
      this._lock = queue();
      this._programLock = queue();
      this._token = "";
      this._raw = {};
    }

    async _request(path, body, auth = true) {
      const headers = { "Content-Type": "application/json", Accept: "application/json" };
      if (auth) Object.assign(headers, { Token: this._token, Tokenid: this._user, Reqid: "xxx" });
      let answer;
      try {
        answer = await this.http("POST", this.base + path, headers, body === undefined ? "" : JSON.stringify(body), 20000);
      } catch (e) {
        throw new AppError("network"); // L'indirizzo di accesso contiene l'hash: mai mostrarlo.
      }
      if (answer.status === 401 || answer.status === 403) throw new AppError("refused", `HTTP ${answer.status}`);
      if (answer.status < 200 || answer.status > 299) throw new AppError("server", `HTTP ${answer.status}`);
      try { return JSON.parse(answer.body); } catch (e) { throw new AppError("server", "JSON"); }
    }

    async _login() {
      const { user, hash, uuid } = this.account;
      this._token = "";
      const data = await this._request(`user/login/${encodeURIComponent(user)}/${hash}`, {
        manufacturer: "Android", model: "CH180 app", platform: "Android", version: "1.0.0",
        serial: "unknown", uuid, language: "english",
      }, false);
      if (!data || data.status !== "OK") {
        const wrong = data && ["NO_USERNAME", "NO_PASSWORD"].includes(data.error);
        throw new AppError(wrong ? "auth" : "server", wrong ? "" : String((data && data.error) || "login").slice(0, 60));
      }
      if (!data.token || !data.id) throw new AppError("server", "token");
      this._token = String(data.token);
      this._user = String(data.id);
      const homes = await this._request(`casa/elenco2/${encodeURIComponent(this._user)}`);
      if (!homes || homes.status !== "OK") throw new AppError("server", "elenco2");
      const ids = Object.values(homes.houses || {}).flat().map((d) => String((d && d.id) || ""));
      this._ids = [...new Set(ids.filter((id) => /^\d+$/.test(id) && Number(id) > 0))];
    }

    /* Esegue; se il cloud rifiuta, rinnova la sessione e ritenta una volta. */
    async _retry(job) {
      if (this._token) {
        try { return await job(); } catch (e) { if (e.code === "auth" || e.code === "network") throw e; }
      }
      await this._login();
      return job();
    }

    list() {
      return this._lock(() => this._retry(async () => {
        const raw = {};
        for (const id of this._ids) {
          const data = await this._request("sync/cronos380", { IDs: id, ECOs: "", includi_eco: true, includi_ledot: true });
          if (!data || data.status !== "OK" || !Array.isArray(data.data)) throw new AppError("refused", "sync");
          for (const item of data.data) {
            let model = item.model;
            try { if (typeof model === "string") model = JSON.parse(model); } catch (e) { model = null; }
            if (model && String(model.modello || "").toLowerCase() === "ch180wifi" && item.crono_sn) raw[String(item.crono_sn)] = item;
          }
        }
        this._raw = raw;
        return Object.keys(raw).map((sn) => this._device(sn));
      }));
    }

    _device(sn) {
      const d = this._raw[sn];
      const summer = num(d.ws) === 1;
      const mode = MODES[num(d.c_mode)] || null;
      const manual = num(summer ? d.tmans : d.tmanw);
      const rh = num(d.rh);
      const target = mode === "manual" || mode === "off" ? manual : mode === "jolly" ? num(summer ? d.jts : d.jtw) : num(d.tset);
      return {
        id: sn, name: String(d.name || "CH180WiFi"), current: num(d.t_amb), target, manual, mode,
        season: summer ? "summer" : "winter", humidity: rh !== null && rh > 0 && rh <= 100 ? rh : null,
        relay: num(d.relay) === null ? null : num(d.relay) === 1,
        online: d.online === undefined || d.online === null || d.online === "" ? null : String(d.online) !== "OFFLINE",
        t1: num(summer ? d.t1s : d.t1w), t2: num(summer ? d.t2s : d.t2w), programmable: true,
      };
    }

    async _send(sn, frame) {
      return this._retry(async () => {
        const data = await this._request(`crono/send/${encodeURIComponent(sn)}/${frame}`);
        if (!data || data.status !== "OK") throw new AppError("refused", "send");
      });
    }

    _where(sn) {
      const d = this._raw[sn];
      if (!d) throw new AppError("nodevice");
      return [num(d.ws) === 1 ? 1 : 0, num(d.zone) || 0, String(d.id || "")];
    }

    setTarget(sn, celsius) {
      return this._lock(async () => {
        const [season, zone] = this._where(sn);
        await this._send(sn, temperatureFrame(celsius, season, zone));
        await sleep(this.commandDelay);
        await this._send(sn, modeFrame(0, season, zone));
      });
    }

    setMode(sn, mode) {
      if (mode === "manual") {
        const manual = this._device(sn).manual;
        return manual === null ? Promise.reject(new AppError("refused", "setpoint")) : this.setTarget(sn, manual);
      }
      return this._lock(async () => {
        const [season, zone] = this._where(sn);
        await this._send(sn, "2600000000");
        await this._send(sn, modeFrame(mode === "off" ? 4 : 1, season, zone));
      });
    }

    _program(step, path, body, any) {
      return this._lock(() => this._retry(async () => {
        const data = await this._request(path, body);
        const status = data && !Array.isArray(data) ? data.status : undefined;
        if (!any && status !== undefined && status !== null && status !== "OK") {
          throw new AppError("refused", `${step}: ${String(status).slice(0, 40)}`);
        }
        return data;
      }));
    }

    async _readProgram(sn, season) {
      const id = this._where(sn)[2];
      return parsePrograms(await this._program("list", `programs2/list/${encodeURIComponent(id)}/${seasonNumber(season)}`));
    }

    async getProgram(sn, season) {
      const levels = byDayName(await this._readProgram(sn, season));
      return { levels, temperatures: this._presets(sn, seasonNumber(season)) };
    }

    _presets(sn, season) {
      const d = this._raw[sn] || {};
      return { economy: num(season ? d.t1s : d.t1w), comfort: num(season ? d.t2s : d.t2w) };
    }

    /* Solo per la stagione in uso, come l'app ufficiale. Finisce quando il termostato conferma i valori. */
    async setPresets(sn, wanted) {
      const [season, zone] = this._where(sn);
      if (season === 0 ? wanted.economy >= wanted.comfort : wanted.comfort >= wanted.economy) throw new AppError("refused", "T1/T2");
      const command = presetsCommand(wanted, season, zone, this._presets(sn, season));
      await this._lock(() => this._send(sn, command));
      for (let i = 0; i < 10; i++) {
        await sleep(this.checkDelay);
        await this.list();
        const now = this._presets(sn, season);
        if (now.economy === wanted.economy && now.comfort === wanted.comfort) return;
      }
      throw new AppError("unconfirmed");
    }

    setProgram(sn, dayName, levels, seasonName) {
      return this._programLock(async () => {
        const [, zone, id] = this._where(sn);
        const season = seasonNumber(seasonName);
        const day = DAYS.indexOf(dayName) + 1;
        const frames = dayFrames(levels, day, season, zone);
        // Senza leggere il programma attuale non si scrive nulla.
        const current = (await this._readProgram(sn, seasonName))[day];
        if (!current) throw new AppError("refused", "list");
        await this._program("changetocrono", "programs2/changetocrono/", { serial: sn, comandi: ["PROGS", ...frames].join(",") });
        const end = Date.now() + this.timeout;
        for (;;) {
          await sleep(this.poll);
          const answer = JSON.stringify(await this._program("changecheck", `programs2/changecheck/${encodeURIComponent(sn)}`, undefined, true));
          if (answer.includes("PROGERROR")) throw new AppError("refused", "PROGERROR");
          if (answer.includes("PROGOK")) break;
          if (Date.now() > end) throw new AppError("refused", "timeout");
        }
        await this._program("changedaytodb", "programs2/changedaytodb/", {
          uid: `${id}-${season}-${day}`, profile: JSON.stringify(levels.map(String)), name: current.name,
        });
        const saved = (await this._readProgram(sn, seasonName))[day];
        if (!saved || !equal(saved.levels, levels)) throw new AppError("mismatch");
      });
    }
  }

  /* auth: {url, clientId, refresh} oppure {url, token} (token di lunga durata) */
  class HaClient {
    constructor(http, auth) {
      this.http = http;
      this.auth = auth;
      this.kind = "ha";
      this._access = auth.token || "";
      this._expires = auth.token ? Infinity : 0;
      this._lock = queue();
    }

    static normalizeUrl(text) {
      let value = String(text || "").trim();
      if (!value) return null;
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `http://${value}`;
      let url;
      try { url = new URL(value); } catch (e) { return null; }
      if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
      return url.origin;
    }

    static async _tokenCall(http, url, fields) {
      const body = Object.entries(fields).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
      let answer;
      try {
        answer = await http("POST", `${url}/auth/token`, { "Content-Type": "application/x-www-form-urlencoded" }, body, 20000);
      } catch (e) { throw new AppError("network"); }
      if (answer.status === 400 || answer.status === 401 || answer.status === 403) throw new AppError("auth");
      if (answer.status !== 200) throw new AppError("server", `HTTP ${answer.status}`);
      try { return JSON.parse(answer.body); } catch (e) { throw new AppError("server", "JSON"); }
    }

    static loginUrls(url, state) {
      const clientId = `${url}/`;
      const redirect = `${url}/?ch180_callback=1`;
      const q = `response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirect)}&state=${encodeURIComponent(state)}`;
      return { clientId, redirect, authorize: `${url}/auth/authorize?${q}` };
    }

    static async exchange(http, url, code) {
      const clientId = `${url}/`;
      const data = await HaClient._tokenCall(http, url, { grant_type: "authorization_code", code, client_id: clientId });
      if (!data.refresh_token) throw new AppError("auth");
      return { url, clientId, refresh: data.refresh_token };
    }

    async _ensure() {
      if (Date.now() < this._expires - 60000) return;
      await this._lock(async () => {
        if (Date.now() < this._expires - 60000) return;
        const data = await HaClient._tokenCall(this.http, this.auth.url, {
          grant_type: "refresh_token", refresh_token: this.auth.refresh, client_id: this.auth.clientId,
        });
        this._access = data.access_token;
        this._expires = Date.now() + (data.expires_in || 1800) * 1000;
      });
    }

    async _api(method, path, body, timeout = 20000) {
      for (let attempt = 0; ; attempt++) {
        await this._ensure();
        let answer;
        try {
          answer = await this.http(method, `${this.auth.url}/api/${path}`,
            { Authorization: `Bearer ${this._access}`, "Content-Type": "application/json" },
            body === undefined ? null : JSON.stringify(body), timeout);
        } catch (e) { throw new AppError("network"); }
        if (answer.status === 401 && !attempt && !this.auth.token) { this._expires = 0; continue; }
        if (answer.status === 401 || answer.status === 403) throw new AppError("auth");
        if (answer.status < 200 || answer.status > 299) throw new AppError("ha", `HTTP ${answer.status}`);
        try { return JSON.parse(answer.body); } catch (e) { throw new AppError("server", "JSON"); }
      }
    }

    async list() {
      const states = await this._api("GET", "states");
      return states
        .filter((s) => s.entity_id.startsWith("climate.") && s.attributes && "modalita_termostato" in s.attributes && "stagione" in s.attributes
          || (s.entity_id.startsWith("climate.") && s.state === "unavailable" && s.entity_id === this.known))
        .map((s) => {
          const a = s.attributes;
          const gone = s.state === "unavailable" || s.state === "unknown";
          const special = { vacanza: "holiday", jolly: "jolly" }[a.modalita_termostato];
          return {
            id: s.entity_id, name: String(a.friendly_name || s.entity_id), current: num(a.current_temperature), target: num(a.temperature),
            mode: gone ? null : special || { off: "off", auto: "auto", heat: "manual", cool: "manual" }[s.state] || null,
            season: a.stagione === "estate" ? "summer" : "winter", humidity: num(a.current_humidity),
            relay: a.hvac_action === undefined ? null : ["heating", "cooling"].includes(a.hvac_action),
            online: gone ? false : null, t1: null, t2: null, programmable: true,
          };
        });
    }

    async setTarget(id, celsius, device) {
      await this._api("POST", "services/climate/set_temperature",
        { entity_id: id, temperature: celsius, hvac_mode: device && device.season === "summer" ? "cool" : "heat" }, 60000);
    }

    async setMode(id, mode, device) {
      const manual = device && device.season === "summer" ? "cool" : "heat";
      await this._api("POST", "services/climate/set_hvac_mode", { entity_id: id, hvac_mode: mode === "manual" ? manual : mode }, 60000);
    }

    async getProgram(id, season) {
      const data = await this._api("POST", "services/fantini_ch180/get_program?return_response", { entity_id: id, season }, 90000);
      const answer = data && data.service_response && data.service_response[id];
      if (!answer || !answer.levels) throw new AppError("version");
      return { levels: answer.levels, temperatures: answer.temperatures };
    }

    async setProgram(id, day, levels, season) {
      const runs = (level) => {
        const out = [];
        for (let i = 0; i < SLOTS; i++) {
          if (levels[i] !== level) continue;
          const from = i;
          while (i + 1 < SLOTS && levels[i + 1] === level) i++;
          out.push(`${clock(from)}-${clock(i + 1)}`);
        }
        return out.join(", ");
      };
      await this._api("POST", "services/fantini_ch180/set_program?return_response",
        { entity_id: id, days: [day], season, comfort: runs(2), antifreeze: runs(0) }, 240000);
    }

    async setPresets(id, { economy, comfort }) {
      await this._api("POST", "services/fantini_ch180/set_program_temperatures?return_response", { entity_id: id, economy, comfort }, 120000);
    }

    async revoke() {
      if (!this.auth.refresh) return;
      await this.http("POST", `${this.auth.url}/auth/revoke`, { "Content-Type": "application/x-www-form-urlencoded" },
        `token=${encodeURIComponent(this.auth.refresh)}`, 10000);
    }
  }
  const clock = (slot) => `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`;

  /* Termostato finto: nessuna rete. */
  class DemoClient {
    constructor(name, delay = 500) {
      const day = (...runs) => { const l = Array(SLOTS).fill(1); runs.forEach(([a, b]) => l.fill(2, a, b)); return l; };
      const work = () => day([13, 17], [35, 45]);
      const rest = () => day([16, 46]);
      const week = () => Object.fromEntries(DAYS.map((d, i) => [d, i < 5 ? work() : i < 7 ? rest() : day()]));
      this.kind = "demo";
      this.delay = delay;
      this.programs = { winter: week(), summer: week() };
      this.presets = { winter: { economy: 17, comfort: 20.5 }, summer: { economy: 28, comfort: 25 } };
      this.device = {
        id: "demo", name, current: 19.4, target: 20.5, manual: 20, mode: "auto", season: "winter", humidity: 47,
        relay: true, online: true, t1: 17, t2: 20.5, programmable: true,
      };
    }
    async list() { await sleep(this.delay); return [{ ...this.device }]; }
    async setTarget(id, celsius) { await sleep(this.delay); this._set({ target: celsius, manual: celsius, mode: "manual" }); }
    async setMode(id, mode) { await sleep(this.delay); this._set({ mode, target: mode === "auto" ? this.presets.winter.comfort : this.device.manual }); }
    _set(change) { Object.assign(this.device, change); this.device.relay = this.device.mode !== "off" && this.device.target > this.device.current; }
    async getProgram(id, season) {
      await sleep(this.delay);
      return { levels: Object.fromEntries(Object.entries(this.programs[season]).map(([d, l]) => [d, [...l]])), temperatures: { ...this.presets[season] } };
    }
    async setPresets(id, wanted) { await sleep(this.delay); this.presets.winter = { ...wanted }; if (this.device.mode === "auto") this._set({ target: wanted.comfort }); }
    async setProgram(id, day, levels, season) { await sleep(this.delay * 3); this.programs[season][day] = [...levels]; }
  }

  const api = { AppError, CloudClient, HaClient, DemoClient, DAYS, modeFrame, temperatureFrame, presetsCommand, dayFrames, parsePrograms, buildLevels, sha256 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CH180 = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
