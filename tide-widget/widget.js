// Tide widget: the sea level now and the next high and low water at a place on the coast.
// Data: Open-Meteo Marine API, hourly sea level relative to mean sea level, from a global ocean model.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 8, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000, HOUR = 3600000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));

const P = (light, dark) => ({ light, dark });
const GROUND = P("#DFF5EF", "#0B2621"), INK = P("#083B33", "#E4F7F2"), GRAY = P("#083B33B3", "#E4F7F2B3"), MUTED = P("#083B339E", "#E4F7F28C");
const WATER = P("#08705F", "#3ED0BA"), TRACK = P("#083B3326", "#E4F7F22E"), WELL = P("#C8EBE2", "#12362F");

// Copy this line, and read values only by it: ctx.settings can be missing.
const STATES = { "New South Wales": "NSW", "South Australia": "SA", "Western Australia": "WA", "Northern Territory": "NT", "Australian Capital Territory": "ACT", Queensland: "QLD", Victoria: "VIC", Tasmania: "TAS" };   // as Australians write them
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

// w: { zone, t0 (ms of the first hour), v: [meters above mean sea level, 1 an hour, or null] }
const levelAt = (w, at) => { const x = (at - w.t0) / HOUR, i = Math.floor(x); if (i < 0 || i >= w.v.length - 1) return null; const a = w.v[i], b = w.v[i + 1]; return a == null || b == null ? null : a + (b - a) * (x - i); };
const turns = w => { const out = [];   // each high and low water, its time found by a parabola through 3 hours
  for (let i = 1; i < w.v.length - 1; i++) { const a = w.v[i - 1], b = w.v[i], c = w.v[i + 1]; if (a == null || b == null || c == null) continue;
    const high = b > a && b >= c, low = b < a && b <= c; if (!high && !low) continue;
    const bend = a - 2 * b + c, off = bend ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / bend)) : 0;
    out.push({ at: w.t0 + (i + off) * HOUR, h: b - 0.25 * (a - c) * off, high }); }
  return out; };
const read = ctx => {   // all that a picture needs, by ctx.now
  const s = ctx.state, w = s.tide, level = w ? levelAt(w, ctx.now) : null, ok = level != null, zone = w?.zone || ctx.timeZone;
  const vals = ok ? w.v.filter(x => x != null) : [], lo = ok ? Math.min(...vals) : 0, hi = ok ? Math.max(...vals) : 1;
  const next = ok ? turns(w).filter(e => e.at > ctx.now).slice(0, 6) : [], ft = ctx.units?.system === "us", is12 = ctx.units?.hours !== 24;
  const num = v => (v < -0.04 ? "−" : "") + Math.abs(ft ? v * 3.28084 : v).toFixed(1), say = v => num(v) + (ft ? " ft" : " m");
  const hour = ms => formatOf(is12 ? ctx.locale : "en-GB", { ...(is12 ? { hour: "numeric", minute: "2-digit", hour12: true } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), timeZone: zone }).format(new Date(ms));
  const day = (ms, short) => { const n = short ? 9 : dayOf(ms, zone) - dayOf(ctx.now, zone); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : sayDay(dayOf(ms, zone), ctx.locale, { weekday: "short" }); };
  const rising = next[0] ? next[0].high : ok && levelAt(w, ctx.now + 600000) > level;
  const missing = ok ? null : s.err === "notfound" ? ["Place not found", "Add a country"] : s.err === "nosea" ? ["No tide data here", "Try the coast"]
    : s.err === "location" ? ["Add a location", "In Edit Widget"] : ctx.loadError ? ["No tides yet", "Will try again"] : ["Tides", "Loading"];
  return { s, w, level, ok, lo, hi, next, say, num, hour, day, rising, missing, share: ok ? Math.max(0, Math.min(1, (level - lo) / Math.max(0.05, hi - lo))) : 0 };
};

widget = {
  layout: 2,
  settings: { location: { title: "Location", type: "text", default: "Merimbula", reload: true } },
  perSettings: ["tide", "place", "err"],
  initialState: { tide: null, place: "", err: "" },
  refreshMinutes: 60,
  async load(ctx) {
    const s = ctx.state, name = String(settingsOf(ctx).location ?? "").trim(); let lat, lon, place;
    if (name) {
      const find = async q => { const r = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=" + encodeURIComponent(q));
        if (!r.ok) throw new Error("HTTP " + r.status + " for place lookup: " + (await r.text()).slice(0, 200)); return (await r.json())?.results?.[0]; };
      let hit = await find(name);
      if (!hit && !name.includes(",")) { const p = name.split(/\s+/); hit = (await Promise.all([1, 2].filter(n => p.length > n).map(n => find(p.slice(0, -n).join(" ") + ", " + p.slice(-n).join(" "))))).find(Boolean); }
      if (!hit || typeof hit.latitude !== "number") { s.tide = null; s.place = ""; s.err = "notfound"; return; }
      const tail = ["US", "CA", "AU"].includes(hit.country_code) ? STATES[hit.admin1] ?? hit.admin1 : hit.country;
      lat = hit.latitude; lon = hit.longitude; place = hit.name + (tail && tail !== hit.name ? ", " + tail : "");
    } else {
      let here;
      try { here = await location.current({ maxAge: 600, place: true }); } catch (e) { if (!s.tide) throw e; s.tide = null; s.place = ""; s.err = "location"; return; }
      lat = here.latitude; lon = here.longitude; place = here.place?.city ?? here.place?.name ?? "";
    }
    const at = "https://marine-api.open-meteo.com/v1/marine?latitude=" + lat.toFixed(2) + "&longitude=" + lon.toFixed(2) + "&hourly=sea_level_height_msl&timezone=auto&timeformat=unixtime";
    let r = await fetch(at + "&past_days=1&forecast_days=3&cell_selection=sea");
    if (!r.ok) r = await fetch(at + "&backup=1");   // the backup: the plain request, 7 days from today
    if (!r.ok) throw new Error("HTTP " + r.status + " for tide forecast: " + (await r.text()).slice(0, 200));
    const d = await r.json(), time = d?.hourly?.time, v = d?.hourly?.sea_level_height_msl;
    if (!Array.isArray(time) || !Array.isArray(v) || !time.length) throw new Error("no tide heights in the tide forecast");
    const vals = v.map(x => (typeof x === "number" ? Math.round(x * 100) / 100 : null));
    if (!vals.some(x => x != null)) { s.tide = null; s.place = place; s.err = "nosea"; return; }
    s.tide = { zone: d.timezone || "", t0: time[0] * 1000, v: vals }; s.place = place; s.err = "";
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  timeline(ctx) { const first = Math.ceil((ctx.now + 1000) / 1800000) * 1800000; return Array.from({ length: 6 }, (_, i) => ({ at: first + i * 1800000, state: {} })); },   // the level moves on between 2 loads
  render(ctx) {
    const W = ctx.width, H = ctx.height, f = ctx.family, wide = f === "extraWide", xl = f === "extraLarge", LEFT = { maxWidth: "infinity", frameAlign: "leading" };
    const { s, w, level, ok, lo, hi, next, say, hour, day, rising, missing, share } = read(ctx);
    const { t, second, round, box, root } = system({ ground: GROUND, well: WELL, ink: INK, gray: GRAY, accent: WATER, muted: MUTED }), base = { ...root, design: "rounded" };
    // The motif: a gauge staff that fills with water, from the lowest to the highest level of these days.
    const staff = (h, wd = 16) => ZStack({ align: "bottom", clip: "capsule", width: wd, height: h, label: "Tide level" }, Rectangle({ fill: TRACK }), Rectangle({ fill: WATER, height: ok ? Math.max(wd / 2, share * h) : 0, accentable: true }));
    const again = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "topTrailing" });
    if (!ok) { const tall = H > 200, sea = Icon("waves", { font: tall ? 96 : 40, style: "duotone", color: WATER, fill: TRACK, label: "Sea" });
      return HStack({ ...base, spacing: 12 }, staff(H - 40), ZStack({ align: "topTrailing", ...FULL },
        VStack({ align: "leading", spacing: 4, ...FULL }, t(missing[0], f === "small" ? 17 : 28, "bold", { lineLimit: 2, minScale: 0.7, ...LEFT, padding: { trailing: f === "small" ? 0 : 36 } }), second(missing[1], 15, { lineLimit: 2, ...LEFT }),
          Spacer({ minLength: 0 }), f === "small" ? null : sea, tall ? Spacer({ minLength: 0 }) : null), f === "small" ? null : again)); }
    const n0 = next[0], place = s.place || "Tide here", verdict = rising ? "Tide rising" : "Tide falling";
    const big = font => t(say(level), font, "bold", { minScale: 0.7, contentTransition: "numericText", accentable: true, ...LEFT });
    const trend = HStack({ spacing: 4, ...LEFT }, t(verdict, 15, "semibold"), Icon(rising ? "arrow-up" : "arrow-down", { font: 17, weight: "semibold", color: WATER }));
    if (f === "small") return HStack({ ...base, spacing: 10 },
      VStack({ align: "leading", spacing: 4, ...FULL }, second(place, 13, { lineLimit: 2, minScale: 0.8, ...LEFT }), big(28), Spacer({ minLength: 0 }), t(n0 ? (n0.high ? "High tide" : "Low tide") : verdict, 13, "semibold", LEFT), second(n0 ? hour(n0.at) : "", 13, LEFT)), staff(H - 40));
    const title = second(place, 15, { minScale: 0.87, padding: { trailing: 36 }, ...LEFT });
    if (f === "medium") { const item = e => VStack({ align: "leading", spacing: 4, ...LEFT }, t(e.high ? "High tide" : "Low tide", 13, "semibold", LEFT), second(hour(e.at) + " · " + say(e.h), 13, { monospacedDigit: true, ...LEFT }));
      return HStack({ ...base, spacing: 12 }, staff(H - 40), ZStack({ align: "topTrailing", ...FULL },
        VStack({ align: "leading", spacing: 0, ...FULL }, HStack({ height: 32, ...LEFT }, title), Spacer({ minLength: 0 }),
          HStack({ align: "bottom", spacing: 16, ...LEFT }, VStack({ align: "leading", spacing: 4, width: 124 }, big(34), trend), VStack({ align: "leading", spacing: 8, ...LEFT }, next.slice(0, 2).map(item)))), again)); }
    // Large and up: the day's curve with now marked, then the list of turns.
    const pts = Array.from({ length: 25 }, (_, i) => levelAt(w, ctx.now + (i - 3) * HOUR)).map((y, x) => ({ x, y })).filter(p => p.y != null), pad = Math.max(0.05, (hi - lo) * 0.12);
    const curve = h => Chart({ type: "line", data: pts, color: WATER, smooth: true, xAxis: false, yAxis: false, lineWidth: 3, fill: { from: 0.3, to: 0 }, mark: { at: pts.findIndex(p => p.x === 3), dot: 8 }, domain: [lo - pad, hi + pad], height: h, maxWidth: "infinity", label: "Tide over the next day" });
    const head = ZStack({ align: "topTrailing", height: 84, maxWidth: "infinity" }, HStack({ align: "top", spacing: 12, ...LEFT }, staff(84), VStack({ align: "leading", spacing: 2, ...LEFT }, title, big(34), trend)), wide ? null : again);
    const future = turns(w).filter(e => e.at > ctx.now), top = future.filter(e => e.high).sort((a, b) => b.h - a.h)[0], low = future.filter(e => !e.high).sort((a, b) => a.h - b.h)[0];
    const fact = (label, e) => box({ maxWidth: "infinity", height: 90, cornerRadius: wide ? "concentric" : 16 }, second(label, 13, LEFT), t(e ? say(e.h) : "–", 15, "semibold", LEFT), second(e ? day(e.at, true) + " " + hour(e.at) : "", 13, LEFT));
    const facts = HStack({ spacing: 8, maxWidth: "infinity" }, fact("Highest tide", top), fact("Lowest tide", low));
    const list = (room, n) => { const rowH = Math.max(32, Math.min(56, Math.floor((room - 32) / n)));
      return List({ id: "tides", spacing: 0 }, Header({ height: 32, padding: { trailing: wide ? 32 : 0 } }, t("Next tides", 17, "semibold", { minScale: 0.8, ...LEFT })),
        next.map((e, i) => HStack({ spacing: 8, height: rowH, maxWidth: "infinity" }, t(e.high ? "High" : "Low", 15, "semibold", { width: 44, frameAlign: "leading", color: i === 0 ? WATER : INK }),
          second(day(e.at) + " " + hour(e.at), 15, LEFT), t(say(e.h), 15, "semibold", { monospacedDigit: true, fixedSize: true })))); };
    const room = H - 40, gap = Spacer({ height: 8 });
    if (wide) return HStack({ ...base, spacing: 32, align: "top" }, VStack({ spacing: 0, ...FULL }, head, gap, curve(room - 84 - 90 - 20), Spacer({ height: 12 }), facts), ZStack({ align: "topTrailing", ...FULL }, list(room, 6), again));
    if (xl) return VStack({ ...base, spacing: 0 }, head, gap, curve(96), Spacer({ height: 12 }), facts, Spacer({ height: 8 }), list(room - 84 - 8 - 96 - 12 - 90 - 8, 5));
    return VStack({ ...base, spacing: 0 }, head, gap, curve(48), Spacer({ height: 8 }), list(room - 84 - 8 - 48 - 8, 4));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const { ok, share, num, level } = read(ctx); return Gauge({ value: share, min: 0, max: 1, valueLabel: ok ? num(level) : "–", label: "Tide", style: "circularCapacity" }); },
    rectangular: ctx => { const { s, ok, level, say, rising, next, hour, missing } = read(ctx), n0 = next[0];
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(ok ? (rising ? "Tide rising" : "Tide falling") : "Tide", { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(ok ? say(level) + " now" : missing[0], { font: 15, lineLimit: 1 }), Text(ok && n0 ? (n0.high ? "High " : "Low ") + hour(n0.at) : ok ? "" : missing[1], { font: 15, lineLimit: 1, color: "secondary" })); },
    inline: ctx => { const { ok, next, hour, say, level } = read(ctx), n0 = next[0]; return Text(ok && n0 ? (n0.high ? "High tide " : "Low tide ") + hour(n0.at) : ok ? "Tide " + say(level) : "Tide: no data yet"); },
  },
};
