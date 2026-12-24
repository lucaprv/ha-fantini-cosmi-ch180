/* Card del programma settimanale per Fantini Cosmi CH180WiFi. Licenza Apache-2.0. */
(() => {
  const SLOTS = 48;
  const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "holiday"];
  const LEVELS = ["frost", "economy", "comfort"];
  const TEXT = {
    it: {
      title: "Programma settimanale",
      days: ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica", "Vacanza"],
      short: ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom", "Vac"],
      winter: "Inverno", summer: "Estate", season: "Stagione",
      comfort: "Comfort", economy: "Economy", frost: "Antigelo", off: "Spento",
      brush: "Scegli il livello, poi tocca o trascina sulle ore",
      copy: "Salva le stesse fasce anche in", save: "Salva nel termostato", undo: "Annulla modifiche",
      retry: "Riprova", loading: "Lettura del programma…",
      confirm: (d) => `Verrà riscritto: ${d}. Servono circa 30 secondi per giorno.`,
      yes: "Conferma", no: "Indietro",
      saving: (d, i, n) => `Scrittura di ${d} (${i} di ${n})…`,
      saved: (d) => `Salvato: ${d}.`,
      failed: (d, e) => `${d} non salvato: ${e}. Controlla il display: la modifica potrebbe essere arrivata comunque.`,
      partial: (d) => `Giorni già salvati: ${d}.`,
      loadError: (e) => `Lettura non riuscita: ${e}`,
      notAuto: "Il termostato segue questo programma solo in automatico.",
      missing: "Scegli un'entità del CH180WiFi nella configurazione della card.",
      unavailable: "Termostato non disponibile.", unsaved: "modificato", entity: "Termostato", name: "Titolo",
      dayMissing: "Il cloud non ha restituito questo giorno.",
      temps: "Temperature", lower: (n) => `Abbassa ${n}`, raise: (n) => `Alza ${n}`, saveTemps: "Salva temperature",
      otherSeason: (s) => `Si modificano solo per la stagione in uso (${s}).`,
      order: (s) => (s === "summer" ? "In estate comfort deve essere più bassa di economy." : "In inverno comfort deve essere più alta di economy."),
      confirmTemps: (c, e) => `Verranno impostate comfort ${c} ed economy ${e}. Valgono per tutti i giorni.`,
      savingTemps: "Invio delle temperature…", savedTemps: "Temperature salvate.",
      failedTemps: (e) => `Temperature non confermate: ${e}. Controlla il display: potrebbero essere arrivate comunque.`,
    },
    en: {
      title: "Weekly program",
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "Holiday"],
      short: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Hol"],
      winter: "Winter", summer: "Summer", season: "Season",
      comfort: "Comfort", economy: "Economy", frost: "Antifreeze", off: "Off",
      brush: "Pick a level, then tap or drag across the hours",
      copy: "Save the same periods to", save: "Save to thermostat", undo: "Undo changes",
      retry: "Try again", loading: "Reading the program…",
      confirm: (d) => `This will rewrite: ${d}. It takes about 30 seconds per day.`,
      yes: "Confirm", no: "Back",
      saving: (d, i, n) => `Writing ${d} (${i} of ${n})…`,
      saved: (d) => `Saved: ${d}.`,
      failed: (d, e) => `${d} was not saved: ${e}. Check the display: the change may have arrived anyway.`,
      partial: (d) => `Days already saved: ${d}.`,
      loadError: (e) => `Could not read the program: ${e}`,
      notAuto: "The thermostat follows this program only in auto mode.",
      missing: "Pick a CH180WiFi entity in the card settings.",
      unavailable: "Thermostat unavailable.", unsaved: "changed", entity: "Thermostat", name: "Title",
      dayMissing: "The cloud did not return this day.",
      temps: "Temperatures", lower: (n) => `Lower ${n}`, raise: (n) => `Raise ${n}`, saveTemps: "Save temperatures",
      otherSeason: (s) => `They can be changed only for the current season (${s}).`,
      order: (s) => (s === "summer" ? "In summer comfort must be lower than economy." : "In winter comfort must be higher than economy."),
      confirmTemps: (c, e) => `Comfort will be set to ${c} and economy to ${e}. They apply to every day.`,
      savingTemps: "Sending the temperatures…", savedTemps: "Temperatures saved.",
      failedTemps: (e) => `Temperatures not confirmed: ${e}. Check the display: they may have arrived anyway.`,
    },
  };

  const time = (slot) => `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`;
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]);

  /* [1,1,2,2,…] -> [{from, to, level}] */
  function periods(levels) {
    const out = [];
    levels.forEach((level, i) => {
      const last = out[out.length - 1];
      if (last && last.level === level) last.to = i + 1;
      else out.push({ from: i, to: i + 1, level });
    });
    return out;
  }
  const asText = (levels, level) =>
    periods(levels).filter((p) => p.level === level).map((p) => `${time(p.from)}-${time(p.to)}`).join(", ");

  const CSS = `
    :host { --c2: var(--ch180-comfort-color, #e8710a); --c1: var(--ch180-economy-color, #5b9bd5); --c0: var(--ch180-frost-color, #8a94a0); }
    ha-card { padding: 16px; container-type: inline-size; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
    h2 { margin: 0; font-size: 1.25rem; font-weight: 500; color: var(--primary-text-color); }
    h3 { margin: 0; font-size: 1.05rem; font-weight: 500; }
    button { font: inherit; color: var(--primary-text-color); cursor: pointer; border: 0; background: none; }
    button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    button:disabled { cursor: default; opacity: .5; }
    .seg { display: inline-flex; border: 1px solid var(--divider-color); border-radius: 10px; overflow: hidden; }
    .seg button { min-height: 44px; padding: 0 14px; }
    .seg button[aria-pressed=true] { background: var(--primary-color); color: var(--text-primary-color, #fff); }
    .day { display: grid; grid-template-columns: 44px 1fr; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 4px 8px; border-radius: 10px; text-align: left; box-sizing: border-box; }
    .day[aria-pressed=true] { background: color-mix(in srgb, var(--primary-color) 14%, transparent); font-weight: 600; }
    .bar { display: flex; height: 16px; border-radius: 5px; overflow: hidden; }
    .bar i { display: block; }
    .bar.empty { background: var(--divider-color); }
    .temps { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--divider-color); }
    .temp { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 8px; }
    .temp > span { display: inline-flex; align-items: center; gap: 8px; }
    .step { display: inline-flex; align-items: center; gap: 4px; }
    .step b { min-width: 68px; text-align: center; font-weight: 600; font-size: 1.15rem; font-variant-numeric: tabular-nums; }
    .step button { width: 48px; height: 48px; border: 1px solid var(--divider-color); border-radius: 50%; font-size: 1.4rem; line-height: 1; }
    .axis { display: flex; justify-content: space-between; margin: 0 8px 0 62px; font-size: .75rem; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
    .l0 { background: var(--c0); } .l1 { background: var(--c1); } .l2 { background: var(--c2); }
    .edit { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--divider-color); }
    .sub { color: var(--secondary-text-color); font-size: .9rem; margin: 6px 0 12px; }
    .tag { font-size: .8rem; color: var(--secondary-text-color); font-weight: 400; margin-left: 6px; }
    .brushes { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
    .brushes button { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border: 1px solid var(--divider-color); border-radius: 10px; }
    .brushes button[aria-pressed=true] { border-color: var(--primary-text-color); box-shadow: inset 0 0 0 1px var(--primary-text-color); font-weight: 600; }
    .dot { width: 14px; height: 14px; border-radius: 4px; }
    .grid { display: grid; gap: 6px; touch-action: none; user-select: none; -webkit-user-select: none; }
    .row { display: grid; grid-template-columns: 44px repeat(12, 1fr); gap: 2px; align-items: center; }
    .row span { font-size: .8rem; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
    .slot { height: 44px; padding: 0; border-radius: 4px; min-width: 0; }
    .slot:nth-child(2n+3) { margin-right: 2px; }
    .list { margin: 12px 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px 16px; font-variant-numeric: tabular-nums; }
    .list li { display: inline-flex; align-items: center; gap: 6px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chips button { min-height: 44px; min-width: 52px; padding: 0 10px; border: 1px solid var(--divider-color); border-radius: 10px; }
    .chips button[aria-pressed=true] { background: color-mix(in srgb, var(--primary-color) 18%, transparent); border-color: var(--primary-color); font-weight: 600; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; }
    .actions button { min-height: 48px; padding: 0 18px; border-radius: 10px; border: 1px solid var(--divider-color); }
    .actions .main { background: var(--primary-color); color: var(--text-primary-color, #fff); border-color: transparent; font-weight: 500; }
    .msg { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--secondary-background-color); overflow-wrap: anywhere; }
    .msg.err { border-left: 4px solid var(--error-color, #db4437); }
    .msg.ok { border-left: 4px solid var(--success-color, #43a047); }
    .busy .day, .busy .temp, .busy .edit > :not(.actions):not(.msg) { pointer-events: none; opacity: .55; }
    @container (min-width: 720px) {
      .cols { display: grid; grid-template-columns: minmax(260px, 2fr) 3fr; grid-template-rows: auto 1fr; column-gap: 24px; }
      .edit { grid-column: 2; grid-row: 1 / span 2; }
      .temps { grid-column: 1; }
      .edit { margin-top: 0; padding-top: 0; border-top: 0; }
    }`;

  class Ch180ProgramCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._season = null;
      this._saved = {};
      this._draft = {};
      this._temps = null; // {economy, comfort} letti dal termostato
      this._tempsDraft = null;
      this._day = DAYS[(new Date().getDay() + 6) % 7];
      this._brush = 2;
      this._copy = new Set();
      this._phase = "idle"; // idle | loading | ready | confirm | saving
      this._msg = null;
      this._request = 0;
      this.shadowRoot.addEventListener("click", (ev) => this._click(ev));
      this.shadowRoot.addEventListener("pointerdown", (ev) => this._paintStart(ev));
    }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      const changed = this._config && this._config.entity !== config.entity;
      this._config = config;
      if (changed) {
        this._season = null;
        this._saved = {};
        this._draft = {};
        this._temps = null;
        this._tempsDraft = null;
        this._phase = "idle";
        this._request++;
      }
      if (this._hass) this.hass = this._hass;
    }

    set hass(hass) {
      this._hass = hass;
      if (!this._config) return;
      const state = this._stateObj;
      const key = `${state && state.state}|${state && state.attributes.stagione}|${hass.language}`;
      const usable = state && state.state !== "unavailable";
      if (usable && this._phase === "idle") {
        this._season = this._season || this._current;
        this._key = key;
        this._load();
      } else if (key !== this._key || !this._drawn) {
        this._key = key;
        if (!this._painting) this._render();
      }
    }

    get _stateObj() { return this._hass && this._config.entity ? this._hass.states[this._config.entity] : undefined; }
    get _current() { return this._stateObj && this._stateObj.attributes.stagione === "estate" ? "summer" : "winter"; }
    get _t() { return TEXT[((this._hass && this._hass.language) || "en").startsWith("it") ? "it" : "en"]; }
    get _busy() { return this._phase === "loading" || this._phase === "saving"; }
    _dayName(day) { return this._t.days[DAYS.indexOf(day)]; }
    _levelName(level) { return level === 0 && this._season === "summer" ? this._t.off : this._t[LEVELS[level]]; }
    _levels(day) { return this._draft[day] || this._saved[day]; }
    _changed(day) { return !!this._draft[day] && !same(this._draft[day], this._saved[day]); }
    get _dirty() { return DAYS.some((day) => this._changed(day)); }

    get _tempsChanged() {
      return !!this._tempsDraft && ["economy", "comfort"].some((k) => this._tempsDraft[k] !== this._temps[k]);
    }
    get _tempsValid() {
      const { economy, comfort } = this._tempsDraft || this._temps;
      return this._season === "summer" ? comfort < economy : economy < comfort;
    }
    _degrees(value) {
      return `${value.toLocaleString((this._hass && this._hass.language) || "en", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°`;
    }
    _nudge(key, step) {
      const from = (this._tempsDraft || this._temps)[key];
      // Passi di mezzo grado, anche partendo da un valore come 20,3.
      const next = step > 0 ? Math.floor(from * 2 + 1e-6) / 2 + 0.5 : Math.ceil(from * 2 - 1e-6) / 2 - 0.5;
      this._tempsDraft = { ...(this._tempsDraft || this._temps), [key]: Math.min(30, Math.max(5, next)) };
    }

    /* Giorni da scrivere, ognuno con le proprie fasce. */
    _plan() {
      const plan = {};
      DAYS.forEach((day) => { if (this._changed(day)) plan[day] = this._draft[day]; });
      this._copy.forEach((day) => {
        const levels = this._levels(this._day);
        if (levels && !same(levels, this._saved[day])) plan[day] = levels;
        else delete plan[day];
      });
      return plan;
    }

    async _call(service, data) {
      const entity = this._config.entity;
      const result = await this._hass.connection.sendMessagePromise({
        type: "call_service", domain: "fantini_ch180", service,
        service_data: data, target: { entity_id: entity }, return_response: true,
      });
      return result.response[entity];
    }

    async _load() {
      const request = ++this._request;
      this._phase = "loading";
      this._msg = null;
      this._render();
      try {
        const answer = await this._call("get_program", { season: this._season });
        if (request !== this._request) return;
        this._saved = answer.levels || {};
        const temps = answer.temperatures;
        this._temps = temps && Number.isFinite(temps.economy) && Number.isFinite(temps.comfort) ? { economy: temps.economy, comfort: temps.comfort } : null;
        this._tempsDraft = null;
        this._draft = {};
        this._copy.clear();
        if (!Object.keys(this._saved).length) throw new Error(this._t.dayMissing);
      } catch (err) {
        if (request !== this._request) return;
        this._saved = {};
        this._msg = { type: "err", text: this._t.loadError(err.message || err), retry: true };
      }
      this._phase = "ready";
      this._render();
    }

    async _save() {
      const plan = this._plan();
      const days = DAYS.filter((day) => plan[day]);
      const season = this._season;
      const request = this._request;
      const done = [];
      this._phase = "saving";
      for (const day of days) {
        this._msg = { text: this._t.saving(this._dayName(day), done.length + 1, days.length) };
        this._render();
        try {
          await this._call("set_program", {
            days: [day], season, comfort: asText(plan[day], 2), antifreeze: asText(plan[day], 0),
          });
          if (request !== this._request) return;
        } catch (err) {
          if (request !== this._request) return;
          const names = done.map((d) => this._dayName(d)).join(", ");
          this._msg = { type: "err", text: `${this._t.failed(this._dayName(day), err.message || err)}${names ? ` ${this._t.partial(names)}` : ""}` };
          this._phase = "ready";
          this._render();
          return;
        }
        this._saved[day] = [...plan[day]];
        delete this._draft[day];
        this._copy.delete(day);
        done.push(day);
      }
      this._copy.clear();
      this._msg = { type: "ok", text: this._t.saved(done.map((d) => this._dayName(d)).join(", ")) };
      this._phase = "ready";
      this._render();
    }

    async _saveTemps() {
      const wanted = { ...this._tempsDraft };
      const request = this._request;
      this._phase = "saving";
      this._msg = { text: this._t.savingTemps, temps: true };
      this._render();
      try {
        await this._call("set_program_temperatures", wanted);
        if (request !== this._request) return;
        this._temps = wanted;
        this._tempsDraft = null;
        this._msg = { type: "ok", text: this._t.savedTemps, temps: true };
      } catch (err) {
        if (request !== this._request) return;
        this._msg = { type: "err", text: this._t.failedTemps(err.message || err), temps: true };
      }
      this._phase = "ready";
      this._render();
    }

    _paint(slot) {
      const levels = this._levels(this._day);
      if (!levels || levels[slot] === this._brush) return;
      const draft = [...levels];
      // Riempie anche le fasce saltate da un trascinamento veloce.
      const from = this._last === undefined ? slot : this._last;
      for (let i = Math.min(from, slot); i <= Math.max(from, slot); i++) draft[i] = this._brush;
      this._draft[this._day] = draft;
      this.shadowRoot.querySelectorAll(".slot").forEach((el) => {
        el.className = `slot l${draft[Number(el.dataset.slot)]}`;
      });
    }

    _paintStart(ev) {
      const el = ev.target.closest(".slot");
      if (!el || this._phase !== "ready" || ev.button) return;
      ev.preventDefault();
      this._painting = true;
      this._last = undefined;
      const move = (e) => {
        const hit = this.shadowRoot.elementFromPoint(e.clientX, e.clientY);
        const slot = hit && hit.closest && hit.closest(".slot");
        if (!slot) return;
        this._paint(Number(slot.dataset.slot));
        this._last = Number(slot.dataset.slot);
      };
      const end = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        this._painting = false;
        this._msg = null;
        this._render();
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      move(ev);
    }

    _click(ev) {
      const el = ev.target.closest("button");
      if (!el || el.disabled) return;
      const { act, value } = el.dataset;
      if (el.classList.contains("slot")) {
        // Il puntatore è già gestito: qui solo la tastiera.
        if (ev.detail !== 0 || this._phase !== "ready") return;
        this._last = undefined;
        this._paint(Number(el.dataset.slot));
      } else if (act === "day") { this._day = value; this._copy.clear(); this._phase = "ready"; }
      else if (act === "brush") this._brush = Number(value);
      else if (act === "copy") { this._copy.has(value) ? this._copy.delete(value) : this._copy.add(value); this._phase = "ready"; }
      else if (act === "season") {
        if (value === this._season) return;
        this._season = value;
        this._load();
        return;
      } else if (act === "up" || act === "down") { this._nudge(value, act === "up" ? 1 : -1); this._phase = "ready"; this._msg = null; }
      else if (act === "temps-ask") { this._phase = "confirm-temps"; this._msg = null; }
      else if (act === "temps-undo") { this._tempsDraft = null; this._phase = "ready"; }
      else if (act === "temps-save") { this._saveTemps(); return; }
      else if (act === "undo") { this._draft = {}; this._copy.clear(); this._msg = null; }
      else if (act === "ask") { this._phase = "confirm"; this._msg = null; }
      else if (act === "back") this._phase = "ready";
      else if (act === "save") { this._save(); return; }
      else if (act === "retry") { this._load(); return; }
      this._render(el);
    }

    _render(focus) {
      const t = this._t;
      const state = this._stateObj;
      const key = focus && Object.entries(focus.dataset).map(([k, v]) => `[data-${k}="${v}"]`).join("");
      const root = document.createElement("div");
      const add = (parent, tag, props = {}, ...children) => {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(props)) {
          if (k === "data") Object.assign(el.dataset, v);
          else if (k === "text") el.textContent = v;
          else if (k === "style") el.style.cssText = v;
          else if (k === "disabled") el.disabled = v;
          else el.setAttribute(k, v);
        }
        children.forEach((child) => el.append(child));
        parent.append(el);
        return el;
      };
      const card = add(root, "ha-card");
      const head = add(card, "div", { class: "head" });
      add(head, "h2", { text: this._config.title || t.title });
      if (!state || state.state === "unavailable") {
        add(card, "div", { class: "msg", text: state || this._config.entity ? t.unavailable : t.missing });
        this._show(root);
        return;
      }
      const seg = add(head, "div", { class: "seg", role: "group", "aria-label": t.season });
      const lock = this._busy || this._dirty || this._tempsChanged;
      ["winter", "summer"].forEach((s) =>
        add(seg, "button", { data: { act: "season", value: s }, "aria-pressed": this._season === s, disabled: lock && this._season !== s, text: t[s] }));

      if (this._phase === "loading") add(card, "div", { class: "msg", role: "status", text: t.loading });
      else if (Object.keys(this._saved).length) this._body(card, add, t, state);
      if (this._msg && !Object.keys(this._saved).length) this._message(card, add, t);
      this._show(root);
      if (key) { const el = this.shadowRoot.querySelector(`button${key}`); if (el) el.focus({ preventScroll: true }); }
    }

    _message(parent, add, t) {
      const box = add(parent, "div", { class: `msg ${this._msg.type || ""}`, role: "status", text: this._msg.text });
      if (this._msg.retry) add(add(box, "div", { class: "actions" }), "button", { data: { act: "retry" }, text: t.retry });
    }

    _body(card, add, t, state) {
      const cols = add(card, "div", { class: `cols${this._busy ? " busy" : ""}` });
      const week = add(cols, "div");
      DAYS.forEach((day, i) => {
        const levels = this._levels(day);
        const row = add(week, "button", { class: "day", data: { act: "day", value: day }, "aria-pressed": this._day === day, "aria-label": t.days[i] });
        add(row, "span", { text: t.short[i] + (this._changed(day) ? " •" : "") });
        const bar = add(row, "span", { class: `bar${levels ? "" : " empty"}` });
        if (levels) periods(levels).forEach((p) => add(bar, "i", { class: `l${p.level}`, style: `width:${((p.to - p.from) / SLOTS) * 100}%` }));
      });
      const axis = add(week, "div", { class: "axis", "aria-hidden": "true" });
      ["0", "6", "12", "18", "24"].forEach((h) => add(axis, "span", { text: h }));

      const edit = add(cols, "div", { class: "edit" });
      const title = add(edit, "h3", { text: this._dayName(this._day) });
      if (this._changed(this._day)) add(title, "span", { class: "tag", text: t.unsaved });
      const levels = this._levels(this._day);
      if (levels) {
        add(edit, "div", { class: "sub", text: t.brush });
        const brushes = add(edit, "div", { class: "brushes" });
        [2, 1, 0].forEach((level) => {
          const b = add(brushes, "button", { data: { act: "brush", value: level }, "aria-pressed": this._brush === level });
          add(b, "span", { class: `dot l${level}` });
          const degrees = this._temps && { 2: this._temps.comfort, 1: this._temps.economy }[level];
          b.append(this._levelName(level) + (degrees ? ` ${this._degrees(degrees)}` : ""));
        });
        const grid = add(edit, "div", { class: "grid" });
        for (let r = 0; r < 4; r++) {
          const row = add(grid, "div", { class: "row" });
          add(row, "span", { text: time(r * 12) });
          for (let s = r * 12; s < r * 12 + 12; s++) {
            add(row, "button", { class: `slot l${levels[s]}`, data: { slot: s }, title: `${time(s)}-${time(s + 1)}`, "aria-label": `${time(s)}-${time(s + 1)}, ${this._levelName(levels[s])}` });
          }
        }
        const list = add(edit, "ul", { class: "list" });
        periods(levels).forEach((p) => {
          const li = add(list, "li");
          add(li, "span", { class: `dot l${p.level}` });
          li.append(`${time(p.from)}-${time(p.to)} ${this._levelName(p.level)}`);
        });
        add(edit, "div", { class: "sub", style: "margin-top:16px;margin-bottom:8px", text: t.copy });
        const chips = add(edit, "div", { class: "chips" });
        DAYS.forEach((day, i) => {
          if (day !== this._day && this._saved[day]) add(chips, "button", { data: { act: "copy", value: day }, "aria-pressed": this._copy.has(day), "aria-label": t.days[i], text: t.short[i] });
        });
      } else add(edit, "div", { class: "msg", text: t.dayMissing });

      const days = Object.keys(this._plan());
      const actions = () => add(edit, "div", { class: "actions" });
      if (this._phase === "confirm" && days.length) {
        const names = DAYS.filter((d) => days.includes(d)).map((d) => this._dayName(d)).join(", ");
        add(edit, "div", { class: "msg", role: "status", text: t.confirm(names) });
        const row = actions();
        add(row, "button", { class: "main", data: { act: "save" }, text: t.yes });
        add(row, "button", { data: { act: "back" }, text: t.no });
      } else if (this._phase !== "saving") {
        const row = actions();
        add(row, "button", { class: "main", data: { act: "ask" }, disabled: !days.length, text: t.save });
        if (this._dirty || this._copy.size) add(row, "button", { data: { act: "undo" }, text: t.undo });
      }
      if (this._msg && !this._msg.temps) this._message(edit, add, t);
      if (state.state !== "auto") add(edit, "div", { class: "msg", text: t.notAuto });
      if (this._temps) this._temperatures(cols, add, t);
    }

    /* Comfort (T2) ed economy (T1), comuni a tutti i giorni della stagione. */
    _temperatures(parent, add, t) {
      const box = add(parent, "div", { class: "temps" });
      add(box, "h3", { text: t.temps });
      const current = this._season === this._current;
      const shown = this._tempsDraft || this._temps;
      [["comfort", 2], ["economy", 1]].forEach(([key, level]) => {
        const row = add(box, "div", { class: "temp" });
        const name = add(row, "span");
        add(name, "span", { class: `dot l${level}` });
        name.append(t[key]);
        const step = add(row, "div", { class: "step" });
        const off = !current || this._busy;
        if (current) add(step, "button", { data: { act: "down", value: key }, "aria-label": t.lower(t[key]), disabled: off || shown[key] <= 5, text: "−" });
        add(step, "b", { "aria-live": "polite", text: this._degrees(shown[key]) });
        if (current) add(step, "button", { data: { act: "up", value: key }, "aria-label": t.raise(t[key]), disabled: off || shown[key] >= 30, text: "+" });
      });
      if (!current) add(box, "div", { class: "sub", text: t.otherSeason(t[this._current].toLowerCase()) });
      if (this._tempsChanged && this._phase !== "saving") {
        if (!this._tempsValid) add(box, "div", { class: "msg err", role: "status", text: t.order(this._season) });
        const confirm = this._phase === "confirm-temps";
        if (confirm) add(box, "div", { class: "msg", role: "status", text: t.confirmTemps(this._degrees(shown.comfort), this._degrees(shown.economy)) });
        const row = add(box, "div", { class: "actions" });
        add(row, "button", { class: "main", data: { act: confirm ? "temps-save" : "temps-ask" }, disabled: !this._tempsValid, text: confirm ? t.yes : t.saveTemps });
        add(row, "button", { data: { act: confirm ? "back" : "temps-undo" }, text: confirm ? t.no : t.undo });
      }
      if (this._msg && this._msg.temps) this._message(box, add, t);
    }

    _show(root) {
      const style = document.createElement("style");
      style.textContent = CSS;
      this.shadowRoot.replaceChildren(style, ...root.childNodes);
      this._drawn = true;
    }

    getCardSize() { return 12; }
    getGridOptions() { return { columns: "full", min_columns: 6 }; }

    static getStubConfig(hass) {
      const found = Object.values(hass.entities || {}).find((e) => e.platform === "fantini_ch180" && e.entity_id.startsWith("climate."));
      return { entity: found ? found.entity_id : "" };
    }

    static getConfigForm() {
      return {
        schema: [
          { name: "entity", required: true, selector: { entity: { integration: "fantini_ch180", domain: "climate" } } },
          { name: "title", selector: { text: {} } },
        ],
        computeLabel: (item) => ({ entity: "Termostato / Thermostat", title: "Titolo / Title" })[item.name],
      };
    }
  }

  if (!customElements.get("ch180-program-card")) {
    customElements.define("ch180-program-card", Ch180ProgramCard);
    window.customCards = window.customCards || [];
    window.customCards.push({
      type: "ch180-program-card",
      name: "CH180WiFi – Programma settimanale / Weekly program",
      description: "Legge e modifica il programma del termostato. Reads and edits the thermostat's own program.",
      documentationURL: "https://github.com/lucaprv/ha-fantini-cosmi-ch180",
      // Propone la card in "Per entità" quando si sceglie il termostato.
      getEntitySuggestion: (hass, entity) => {
        const entry = (hass.entities || {})[entity];
        if (!entry || entry.platform !== "fantini_ch180" || !entity.startsWith("climate.")) return null;
        return { config: { type: "custom:ch180-program-card", entity } };
      },
    });
  }
})();
