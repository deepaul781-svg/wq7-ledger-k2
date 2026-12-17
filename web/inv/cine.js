/* LockIn cinematic invitation player: plays an AI film kit (envelope, opening film, grand entrance,
   living background, overlay effects, music) and the illustrated invitation website beneath it. */
(function () {
  const { esc, safeUrl, L, fmtDate, fmtTime } = window.LK;
  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
  const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  const lines = t => String(t || "").split("\n").map(s => s.trim()).filter(Boolean);
  const cells = l => l.split("|").map(s => s.trim());
  const letters = t => { let i = 0; return String(t || "").split(" ").map(w => `<span style="white-space:nowrap">${[...w].map(c => `<span class="ch" style="--i:${i++}">${esc(c)}</span>`).join("")}</span>`).join(" "); };
  const hexOk = v => /^#[0-9a-f]{6}$/i.test(v || "");

  function mount(root, M, base, opt = {}) {
    const A = k => M.assets && M.assets[k] ? base + M.assets[k] : "";
    const P = k => M.posters && M.posters[k] ? base + M.posters[k] : "";
    const inv = Object.assign({ lang: "en" }, M.invite), T = L[inv.lang] || L.en, c = M.colors || {}, f = M.fonts || {};
    const dark = M.tone === "dark";
    Object.entries({
      "--ink": c.ink, "--g1": c.g1, "--g2": c.g2, "--card": c.card || "#fffdf8", "--cardink": c.cardink || "#3a3128", "--accent": c.accent || c.g2,
      "--heroink": dark ? (c.ink || "#fff") : (c.ink || "#3a3128"), "--heroshadow": dark ? "rgba(0,0,0,.55)" : "rgba(255,255,255,.75)",
      "--fa": `'${f.script || "Great Vibes"}',cursive`, "--fb": `'${f.serif || "Cormorant Garamond"}',Georgia,serif`, "--fs": f.scale || 1,
      "--corner": A("corner") ? `url("${A("corner")}")` : "none", "--divider": A("divider") ? `url("${A("divider")}")` : "none", "--grain": LKFX.GRAIN
    }).forEach(([k, v]) => root.style.setProperty(k, v));
    document.documentElement.style.setProperty("--bd", `url("${A("hero") || A("envelope")}")`);

    const names = String(inv.names || "");
    const nm = names.includes("&") ? names.split("&").map(s => esc(s.trim())).join('<span class="amp">&amp;</span>') : esc(names);
    root.innerHTML = `
      <div class="layer bg"><video muted loop playsinline preload="auto" poster="${esc(A("hero"))}" src="${esc(A("loop"))}"></video></div>
      ${A("overlay") ? `<div class="layer ov"><video muted loop playsinline preload="auto" src="${esc(A("overlay"))}"></video></div>` : ""}
      <div class="shade"></div>
      <div class="sc"><section class="hero">
        ${opt.guestName ? `<div class="intro fade" style="--d:.1s">${esc(T.dear)} ${esc(opt.guestName)}</div>` : ""}
        <div class="intro">${letters(inv.intro)}</div><div class="names foil">${nm}</div>
        <div class="line fade" style="--d:2s"></div>
        <div class="title fade" style="--d:2.3s">${esc(inv.title)}</div>
        <div class="date fade" style="--d:2.8s">${esc(fmtDate(inv.date, inv.lang, { day: "numeric", month: "long", year: "numeric" }))}</div>
        <div class="cue fade" style="--d:3.6s"><i></i>${esc(T.scroll)}</div></section>${sections()}</div>
      <div class="whiteout"></div>
      <div class="layer film"><img class="envimg" alt="Your invitation envelope" src="${esc(A("envelope"))}"><div class="sheen"></div>
        <video class="open" muted playsinline preload="auto" src="${esc(A("open"))}"></video>
        <video class="entr" muted playsinline preload="auto" src="${esc(A("entrance"))}"></video>
        <div class="who"><small>${esc(opt.guestName ? T.dear : inv.intro)}</small><b>${esc(opt.guestName || inv.names)}</b></div>
        <button class="tapzone" type="button" aria-label="${esc(T.tap)}"></button><div class="tap">${esc(T.tap)}</div>
        <button class="skip" type="button">Skip intro</button></div>
      <button class="mute" type="button" aria-label="Sound on or off">${SND_ON}</button>`;

    const $ = s => root.querySelector(s);
    const film = $(".film"), vOpen = $(".open"), vEntr = $(".entr"), bgv = $(".bg video"), ovv = $(".ov video"), sc = $(".sc"), white = $(".whiteout");
    const audio = A("music") ? new Audio(A("music")) : null; if (audio) { audio.preload = "auto"; audio.loop = true; audio.volume = .85; }
    let started = false, revealed = false, muted = false, t0 = 0;

    function reveal() {
      if (revealed) return; revealed = true;
      bgv.play().catch(() => {}); ovv && ovv.play().catch(() => {});
      white.classList.add("on");
      setTimeout(() => { film.classList.add("out"); root.classList.add("live"); white.classList.remove("on"); }, 700);
      const wait = Math.max(0, (M.drop_ms || 14000) - (performance.now() - t0) - 300);
      setTimeout(() => $(".hero").classList.add("reveal"), started ? Math.min(wait, 2500) + 700 : 700);
      [vOpen, vEntr].forEach(v => { try { v.pause(); } catch {} });
    }
    function start() {
      if (started) return; started = true; t0 = performance.now();
      film.classList.add("playing");
      if (audio && !muted) audio.play().catch(() => {});
      const play = (v, next) => { v.classList.add("on"); v.currentTime = 0; v.play().then(() => {}, () => next()); let done = false; const go = () => { if (!done) { done = true; next(); } };
        v.addEventListener("timeupdate", () => { if (v.duration && v.currentTime > v.duration - .9) go(); }); v.addEventListener("ended", go); setTimeout(go, 9500); };
      const afterOpen = () => { if (A("entrance")) { play(vEntr, reveal); setTimeout(() => vOpen.classList.remove("on"), 700); } else reveal(); };
      if (A("open")) play(vOpen, afterOpen); else afterOpen();
    }
    $(".tapzone").onclick = start;
    film.addEventListener("click", e => { if (!started && e.target === film.querySelector(".envimg")) start(); });
    $(".skip").onclick = e => { e.stopPropagation(); if (!started) { started = true; t0 = performance.now() - 99999; if (audio && !muted) audio.play().catch(() => {}); } reveal(); };
    $(".mute").onclick = () => { muted = !muted; $(".mute").innerHTML = muted ? SND_OFF : SND_ON; if (audio) { if (muted) audio.pause(); else audio.play().catch(() => {}); } };
    sc.addEventListener("scroll", () => { const p = Math.min(1, sc.scrollTop / (sc.clientHeight || 1)); root.style.setProperty("--p", p.toFixed(3)); }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) { audio && audio.pause(); } else if (started && !muted) audio && audio.play().catch(() => {}); });

    // reveal sections as they scroll in, and play the portrait film only while visible
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.target.classList.contains("sec") && e.isIntersecting) e.target.classList.add("in");
      const v = e.target.querySelector && e.target.querySelector(".portrait video"); if (v) e.isIntersecting ? v.play().catch(() => {}) : v.pause();
    }), { root: sc, threshold: .15 });
    sc.querySelectorAll(".sec").forEach(s => io.observe(s));
    wire(); tick(); setInterval(tick, 1000);

    function sections() {
      const show = (inv.blocks || []).filter(b => b.on !== false);
      const out = show.map((b, i) => `<div class="div"></div>${block(b, i)}`);
      out.push(`<div class="div"></div>${rsvp(show.length)}`);
      out.push(`<div class="closing"><div class="h2 foil">${esc(inv.closing)}</div>${M.story ? `<p><a class="b fill" style="color:#fff" href="${esc(base + M.story)}" download>Save as a video for Instagram or WhatsApp</a></p>` : ""}<small>${esc(T.made)}</small></div>`);
      return out.join("");
    }
    function head(b, n) { return `<span class="crn l"></span><span class="crn r"></span><div class="chap">${esc(T.chapter)} ${ROMAN[n] || n + 1}</div><div class="h2">${esc(b.title || "")}</div>`; }
    function block(b, n) {
      let body = "";
      switch (b.type) {
        case "countdown": body = `${b.text ? `<p class="lead">${esc(b.text)}</p>` : ""}<div class="cd" data-cd></div>`; break;
        case "story": body = `${A("portrait_anim") ? `<div class="portrait"><video muted loop playsinline preload="metadata" poster="${esc(P("portrait_anim") || A("portrait"))}" src="${esc(A("portrait_anim"))}"></video></div>` : A("portrait") ? `<div class="portrait"><img alt="" src="${esc(A("portrait"))}"></div>` : ""}${lines(b.text).map(l => `<p>${esc(l)}</p>`).join("")}`; break;
        case "schedule": {
          const days = []; let cur = null;
          for (const l of lines(b.text)) { const m = l.match(/^day\s*:\s*(.+)$/i); if (m) { cur = { label: m[1], items: [] }; days.push(cur); continue; } if (!cur) { cur = { label: "", items: [] }; days.push(cur); } const [t, ti, tx] = cells(l); cur.items.push({ t, ti, tx }); }
          body = (days.length > 1 ? `<div class="days">${days.map((d, i) => `<button type="button" data-day="${i}" aria-pressed="${i === 0}">${esc(d.label)}</button>`).join("")}</div>` : "") +
            days.map((d, i) => `<div class="tl" data-dayp="${i}" ${i ? "hidden" : ""}>${d.items.map(it => `<div><b>${esc(it.t)}</b><p style="margin:0"><strong>${esc(it.ti || "")}</strong>${it.tx ? `<span>${esc(it.tx)}</span>` : ""}</p></div>`).join("")}</div>`).join("");
          break;
        }
        case "venue": { const q = encodeURIComponent([b.name, b.address].filter(Boolean).join(", "));
          body = `${A("venue") ? `<img class="painting" alt="${esc(b.name)}" loading="lazy" src="${esc(A("venue"))}">` : ""}<p class="lead"><strong>${esc(b.name)}</strong></p><p>${esc(b.address)}</p>${b.text ? `<p>${esc(b.text)}</p>` : ""}<p>${esc(fmtDate(inv.date, inv.lang))}${inv.time ? " · " + esc(fmtTime(inv.time, inv.lang)) : ""}</p>
            <div><a class="b fill" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${q}">${esc(T.directions)}</a><a class="b" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${q}">${esc(T.maps)}</a><button class="b" type="button" data-ics>${esc(T.calendar)}</button></div>`; break; }
        case "dress": { const sw = String(b.colours || "").split(",").map(s => s.trim()).filter(hexOk);
          body = `<p class="lead">${esc(b.text)}</p><div class="dress">${b.women ? `<div><h3>${esc(T.women)}</h3><p>${esc(b.women)}</p></div>` : ""}${b.men ? `<div><h3>${esc(T.men)}</h3><p>${esc(b.men)}</p></div>` : ""}</div>${sw.length ? `<div class="sw">${sw.map(x => `<i style="background:${x}"></i>`).join("")}</div>` : ""}`; break; }
        case "menu": body = `<div class="menu">${lines(b.text).map(l => /^[—–-]+\s*.+\s*[—–-]+$/.test(l) ? `<h3>${esc(l.replace(/^[—–-]+\s*|\s*[—–-]+$/g, ""))}</h3>` : (() => { const [d, x] = cells(l); return `<p><strong>${esc(d)}</strong>${x ? `<span>${esc(x)}</span>` : ""}</p>`; })()).join("")}</div>`; break;
        case "hotels": case "things": body = `<div class="list">${lines(b.text).map(l => { const cc = cells(l), url = safeUrl(cc[cc.length - 1]), p = url ? cc.slice(0, -1) : cc; return `<div><strong>${esc(p[0])}</strong>${p[1] ? `<small>${esc(p[1])}</small>` : ""}${p[2] ? `<span>${esc(p[2])}</span>` : ""}${url ? `<br><a target="_blank" rel="noopener" href="${esc(url)}">View details</a>` : ""}</div>`; }).join("")}</div>`; break;
        case "faq": body = lines(b.text).map(l => { const [q, a] = cells(l); return `<details class="q"><summary>${esc(q)}</summary><p>${esc(a || "")}</p></details>`; }).join(""); break;
        case "boarding": body = `<div class="pass"><div><b>${esc((b.from || "").split(" ")[0])}</b><small>${esc((b.from || "").split(" ").slice(1).join(" "))}</small></div><svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg><div><b>${esc((b.to || "").split(" ")[0])}</b><small>${esc((b.to || "").split(" ").slice(1).join(" "))}</small></div></div><p style="margin-top:4cqw">${esc(fmtDate(inv.date, inv.lang))}</p>${lines(b.text).map(l => `<p>${esc(l)}</p>`).join("")}`; break;
        case "gifts": body = `${lines(b.text).map(l => `<p>${esc(l)}</p>`).join("")}${safeUrl(b.link) ? `<a class="b fill" target="_blank" rel="noopener" href="${esc(safeUrl(b.link))}">View registry</a>` : ""}`; break;
        default: body = lines(b.text).map(l => `<p>${esc(l)}</p>`).join("");
      }
      return `<section class="sec">${head(b, n)}${body}</section>`;
    }
    function rsvp(n) {
      return `<section class="sec" id="rsvp">${head({ title: T.rsvp }, n)}${inv.rsvp_by ? `<p>${esc(T.replyBy)} <strong>${esc(fmtDate(inv.rsvp_by, inv.lang, { day: "numeric", month: "long", year: "numeric" }))}</strong></p>` : ""}
        <form class="rf" novalidate><label>${esc(T.name)}<input name="name" maxlength="80" autocomplete="name" value="${esc(opt.guestName || "")}"></label>
        <div class="seg" data-att><button type="button" data-v="1" aria-pressed="true">${esc(T.yes)}</button><button type="button" data-v="0" aria-pressed="false">${esc(T.no)}</button></div>
        <label>${esc(T.guests)}<select name="n">${[1, 2, 3, 4, 5, 6].map(x => `<option>${x}</option>`).join("")}</select></label>
        <label>${esc(T.diet)}<input name="diet" maxlength="200"></label><label>${esc(T.song)}<input name="song" maxlength="120"></label>
        <button class="b fill" type="submit" style="width:100%;margin:2cqw 0 0">${esc(T.send)}</button><p class="msg" data-msg></p></form></section>`;
    }
    function wire() {
      sc.querySelectorAll(".days").forEach(d => d.onclick = e => { const b = e.target.closest("[data-day]"); if (!b) return; const s = d.closest(".sec"); s.querySelectorAll("[data-day]").forEach(x => x.setAttribute("aria-pressed", x === b)); s.querySelectorAll("[data-dayp]").forEach(p => p.hidden = p.dataset.dayp !== b.dataset.day); });
      sc.querySelectorAll("[data-ics]").forEach(b => b.onclick = ics);
      const fm = sc.querySelector("form.rf"); let att = true;
      fm.querySelector("[data-att]").onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; att = b.dataset.v === "1"; fm.querySelectorAll("[data-att] button").forEach(x => x.setAttribute("aria-pressed", x === b)); };
      fm.onsubmit = async e => { e.preventDefault(); const fd = new FormData(fm), msg = fm.querySelector("[data-msg]"); if (!String(fd.get("name") || "").trim()) { msg.textContent = T.fill; return; }
        try { if (opt.onRsvp) await opt.onRsvp({ name: fd.get("name"), attending: att, party_size: att ? +fd.get("n") : 0, diet: [], diet_other: fd.get("diet"), song: fd.get("song") }); msg.textContent = opt.onRsvp ? (att ? T.sentYes : T.sentNo) : "This is a sample invitation, so replies are not saved."; }
        catch (err) { msg.textContent = err.message; } };
    }
    function tick() {
      const el = sc.querySelector("[data-cd]"); if (!el || !inv.date) return;
      const [y, m, d] = inv.date.split("-").map(Number), [h, mi] = (inv.time || "12:00").split(":").map(Number), ms = new Date(y, m - 1, d, h, mi) - new Date();
      if (ms <= 0) { el.innerHTML = `<div style="grid-column:1/-1"><b>${esc(T.today)}</b></div>`; return; }
      const v = [Math.floor(ms / 864e5), Math.floor(ms % 864e5 / 36e5), Math.floor(ms % 36e5 / 6e4), Math.floor(ms % 6e4 / 1e3)];
      el.innerHTML = v.map((x, i) => `<div><b>${x}</b><small>${esc([T.days, T.hours, T.minutes, T.seconds][i])}</small></div>`).join("");
    }
    function ics() {
      const [y, m, d] = inv.date.split("-").map(Number), [h, mi] = (inv.time || "12:00").split(":").map(Number), s = new Date(y, m - 1, d, h, mi), e = new Date(+s + 6 * 36e5);
      const fx = x => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), cl = t => String(t || "").replace(/[\\;,]/g, x => "\\" + x);
      const v = (inv.blocks || []).find(b => b.type === "venue") || {};
      const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LockIn//Invites//EN", "BEGIN:VEVENT", `UID:${Date.now()}@lockin.au`, `DTSTAMP:${fx(new Date())}`, `DTSTART:${fx(s)}`, `DTEND:${fx(e)}`, `SUMMARY:${cl(inv.names + " " + inv.title)}`, `LOCATION:${cl([v.name, v.address].filter(Boolean).join(", "))}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); a.download = "invitation.ics"; a.click();
    }
    return { start, reveal };
  }
  window.LKCine = { mount };
})();
