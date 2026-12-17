/* LockIn local draft + preview store (prototype only).
   Everything lives behind a small storage adapter: a memory adapter for tests and a browser-storage adapter
   namespaced "lux.fake.v1.". There are no accounts, no network and no server: a "preview link" is a local
   page address that only works in this browser. Guest households come from synthetic fixtures. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else root.LuxDrafts = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const PREFIX = "lux.fake.v1.";
  const MAX_REVISIONS = 20, MAX_DRAFTS = 50, TTL_DAYS = 14;
  const ID = /^d_[a-z0-9]{8}$/, TOKEN = /^[a-z0-9]{12}$/, HID = /^[a-z0-9-]{1,32}$/, MID = /^m_[a-z0-9]{10}$/;
  const clone = v => JSON.parse(JSON.stringify(v));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* made-up households for every preview (no real people) */
  const FIXTURE_GUESTS = [
    { id: "bennett", name: "Hannah Bennett", group: "Friends", members: ["Hannah Bennett", "Guest"] },
    { id: "walker", name: "The Walker family", group: "Family", members: ["Tom Walker", "Jess Walker", "Ruby Walker (7)"] },
    { id: "romano", name: "Sofia & Luca Romano", group: "Friends", members: ["Sofia Romano", "Luca Romano"] },
    { id: "oneill", name: "Aiden O'Neill", group: "Work", members: ["Aiden O'Neill"] },
    { id: "sharma", name: "The Sharma family", group: "Family", members: ["Priya Sharma", "Rohan Sharma"] },
  ];

  function memoryAdapter() {
    const m = new Map();
    return { failWrites: false,
      get(k) { return m.has(k) ? m.get(k) : null; },
      set(k, v) { if (this.failWrites) return false; m.set(k, v); return true; },
      del(k) { m.delete(k); },
      keys(p) { return [...m.keys()].filter(k => k.startsWith(p)); } };
  }
  function localAdapter(ls) {
    ls = ls || (typeof localStorage !== "undefined" ? localStorage : null);
    return {
      get(k) { try { const v = ls.getItem(PREFIX + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } },
      set(k, v) { try { ls.setItem(PREFIX + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
      del(k) { try { ls.removeItem(PREFIX + k); } catch (e) {} },
      keys(p) { const out = []; try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(PREFIX + p)) out.push(k.slice(PREFIX.length)); } } catch (e) {} return out; } };
  }
  function randomId(n) {
    const a = "abcdefghijklmnopqrstuvwxyz0123456789"; let s = "";
    const buf = new Uint32Array(n);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(buf); else for (let i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 2 ** 32);
    for (let i = 0; i < n; i++) s += a[buf[i] % 36];
    return s;
  }

  /* the editable fields a host can change here, and what a valid value looks like */
  const FIELDS = { a: 60, b: 60, title: 120, venueName: 120, caption: 160, date: 10, time: 5 };
  function validate(d) {
    const errs = {};
    if (!d || typeof d !== "object") return { _: "No invitation to save" };
    if (!String(d.a || "").trim()) errs.a = "Add at least one name";
    for (const [k, max] of Object.entries(FIELDS)) { const v = k === "venueName" ? (d.venue && d.venue.name) : d[k]; if (v != null && String(v).length > max) errs[k] = `Keep this under ${max} characters`; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || "") || isNaN(Date.parse(d.date + "T00:00:00Z"))) errs.date = "Choose a date";
    if (d.time && !/^\d{2}:\d{2}$/.test(d.time)) errs.time = "Choose a time";
    if (d.media != null && (typeof d.media !== "object" || Object.entries(d.media).some(([k, v]) => !["photo", "music"].includes(k) || (v != null && !MID.test(String(v)))))) errs.media = "A photo or track reference is broken. Remove it and add it again";
    if (Array.isArray(d.photos) && d.photos.some(p => /^data:/.test(String(p)))) errs.media = "Photos are kept separately. Add it with Photo & music";
    return validateConfig(d, errs);
  }


  /* ---------- host media (a photo and a music track per draft) ----------
     Files never leave the browser: the picked file is read as a data URL and kept in the same fake store under
     "media.<id>". Drafts only hold references (draft.media = { photo, music }), so revisions and preview snapshots
     stay small and an old revision brings its own photo back. Each file is checked by its first bytes, not its name. */
  const KINDS = {
    photo: { label: "photo", max: 1.5 * 1048576, types: { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"] } },
    icon: { label: "icon", max: 200 * 1024, types: { "image/png": [".png"], "image/webp": [".webp"] } },
    music: { label: "music track", max: 1.5 * 1048576, types: { "audio/mpeg": [".mp3"], "audio/mp4": [".m4a"], "audio/wav": [".wav"], "audio/ogg": [".ogg", ".oga"] } },
  };
  const ALIAS = { "image/jpg": "image/jpeg", "image/pjpeg": "image/jpeg", "audio/mp3": "audio/mpeg", "audio/x-m4a": "audio/mp4", "audio/m4a": "audio/mp4", "audio/aac": "audio/mp4",
    "audio/x-wav": "audio/wav", "audio/wave": "audio/wav", "audio/vnd.wave": "audio/wav", "application/ogg": "audio/ogg", "audio/vorbis": "audio/ogg" };
  const MEDIA_BUDGET = 4 * 1048576; /* what this browser store may hold for media in total (localStorage is ~5 MB) */
  const MEDIA_MSG = {
    empty: "That file is empty.",
    unsupported: { photo: "Choose a JPG, PNG or WebP photo.", music: "Choose an MP3, M4A, WAV or OGG file.", icon: "Choose a PNG or WebP icon." },
    "too-large": { photo: "That photo is too big. Choose one under 1.5 MB.", music: "That track is too big. Choose one under 1.5 MB (about a minute and a half of MP3).", icon: "That icon is too big. Choose one under 200 KB." },
    corrupt: { photo: "That photo looks damaged and can't be opened.", music: "That track looks damaged and can't be played.", icon: "That icon looks damaged and can't be opened." },
    quota: "There's no more room for photos and music in this browser. Remove one you no longer use, or a draft you don't need.",
    storage: "This browser would not keep the file. Try freeing some space.",
    kind: "That kind of file can't be added here.",
  };
  const mediaMessage = (code, kind) => { const m = MEDIA_MSG[code]; return typeof m === "string" ? m : (m && m[kind]) || MEDIA_MSG.storage; };
  const extOf = n => { const m = /\.[a-z0-9]{1,5}$/i.exec(String(n || "")); return m ? m[0].toLowerCase() : ""; };
  function b64bytes(b64, n) {
    const head = b64.slice(0, Math.ceil(n / 3) * 4);
    try {
      if (typeof atob === "function") { const s = atob(head); return Array.from(s, ch => ch.charCodeAt(0)); }
      return [...Buffer.from(head, "base64")];
    } catch (e) { return null; }
  }
  function sniff(b) {
    const at = (o, str) => str.split("").every((ch, i) => b[o + i] === ch.charCodeAt(0));
    if (!b || b.length < 12) return null;
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
    if (b[0] === 0x89 && at(1, "PNG") && b[4] === 0x0d && b[5] === 0x0a) return "image/png";
    if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
    if (at(0, "RIFF") && at(8, "WAVE")) return "audio/wav";
    if (at(0, "OggS")) return "audio/ogg";
    if (at(4, "ftyp")) return "audio/mp4";
    if (at(0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0)) return "audio/mpeg";
    return null;
  }
  const cleanName = n => String(n || "").split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f<>"]/g, "").trim().slice(0, 80) || "Untitled file";
  /* checks one picked file: { name, type, size, dataUrl } -> { ok, type, bytes } or { ok:false, code, message } */
  function checkMedia(kind, f) {
    const K = KINDS[kind], bad = code => ({ ok: false, code, message: mediaMessage(code, kind) });
    if (!K) return bad("kind");
    if (!f || !(+f.size > 0) || !f.dataUrl) return bad("empty");
    const declared = ALIAS[String(f.type || "").toLowerCase()] || String(f.type || "").toLowerCase(), ext = extOf(f.name);
    const byExt = Object.keys(K.types).find(t => K.types[t].includes(ext));
    if (declared ? !K.types[declared] : !byExt) return bad("unsupported");
    if (+f.size > K.max) return bad("too-large");
    const m = /^data:([a-z0-9.+\/-]*)(;[a-z0-9=.+-]+)*;base64,([A-Za-z0-9+/]*={0,2})$/i.exec(String(f.dataUrl));
    if (!m || !m[3].length) return bad("corrupt");
    const bytes = Math.floor(m[3].length * 3 / 4) - (m[3].endsWith("==") ? 2 : m[3].endsWith("=") ? 1 : 0);
    if (bytes > K.max) return bad("too-large");
    const real = sniff(b64bytes(m[3], 16));
    if (!real) return bad("corrupt");
    if (!K.types[real]) return bad(real.startsWith(kind === "music" ? "image/" : "audio/") || kind === "icon" ? "unsupported" : "corrupt");
    return { ok: true, type: real, bytes };
  }


  /* ---------- host RSVP settings, travel notes and schedule icons (all optional) ---------- */
  /* built-in schedule icons drawn locally (24×24 stroked paths), shared by the editor and the invitation */
  const C = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const ICON_PATHS = { rings: `${C(9, 14, 5)}${C(15, 14, 5)}M13 3l2 2-2 2-2-2z`, glass: "M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v6M8 21h8", cake: "M4 20h16v-7H4zM6 13v-3h12v3M12 10V6M12 3v1",
    music: `M9 18V5l10-2v13${C(6.5, 18, 2.5)}${C(16.5, 16, 2.5)}`, dinner: "M5 3v8a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-2 6 0 8v10", sun: `${C(12, 12, 4)}M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2`,
    camera: `M4 8h4l2-3h4l2 3h4v11H4z${C(12, 13, 3.5)}`, heart: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" };
  const iconSvg = (k, label) => ICON_PATHS[k] ? `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${String(label || "").replace(/[<>"&]/g, "")}"><path d="${ICON_PATHS[k]}"/></svg>` : "";
  const ICONS = { rings: "Rings", glass: "Glasses raised", cake: "Cake", music: "Music", dinner: "Dinner", sun: "Daytime", camera: "Photos", heart: "Heart" };
  const LIM = { meals: 6, meal: 40, questions: 5, qlabel: 120, options: 6, option: 40, answer: 200, hotels: 4, hotel: 60, code: 20, hnote: 140, travel: 240, alt: 60, name: 60 };
  const QID = /^q[a-z0-9]{1,8}$/, CODE = /^[A-Za-z0-9-]*$/;
  const str = v => typeof v === "string";
  function validateConfig(d, errs) {
    const R = d.rsvp;
    if (R != null) {
      if (typeof R !== "object") errs.rsvp = "Reply settings are broken";
      else {
        const meals = R.meals || [];
        if (!Array.isArray(meals) || meals.length > LIM.meals) errs.meals = `Offer up to ${LIM.meals} meals`;
        else if (meals.some(m => !str(m) || !m.trim() || m.length > LIM.meal)) errs.meals = `Each meal needs a name under ${LIM.meal} characters`;
        else if (new Set(meals.map(m => m.trim().toLowerCase())).size !== meals.length) errs.meals = "Each meal should be different";
        const qs = R.questions || [];
        if (!Array.isArray(qs) || qs.length > LIM.questions) errs.questions = `Ask up to ${LIM.questions} questions`;
        else qs.forEach((q, i) => {
          const k = "q." + i; if (errs[k]) return;
          if (!q || !QID.test(String(q.id)) || qs.findIndex(x => x && x.id === q.id) !== i) errs[k] = "This question is broken. Remove it and add it again";
          else if (!str(q.label) || !q.label.trim()) errs[k] = "Write the question";
          else if (q.label.length > LIM.qlabel) errs[k] = `Keep the question under ${LIM.qlabel} characters`;
          else if (q.type === "choice") { const o = q.options; if (!Array.isArray(o) || o.length < 2 || o.length > LIM.options) errs[k] = `Give 2 to ${LIM.options} choices`;
            else if (o.some(x => !str(x) || !x.trim() || x.length > LIM.option)) errs[k] = `Each choice needs text under ${LIM.option} characters`;
            else if (new Set(o.map(x => x.trim().toLowerCase())).size !== o.length) errs[k] = "Each choice should be different"; }
          else if (q.type !== "text") errs[k] = "Choose a question type";
        });
      }
    }
    const V = d.travel;
    if (V != null) {
      if (typeof V !== "object") errs.travel = "Travel notes are broken";
      else {
        const hs = V.hotels || [];
        if (!Array.isArray(hs) || hs.length > LIM.hotels) errs.hotels = `Suggest up to ${LIM.hotels} places to stay`;
        else hs.forEach((h, i) => { const k = "hotel." + i;
          if (!h || !str(h.name) || !h.name.trim()) errs[k] = "Add the hotel's name";
          else if (h.name.length > LIM.hotel) errs[k] = `Keep the name under ${LIM.hotel} characters`;
          else if (h.code != null && (!str(h.code) || h.code.length > LIM.code || !CODE.test(h.code))) errs[k] = "Booking codes use letters, numbers and dashes only (up to 20)";
          else if (h.note != null && (!str(h.note) || h.note.length > LIM.hnote)) errs[k] = `Keep the note under ${LIM.hnote} characters`; });
        for (const k of ["airport", "transit"]) if (V[k] != null && (!str(V[k]) || V[k].length > LIM.travel)) errs[k] = `Keep this under ${LIM.travel} characters`;
      }
    }
    (Array.isArray(d.events) ? d.events : []).forEach((e, i) => {
      if (!e || e.icon == null || e.icon === "") return; const k = "icon." + i;
      if (MID.test(String(e.icon))) { if (!str(e.iconAlt) || !e.iconAlt.trim()) errs[k] = "Describe your icon in a few words, for guests who can't see it"; }
      else if (!ICONS[e.icon]) errs[k] = "Choose an icon from the list";
      if (!errs[k] && e.iconAlt != null && (!str(e.iconAlt) || e.iconAlt.length > LIM.alt)) errs[k] = `Keep the description under ${LIM.alt} characters`;
    });
    if (d.rsvpBy != null && d.rsvpBy !== "" && (!/^\d{4}-\d{2}-\d{2}$/.test(d.rsvpBy) || isNaN(Date.parse(d.rsvpBy + "T00:00:00Z")))) errs.rsvpBy = "Choose a reply-by date";
    return errs;
  }
  /* replies close at the end of the reply-by day */
  const closedAt = d => d && d.rsvpBy && /^\d{4}-\d{2}-\d{2}$/.test(d.rsvpBy) ? Date.parse(d.rsvpBy + "T23:59:59") : Infinity;
  /* one household's reply against the host's settings: { ok, value } (cleaned) or { ok:false, errors } */
  function checkReply(d, H, v, now) {
    d = d || {}; H = H || {}; const R = d.rsvp || {}, meals = R.meals || [], qs = R.questions || [], errors = {};
    if ((now == null ? Date.now() : now) > closedAt(d)) return { ok: false, code: "closed", errors: { _: "Replies have closed" } };
    if (!v || !Array.isArray(v.people) || !v.people.length || v.people.length > 12) return { ok: false, code: "invalid", errors: { _: "This reply is incomplete" } };
    const go = g => Object.fromEntries(Object.entries(g || {}).slice(0, 12).map(([k, x]) => [String(k).slice(0, 32), !!x]));
    const people = v.people.map((p, i) => {
      const o = { name: String((p && p.name) || "").slice(0, LIM.name), go: go(p && p.go), diet: String((p && p.diet) || "").slice(0, 40), dietNote: String((p && p.dietNote) || "").slice(0, 120) };
      const comes = Object.values(o.go).some(Boolean);
      if (meals.length) { const m = String((p && p.meal) || ""); if (m && !meals.includes(m)) errors["meal." + i] = "Choose one of the meals"; else if (comes && !m) errors["meal." + i] = `Choose a meal for ${o.name || "this guest"}`; else o.meal = comes ? m : ""; }
      return o;
    });
    let plusOne = null;
    if (v.plusOne) {
      if (!H.plusOne) errors.plus = "This invitation is just for the people named";
      else { const n = String(v.plusOne.name || "").trim();
        plusOne = { name: n.slice(0, LIM.name), go: go(v.plusOne.go) };
        if (!n) errors["plus.name"] = "Add your guest's name"; else if (n.length > LIM.name) errors["plus.name"] = `Keep the name under ${LIM.name} characters`;
        if (meals.length) { const m = String(v.plusOne.meal || ""); if (m && !meals.includes(m)) errors["plus.meal"] = "Choose one of the meals"; else if (!m) errors["plus.meal"] = "Choose a meal for your guest"; else plusOne.meal = m; } }
    }
    const answers = {};
    for (const q of qs) { const a = String(((v.answers || {})[q.id]) || "").trim();
      if (!a) { if (q.required) errors["q." + q.id] = "Please answer this"; continue; }
      if (q.type === "choice" && !q.options.includes(a)) errors["q." + q.id] = "Choose one of the options";
      else if (a.length > LIM.answer) errors["q." + q.id] = `Keep your answer under ${LIM.answer} characters`;
      else answers[q.id] = a; }
    if (Object.keys(errors).length) return { ok: false, code: "invalid", errors };
    return { ok: true, value: { people, plusOne, answers, song: String(v.song || "").slice(0, 80), msg: String(v.msg || "").slice(0, 200) } };
  }

  function createStore(opts) {
    opts = opts || {};
    const A = opts.adapter || memoryAdapter(), now = opts.now || (() => Date.now()), ttl = (opts.ttlDays || TTL_DAYS) * 864e5;
    const makeDraft = opts.makeDraft || (tid => ({ v: 1, template: tid, a: "Avery", b: "Jordan", title: "invite you to celebrate", date: "2027-06-12", time: "16:00", venue: { name: "The Garden" }, events: [{ id: "main", name: "Celebration" }] }));
    const ok = v => ({ ok: true, ...v }), fail = (code, extra) => ({ ok: false, code, ...extra });
    const key = { draft: id => "draft." + id, index: "drafts", preview: t => "preview." + t, reply: (t, h) => `rsvp.${t}.${h}`, media: m => "media." + m };
    const index = () => { const v = A.get(key.index); return Array.isArray(v) ? v.filter(x => ID.test(x)) : []; };
    const get = id => { if (!ID.test(String(id || ""))) return null; const r = A.get(key.draft(id)); return r && r.id === id && r.head ? r : null; };
    const put = r => A.set(key.draft(r.id), r);


    /* media */
    const media = mid => { if (!MID.test(String(mid || ""))) return null; const m = A.get(key.media(mid)); return m && m.id === mid && m.dataUrl ? m : null; };
    const mediaKeys = () => A.keys("media.").map(k => k.slice(6)).filter(x => MID.test(x));
    function mediaUsage() { return mediaKeys().reduce((n, k) => { const m = A.get(key.media(k)); return n + (m && m.dataUrl ? m.dataUrl.length : 0); }, 0); }
    function addMedia(kind, f) {
      const c = checkMedia(kind, f); if (!c.ok) return fail(c.code, { message: c.message });
      if (mediaUsage() + f.dataUrl.length > MEDIA_BUDGET) return fail("quota", { message: mediaMessage("quota") });
      let mid; do { mid = "m_" + randomId(10); } while (A.get(key.media(mid)));
      const rec = { id: mid, kind, name: cleanName(f.name), type: c.type, size: c.bytes, created: now(), dataUrl: f.dataUrl };
      if (kind === "music" && +f.duration > 0 && isFinite(+f.duration)) rec.duration = Math.round(+f.duration * 10) / 10;
      if (!A.set(key.media(mid), rec)) { A.del(key.media(mid)); return fail("quota", { message: mediaMessage("quota") }); }
      return ok({ id: mid, kind, name: rec.name, type: rec.type, size: rec.size });
    }
    const info = m => m ? { id: m.id, kind: m.kind, name: m.name, type: m.type, size: m.size, created: m.created, duration: m.duration || null } : null;
    /* what a draft's references point to: per kind, { id, info } or { id, missing:true } */
    /* schedule icons: event id -> { url, alt } or { missing:true, alt } */
    function iconsFor(d) { const out = {}; for (const e of (d && Array.isArray(d.events) ? d.events : [])) if (e && MID.test(String(e.icon))) { const m = media(e.icon); out[e.id] = m && m.kind === "icon" ? { url: m.dataUrl, alt: e.iconAlt || "" } : { missing: true, alt: e.iconAlt || "" }; } return out; }
    function mediaFor(d) {
      const out = {}; for (const [k, mid] of Object.entries((d && d.media) || {})) { if (!mid) continue; const m = media(mid); out[k] = m ? { id: mid, ...info(m), url: m.dataUrl } : { id: mid, missing: true }; }
      return out;
    }
    /* drop media nobody refers to: not a draft head, a kept revision or an open preview. `keep` protects unsaved picks;
       `graceMs` spares files picked recently (an editor open in another tab may not have saved yet). */
    function gc(o) {
      o = o || {}; const used = new Set(o.keep || []), t = now(), grace = o.graceMs || 0;
      const refs = d => { Object.values((d && d.media) || {}).forEach(m => m && used.add(m)); ((d && Array.isArray(d.events)) ? d.events : []).forEach(e => e && MID.test(String(e.icon)) && used.add(e.icon)); };
      for (const id of index()) { const r = get(id); if (!r) continue; refs(r.head); r.revisions.forEach(x => refs(x.draft));
        for (const p of r.previews) { const v = A.get(key.preview(p.token)); if (v && !v.revoked && t <= v.expires) refs(v.snapshot); } }
      let removed = 0;
      for (const mid of mediaKeys()) { if (used.has(mid)) continue; const m = A.get(key.media(mid)); if (grace && m && t - (m.created || 0) < grace) continue; A.del(key.media(mid)); removed++; }
      return removed;
    }

    function create(templateId, title) {
      const list = index(); if (list.length >= MAX_DRAFTS) return fail("limit", { message: `You can keep up to ${MAX_DRAFTS} drafts here` });
      let id; do { id = "d_" + randomId(8); } while (A.get(key.draft(id)));
      const draft = makeDraft(templateId), t = now();
      const evs = (draft.events || []).map(e => e.id);
      const r = { id, title: String(title || "").slice(0, 80) || "Untitled invitation", template: draft.template, created: t, updated: t, rev: 1,
        head: draft, revisions: [{ rev: 1, at: t, note: "Started from the design", draft: clone(draft) }], previews: [],
        guests: FIXTURE_GUESTS.map(g => ({ ...g, events: evs })) };
      if (!put(r) || !A.set(key.index, [id, ...list])) { A.del(key.draft(id)); return fail("storage", { message: "This browser would not save the draft" }); }
      return ok({ id, rev: 1 });
    }
    function list() {
      return index().map(get).filter(Boolean).sort((a, b) => b.updated - a.updated)
        .map(r => ({ id: r.id, title: r.title, template: r.template, names: [r.head.a, r.head.b].filter(Boolean).join(" & "), updated: r.updated, rev: r.rev, previews: r.previews.length }));
    }
    function save(id, draft, note) {
      const r = get(id); if (!r) return fail("missing");
      const errs = validate(draft); if (Object.keys(errs).length) return fail("invalid", { errors: errs });
      if (same(r.head, draft)) return ok({ rev: r.rev, changed: false });
      const t = now(), rev = r.rev + 1;
      r.head = clone(draft); r.rev = rev; r.updated = t;
      r.revisions.push({ rev, at: t, note: String(note || "").slice(0, 80), draft: clone(draft) });
      if (r.revisions.length > MAX_REVISIONS) r.revisions = r.revisions.slice(-MAX_REVISIONS);
      return put(r) ? ok({ rev, changed: true }) : fail("storage", { message: "This browser would not save the draft" });
    }
    function revisions(id) { const r = get(id); return r ? r.revisions.map(x => ({ rev: x.rev, at: x.at, note: x.note })).reverse() : null; }
    function revision(id, rev) { const r = get(id); const x = r && r.revisions.find(v => v.rev === +rev); return x ? clone(x.draft) : null; }
    function restore(id, rev) {
      const d = revision(id, rev); if (!d) return fail(get(id) ? "no-revision" : "missing");
      return save(id, d, `Restored revision ${rev}`);
    }
    function rename(id, title) { const r = get(id); if (!r) return fail("missing"); r.title = String(title || "").trim().slice(0, 80) || r.title; r.updated = now(); return put(r) ? ok({}) : fail("storage"); }
    function remove(id) {
      const r = get(id); if (!r) return fail("missing");
      for (const p of r.previews) revoke(p.token);
      A.del(key.draft(id)); A.set(key.index, index().filter(x => x !== id));
      gc();
      return ok({});
    }
    function publish(id) {
      const r = get(id); if (!r) return fail("missing");
      const errs = validate(r.head); if (Object.keys(errs).length) return fail("invalid", { errors: errs });
      const gone = Object.entries(r.head.media || {}).filter(([, m]) => m && !media(m)).map(([k]) => k);
      if (gone.length) return fail("missing-media", { missing: gone });
      let token; do { token = randomId(12); } while (A.get(key.preview(token)));
      const t = now(), p = { token, draft: id, rev: r.rev, created: t, expires: t + ttl, revoked: false, snapshot: clone(r.head), guests: clone(r.guests) };
      if (!A.set(key.preview(token), p)) return fail("storage");
      r.previews.unshift({ token, rev: r.rev, created: t, expires: p.expires }); r.updated = t;
      put(r);
      return ok({ token, rev: r.rev, expires: p.expires });
    }
    function resolve(token) {
      if (!TOKEN.test(String(token || ""))) return { status: "invalid" };
      const p = A.get(key.preview(token));
      if (!p || p.token !== token) return { status: "missing" };
      if (p.revoked) return { status: "revoked", preview: p };
      if (now() > p.expires) return { status: "expired", preview: p };
      if (!get(p.draft)) return { status: "missing" };
      return { status: "ok", preview: p };
    }
    function revoke(token) {
      const p = TOKEN.test(String(token || "")) && A.get(key.preview(token)); if (!p) return fail("missing");
      p.revoked = true; A.set(key.preview(token), p);
      const r = get(p.draft); if (r) { const x = r.previews.find(v => v.token === token); if (x) { x.revoked = true; put(r); } }
      return ok({});
    }
    function previews(id) {
      const r = get(id); if (!r) return null;
      return r.previews.map(x => { const s = resolve(x.token); return { ...x, status: s.status, stale: x.rev !== r.rev }; });
    }
    function reply(token, hid, value) {
      const s = resolve(token); if (s.status !== "ok") return fail(s.status);
      if (!HID.test(String(hid || "")) || !s.preview.guests.some(g => g.id === hid)) return fail("unknown-household");
      const H = s.preview.guests.find(g => g.id === hid), c = checkReply(s.preview.snapshot, H, value, now());
      if (!c.ok) return fail(c.code, { errors: c.errors });
      return A.set(key.reply(token, hid), { ...c.value, at: now() }) ? ok({}) : fail("storage");
    }
    /* host switch: may this household bring a plus-one? (applies to previews shared after the change) */
    function setPlusOne(id, hid, on) {
      const r = get(id); if (!r) return fail("missing"); const g = HID.test(String(hid || "")) && r.guests.find(x => x.id === hid); if (!g) return fail("unknown-household");
      g.plusOne = !!on; r.updated = now(); return put(r) ? ok({ plusOne: g.plusOne }) : fail("storage");
    }
    function getReply(token, hid) { return HID.test(String(hid || "")) && TOKEN.test(String(token || "")) ? A.get(key.reply(token, hid)) : null; }
    function replies(id) {
      const r = get(id); if (!r) return null;
      return r.guests.map(g => { let latest = null;
        for (const p of r.previews) { const v = getReply(p.token, g.id); if (v && (!latest || v.at > latest.at)) latest = { ...v, token: p.token }; }
        return { id: g.id, name: g.name, group: g.group, members: g.members, plusOne: !!g.plusOne, reply: latest }; });
    }
    return { create, list, get: id => { const r = get(id); return r ? clone(r) : null; }, save, revisions, revision, restore, rename, remove, publish, resolve, revoke, previews, reply, getReply, replies, validate, setPlusOne,
      addMedia, media: mid => { const m = media(mid); return m ? { ...m } : null; }, mediaInfo: mid => info(media(mid)), mediaFor, iconsFor, gc, mediaUsage };
  }

  return { createStore, memoryAdapter, localAdapter, FIXTURE_GUESTS, validate, PREFIX, patterns: { ID, TOKEN, HID, MID }, MAX_REVISIONS, TTL_DAYS,
    checkMedia, mediaMessage, sniff, checkReply, closedAt, ICONS, iconSvg, LIMITS: LIM, MEDIA: { KINDS: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, { max: v.max, types: Object.keys(v.types), ext: [].concat(...Object.values(v.types)) }])), BUDGET: MEDIA_BUDGET } };
});
