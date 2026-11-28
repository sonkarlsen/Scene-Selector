/*
 * Scene Selector – a Home Assistant card for picking a lighting scene.
 * Show the scenes as a row of buttons or as a dropdown menu.
 * Optional extra choice that hands the lights back to Adaptive Lighting.
 * MIT licence.
 */
const VERSION = "1.2.2";
const ANCHORS = typeof CSS !== "undefined" && CSS.supports?.("anchor-name: --a") && CSS.supports?.("top: anchor(--a bottom)");
const ADAPTIVE = "__adaptive__";

const TEXT = {
  en: {
    scenes: "Scenes", adaptive: "Adaptive", failed: "Could not activate", unavailable: "Unavailable",
    defaultTitle: "Select scene", titleHelp: "Shown to the left of the menu. Clear it to use the default.",
    allSwitches: (n) => `Resumes Adaptive Lighting on all Adaptive Lighting switches (${n}).`,
    allSwitchesNone: "Resumes Adaptive Lighting on all Adaptive Lighting switches.",
    chooseSwitches: "Choose specific switches", useAll: "Use all switches",
    placeholder: "Add scenes or scripts in the card editor.", choose: "Choose scene",
    view: "Layout", buttons: "Button row", dropdown: "Dropdown menu", btnShows: "Buttons show",
    menuShows: "Closed menu shows", iconName: "Icon and name", iconOnly: "Icon only",
    title: "Title", addScene: "Add scene or script",
    searchScene: "Search for a scene or script", searchSwitch: "Search for a switch", noMatch: "No matches",
    name: "Name", icon: "Icon", color: "Colour when active", remove: "Remove scene",
    moveUp: "Move up", moveDown: "Move down", drag: "Drag to reorder", expand: "Edit scene",
    empty: "No scenes or scripts yet.", adaptiveTitle: "Adaptive lighting",
    adaptiveHelp: "Adds a choice that hands the lights back to Adaptive Lighting.",
    addSwitch: "Add switch", noAL: "No Adaptive Lighting switches found.", removeSwitch: "Remove",
    colors: { primary: "Theme primary colour", red: "Red", orange: "Orange", amber: "Amber", yellow: "Yellow",
      green: "Green", teal: "Teal", blue: "Blue", indigo: "Indigo", purple: "Purple", pink: "Pink", grey: "Grey" },
  },
  nb: {
    scenes: "Scener", adaptive: "Adaptiv", failed: "Kunne ikke aktivere", unavailable: "Utilgjengelig",
    defaultTitle: "Velg stemning", titleHelp: "Vises til venstre for menyen. Tøm feltet for å bruke standardtittelen.",
    allSwitches: (n) => `Gjenopptar Adaptive Lighting på alle Adaptive Lighting-bryterne (${n}).`,
    allSwitchesNone: "Gjenopptar Adaptive Lighting på alle Adaptive Lighting-bryterne.",
    chooseSwitches: "Velg bestemte brytere", useAll: "Bruk alle brytere",
    placeholder: "Legg til scener eller scripts i kortets editor.", choose: "Velg scene",
    view: "Visning", buttons: "Knapperad", dropdown: "Nedtrekksmeny", btnShows: "Knappene viser",
    menuShows: "Lukket meny viser", iconName: "Ikon og navn", iconOnly: "Bare ikon",
    title: "Tittel", addScene: "Legg til scene eller script",
    searchScene: "Søk etter scene eller script", searchSwitch: "Søk etter bryter", noMatch: "Ingen treff",
    name: "Navn", icon: "Ikon", color: "Farge når aktiv", remove: "Fjern scene",
    moveUp: "Flytt opp", moveDown: "Flytt ned", drag: "Dra for å flytte", expand: "Rediger scene",
    empty: "Ingen scener eller scripts ennå.", adaptiveTitle: "Adaptiv belysning",
    adaptiveHelp: "Legger til et valg som gir lysene tilbake til Adaptive Lighting.",
    addSwitch: "Legg til bryter", noAL: "Fant ingen Adaptive Lighting-brytere.", removeSwitch: "Fjern",
    colors: { primary: "Temaets hovedfarge", red: "Rød", orange: "Oransje", amber: "Rav", yellow: "Gul",
      green: "Grønn", teal: "Blågrønn", blue: "Blå", indigo: "Indigo", purple: "Lilla", pink: "Rosa", grey: "Grå" },
  },
};

const COLORS = ["primary", "red", "orange", "amber", "yellow", "green", "teal", "blue", "indigo", "purple", "pink", "grey"];
const LEGACY_KEYS = ["name", "icon", "color", "layout", "selected_display", "show_header_icon"];

function pickLang(hass) {
  const l = String(hass?.locale?.language || hass?.language || navigator.language || "en").toLowerCase();
  return /^(nb|nn|no)\b/.test(l) ? "nb" : "en";
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function colorVar(c) {
  if (typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c)) return c;
  if (c && c !== "primary" && COLORS.includes(c)) return `var(--${c}-color)`;
  return "var(--primary-color)";
}

function isAdaptiveMain(id, st) {
  if (!st || !id.startsWith("switch.")) return false;
  if (Array.isArray(st.attributes?.manual_control)) return true;
  /* Without attributes (an unavailable switch) go by the name. The child
     switches are named switch.adaptive_lighting_<name>_sleep_mode in new
     profiles and switch.adaptive_lighting_sleep_mode_<name> in older ones. */
  return id.startsWith("switch.adaptive_lighting_")
    && !/^switch\.adaptive_lighting_(sleep_mode|adapt_color|adapt_brightness)_/.test(id)
    && !/_(sleep_mode|adapt_color|adapt_brightness)$/.test(id);
}

/* When a choice was last used. A scene's state is the time it was turned on;
   a script keeps it in last_triggered. */
function stamp(st) {
  const raw = st?.entity_id?.startsWith("script.") ? st.attributes?.last_triggered : st?.state;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? -Infinity : t;
}
const isChoice = (id) => /^(scene|script)\.[a-z0-9_]+$/.test(id);

function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

/* Reads the current format and the older "nordic-scene-selector" format. */
function normalize(raw) {
  raw = raw && typeof raw === "object" ? raw : {};
  const legacy = raw.mode == null && LEGACY_KEYS.some((k) => k in raw);
  const mode = raw.mode === "dropdown" || raw.mode === "buttons" ? raw.mode : legacy ? "dropdown" : "buttons";
  const show_names = typeof raw.show_names === "boolean" ? raw.show_names
    : raw.selected_display ? raw.selected_display !== "icon" : true;
  /* An empty title means "use the default" (Select scene / Velg stemning). */
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title
    : legacy && typeof raw.name === "string" ? raw.name : "";
  const seen = new Set();
  const scenes = [];
  for (const s of Array.isArray(raw.scenes) ? raw.scenes : []) {
    const item = typeof s === "string" ? { entity: s } : s;
    if (!item || typeof item.entity !== "string") continue;
    const entity = item.entity.trim();
    if (!isChoice(entity) || seen.has(entity)) continue;
    seen.add(entity);
    const o = { entity };
    if (item.name) o.name = String(item.name);
    if (item.icon) o.icon = String(item.icon);
    if (item.color && !["primary", "transparent", "black"].includes(item.color)) o.color = String(item.color);
    scenes.push(o);
  }
  const a = raw.adaptive && typeof raw.adaptive === "object" ? raw.adaptive : {};
  const switches = [...new Set((Array.isArray(a.switches) ? a.switches : []).filter((x) => typeof x === "string" && x.startsWith("switch.")))];
  const adaptive = { enabled: a.enabled === true || (a.enabled !== false && switches.length > 0), switches };
  if (a.name) adaptive.name = String(a.name);
  if (a.icon) adaptive.icon = String(a.icon);
  if (a.color && !["primary", "transparent", "black"].includes(a.color)) adaptive.color = String(a.color);
  return { mode, show_names, title, scenes, adaptive };
}

/* The config the editor writes back: current keys only, other keys (grid_options, visibility …) kept. */
function toConfig(raw) {
  const n = normalize(raw);
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) if (!LEGACY_KEYS.includes(k)) out[k] = v;
  out.mode = n.mode;
  out.show_names = n.show_names;
  if (n.mode === "dropdown" && n.title) out.title = n.title; else delete out.title;
  out.scenes = n.scenes;
  if (n.adaptive.enabled || n.adaptive.switches.length) out.adaptive = n.adaptive; else delete out.adaptive;
  return out;
}
const withAdaptive = (cfg) => ({ ...cfg, adaptive: normalize(cfg).adaptive });

const CHEVRON = '<svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK = '<svg class="chk" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

const CARD_CSS = `
:host{display:block;height:100%;--ss-menu-base:var(--card-background-color,var(--primary-background-color,#fff))}
ha-card{height:100%;box-sizing:border-box;overflow:visible;anchor-name:--ss-card}
button{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:2px solid var(--primary-color);outline-offset:-2px}
.row{display:grid;gap:4px;padding:4px;height:100%;box-sizing:border-box;align-items:stretch}
.opt{min-width:0;min-height:46px;padding:4px 2px;border:0;border-radius:max(4px,calc(var(--ha-card-border-radius,12px) - 3px));background:transparent;color:var(--primary-text-color);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;transition:background-color .18s ease,transform .12s ease}
.icons .opt{min-height:36px}
.opt ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color);transition:color .18s ease}
.nm{font-size:12px;line-height:14px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.opt:not(:disabled):hover{background:color-mix(in srgb,var(--primary-text-color) 6%,transparent)}
.opt:not(:disabled):active{transform:scale(.96)}
.opt[aria-pressed="true"],.opt[aria-pressed="true"]:hover{background:color-mix(in srgb,var(--ss-c) 15%,transparent)}
.opt[aria-pressed="true"] ha-icon,.mo[aria-selected="true"] ha-icon,.mo .chk,.trg ha-icon{color:color-mix(in srgb,var(--ss-c) 80%,var(--primary-text-color))}
.opt[aria-pressed="true"] .nm{font-weight:600}
.opt:disabled,.mo:disabled{opacity:.4;cursor:default}
.dd{min-height:52px;height:100%;box-sizing:border-box;padding:6px 6px 6px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.dd.notitle{padding-left:6px}
.ttl{font-size:14px;font-weight:500;color:var(--primary-text-color);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.trg{display:inline-flex;align-items:center;gap:8px;min-height:40px;min-width:0;max-width:65%;padding:0 10px;border:0;border-radius:10px;background:color-mix(in srgb,var(--primary-text-color) 6%,transparent);color:var(--primary-text-color);cursor:pointer;flex-shrink:0;transition:background-color .18s ease}
.trg:hover{background:color-mix(in srgb,var(--primary-text-color) 10%,transparent)}
.notitle .trg{flex:1;max-width:none}
.trg ha-icon{--mdc-icon-size:18px;flex-shrink:0}
.trg .nm{flex:1;font-size:14px;line-height:18px;font-weight:500;text-align:left}
.chev{flex-shrink:0;color:var(--secondary-text-color);transition:transform .2s ease}
.trg[aria-expanded="true"] .chev{transform:rotate(180deg)}
.menu{position:fixed;inset:auto;margin:0;box-sizing:border-box;width:220px;max-height:min(360px,60vh);overflow:auto;padding:6px;border-radius:12px;border:1px solid var(--divider-color,rgba(0,0,0,.12));background-color:var(--ss-menu-base);background-image:linear-gradient(var(--ha-card-background,transparent),var(--ha-card-background,transparent));-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:var(--primary-text-color,inherit);color-scheme:inherit;box-shadow:0 10px 30px rgba(0,0,0,.18);z-index:9;animation:ss-in .18s cubic-bezier(.2,.8,.2,1)}
.menu.up{animation-name:ss-up}
.trg{anchor-name:--ss-trg}
.menu.anch{left:auto;right:anchor(--ss-trg right);top:calc(anchor(--ss-card bottom) + 4px);bottom:auto}
.menu.anch.up{top:auto;bottom:calc(anchor(--ss-card top) + 4px)}
@keyframes ss-in{from{opacity:0;transform:translateY(-6px)}}
@keyframes ss-up{from{opacity:0;transform:translateY(6px)}}
.mo{width:100%;min-height:44px;padding:0 10px;border:0;border-radius:8px;background:transparent;display:flex;align-items:center;gap:10px;cursor:pointer;text-align:left}
.mo:not(:disabled):hover,.mo:focus-visible{background:color-mix(in srgb,var(--primary-text-color) 6%,transparent);outline:none}
.mo[aria-selected="true"]{background:color-mix(in srgb,var(--ss-c) 15%,transparent)}
.mo ha-icon{--mdc-icon-size:18px;color:var(--secondary-text-color)}
.mo .nm{flex:1;font-size:14px;line-height:18px}
.mo[aria-selected="true"] .nm{font-weight:600}
.empty{padding:14px 16px;font-size:14px;color:var(--secondary-text-color)}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

class SceneSelectorCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._stamps = new Map();
    this._chosen = null;
    this._open = false;
    this._busy = false;
    this._sig = "";
    this._onDocDown = (e) => { if (!e.composedPath().includes(this)) this._setOpen(false); };
    this._onScroll = (e) => {
      if (Date.now() - this._openedAt < 200 || e.composedPath().includes(this._menu())) return;
      /* Mobile browsers resize the window when the address bar slides in or
         out; only a change in width really moves the card. */
      if (e.type === "resize" && window.innerWidth === this._openedWidth) {
        this._placeMenu();
        return;
      }
      this._setOpen(false);
    };
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    this.shadowRoot.addEventListener("keydown", (e) => this._onKey(e));
  }

  static getConfigElement() { return document.createElement("scene-selector-card-editor"); }

  static getStubConfig(hass) {
    const scenes = Object.keys(hass?.states || {}).filter((id) => id.startsWith("scene.")).slice(0, 4).map((entity) => ({ entity }));
    return { mode: "buttons", show_names: true, scenes };
  }

  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    this._config = normalize(config);
    this._sig = "";
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    for (const s of this._config?.scenes || []) {
      const t = stamp(hass.states[s.entity]);
      const prev = this._stamps.get(s.entity);
      if (!first && prev !== undefined && t > prev) this._chosen = s.entity;
      this._stamps.set(s.entity, t);
    }
    /* Another card or an automation handed the lights back to Adaptive Lighting. */
    const ad = this._config ? this._adaptiveState() : null;
    const adaptiveNow = !!(ad?.allOn && ad.noManual);
    if (!first && adaptiveNow && this._adaptiveWas === false) this._chosen = ADAPTIVE;
    this._adaptiveWas = adaptiveNow;
    this._render();
  }

  getCardSize() { return 1; }
  getGridOptions() { return { columns: 12, rows: 1, min_columns: 3, min_rows: 1 }; }

  disconnectedCallback() { this._setOpen(false); }

  get _t() { return TEXT[pickLang(this._hass)]; }

  /* The switches the Adaptive choice resumes: the ones picked in the editor,
     or - by default - every Adaptive Lighting main switch in Home Assistant. */
  _adaptiveSwitches() {
    const a = this._config.adaptive;
    if (a.switches.length) return a.switches;
    const hs = this._hass?.states || {};
    return Object.keys(hs).filter((id) => isAdaptiveMain(id, hs[id])).sort();
  }

  _adaptiveState() {
    const a = this._config.adaptive;
    if (!a.enabled) return null;
    const switches = this._adaptiveSwitches();
    if (!switches.length) return null;
    const states = switches.map((id) => this._hass?.states[id]);
    const ready = states.every((st, i) => st && (st.state === "on" || st.state === "off") && isAdaptiveMain(switches[i], st))
      && !!this._hass?.services?.adaptive_lighting?.set_manual_control;
    const allOn = states.every((st) => st?.state === "on");
    const noManual = states.every((st) => !Array.isArray(st?.attributes?.manual_control) || st.attributes.manual_control.length === 0);
    return { ready, allOn, noManual };
  }

  _options() {
    const t = this._t;
    const hs = this._hass?.states || {};
    const opts = this._config.scenes.map((s) => {
      const st = hs[s.entity];
      return {
        key: s.entity, name: s.name || st?.attributes?.friendly_name || s.entity,
        icon: s.icon || st?.attributes?.icon || (s.entity.startsWith("script.") ? "mdi:script-text-outline" : "mdi:palette"), color: colorVar(s.color),
        available: !!st && st.state !== "unavailable",
      };
    });
    const ad = this._adaptiveState();
    if (ad) {
      const a = this._config.adaptive;
      opts.push({ key: ADAPTIVE, name: a.name || t.adaptive, icon: a.icon || "mdi:creation", color: colorVar(a.color), available: ad.ready });
    }
    return opts;
  }

  _activeKey() {
    const ad = this._adaptiveState();
    if (this._chosen === ADAPTIVE && ad?.allOn) return ADAPTIVE;
    if (this._chosen && this._chosen !== ADAPTIVE && this._config.scenes.some((s) => s.entity === this._chosen)) return this._chosen;
    if (this._chosen == null && ad?.allOn && ad.noManual) return ADAPTIVE;
    let best = null, bestT = -Infinity;
    for (const s of this._config.scenes) {
      const v = stamp(this._hass?.states[s.entity]);
      if (v > bestT) { bestT = v; best = s.entity; }
    }
    return best;
  }

  _render() {
    if (!this._config) return;
    const opts = this._hass ? this._options() : [];
    const active = this._hass ? this._activeKey() : null;
    const c = this._config;
    const sig = canonical([c, opts, active, this._open, pickLang(this._hass)]);
    if (sig === this._sig) return;
    this._sig = sig;
    const t = this._t;
    let body;
    if (!opts.length) {
      body = `<div class="empty">${esc(t.placeholder)}</div>`;
    } else if (c.mode === "dropdown") {
      const cur = opts.find((o) => o.key === active);
      const label = cur ? cur.name : t.choose;
      const title = c.title || t.defaultTitle;
      body = `<div class="dd">
        <span class="ttl">${esc(title)}</span>
        <button class="trg" type="button" aria-haspopup="listbox" aria-expanded="${this._open}" aria-label="${esc(title + ": " + label)}" style="--ss-c:${cur ? cur.color : "var(--primary-color)"}">
          ${cur ? `<ha-icon icon="${esc(cur.icon)}"></ha-icon>` : ""}
          ${c.show_names || !cur ? `<span class="nm">${esc(label)}</span>` : ""}
          ${CHEVRON}
        </button></div>
        ${this._open ? `<div class="menu" role="listbox" popover="manual" aria-label="${esc(title)}">${opts.map((o) => `
          <button class="mo" type="button" role="option" tabindex="-1" data-key="${esc(o.key)}" aria-selected="${o.key === active}" ${o.available ? "" : `disabled title="${esc(t.unavailable)}"`} style="--ss-c:${o.color}">
            <ha-icon icon="${esc(o.icon)}"></ha-icon><span class="nm">${esc(o.name)}</span>${o.key === active ? CHECK : ""}
          </button>`).join("")}</div>` : ""}`;
    } else {
      body = `<div class="row${c.show_names ? "" : " icons"}" role="group" aria-label="${esc(c.title || t.scenes)}" style="grid-template-columns:repeat(${opts.length},minmax(0,1fr))">${opts.map((o) => `
        <button class="opt" type="button" data-key="${esc(o.key)}" aria-pressed="${o.key === active}" title="${esc(o.available ? o.name : `${o.name} – ${t.unavailable}`)}" ${c.show_names ? "" : `aria-label="${esc(o.name)}"`} ${o.available ? "" : "disabled"} style="--ss-c:${o.color}">
          <ha-icon icon="${esc(o.icon)}"></ha-icon>${c.show_names ? `<span class="nm">${esc(o.name)}</span>` : ""}
        </button>`).join("")}</div>`;
    }
    const hadFocus = this.shadowRoot.activeElement?.dataset?.key || (this.shadowRoot.activeElement?.classList.contains("trg") ? "trg" : null);
    this.shadowRoot.innerHTML = `<style>${CARD_CSS}</style><ha-card>${body}</ha-card>`;
    if (this._open) this._placeMenu();
    if (hadFocus) {
      const el = hadFocus === "trg" ? this.shadowRoot.querySelector(".trg") : this.shadowRoot.querySelector(`[data-key="${CSS.escape(hadFocus)}"]`);
      el?.focus({ preventScroll: true });
    }
  }

  _menu() { return this.shadowRoot.querySelector(".menu"); }

  _placeMenu() {
    const menu = this._menu();
    const trg = this.shadowRoot.querySelector(".trg");
    if (!menu || !trg) return;
    /* The popover API puts the menu in the browser's top layer, above every
       card, dialog and overflow clip. Browsers without it (older iOS) keep it
       position: fixed inside the card instead. */
    if (typeof menu.showPopover === "function") {
      try { menu.showPopover(); } catch (_) { /* already open */ }
    } else {
      menu.removeAttribute("popover");
    }
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const r = trg.getBoundingClientRect();
    const card = this.shadowRoot.querySelector("ha-card").getBoundingClientRect();
    const w = Math.min(Math.max(220, Math.min(r.width, 320)), vw - 16);
    menu.style.width = `${w}px`;
    menu.style.maxHeight = "";
    const h = menu.offsetHeight;
    const left = Math.min(Math.max(8, r.right - w), vw - w - 8);
    const below = vh - card.bottom - 12;
    const above = card.top - 12;
    const up = below < h && above > below;
    if (h > (up ? above : below)) menu.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
    const top = up ? Math.max(8, card.top - menu.offsetHeight - 4) : card.bottom + 4;
    menu.classList.toggle("up", up);
    /* Where the browser can tie the menu to the button itself (CSS anchor
       positioning: Safari 26, Chrome 125), let it: the menu then follows the
       button's right edge whatever the containing block or coordinate quirks.
       Other browsers get coordinates that are measured and corrected below. */
    if (ANCHORS && menu.matches(":popover-open")) {
      menu.classList.add("anch");
      menu.style.left = "";
      menu.style.top = "";
      return;
    }
    menu.classList.remove("anch");
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    /* A transformed or contained ancestor (Home Assistant's grid sections use
       container queries) becomes the containing block for position: fixed when
       the top layer isn't used, and WebKit doesn't always report the final
       spot of a just-opened popover. Measure where the menu really landed,
       move it by the difference and check again until it sits right under the
       button. The entrance animation is skipped while measuring, so its slide
       isn't mistaken for an offset. */
    this._alignMenu(menu, left, top);
    cancelAnimationFrame(this._alignFrame);
    this._alignFrame = requestAnimationFrame(() => {
      if (this._menu() === menu) this._alignMenu(menu, left, top);
    });
  }

  _alignMenu(menu, left, top) {
    const anims = menu.getAnimations ? menu.getAnimations() : [];
    const times = anims.map((a) => a.currentTime);
    for (const a of anims) a.finish();
    let x = parseFloat(menu.style.left) || left;
    let y = parseFloat(menu.style.top) || top;
    for (let i = 0; i < 4; i++) {
      const got = menu.getBoundingClientRect();
      if (!got.width && !got.height) break; // not laid out yet
      const dx = left - got.left;
      const dy = top - got.top;
      if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) break;
      x += dx;
      y += dy;
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
    }
    anims.forEach((a, i) => { a.currentTime = times[i]; a.play(); });
  }

  _setOpen(open, focusActive) {
    if (this._open === open) return;
    this._open = open;
    /* Close when the page moves under the menu. Home Assistant scrolls inside
       shadow roots, where `scroll` doesn't reach window, so wheel and touch
       moves (which do cross shadow boundaries) close it too. */
    const moves = [["scroll", true], ["wheel", true], ["touchmove", true], ["resize", false]];
    if (open) {
      this._openedAt = Date.now();
      this._openedWidth = window.innerWidth;
      document.addEventListener("pointerdown", this._onDocDown, true);
      for (const [type, capture] of moves) window.addEventListener(type, this._onScroll, { capture, passive: true });
    } else {
      document.removeEventListener("pointerdown", this._onDocDown, true);
      for (const [type, capture] of moves) window.removeEventListener(type, this._onScroll, { capture });
    }
    const trgFocused = this.shadowRoot.activeElement?.classList?.contains("trg") || this.shadowRoot.activeElement?.classList?.contains("mo");
    this._render();
    if (open && focusActive) {
      const m = this._menu();
      (m?.querySelector('.mo[aria-selected="true"]:not(:disabled)') || m?.querySelector(".mo:not(:disabled)"))?.focus({ preventScroll: true });
    } else if (!open && trgFocused) {
      this.shadowRoot.querySelector(".trg")?.focus({ preventScroll: true });
    }
  }

  _onClick(e) {
    const trg = e.target.closest(".trg");
    if (trg) { this._setOpen(!this._open, e.detail === 0); return; }
    const btn = e.target.closest("[data-key]");
    if (!btn || btn.disabled) return;
    const opt = this._options().find((o) => o.key === btn.dataset.key);
    if (btn.classList.contains("mo")) this._setOpen(false);
    if (opt) this._activate(opt);
  }

  _onKey(e) {
    if (!e.target.closest) return;
    if (e.target.closest(".trg") && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      if (!this._open) this._setOpen(true, true);
      else this._menu()?.querySelector(".mo:not(:disabled)")?.focus();
      return;
    }
    if (!e.target.closest(".mo") && !(this._open && e.key === "Escape")) return;
    const items = [...(this._menu()?.querySelectorAll(".mo:not(:disabled)") || [])];
    const i = items.indexOf(e.target);
    let next = null;
    if (e.key === "ArrowDown") next = items[(i + 1) % items.length];
    else if (e.key === "ArrowUp") next = items[(i - 1 + items.length) % items.length];
    else if (e.key === "Home") next = items[0];
    else if (e.key === "End") next = items[items.length - 1];
    else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      this._setOpen(false);
      return;
    }
    if (next) { e.preventDefault(); next.focus(); }
  }

  async _activate(opt) {
    if (!opt.available || this._busy || !this._hass) return;
    this._busy = true;
    const before = this._chosen;
    this._chosen = opt.key;
    this.dispatchEvent(new CustomEvent("haptic", { detail: "light", bubbles: true, composed: true }));
    this._render();
    try {
      if (opt.key === ADAPTIVE) {
        for (const id of this._adaptiveSwitches()) {
          if (this._hass.states[id]?.state === "off") await this._hass.callService("switch", "turn_on", { entity_id: id });
          await this._hass.callService("adaptive_lighting", "set_manual_control", { entity_id: id, manual_control: false });
        }
      } else {
        /* scene.turn_on or script.turn_on; a script runs in the background */
        await this._hass.callService(opt.key.split(".")[0], "turn_on", { entity_id: opt.key });
      }
    } catch (err) {
      this._chosen = before;
      this.dispatchEvent(new CustomEvent("hass-notification", {
        detail: { message: `${this._t.failed} ${opt.name}${err?.message ? `: ${err.message}` : ""}` }, bubbles: true, composed: true,
      }));
    }
    this._busy = false;
    this._render();
  }
}

/* ---------------------------------------------------------------- editor */

const EDITOR_CSS = `
:host{display:block;color:var(--primary-text-color)}
*{box-sizing:border-box}
button{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--primary-color);outline-offset:1px}
.sec{padding:4px 0 18px}
.sec + .sec{border-top:1px solid var(--divider-color);padding-top:16px}
h3{margin:0 0 10px;font-size:14px;font-weight:500;letter-spacing:.01em}
h3 .n{color:var(--secondary-text-color);font-weight:400}
.modes{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.mode{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:10px;border:1px solid var(--divider-color);background:transparent;cursor:pointer;text-align:left}
.mode[aria-checked="true"]{border-color:var(--primary-color);box-shadow:inset 0 0 0 1px var(--primary-color);background:color-mix(in srgb,var(--primary-color) 6%,transparent)}
.mode .lb{font-size:14px;font-weight:500}
.mini{height:34px;border-radius:7px;border:1px solid var(--divider-color);display:flex;align-items:center;gap:3px;padding:3px}
.mini i{flex:1;height:100%;border-radius:4px;background:color-mix(in srgb,var(--primary-text-color) 7%,transparent)}
.mini i.on{background:color-mix(in srgb,var(--primary-color) 30%,transparent)}
.mini.dd{justify-content:space-between;padding-left:8px}
.mini.dd b{width:34%;height:6px;border-radius:3px;background:color-mix(in srgb,var(--primary-text-color) 18%,transparent)}
.mini.dd i{flex:0 0 44%;display:flex;align-items:center;justify-content:flex-end;padding-right:5px;font-style:normal;font-size:9px;color:var(--secondary-text-color)}
.field{display:flex;flex-direction:column;gap:5px;margin-top:12px}
.field > span{font-size:12px;color:var(--secondary-text-color)}
.help{font-size:12px;color:var(--secondary-text-color);line-height:1.4}
.link{margin-top:10px;min-height:36px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--primary-color);font-size:14px;font-weight:500;cursor:pointer}
.link:hover{background:color-mix(in srgb,var(--primary-color) 8%,transparent)}
.allsw{display:flex;align-items:center;gap:10px;margin-top:12px;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--primary-color) 8%,transparent);font-size:13px;line-height:1.4}
.allsw ha-icon{--mdc-icon-size:20px;color:var(--primary-color);flex-shrink:0}
.seg{display:grid;grid-template-columns:1fr 1fr;gap:2px;padding:2px;border-radius:9px;background:color-mix(in srgb,var(--primary-text-color) 7%,transparent)}
.seg button{min-height:36px;border:0;border-radius:7px;background:transparent;font-size:13px;cursor:pointer}
.seg button[aria-pressed="true"]{background:var(--card-background-color,#fff);box-shadow:0 1px 3px rgba(0,0,0,.18);font-weight:500}
input[type=text],select{width:100%;min-height:42px;padding:0 12px;border:0;border-bottom:1px solid var(--secondary-text-color);border-radius:6px 6px 0 0;background:color-mix(in srgb,var(--primary-text-color) 6%,transparent);color:var(--primary-text-color);font:inherit;font-size:14px}
select option{background:var(--card-background-color,#fff);color:var(--primary-text-color)}
input[type=text]:focus,select:focus{outline:none;border-bottom:2px solid var(--primary-color)}
.list{display:flex;flex-direction:column;gap:6px}
.srow{border:1px solid var(--divider-color);border-radius:10px;background:var(--card-background-color,transparent)}
.srow.drag{box-shadow:0 6px 18px rgba(0,0,0,.2);border-color:var(--primary-color)}
.head{display:flex;align-items:center;gap:6px;min-height:52px;padding:0 4px 0 2px}
.handle{width:32px;height:40px;border:0;background:transparent;cursor:grab;touch-action:none;color:var(--secondary-text-color);display:grid;place-items:center;flex-shrink:0}
.handle:active{cursor:grabbing}
.head > ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color);flex-shrink:0}
.open{flex:1;min-width:0;min-height:48px;border:0;background:transparent;display:flex;align-items:center;gap:8px;cursor:pointer;text-align:left;padding:0 6px}
.txt{flex:1;min-width:0;display:flex;flex-direction:column}
.txt b{font-weight:500;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.txt small{font-size:12px;color:var(--secondary-text-color);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.open .chev{color:var(--secondary-text-color);transition:transform .2s ease}
.open[aria-expanded="true"] .chev{transform:rotate(180deg)}
.body{padding:0 12px 12px;border-top:1px solid var(--divider-color)}
.acts{display:flex;align-items:center;gap:4px;margin-top:14px}
.ib{width:40px;height:40px;border:0;border-radius:8px;background:transparent;cursor:pointer;display:grid;place-items:center;color:var(--secondary-text-color)}
.ib:hover{background:color-mix(in srgb,var(--primary-text-color) 7%,transparent)}
.ib:disabled{opacity:.35;cursor:default}
.del{margin-left:auto;min-height:40px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:var(--error-color,#db4437);cursor:pointer;font-size:14px;font-weight:500}
.del:hover{background:color-mix(in srgb,var(--error-color,#db4437) 10%,transparent)}
.add{margin-top:8px;min-height:44px;width:100%;border:1px dashed var(--divider-color);border-radius:10px;background:transparent;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500;color:var(--primary-color)}
.add:hover{background:color-mix(in srgb,var(--primary-color) 6%,transparent)}
.picker{margin-top:8px;border:1px solid var(--divider-color);border-radius:10px;padding:6px}
.picker ul{list-style:none;margin:6px 0 0;padding:0;max-height:240px;overflow:auto}
.picker li{display:flex;flex-direction:column;padding:8px 10px;border-radius:7px;cursor:pointer}
.picker li[aria-selected="true"],.picker li:hover{background:color-mix(in srgb,var(--primary-color) 10%,transparent)}
.picker li small{font-size:12px;color:var(--secondary-text-color)}
.picker .none{padding:10px;font-size:13px;color:var(--secondary-text-color);cursor:default;background:none!important}
.muted{font-size:13px;color:var(--secondary-text-color);margin:0}
.swrow{display:flex;align-items:center;justify-content:space-between;gap:12px}
.swrow p{margin:2px 0 0}
input[role=switch]{appearance:none;-webkit-appearance:none;margin:0;flex-shrink:0;width:40px;height:22px;border-radius:11px;background:color-mix(in srgb,var(--primary-text-color) 25%,transparent);position:relative;cursor:pointer;transition:background-color .18s ease}
input[role=switch]::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .18s ease}
input[role=switch]:checked{background:var(--primary-color)}
input[role=switch]:checked::after{transform:translateX(18px)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.chip{display:inline-flex;align-items:center;gap:2px;min-height:32px;padding:0 2px 0 12px;border-radius:16px;background:color-mix(in srgb,var(--primary-color) 12%,transparent);font-size:13px;max-width:100%}
.chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chip button{width:28px;height:28px;border:0;border-radius:50%;background:transparent;cursor:pointer;display:grid;place-items:center;color:var(--secondary-text-color)}
.chip button:hover{background:color-mix(in srgb,var(--primary-text-color) 10%,transparent)}
ha-icon-picker{display:block}
`;

function el(tag, opts = {}, kids = []) {
  const n = document.createElement(tag);
  if (opts.cls) n.className = opts.cls;
  if (opts.text != null) n.textContent = opts.text;
  if (opts.html != null) n.innerHTML = opts.html;
  for (const [k, v] of Object.entries(opts.attrs || {})) if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? "" : v);
  for (const [k, v] of Object.entries(opts.props || {})) n[k] = v;
  for (const [k, v] of Object.entries(opts.on || {})) n.addEventListener(k, v);
  for (const c of [].concat(kids)) if (c) n.append(c);
  return n;
}
const icon = (name) => el("ha-icon", { attrs: { icon: name } });

class SceneSelectorCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._expanded = -1;
    this._picker = null;
    this._emitted = null;
    this._drag = null;
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first && this._config) this._render();
    for (const p of this.shadowRoot.querySelectorAll("ha-icon-picker")) p.hass = hass;
  }

  setConfig(config) {
    const next = toConfig(config);
    const same = this._config && canonical(next) === this._emitted;
    this._config = withAdaptive(next);
    if (!same) this._render();
  }

  get _t() { return TEXT[pickLang(this._hass)]; }

  /* The saved config leaves out an unused adaptive block; the editor always
     works on a full one, so a card without adaptive: opens fine. */
  _emit() {
    const out = toConfig(this._config);
    this._emitted = canonical(out);
    this._config = withAdaptive(out);
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: out }, bubbles: true, composed: true }));
  }

  _update(fn, rerender = true) {
    fn(this._config);
    this._emit();
    if (rerender) this._render();
  }

  _sceneName(s) {
    const st = this._hass?.states[s.entity];
    return s.name || st?.attributes?.friendly_name || s.entity;
  }

  _render() {
    if (!this._config) return;
    const t = this._t;
    const c = this._config;
    const root = this.shadowRoot;
    const focusId = root.activeElement?.dataset?.focus;
    root.innerHTML = `<style>${EDITOR_CSS}</style>`;
    root.append(this._viewSection(t, c), this._scenesSection(t, c), this._adaptiveSection(t, c));
    if (focusId) root.querySelector(`[data-focus="${CSS.escape(focusId)}"]`)?.focus();
  }

  _viewSection(t, c) {
    const mode = (value, label, mini) => el("button", {
      cls: "mode", attrs: { type: "button", role: "radio", "aria-checked": String(c.mode === value), "data-focus": `mode-${value}` },
      on: { click: () => { if (c.mode !== value) this._update((x) => { x.mode = value; }); } },
    }, [mini, el("span", { cls: "lb", text: label })]);
    const miniBtns = el("span", { cls: "mini", attrs: { "aria-hidden": "true" }, html: "<i></i><i class=on></i><i></i><i></i>" });
    const miniDd = el("span", { cls: "mini dd", attrs: { "aria-hidden": "true" }, html: "<b></b><i class=on>▾</i>" });
    const seg = el("div", { cls: "seg", attrs: { role: "group" } }, [
      [true, t.iconName], [false, t.iconOnly],
    ].map(([v, label]) => el("button", {
      text: label, attrs: { type: "button", "aria-pressed": String(c.show_names === v), "data-focus": `names-${v}` },
      on: { click: () => { if (c.show_names !== v) this._update((x) => { x.show_names = v; }); } },
    })));
    const kids = [
      el("h3", { text: t.view }),
      el("div", { cls: "modes", attrs: { role: "radiogroup", "aria-label": t.view } }, [
        mode("buttons", t.buttons, miniBtns), mode("dropdown", t.dropdown, miniDd),
      ]),
      el("div", { cls: "field" }, [el("span", { text: c.mode === "dropdown" ? t.menuShows : t.btnShows }), seg]),
    ];
    if (c.mode === "dropdown") {
      /* Filled in with the default title, so it's visible and can be edited.
         Clearing it (or typing the default) goes back to the default, which
         also follows the language. */
      kids.push(el("label", { cls: "field" }, [
        el("span", { text: t.title }),
        el("input", {
          attrs: { type: "text", placeholder: t.defaultTitle, "data-focus": "title" }, props: { value: c.title || t.defaultTitle },
          on: {
            input: (e) => this._update((x) => {
              const v = e.target.value;
              if (!v.trim() || v === t.defaultTitle) delete x.title; else x.title = v;
            }, false),
            blur: (e) => { if (!e.target.value.trim()) e.target.value = t.defaultTitle; },
          },
        }),
        el("small", { cls: "help", text: t.titleHelp }),
      ]));
    }
    return el("section", { cls: "sec" }, kids);
  }

  _scenesSection(t, c) {
    const list = el("div", { cls: "list" });
    c.scenes.forEach((s, i) => list.append(this._sceneRow(t, c, s, i)));
    const kids = [el("h3", { html: `${esc(t.scenes)} <span class="n">(${c.scenes.length})</span>` })];
    if (!c.scenes.length) kids.push(el("p", { cls: "muted", text: t.empty, attrs: { style: "margin-bottom:6px" } }));
    kids.push(list);
    if (this._picker?.kind === "scene") kids.push(this._pickerEl(t));
    else kids.push(el("button", {
      cls: "add", attrs: { type: "button", "data-focus": "add-scene" }, html: `<ha-icon icon="mdi:plus"></ha-icon>${esc(t.addScene)}`,
      on: { click: () => { this._picker = { kind: "scene", q: "", hi: 0 }; this._render(); } },
    }));
    return el("section", { cls: "sec" }, kids);
  }

  _sceneRow(t, c, s, i) {
    const st = this._hass?.states[s.entity];
    const open = this._expanded === i;
    const nameEl = el("b", { text: this._sceneName(s) });
    const row = el("div", { cls: `srow${this._drag?.i === i ? " drag" : ""}`, attrs: { "data-i": i } });
    row.append(el("div", { cls: "head" }, [
      el("button", {
        cls: "handle", attrs: { type: "button", "aria-label": t.drag, title: t.drag }, html: '<ha-icon icon="mdi:drag-vertical"></ha-icon>',
        on: { pointerdown: (e) => this._startDrag(e, i) },
      }),
      icon(s.icon || st?.attributes?.icon || "mdi:palette"),
      el("button", {
        cls: "open", attrs: { type: "button", "aria-expanded": String(open), "aria-label": `${t.expand}: ${this._sceneName(s)}`, "data-focus": `open-${i}` },
        on: { click: () => { this._expanded = open ? -1 : i; this._render(); } },
      }, [el("span", { cls: "txt" }, [nameEl, el("small", { text: s.entity })]), el("span", { html: CHEVRON })]),
    ]));
    if (!open) return row;

    const iconField = customElements.get("ha-icon-picker")
      ? el("ha-icon-picker", {
        props: { hass: this._hass, value: s.icon || "", label: t.icon, placeholder: st?.attributes?.icon || "mdi:palette" },
        on: { "value-changed": (e) => this._update((x) => { if (e.detail.value) x.scenes[i].icon = e.detail.value; else delete x.scenes[i].icon; }) },
      })
      : el("label", { cls: "field" }, [el("span", { text: t.icon }), el("input", {
        attrs: { type: "text", placeholder: st?.attributes?.icon || "mdi:palette", "data-focus": `icon-${i}` }, props: { value: s.icon || "" },
        on: { change: (e) => this._update((x) => { const v = e.target.value.trim(); if (v) x.scenes[i].icon = v; else delete x.scenes[i].icon; }) },
      })]);

    const sel = el("select", {
      attrs: { "data-focus": `color-${i}` },
      on: { change: (e) => this._update((x) => { if (e.target.value === "primary") delete x.scenes[i].color; else x.scenes[i].color = e.target.value; }, false) },
    }, COLORS.map((k) => el("option", { text: t.colors[k], props: { value: k } })));
    const cur = s.color || "primary";
    if (!COLORS.includes(cur)) sel.append(el("option", { text: cur, props: { value: cur } }));
    sel.value = cur;

    row.append(el("div", { cls: "body" }, [
      el("label", { cls: "field" }, [el("span", { text: t.name }), el("input", {
        attrs: { type: "text", placeholder: st?.attributes?.friendly_name || s.entity, "data-focus": `name-${i}` }, props: { value: s.name || "" },
        on: { input: (e) => { this._update((x) => { if (e.target.value) x.scenes[i].name = e.target.value; else delete x.scenes[i].name; }, false); nameEl.textContent = this._sceneName(this._config.scenes[i]); } },
      })]),
      el("div", { cls: "field" }, [iconField]),
      el("label", { cls: "field" }, [el("span", { text: t.color }), sel]),
      el("div", { cls: "acts" }, [
        el("button", { cls: "ib", attrs: { type: "button", "aria-label": t.moveUp, title: t.moveUp, disabled: i === 0, "data-focus": `up-${i}` }, html: '<ha-icon icon="mdi:arrow-up"></ha-icon>', on: { click: () => this._move(i, i - 1) } }),
        el("button", { cls: "ib", attrs: { type: "button", "aria-label": t.moveDown, title: t.moveDown, disabled: i === c.scenes.length - 1, "data-focus": `down-${i}` }, html: '<ha-icon icon="mdi:arrow-down"></ha-icon>', on: { click: () => this._move(i, i + 1) } }),
        el("button", { cls: "del", text: t.remove, attrs: { type: "button" }, on: { click: () => { this._expanded = -1; this._update((x) => { x.scenes.splice(i, 1); }); } } }),
      ]),
    ]));
    return row;
  }

  _move(from, to) {
    if (to < 0 || to >= this._config.scenes.length) return;
    this._update((x) => { const [it] = x.scenes.splice(from, 1); x.scenes.splice(to, 0, it); }, false);
    if (this._expanded === from) this._expanded = to;
    this._render();
    const target = this.shadowRoot.querySelector(`[data-focus="${to < from ? "up" : "down"}-${to}"]:not([disabled])`)
      || this.shadowRoot.querySelector(`[data-focus="open-${to}"]`);
    target?.focus();
  }

  _startDrag(e, i) {
    if (e.button !== 0) return;
    e.preventDefault();
    this._expanded = -1;
    this._drag = { i, moved: false };
    this._render();
    const move = (ev) => {
      const rows = [...this.shadowRoot.querySelectorAll(".srow")];
      let target = 0;
      rows.forEach((row, k) => {
        if (k === this._drag.i) return;
        const r = row.getBoundingClientRect();
        if (ev.clientY > r.top + r.height / 2) target++;
      });
      if (target !== this._drag.i) {
        const sc = this._config.scenes;
        const [it] = sc.splice(this._drag.i, 1);
        sc.splice(target, 0, it);
        this._drag.i = target;
        this._drag.moved = true;
        this._render();
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const moved = this._drag.moved;
      this._drag = null;
      if (moved) this._emit();
      this._render();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  _candidates() {
    const p = this._picker;
    const hs = this._hass?.states || {};
    const q = p.q.trim().toLowerCase();
    let ids;
    if (p.kind === "scene") {
      const used = new Set(this._config.scenes.map((s) => s.entity));
      ids = Object.keys(hs).filter((id) => isChoice(id) && !used.has(id));
    } else {
      const used = new Set(this._config.adaptive.switches);
      ids = Object.keys(hs).filter((id) => isAdaptiveMain(id, hs[id]) && !used.has(id));
    }
    return ids
      .map((id) => ({ id, name: hs[id].attributes?.friendly_name || id }))
      .filter((o) => !q || o.id.toLowerCase().includes(q) || o.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 60);
  }

  _pick(id) {
    const kind = this._picker.kind;
    this._picker = null;
    this._update((x) => {
      if (kind === "scene") x.scenes.push({ entity: id });
      else { x.adaptive.switches.push(id); x.adaptive.enabled = true; }
    });
    this.shadowRoot.querySelector(`[data-focus="${kind === "scene" ? "add-scene" : "add-switch"}"]`)?.focus();
  }

  _pickerEl(t) {
    const p = this._picker;
    const ul = el("ul", { attrs: { role: "listbox", id: "pick-list" } });
    const fill = () => {
      const items = this._candidates();
      p.hi = Math.min(p.hi, Math.max(0, items.length - 1));
      ul.replaceChildren(...(items.length ? items.map((o, k) => el("li", {
        attrs: { role: "option", "aria-selected": String(k === p.hi), id: `pick-${k}` },
        on: { pointerdown: (e) => e.preventDefault(), click: () => this._pick(o.id) },
      }, [el("span", { text: o.name }), el("small", { text: o.id })])) : [el("li", { cls: "none", text: t.noMatch })]));
      input.setAttribute("aria-activedescendant", items.length ? `pick-${p.hi}` : "");
      ul.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
      return items;
    };
    const input = el("input", {
      attrs: { type: "text", placeholder: p.kind === "scene" ? t.searchScene : t.searchSwitch, role: "combobox", "aria-controls": "pick-list", "aria-expanded": "true", "data-focus": "picker" },
      props: { value: p.q },
      on: {
        input: (e) => { p.q = e.target.value; p.hi = 0; fill(); },
        keydown: (e) => {
          const items = this._candidates();
          if (e.key === "ArrowDown") { e.preventDefault(); p.hi = Math.min(items.length - 1, p.hi + 1); fill(); }
          else if (e.key === "ArrowUp") { e.preventDefault(); p.hi = Math.max(0, p.hi - 1); fill(); }
          else if (e.key === "Enter") { e.preventDefault(); if (items[p.hi]) this._pick(items[p.hi].id); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this._picker = null; this._render(); }
        },
        blur: () => setTimeout(() => { if (this._picker === p && this.shadowRoot.activeElement?.dataset?.focus !== "picker") { this._picker = null; this._render(); } }, 150),
      },
    });
    fill();
    const box = el("div", { cls: "picker" }, [input, ul]);
    requestAnimationFrame(() => input.focus());
    return box;
  }

  _adaptiveSection(t, c) {
    const a = c.adaptive;
    const hs = this._hass?.states || {};
    const anyAL = Object.keys(hs).some((id) => isAdaptiveMain(id, hs[id]));
    const toggle = el("input", {
      attrs: { type: "checkbox", role: "switch", "aria-label": t.adaptiveTitle, "data-focus": "adaptive" }, props: { checked: a.enabled },
      on: { change: (e) => this._update((x) => { x.adaptive.enabled = e.target.checked; }) },
    });
    const kids = [el("div", { cls: "swrow" }, [
      el("div", {}, [el("h3", { text: t.adaptiveTitle, attrs: { style: "margin:0" } }), el("p", { cls: "muted", text: t.adaptiveHelp })]),
      toggle,
    ])];
    if (a.enabled && !a.switches.length) {
      /* Default: every Adaptive Lighting switch, found when the card runs. */
      const n = Object.keys(hs).filter((id) => isAdaptiveMain(id, hs[id])).length;
      if (n || !this._hass) {
        kids.push(el("div", { cls: "allsw" }, [icon("mdi:check-all"), el("span", { text: n ? t.allSwitches(n) : t.allSwitchesNone })]));
      } else {
        kids.push(el("p", { cls: "muted", text: t.noAL, attrs: { style: "margin-top:12px" } }));
      }
      if (this._picker?.kind === "switch") kids.push(this._pickerEl(t));
      else if (n) kids.push(el("button", {
        cls: "link", attrs: { type: "button", "data-focus": "add-switch" }, text: t.chooseSwitches,
        on: { click: () => { this._picker = { kind: "switch", q: "", hi: 0 }; this._render(); } },
      }));
    } else if (a.enabled) {
      if (a.switches.length) {
        kids.push(el("div", { cls: "chips" }, a.switches.map((id, k) => el("span", { cls: "chip" }, [
          el("span", { text: hs[id]?.attributes?.friendly_name || id, attrs: { title: id } }),
          el("button", {
            attrs: { type: "button", "aria-label": `${t.removeSwitch} ${hs[id]?.attributes?.friendly_name || id}` }, html: '<ha-icon icon="mdi:close" style="--mdc-icon-size:16px"></ha-icon>',
            on: { click: () => this._update((x) => { x.adaptive.switches.splice(k, 1); }) },
          }),
        ]))));
      }
      if (this._picker?.kind === "switch") kids.push(this._pickerEl(t));
      else if (anyAL || !this._hass) kids.push(el("button", {
        cls: "add", attrs: { type: "button", "data-focus": "add-switch" }, html: `<ha-icon icon="mdi:plus"></ha-icon>${esc(t.addSwitch)}`,
        on: { click: () => { this._picker = { kind: "switch", q: "", hi: 0 }; this._render(); } },
      }));
      else kids.push(el("p", { cls: "muted", text: t.noAL, attrs: { style: "margin-top:12px" } }));
      kids.push(el("button", {
        cls: "link", attrs: { type: "button", "data-focus": "use-all" }, text: t.useAll,
        on: { click: () => { this._picker = null; this._update((x) => { x.adaptive.switches = []; }); } },
      }));
    }
    return el("section", { cls: "sec" }, kids);
  }
}

if (!customElements.get("scene-selector-card")) customElements.define("scene-selector-card", SceneSelectorCard);
if (!customElements.get("scene-selector-card-editor")) customElements.define("scene-selector-card-editor", SceneSelectorCardEditor);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "scene-selector-card")) {
  window.customCards.push({
    type: "scene-selector-card",
    name: "Scene Selector",
    description: "Pick a lighting scene or run a script from a button row or a dropdown menu.",
    preview: true,
    documentationURL: "https://github.com/sonkarlsen/Scene-Selector",
  });
}

console.info(`%c SCENE-SELECTOR %c ${VERSION} `, "color:#fff;background:#03a9f4;font-weight:600", "color:#03a9f4;background:transparent");
