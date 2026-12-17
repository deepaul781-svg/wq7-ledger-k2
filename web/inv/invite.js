/* LockIn Invites: the guest experience. Mount it anywhere with LKInvite.mount(element, options). */
(function () {
  const { esc, safeUrl, L, fmtDate, fmtTime, CLASSIC } = window.LK;
  const F = window.LKFX;
  const FONTS = [
    ["Great Vibes", "Cormorant Garamond", 1], ["Pinyon Script", "Cinzel", .88], ["Parisienne", "Cormorant Garamond", .95],
    ["Allura", "Italiana", 1.05], ["Playfair Display", "Josefin Sans", .72, "italic"], ["Sacramento", "Cormorant Garamond", 1.05], ["Yeseva One", "Cormorant Garamond", .66]
  ];
  const FOILS = { gold: ["#f3dca0", "#b8893a"], rose: ["#f4c9bd", "#b46f62"], silver: ["#f1f3f5", "#9aa4ab"], emerald: ["#bfe3cf", "#2f6b55"], blush: ["#f6d3d8", "#b06674"], sky: ["#d6ecfa", "#5d8fae"] };
  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"];
  const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
  const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lines = t => String(t || "").split("\n").map(s => s.trim()).filter(Boolean);
  const cells = l => l.split("|").map(s => s.trim());
  const letters = t => { let i = 0; return String(t || "").split(" ").map(w => `<span style="white-space:nowrap">${[...w].map(ch => `<span class="ch" style="--i:${i++}">${esc(ch)}</span>`).join("")}</span>`).join(" "); };
  const abs = u => { try { return new URL(u, location.href).href.replace(/"/g, "%22"); } catch { return ""; } };
  const keyCache = new Map();
  function keyOut(url, dark) {
    const k = url + dark; if (keyCache.has(k)) return keyCache.get(k);
    const p = new Promise(res => {
      const im = new Image(); im.crossOrigin = "anonymous";
      im.onload = () => {
        try {
          const w = Math.min(1024, im.naturalWidth), h = Math.round(im.naturalHeight * w / im.naturalWidth), c = document.createElement("canvas"); c.width = w; c.height = h;
          const x = c.getContext("2d"); x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), p = d.data;
          for (let i = 0; i < p.length; i += 4) {
            const l = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255, s = Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]);
            const a = dark ? Math.min(1, l * 1.6) : Math.min(1, Math.max(0, (.97 - l) * 4 + s / 255 * 1.5));
            p[i + 3] = Math.round(a * 255);
          }
          x.putImageData(d, 0, 0); res(c.toDataURL("image/png"));
        } catch { res(null); }
      };
      im.onerror = () => res(null); im.src = url;
    });
    keyCache.set(k, p); return p;
  }
  const hexOk = v => /^#[0-9a-f]{6}$/i.test(v || "");

  function themeLook(theme, data) {
    const classic = theme && theme.classic ? theme : (!theme || !theme.assets || !theme.assets.bg) ? (CLASSIC.find(c => c.id === ((theme && theme.id) || data.classic_theme)) || CLASSIC[0]) : null;
    const tone = classic ? classic.tone : (theme.tone || "light");
    const foil = FOILS[data.foil] || (classic ? [classic.c.g1, classic.c.g2] : tone === "dark" ? FOILS.gold : ["#c9a35f", "#7a5a22"]);
    const ink = classic ? classic.c.ink : tone === "dark" ? "#fff6e8" : "#3b3128";
    return {
      classic, tone, g1: foil[0], g2: foil[1], ink,
      card: tone === "dark" ? "rgba(18,12,16,.55)" : "rgba(255,252,246,.93)", cardink: tone === "dark" ? "#fff6e8" : "#3b3128",
      accent: tone === "dark" ? foil[0] : foil[1], glow: tone === "dark" ? "rgba(0,0,0,.35)" : "rgba(255,250,240,.55)"
    };
  }

  function mount(root, opt = {}) {
    root.innerHTML = `<div class="bgl"></div><div class="vig"></div><canvas class="pt"></canvas><div class="sc"></div><div class="env"><div class="flash"></div></div><button class="mute" type="button" aria-label="Sound on or off">${SND_ON}</button>`;
    const bgl = root.querySelector(".bgl"), sc = root.querySelector(".sc"), env = root.querySelector(".env"), fx = F.FX(root.querySelector("canvas.pt"));
    let data = null, theme = null, look = null, T = L.en, ctx = {}, opened = false, muted = false, gl = null, glc = null, raf = 0, t0 = performance.now(), io = null, cdT = 0, musicT = 0, audioEl = null, bgKey = "";

    root.querySelector(".mute").onclick = () => {
      muted = !muted; root.querySelector(".mute").innerHTML = muted ? SND_OFF : SND_ON;
      try { F.audio(); F.master.gain.value = muted ? 0 : 1; } catch {}
      if (audioEl) { if (muted) audioEl.pause(); else audioEl.play().catch(() => {}); }
    };

    function loopGL(now) {
      raf = 0; if (!gl || document.hidden) return;
      const r = glc.getBoundingClientRect(), q = Math.min(1, devicePixelRatio || 1) * .55;
      const w = Math.max(2, Math.round(r.width * q)), h = Math.max(2, Math.round(r.height * q));
      if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
      const c = look.classic.c; gl.draw(c.scene, { a: c.a, b: c.b, c: c.c, dark: look.tone === "dark" }, RM ? 9 : (now - t0) / 1000);
      if (!RM) raf = requestAnimationFrame(loopGL);
    }

    function setBackground() {
      const a = theme && theme.assets || {};
      const key = look.classic ? "c:" + look.classic.id : (a.loop || a.bg);
      if (key === bgKey) return; bgKey = key;
      bgl.innerHTML = ""; gl = null;
      if (look.classic) {
        glc = document.createElement("canvas"); bgl.appendChild(glc); gl = F.GL(glc);
        if (!gl) bgl.style.background = `linear-gradient(160deg,${look.classic.c.a},${look.classic.c.b})`; else if (!raf) raf = requestAnimationFrame(loopGL);
      } else if (a.loop) {
        bgl.innerHTML = `<video autoplay muted loop playsinline preload="auto" poster="${esc(a.bg)}" src="${esc(a.loop)}"></video>`;
        const v = bgl.querySelector("video"); v.muted = true; v.play().catch(() => {});
      } else {
        bgl.innerHTML = `<img class="kb" alt="" src="${esc(a.bg)}">`;
      }
      document.documentElement.style.setProperty("--bgimg", a.bg ? `url("${abs(a.bg)}")` : look.classic ? `linear-gradient(${look.classic.c.a},${look.classic.c.b})` : "#222");
    }

    function visibleBlock(b) { if (!b.on) return false; if (!b.group) return true; return !!ctx.group && b.group === ctx.group; }

    function sectionHTML(b, n) {
      const chap = data.chapters !== false ? `<div class="chap">${esc(T.chapter)} ${ROMAN[n] || n + 1}</div>` : "";
      const head = `${chap}<div class="h2 foil">${esc(b.title || "")}</div>`;
      let body = "";
      switch (b.type) {
        case "countdown": body = `${b.text ? `<p class="lead">${esc(b.text)}</p>` : ""}<div class="cd" data-cd></div>`; break;
        case "story": body = `${safeUrl(b.photo) ? `<img class="photo" alt="" loading="lazy" src="${esc(safeUrl(b.photo))}">` : ""}${lines(b.text).map(l => `<p>${esc(l)}</p>`).join("")}`; break;
        case "schedule": {
          const days = []; let cur = null;
          for (const l of lines(b.text)) { const m = l.match(/^day\s*:\s*(.+)$/i); if (m) { cur = { label: m[1], items: [] }; days.push(cur); continue; } if (!cur) { cur = { label: "", items: [] }; days.push(cur); } const [t, ti, tx] = cells(l); cur.items.push({ t, ti: ti ?? t, tx }); }
          const tabs = days.length > 1 ? `<div class="days">${days.map((d, i) => `<button type="button" data-day="${i}" aria-pressed="${i === 0}">${esc(d.label)}</button>`).join("")}</div>` : "";
          body = tabs + days.map((d, i) => `<div class="tl" data-dayp="${i}" ${i ? "hidden" : ""}>${d.items.map(it => `<div><b>${esc(it.ti !== it.t ? it.t : "")}</b><p style="margin:0"><strong>${esc(it.ti)}</strong>${it.tx ? `<span>${esc(it.tx)}</span>` : ""}</p></div>`).join("")}</div>`).join("");
          break;
        }
        case "venue": {
          const q = encodeURIComponent([b.name, b.address].filter(Boolean).join(", "));
          const art = theme && theme.assets && theme.assets.venue;
          body = `${art ? `<img class="art" alt="" loading="lazy" src="${esc(art)}">` : ""}<p class="lead"><strong>${esc(b.name)}</strong></p><p>${esc(b.address)}</p>${b.text ? `<p>${esc(b.text)}</p>` : ""}
            <p>${esc(fmtDate(data.date, data.lang))}${data.time ? " · " + esc(fmtTime(data.time, data.lang)) : ""}</p>
            <div class="btns">${q ? `<a class="b fill" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${q}">${esc(T.directions)}</a><a class="b" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${q}">${esc(T.maps)}</a>` : ""}<button class="b" type="button" data-ics>${esc(T.calendar)}</button></div>`;
          break;
        }
        case "dress": {
          const sw = String(b.colours || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 8);
          body = `<p class="lead">${esc(b.text)}</p>${b.women || b.men ? `<div class="dress">${b.women ? `<div><h3>${esc(T.women)}</h3><p>${esc(b.women)}</p></div>` : ""}${b.men ? `<div><h3>${esc(T.men)}</h3><p>${esc(b.men)}</p></div>` : ""}</div>` : ""}
            ${sw.length ? `<p style="margin:4cqw 0 0;font-size:3.3cqw;letter-spacing:.18em;text-transform:uppercase;opacity:.8">${esc(T.colours)}</p><div class="sw">${sw.map(c => `<i style="background:${hexOk(c) ? c : "transparent"}" title="${esc(c)}"></i>`).join("")}</div>` : ""}`;
          break;
        }
        case "menu": body = `<div class="menu">${lines(b.text).map(l => /^[—–-]+\s*.+\s*[—–-]+$/.test(l) ? `<h3>${esc(l.replace(/^[—–-]+\s*|\s*[—–-]+$/g, ""))}</h3>` : (() => { const [d, x] = cells(l); return `<p><strong>${esc(d)}</strong>${x ? `<span>${esc(x)}</span>` : ""}</p>`; })()).join("")}</div>`; break;
        case "hotels": case "things": body = `<div class="list">${lines(b.text).map(l => { const c = cells(l), url = safeUrl(c[c.length - 1]); const parts = url ? c.slice(0, -1) : c; return `<div><strong>${esc(parts[0])}</strong>${parts[1] ? `<small>${esc(parts[1])}</small>` : ""}${parts[2] ? `<span>${esc(parts[2])}</span>` : ""}${url ? `<br><a target="_blank" rel="noopener" href="${esc(url)}">View details</a>` : ""}</div>`; }).join("")}</div>`; break;
        case "gifts": body = `${lines(b.text).map(l => `<p>${esc(l)}</p>`).join("")}${safeUrl(b.link) ? `<div class="btns"><a class="b fill" target="_blank" rel="noopener" href="${esc(safeUrl(b.link))}">View registry</a></div>` : ""}`; break;
        case "faq": body = lines(b.text).map(l => { const [q, a] = cells(l); return `<details class="q"><summary>${esc(q)}</summary><p>${esc(a || "")}</p></details>`; }).join(""); break;
        case "gallery": { const ph = lines(b.text).map(safeUrl).filter(Boolean).slice(0, 20); body = ph.length ? `<div class="gal">${ph.map(u => `<img alt="" loading="lazy" src="${esc(u)}">`).join("")}</div>` : ""; break; }
        case "boarding": body = `<div class="pass"><div><b>${esc((b.from || "").split(" ")[0])}</b><small>${esc((b.from || "").split(" ").slice(1).join(" "))}</small></div><svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg><div><b>${esc((b.to || "").split(" ")[0])}</b><small>${esc((b.to || "").split(" ").slice(1).join(" "))}</small></div></div><p style="margin-top:4cqw">${esc(fmtDate(data.date, data.lang))}</p>${lines(b.text).map(l => `<p>${esc(l)}</p>`).join("")}`; break;
        default: body = lines(b.text).map(l => `<p>${esc(l)}</p>`).join("");
      }
      return `<section class="sec"><span class="crn l"></span><span class="crn r"></span>${head}${body}</section>`;
    }

    function rsvpHTML(n) {
      const r = data.rsvp || {}, me = ctx.me || {};
      const chap = data.chapters !== false ? `<div class="chap">${esc(T.chapter)} ${ROMAN[n] || n + 1}</div>` : "";
      const diet = new Set(me.diet || []);
      return `<section class="sec" id="rsvp"><span class="crn l"></span><span class="crn r"></span>${chap}<div class="h2 foil">${esc(T.rsvp)}</div>
        ${data.rsvp_by ? `<p>${esc(T.replyBy)} <strong>${esc(fmtDate(data.rsvp_by, data.lang, { day: "numeric", month: "long", year: "numeric" }))}</strong></p>` : ""}
        ${ctx.me ? `<p class="msg">${esc(T.already)}</p>` : ""}
        <form class="rf" novalidate>
          <label>${esc(T.name)}<input name="name" maxlength="80" autocomplete="name" value="${esc(me.name || ctx.guestName || "")}"></label>
          ${r.phone ? `<label>${esc(T.phone)}<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>` : ""}
          ${r.email ? `<label>${esc(T.email)}<input name="email" type="email" maxlength="120" autocomplete="email"></label>` : ""}
          <div><label style="margin-bottom:1.4cqw">${esc(T.attend)}</label><div class="seg" data-att><button type="button" data-v="1" aria-pressed="${me.attending !== false}">${esc(T.yes)}</button><button type="button" data-v="0" aria-pressed="${me.attending === false}">${esc(T.no)}</button></div></div>
          <div data-yes ${me.attending === false ? "hidden" : ""} style="display:grid;gap:3.4cqw">
            ${(r.max_guests || 1) > 1 ? `<div><label>${esc(T.guests)}</label><div class="stepper"><button type="button" data-step="-1" aria-label="Fewer">−</button><b data-n>${Math.max(1, me.party_size || 1)}</b><button type="button" data-step="1" aria-label="More">+</button></div></div>` : ""}
            ${r.diet ? `<div><label style="margin-bottom:1.4cqw">${esc(T.diet)}</label><div class="chk">${T.dietOpts.map(o => `<label><input type="checkbox" name="diet" value="${esc(o)}" ${diet.has(o) ? "checked" : ""}>${esc(o)}</label>`).join("")}</div></div><label>${esc(T.dietOther)}<input name="diet_other" maxlength="200" value="${esc(me.diet_other || "")}"></label>` : ""}
            ${(r.meals || []).length ? `<label>${esc(T.meal)}<select name="meal"><option value=""></option>${r.meals.map(m => `<option ${me.meal === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>` : ""}
            ${r.song ? `<label>${esc(T.song)}<input name="song" maxlength="120" value="${esc(me.song || "")}"></label>` : ""}
            ${r.question ? `<label>${esc(r.question)}<input name="answer" maxlength="500" value="${esc(me.answer || "")}"></label>` : ""}
          </div>
          ${r.note !== false ? `<label>${esc(T.note)}<textarea name="note" rows="3" maxlength="500">${esc(me.note || "")}</textarea></label>` : ""}
          <button class="b fill" type="submit" style="width:100%;margin-top:2cqw">${esc(ctx.me ? T.update : T.send)}</button>
          <p class="msg" data-msg></p>
        </form></section>`;
    }

    function build() {
      const show = (data.blocks || []).filter(visibleBlock);
      const a = theme && theme.assets || {};
      const div = n => `<div class="div ${a.divider ? "" : "d"}"></div>`;
      const names = String(data.names || "");
      const nm = names.includes("&") ? names.split("&").map(s => esc(s.trim())).join('<span class="amp">&amp;</span>') : esc(names);
      sc.innerHTML = `<section class="hero">${ctx.guestName ? `<div class="dear fade" style="--d:.1s">${esc(T.dear)} ${esc(ctx.guestName)},</div>` : ""}
        <div class="intro">${letters(data.intro)}</div><div class="names foil">${nm}</div>
        <div class="title fade" style="--d:2.4s">${esc(data.title)}</div><div class="date fade" style="--d:2.8s">${esc(fmtDate(data.date, data.lang, { day: "numeric", month: "long", year: "numeric" }))}</div>
        <div class="cue fade" style="--d:3.4s"><i></i>${esc(T.scroll)}</div></section>
        ${show.map((b, i) => div(i) + sectionHTML(b, i)).join("")}${div(99)}${rsvpHTML(show.length)}
        <div class="closing"><div class="h2 foil">${esc(data.closing || "")}</div><small>${esc(T.made)}</small></div>`;
      if (!a.corner) sc.querySelectorAll(".crn").forEach(c => c.classList.add("d"));
      wire(); tick();
      if (io) io.disconnect();
      io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { root: sc, threshold: .12 });
      sc.querySelectorAll(".sec").forEach(s => io.observe(s));
      if (opened) sc.querySelector(".hero").classList.add("go");
    }

    function wire() {
      sc.querySelectorAll(".days").forEach(d => d.onclick = e => { const b = e.target.closest("[data-day]"); if (!b) return; const sec = d.closest(".sec"); sec.querySelectorAll("[data-day]").forEach(x => x.setAttribute("aria-pressed", x === b)); sec.querySelectorAll("[data-dayp]").forEach(p => p.hidden = p.dataset.dayp !== b.dataset.day); });
      sc.querySelectorAll("[data-ics]").forEach(b => b.onclick = () => downloadICS());
      const f = sc.querySelector("form.rf"); if (!f) return;
      let att = !(ctx.me && ctx.me.attending === false), n = Math.max(1, (ctx.me && ctx.me.party_size) || 1);
      const max = Math.max(1, Math.min(20, +(data.rsvp && data.rsvp.max_guests) || 1));
      f.querySelector("[data-att]").onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; att = b.dataset.v === "1"; f.querySelectorAll("[data-att] button").forEach(x => x.setAttribute("aria-pressed", x === b)); f.querySelector("[data-yes]").hidden = !att; };
      f.querySelectorAll("[data-step]").forEach(b => b.onclick = () => { n = Math.max(1, Math.min(max, n + +b.dataset.step)); f.querySelector("[data-n]").textContent = n; });
      f.onsubmit = async e => {
        e.preventDefault(); const fd = new FormData(f), msg = f.querySelector("[data-msg]");
        const p = { name: String(fd.get("name") || "").trim(), phone: fd.get("phone") || "", email: fd.get("email") || "", attending: att, party_size: att ? n : 0,
          diet: fd.getAll("diet"), diet_other: fd.get("diet_other") || "", meal: fd.get("meal") || "", song: fd.get("song") || "", answer: fd.get("answer") || "", note: fd.get("note") || "", guest_ref: ctx.guestRef ?? "" };
        if (!p.name) { msg.textContent = T.fill; return; }
        const btn = f.querySelector("[type=submit]"); btn.disabled = true;
        try {
          if (opt.onRsvp) await opt.onRsvp(p);
          ctx.me = p; msg.textContent = att ? T.sentYes : T.sentNo; btn.textContent = T.update;
          if (att) { const r = btn.getBoundingClientRect(), R = root.getBoundingClientRect(); fx.burst(r.left - R.left + r.width / 2, r.top - R.top, 160); }
        } catch (err) { msg.textContent = err.message || "Something went wrong."; }
        btn.disabled = false;
      };
    }

    function tick() {
      const el = sc.querySelector("[data-cd]"); if (!el || !data.date) return;
      const [y, m, d] = data.date.split("-").map(Number), [hh, mm] = (data.time || "12:00").split(":").map(Number);
      const ms = new Date(y, m - 1, d, hh, mm) - new Date();
      if (ms <= 0) { el.innerHTML = `<div style="grid-column:1/-1"><b>${esc(T.today)}</b></div>`; return; }
      const v = [Math.floor(ms / 864e5), Math.floor(ms % 864e5 / 36e5), Math.floor(ms % 36e5 / 6e4), Math.floor(ms % 6e4 / 1e3)];
      el.innerHTML = v.map((x, i) => `<div><b>${x}</b><small>${esc([T.days, T.hours, T.minutes, T.seconds][i])}</small></div>`).join("");
    }

    function downloadICS() {
      if (!data.date) return;
      const [y, m, d] = data.date.split("-").map(Number), [hh, mm] = (data.time || "12:00").split(":").map(Number);
      const s = new Date(y, m - 1, d, hh, mm), e = new Date(s.getTime() + 6 * 36e5), f = x => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      const cl = t => String(t || "").replace(/[\\;,]/g, x => "\\" + x).replace(/\n/g, "\\n");
      const v = (data.blocks || []).find(b => b.type === "venue") || {};
      const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LockIn//Invites//EN", "BEGIN:VEVENT", `UID:${ctx.slug || Date.now()}@lockin.au`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(s)}`, `DTEND:${f(e)}`,
        `SUMMARY:${cl(data.names + " " + (data.title || ""))}`, `LOCATION:${cl([v.name, v.address].filter(Boolean).join(", "))}`, `DESCRIPTION:${cl(location.href)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "invitation.ics"; document.body.appendChild(a); a.click(); a.remove();
    }

    function sampleColour(img, cb) {
      try {
        const c = document.createElement("canvas"); c.width = c.height = 24; const x = c.getContext("2d");
        x.drawImage(img, img.naturalWidth * .44, img.naturalHeight * .46, img.naturalWidth * .12, img.naturalHeight * .08, 0, 0, 24, 24);
        const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4; cb("#" + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, "0")).join(""));
      } catch { cb(null); }
    }

    function buildEnvelope() {
      const a = theme && theme.assets || {};
      const sealSpec = { seal: +data.seal || 1, sealS: +data.seal_style || 0, seed: 77, color: hexOk(data.seal_color) ? data.seal_color : null };
      const who = `<div class="who"><small>${esc(ctx.guestName ? T.dear : data.intro || "")}</small><div class="dear">${esc(ctx.guestName || data.names || "")}</div></div><div class="tap">${esc(T.tap)}</div>`;
      const sealBtn = `<button class="seal" type="button" aria-label="${esc(T.tap)}"><canvas class="sl"></canvas><canvas class="sr"></canvas></button>`;
      env.classList.remove("opening", "playing", "gone", "flash");
      if (!look.classic && a.env) {
        env.innerHTML = `<div class="flash"></div><img alt="" crossorigin="anonymous" src="${esc(a.env)}">${a.open ? `<video muted playsinline preload="auto" src="${esc(a.open)}"></video>` : ""}${sealBtn}${who}`;
        env.style.setProperty("--envink", look.tone === "dark" ? "#fff6e8" : "#4a3d30");
        const img = env.querySelector("img");
        const draw = col => { if (col && !sealSpec.color && data.seal_auto !== false) sealSpec.color = F.mix(col, "#000000", .1); paintSeal(); };
        if (img.complete && img.naturalWidth) sampleColour(img, draw); else { img.onload = () => sampleColour(img, draw); img.onerror = () => draw(null); }
        paintSeal();
      } else {
        const c = look.classic.c;
        env.innerHTML = `<div class="flash"></div><canvas class="full"></canvas><div class="cenv"><div class="ev"><canvas class="eb"></canvas><canvas class="ep"></canvas><div class="ef"><canvas class="ff"></canvas><canvas class="fb"></canvas></div>${sealBtn}</div></div>${who}`;
        env.style.setProperty("--envink", c.ink);
        env.style.background = `radial-gradient(ellipse at 50% 40%,${c.b},${c.a})`;
        const spec = { env: c.env, seal: sealSpec.color ? 0 : c.seal, sealS: c.sealS, lin: c.lin, art: c.art, seed: 4211, color: sealSpec.color };
        F.drawEnvelope(env.querySelector(".ev"), spec, { a: c.a, b: c.b, c: c.c, g1: look.g1, g2: look.g2, ink: c.ink, dark: look.tone === "dark" }, data.names);
      }
      function paintSeal() { const sl = env.querySelector(".sl"); if (!sl) return; F.drawSeal(sl, sealSpec, data.names); const sr = env.querySelector(".sr"); sr.width = sr.height = sl.width; sr.getContext("2d").drawImage(sl, 0, 0); }
      env.querySelector(".seal").onclick = () => open(true);
    }

    function startMusic() {
      const m = data.music || {};
      if (safeUrl(m.url)) { audioEl = new Audio(safeUrl(m.url)); audioEl.loop = true; audioEl.volume = .7; if (!muted) audioEl.play().catch(() => {}); return; }
      const tr = +m.track || 0; if (!tr) return;
      const go = () => { if (!muted) F.playMusic(tr); };
      go(); clearInterval(musicT); musicT = setInterval(go, 9000);
    }

    function open(withMusic) {
      if (opened) return; opened = true; env.classList.add("opening");
      if (withMusic) startMusic();
      const s = env.querySelector(".seal").getBoundingClientRect(), R = root.getBoundingClientRect();
      fx.set(+data.fx || 0, { g1: look.g1, g2: look.g2, c: look.g1, dark: look.tone === "dark" });
      setTimeout(() => fx.burst(s.left - R.left + s.width / 2, s.top - R.top + s.height / 2, 80), 150);
      const v = env.querySelector("video");
      const reveal = () => { env.classList.add("flash"); setTimeout(() => { env.classList.add("gone"); root.classList.add("live"); sc.querySelector(".hero").classList.add("go"); fx.start(); }, 650); };
      if (v && !RM) {
        setTimeout(() => { env.classList.add("playing"); v.play().catch(() => reveal()); }, 450);
        let done = false; const fin = () => { if (!done) { done = true; reveal(); } };
        v.addEventListener("ended", fin); v.addEventListener("timeupdate", () => { if (v.duration && v.currentTime > v.duration - .6) fin(); });
        setTimeout(fin, 7500);
      } else setTimeout(reveal, RM ? 50 : 1700);
    }

    function load(d, th, c = {}) {
      data = d || {}; theme = th || null; ctx = { ...ctx, ...c }; T = L[data.lang] || L.en;
      look = themeLook(theme, data);
      const fnt = FONTS[+data.font] || FONTS[0];
      const vars = { "--ink": look.ink, "--g1": look.g1, "--g2": look.g2, "--card": look.card, "--cardink": look.cardink, "--accent": look.accent, "--onaccent": look.tone === "dark" ? "#2a2016" : "#ffffff",
        "--glow": look.glow, "--fa": `'${fnt[0]}',cursive`, "--fb": `'${fnt[1]}',Georgia,serif`, "--fs": fnt[2], "--fi": fnt[3] || "normal", "--grain": F.GRAIN,
        "--blend": look.tone === "dark" ? "screen" : "multiply", "--blend2": look.tone === "dark" ? "screen" : "multiply",
        "--corner": theme && theme.assets && theme.assets.corner ? `url("${abs(theme.assets.corner)}")` : "none", "--divider": theme && theme.assets && theme.assets.divider ? `url("${abs(theme.assets.divider)}")` : "none",
        "--paperbg": look.classic ? look.classic.c.a : "#111" };
      Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
      // dividers sit on the open page, so knock out their plain painted background
      const dv = theme && theme.assets && theme.assets.divider;
      if (dv) keyOut(abs(dv), look.tone === "dark").then(u => { if (u) root.style.setProperty("--divider", `url("${u}")`); });
      root.classList.toggle("tone-dark", look.tone === "dark"); root.classList.toggle("tone-light", look.tone !== "dark");
      setBackground(); build();
      if (!opened || c.replay) { if (c.replay) reset(); buildEnvelope(); }
      clearInterval(cdT); cdT = setInterval(tick, 1000);
    }
    function reset() { opened = false; root.classList.remove("live"); fx.clear(); sc.scrollTop = 0; sc.querySelector(".hero")?.classList.remove("go"); sc.querySelectorAll(".sec").forEach(s => { s.classList.remove("in"); io && io.observe(s); }); clearInterval(musicT); if (audioEl) { audioEl.pause(); audioEl = null; } }
    function replay(auto) { reset(); buildEnvelope(); if (auto) setTimeout(() => open(false), 1200); }
    return { load, replay, open, get opened() { return opened; } };
  }
  window.LKInvite = { mount, FONTS, FOILS };
})();
