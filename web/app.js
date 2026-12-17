/* LockIn shared code: themes, API (Supabase or on-device demo), helpers. */
(function () {
  const C = window.LOCKIN_CONFIG || {};
  const DEMO = !C.SUPABASE_URL;

  const THEMES = {
    bbq:       { name: "Backyard BBQ",      emoji: "🔥", bg: ["#FFF4E0", "#FFD9AE"], title: "Arvo BBQ at mine",   items: ["Snags", "Bread", "Tomato sauce", "Ice", "Salad", "Drinks for the esky"] },
    footy:     { name: "Footy Finals",      emoji: "🏉", bg: ["#EEF8F0", "#BFE5C9"], title: "Grand Final Day",    items: ["Pies", "Sausage rolls", "Chips & dips", "Ice", "Drinks"] },
    cup:       { name: "Cup Day",           emoji: "🐎", bg: ["#F5F7FA", "#CDE2F4"], title: "Melbourne Cup Lunch", items: ["Bubbles", "Sandwiches", "Grazing board", "Ice"], sweep: true },
    chrissy:   { name: "Chrissy Drinks",    emoji: "🎄", bg: ["#FFFBF0", "#CFEEDB"], title: "Chrissy Drinks",     items: ["Prawns", "Pav", "Ham", "Bon bons", "Ice"] },
    beach:     { name: "Beach Day",         emoji: "🏖️", bg: ["#FFFFFF", "#C6EBF1"], title: "Beach Day",          items: ["Esky", "Snacks", "Sunscreen", "Beach cricket set", "Umbrella"] },
    house:     { name: "House Party",       emoji: "🎉", bg: ["#EAF4FC", "#D3F0E0"], title: "House Party",        items: ["Drinks", "Chips", "Speaker", "Ice"] },
    knockoffs: { name: "Friday Knock-offs", emoji: "🍻", bg: ["#FFF9E8", "#F5E2A6"], title: "Friday Knock-offs",  items: [] },
    bday:      { name: "Birthday",          emoji: "🎂", bg: ["#FFFDF8", "#DCE9F8"], title: "Birthday Drinks",    items: ["Cake", "Candles", "Drinks", "Snacks"] }
  };
  const INK = "#1E4D3F";

  const LABELS = {
    aussie:  { going: "Lock it in 🔒", maybe: "Nah yeah, maybe 🤔", no: "Yeah nah 😢", goingShort: "Locked in", maybeShort: "Maybe", noShort: "Can't make it" },
    classic: { going: "Going ✅", maybe: "Maybe", no: "Can't go", goingShort: "Going", maybeShort: "Maybe", noShort: "Can't go" }
  };

  // ---------- local storage (wrapped: some browsers block it) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  function randHex(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); }
  function guestToken() { let t = store.get("lk_guest"); if (!t) { t = randHex(16); store.set("lk_guest", t); } return t; }
  const myName = { get: () => store.get("lk_name", ""), set: v => store.set("lk_name", v) };
  const hostEvents = {
    all: () => store.get("lk_hosting", []),
    find: slug => hostEvents.all().find(e => e.slug === slug),
    save(e) { const list = hostEvents.all().filter(x => x.slug !== e.slug); list.unshift(e); store.set("lk_hosting", list.slice(0, 50)); },
    remove(slug) { store.set("lk_hosting", hostEvents.all().filter(x => x.slug !== slug)); }
  };

  // ---------- API ----------
  async function rpc(fn, args) {
    if (DEMO) return demo[fn](args);
    const res = await fetch(`${C.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: C.SUPABASE_ANON_KEY, Authorization: `Bearer ${C.SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(args)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && (data.message || data.hint)) || "Something went wrong. Try again.");
    return data;
  }
  const api = {
    createEvent: p => rpc("create_event", { p: { ...p, guest_token: guestToken() } }),
    getEvent: (slug, hostToken) => rpc("get_event", { p_slug: slug, p_guest_token: guestToken(), p_host_token: hostToken || null }),
    rsvp: (slug, name, status, plusOnes) => rpc("rsvp", { p_slug: slug, p_guest_token: guestToken(), p_name: name, p_status: status, p_plus_ones: plusOnes }),
    claimItem: (slug, itemId, name) => rpc("claim_item", { p_slug: slug, p_guest_token: guestToken(), p_item: itemId, p_name: name }),
    addComment: (slug, name, body) => rpc("add_comment", { p_slug: slug, p_name: name, p_body: body }),
    updateEvent: (slug, hostToken, p) => rpc("update_event", { p_slug: slug, p_host_token: hostToken, p }),
    drawSweep: (slug, hostToken, runners) => rpc("draw_sweep", { p_slug: slug, p_host_token: hostToken, p_runners: runners }),
    deleteEvent: (slug, hostToken) => rpc("delete_event", { p_slug: slug, p_host_token: hostToken })
  };

  // ---------- on-device demo backend (mirrors supabase/schema.sql) ----------
  const demo = (() => {
    const load = () => store.get("lk_demo_db", { events: {} });
    const save = db => store.set("lk_demo_db", db);
    const clean = (t, n) => String(t || "").replace(/\s+/g, " ").trim().slice(0, n);
    const fail = m => { throw new Error(m); };
    const ev = (db, slug) => db.events[String(slug || "").toLowerCase()] || fail("Event not found");
    const host = (e, t) => e.host_token === t || fail("Only the host can do that");
    function addItems(e, items) {
      (items || []).forEach(i => {
        i = clean(i, 40);
        if (!i || e.items.length >= 30 || e.items.some(x => x.name.toLowerCase() === i.toLowerCase())) return;
        e.items.push({ id: randHex(8), name: i, claimed_by: null, tok: null });
      });
    }
    function view(e, guest, hostTok) {
      const me = e.rsvps.find(r => r.tok === guest);
      return {
        slug: e.slug, title: e.title, host_name: e.host_name, details: e.details, starts_at: e.starts_at,
        location: e.location, theme: e.theme, rsvp_style: e.rsvp_style, chip_in: e.chip_in,
        sweep_enabled: e.sweep_enabled, sweep: e.sweep, is_host: !!hostTok && hostTok === e.host_token,
        me: me ? { name: me.name, status: me.status, plus_ones: me.plus_ones } : null,
        counts: {
          going: e.rsvps.filter(r => r.status === "going").reduce((s, r) => s + 1 + r.plus_ones, 0),
          maybe: e.rsvps.filter(r => r.status === "maybe").length,
          no: e.rsvps.filter(r => r.status === "no").length
        },
        guests: e.rsvps.map(r => ({ name: r.name, status: r.status, plus_ones: r.plus_ones })),
        items: e.items.map(i => ({ id: i.id, name: i.name, claimed_by: i.claimed_by, mine: !!i.tok && i.tok === guest })),
        comments: e.comments.slice(-100)
      };
    }
    const delay = v => new Promise(r => setTimeout(() => r(JSON.parse(JSON.stringify(v))), 120));
    return {
      create_event({ p }) {
        const db = load();
        if (!clean(p.title, 80)) fail("Give your event a name");
        if (!clean(p.host_name, 40)) fail("Add your name");
        const slug = randHex(4).slice(0, 7), host_token = randHex(18);
        const e = {
          slug, host_token, host_name: clean(p.host_name, 40), title: clean(p.title, 80), details: String(p.details || "").trim().slice(0, 1000),
          starts_at: p.starts_at, location: clean(p.location, 160), theme: p.theme || "bbq", rsvp_style: p.rsvp_style === "classic" ? "classic" : "aussie",
          chip_in: clean(p.chip_in, 120), sweep_enabled: !!p.sweep_enabled, sweep: null, items: [], rsvps: [], comments: []
        };
        addItems(e, p.items);
        e.rsvps.push({ tok: p.guest_token, name: e.host_name, status: "going", plus_ones: 0 });
        db.events[slug] = e; save(db);
        return delay({ slug, host_token });
      },
      get_event({ p_slug, p_guest_token, p_host_token }) { return delay(view(ev(load(), p_slug), p_guest_token, p_host_token)); },
      rsvp({ p_slug, p_guest_token, p_name, p_status, p_plus_ones }) {
        const db = load(), e = ev(db, p_slug), name = clean(p_name, 40) || fail("Add your name");
        const r = e.rsvps.find(x => x.tok === p_guest_token);
        const row = { tok: p_guest_token, name, status: p_status, plus_ones: Math.max(0, Math.min(5, p_plus_ones | 0)) };
        if (r) Object.assign(r, row); else e.rsvps.push(row);
        save(db); return delay(view(e, p_guest_token));
      },
      claim_item({ p_slug, p_guest_token, p_item, p_name }) {
        const db = load(), e = ev(db, p_slug), it = e.items.find(i => i.id === p_item) || fail("Item not found");
        if (!it.tok) { it.claimed_by = clean(p_name, 40) || fail("Add your name first"); it.tok = p_guest_token; }
        else if (it.tok === p_guest_token) { it.claimed_by = null; it.tok = null; }
        else fail(`${it.claimed_by} is already bringing that`);
        save(db); return delay(view(e, p_guest_token));
      },
      add_comment({ p_slug, p_name, p_body }) {
        const db = load(), e = ev(db, p_slug);
        if (!clean(p_name, 40) || !String(p_body || "").trim()) fail("Add your name and a message");
        e.comments.push({ name: clean(p_name, 40), body: String(p_body).trim().slice(0, 280), created_at: new Date().toISOString() });
        save(db); return delay({ ok: true });
      },
      update_event({ p_slug, p_host_token, p }) {
        const db = load(), e = ev(db, p_slug); host(e, p_host_token);
        ["title", "details", "starts_at", "location", "theme", "chip_in", "sweep_enabled"].forEach(k => { if (k in p) e[k] = p[k]; });
        addItems(e, p.items);
        if (p.remove_item) e.items = e.items.filter(i => i.id !== p.remove_item);
        save(db); return delay(view(e, null, p_host_token));
      },
      draw_sweep({ p_slug, p_host_token, p_runners }) {
        const db = load(), e = ev(db, p_slug); host(e, p_host_token);
        const names = shuffle(e.rsvps.filter(r => r.status === "going").map(r => r.name));
        if (!names.length) fail("Nobody has locked in yet");
        const n = Math.max(2, Math.min(40, p_runners || 24));
        const nums = shuffle([...Array(n)].map((_, i) => i + 1));
        e.sweep = { drawn_at: new Date().toISOString(), runners: n, picks: nums.map((r, i) => ({ runner: r, name: names[i % names.length] })).sort((a, b) => a.runner - b.runner) };
        save(db); return delay(view(e, null, p_host_token));
      },
      delete_event({ p_slug, p_host_token }) {
        const db = load(), e = ev(db, p_slug); host(e, p_host_token);
        delete db.events[e.slug]; save(db); return delay({ ok: true });
      }
    };
  })();
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- helpers ----------
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = iso => new Date(iso).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const fmtLong = iso => new Date(iso).toLocaleString("en-AU", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  const initials = n => String(n).trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  const eventUrl = slug => new URL(`e.html?s=${encodeURIComponent(slug)}`, location.href).href;
  const homeUrl = () => new URL("./", location.href).href;

  function toast(msg, ms = 2600) {
    let t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), ms);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("Link copied 👍"); }
    catch { prompt("Copy this link:", text); }
  }
  async function shareLink(e) {
    const url = eventUrl(e.slug);
    const text = `You're invited to ${e.title} ${THEMES[e.theme]?.emoji || "🎉"} ${fmtDate(e.starts_at)}. Tap to RSVP:`;
    if (navigator.share) { try { await navigator.share({ title: e.title, text, url }); return; } catch (err) { if (err.name === "AbortError") return; } }
    copy(`${text} ${url}`);
  }
  const whatsappUrl = e => `https://wa.me/?text=${encodeURIComponent(`You're invited to ${e.title} ${THEMES[e.theme]?.emoji || "🎉"} ${fmtDate(e.starts_at)}. Tap to RSVP: ${eventUrl(e.slug)}`)}`;

  function icsFile(e) {
    const d = s => new Date(s).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const end = new Date(new Date(e.starts_at).getTime() + 3 * 3600e3).toISOString();
    const t = s => String(s || "").replace(/[\\,;]/g, m => "\\" + m).replace(/\n/g, "\\n");
    const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LockIn//EN", "BEGIN:VEVENT",
      `UID:${e.slug}@lockin`, `DTSTAMP:${d(new Date().toISOString())}`, `DTSTART:${d(e.starts_at)}`, `DTEND:${d(end)}`,
      `SUMMARY:${t(e.title)}`, `LOCATION:${t(e.location)}`, `DESCRIPTION:${t((e.details ? e.details + "\n\n" : "") + eventUrl(e.slug))}`,
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    return URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
  }
  function googleCalUrl(e) {
    const d = s => new Date(s).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const end = new Date(new Date(e.starts_at).getTime() + 3 * 3600e3).toISOString();
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.title)}&dates=${d(e.starts_at)}/${d(end)}&location=${encodeURIComponent(e.location || "")}&details=${encodeURIComponent(eventUrl(e.slug))}`;
  }
  const mapsUrl = loc => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}`;

  // Weather from Open-Meteo (no key). Only within 14 days; fails quietly.
  const WX = [[0, "☀️", "Sunny"], [2, "🌤️", "Partly cloudy"], [3, "☁️", "Cloudy"], [48, "🌫️", "Foggy"], [57, "🌦️", "Drizzle"], [67, "🌧️", "Rain"], [77, "🌨️", "Snow"], [82, "🌧️", "Showers"], [99, "⛈️", "Storms"]];
  async function weather(e) {
    try {
      const start = new Date(e.starts_at), days = (start - Date.now()) / 864e5;
      if (!e.location || days < -0.5 || days > 14) return null;
      const parts = e.location.split(",").map(s => s.trim()).filter(Boolean);
      let place = null;
      for (const q of [parts[parts.length - 1], parts[parts.length - 2], e.location].filter(Boolean)) {
        const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&countryCode=AU&name=${encodeURIComponent(q.replace(/\b(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)\b|\d{4}/gi, "").trim())}`)).json();
        if (g.results?.length) { place = g.results[0]; break; }
      }
      if (!place) return null;
      const f = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=weather_code,temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=16`)).json();
      const day = start.toLocaleDateString("en-CA", { timeZone: f.timezone });
      const i = f.daily.time.indexOf(day);
      if (i < 0) return null;
      const code = f.daily.weather_code[i], w = WX.find(x => code <= x[0]) || WX[WX.length - 1];
      return { emoji: w[1], text: w[2], max: Math.round(f.daily.temperature_2m_max[i]), rain: f.daily.precipitation_probability_max[i], place: place.name };
    } catch { return null; }
  }

  window.LK = { C, DEMO, THEMES, INK, LABELS, api, store, myName, hostEvents, guestToken, esc, fmtDate, fmtLong, initials, eventUrl, homeUrl, toast, copy, shareLink, whatsappUrl, icsFile, googleCalUrl, mapsUrl, weather };
})();
