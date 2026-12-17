/* LockIn Invites studio: build, paint, preview and publish an invitation. */
(function () {
  const { api, store, esc, LIVE, BLOCKS, OCCASIONS, LANGS, starter, CLASSIC } = window.LK;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const FXN = ["No effect", "Gold dust", "Petals", "Confetti", "Fireworks", "Snow", "Fireflies", "Sky lanterns", "Champagne bubbles", "Hearts"];
  const TRACKS = ["No music", "Soft chime", "Piano", "Party pop", "Festive bells", "Dhol beat", "Cinematic strings"];
  const IDEAS = ["Royal Indian palace at night, marigold garlands, peacock feathers, deep maroon and antique gold", "Embroidered wildflower meadow stitched on natural linen", "Tropical Bali beach at golden hour with frangipani and palm shadows", "Minimal black-tie art deco in ivory and silver", "Fairytale castle in a misty forest with fireflies", "Dreamy pastel balloons and clouds for a baby shower"];
  let st = store.get("lk_studio", null);
  if (!st || !st.data) st = { data: starter("wedding"), themeId: "classic-royal", theme: { id: "classic-royal" } };
  let themes = [], hist = 0;
  const save = () => store.set("lk_studio", st);
  const toast = m => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 3200); };
  const D = () => st.data;

  if (!LIVE) $("#liveNote").textContent = "Preview mode: connect the database to save and send invitations.";

  /* ---------- live preview ---------- */
  const pv = $("#pv"); let pvReady = false, pvT = 0, replayNext = true;
  addEventListener("message", e => { if (e.origin === location.origin && e.data && e.data.type === "lk-ready") { pvReady = true; push(true); } });
  function guestsParsed() { return String(D().guest_text || "").split("\n").map(l => l.trim()).filter(Boolean).map(l => { const [n, g] = l.split("|").map(s => s.trim()); return { name: n.slice(0, 80), group: (g || "").slice(0, 40) }; }).slice(0, 1000); }
  function push(replay, extra = {}) {
    clearTimeout(pvT);
    pvT = setTimeout(() => {
      if (!pvReady) return;
      const g = guestsParsed()[+$("#pvGuest").value];
      pv.contentWindow.postMessage({ type: "lk-preview", data: D(), theme: st.theme, guestName: g ? g.name : "", group: g ? g.group : "", replay: replay || replayNext, ...extra }, location.origin);
      replayNext = false;
    }, replay ? 0 : 250);
  }
  const changed = () => { save(); push(false); };
  $("#replay").onclick = () => push(true);
  $("#toRsvp").onclick = () => push(false, { scrollTo: "rsvp" });
  $("#pvOpen").onclick = () => $("#pvcol").classList.add("on");
  $("#pvClose").onclick = () => $("#pvcol").classList.remove("on");

  /* ---------- tabs ---------- */
  $$(".tabs button").forEach(b => b.onclick = () => { $$(".tabs button").forEach(x => x.setAttribute("aria-selected", x === b)); $$(".pane").forEach(p => p.hidden = p.dataset.pane !== b.dataset.tab); if (b.dataset.tab === "rsvp") push(false, { scrollTo: "rsvp" }); if (b.dataset.tab === "publish") renderPublish(); });

  /* ---------- selects ---------- */
  const fill = (sel, arr) => $(sel).innerHTML = arr.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
  fill("#occ", OCCASIONS); fill("#lang", LANGS);
  fill("#font", LKInvite.FONTS.map((f, i) => [i, `${f[0]} with ${f[1]}`]));
  fill("#fx", FXN.map((n, i) => [i, n])); fill("#track", TRACKS.map((n, i) => [i, n]));
  fill("#seal", [["auto", "Match the envelope"]].concat(LKFX.SEAL.map((s, i) => [i, s[0]])));
  $("#ideas").innerHTML = IDEAS.map(t => `<button type="button" class="chip">${esc(t.split(",")[0])}</button>`).join("");
  $("#ideas").onclick = e => { const b = e.target.closest(".chip"); if (b) $("#pPrompt").value = IDEAS[[...$("#ideas").children].indexOf(b)]; };

  /* ---------- theme gallery ---------- */
  function themeCard(t, selected) {
    const a = t.assets || {}, c = t.c;
    const bg = a.bg ? `background-image:url('${esc(a.bg)}')` : c ? `background:linear-gradient(160deg,${c.b},${c.a})` : "";
    return `<button type="button" class="th" data-id="${esc(t.id)}" aria-pressed="${selected}"><div class="im" style="${bg}">${a.loop ? `<video muted loop playsinline preload="none" poster="${esc(a.bg)}" src="${esc(a.loop)}"></video>` : ""}<span class="tag">${a.bg ? "AI painted" : "Classic"}</span></div><span class="nm">${esc(t.name)}</span></button>`;
  }
  function drawThemes() {
    const mine = (store.get("lk_my_themes", []) || []).filter(t => t.assets && t.assets.bg);
    const all = [...mine, ...themes.filter(t => !mine.some(m => m.id === t.id)), ...CLASSIC];
    $("#themes").innerHTML = all.map(t => themeCard(t, t.id === st.themeId)).join("") || '<p class="note">No themes yet.</p>';
    $$("#themes video").forEach(v => { const th = v.closest(".th"); th.onmouseenter = () => v.play().catch(() => {}); th.onmouseleave = () => v.pause(); });
    $("#themes").onclick = e => { const b = e.target.closest(".th"); if (!b) return; const t = all.find(x => x.id === b.dataset.id); st.themeId = t.id; st.theme = t.c ? { id: t.id } : t; save(); drawThemes(); push(true); };
  }
  async function loadThemes() { try { themes = LIVE ? await api.listThemes(D().occasion) : []; } catch { themes = []; } drawThemes(); }

  /* ---------- AI painting ---------- */
  const STEPS = [["bg", "Painting the background"], ["env", "Designing your envelope"], ["divider", "Drawing ornaments"], ["loop", "Bringing the background to life"], ["open", "Filming the envelope opening"]];
  function drawProgress(t) {
    const a = t.assets || {};
    $("#paintProg").innerHTML = `<div class="steps">${STEPS.map(([k, n], i) => `<div class="step ${a[k] ? "done" : (!a[k] && STEPS.slice(0, i).every(([kk]) => a[kk] || kk === "divider")) ? "run" : ""}"><i></i>${n}</div>`).join("")}</div>
      <div class="shots">${["bg", "env", "corner", "divider", "venue"].filter(k => a[k]).map(k => `<img alt="" src="${esc(a[k])}">`).join("")}${["loop", "open"].filter(k => a[k]).map(k => `<video muted loop autoplay playsinline src="${esc(a[k])}"></video>`).join("")}</div>
      ${t.status === "ready" ? `<p><b>Your theme is ready.</b> ${t.error ? esc(t.error) : ""}</p>` : t.status === "failed" ? `<p><b>Painting failed.</b> ${esc(t.error || "")}</p>` : '<p class="note">You can keep editing while it paints.</p>'}`;
  }
  async function poll(id) {
    const started = Date.now();
    while (Date.now() - started < 20 * 60 * 1000) {
      let t; try { t = await api.themeStatus(id); } catch (e) { $("#paintProg").insertAdjacentHTML("beforeend", `<p class="note">${esc(e.message)}</p>`); await new Promise(r => setTimeout(r, 8000)); continue; }
      drawProgress(t);
      if (t.status === "ready" || t.status === "failed") {
        if (t.status === "ready") {
          const mine = store.get("lk_my_themes", []).filter(x => x.id !== t.id); mine.unshift(t); store.set("lk_my_themes", mine.slice(0, 20));
          st.themeId = t.id; st.theme = t; save(); drawThemes(); push(true); toast("Your AI theme is ready");
        }
        $("#paint").disabled = false; $("#paint").textContent = "Paint another theme"; store.set("lk_painting", null); return;
      }
      await new Promise(r => setTimeout(r, 6000));
    }
  }
  $("#paint").onclick = async () => {
    const b = $("#paint"); b.disabled = true; b.textContent = "Starting…";
    const venue = (D().blocks || []).find(x => x.type === "venue");
    try {
      const r = await api.paint({ prompt: $("#pPrompt").value, occasion: D().occasion, tone: $("#pTone").value, name: $("#pName").value, code: $("#pCode").value,
        venue: $("#pVenue").checked && venue && venue.name ? { name: venue.name, extra: venue.address || "" } : null });
      store.set("lk_painting", r.id); store.set("lk_code", $("#pCode").value); b.textContent = "Painting…";
      drawProgress({ assets: {}, status: "painting" }); poll(r.id);
    } catch (e) { toast(e.message); b.disabled = false; b.textContent = "Paint my theme"; }
  };

  /* ---------- details + look ---------- */
  const DET = ["intro", "names", "title", "date", "time", "rsvp_by", "closing"];
  function fillForm() {
    const d = D();
    $("#occ").value = d.occasion; $("#lang").value = d.lang || "en";
    DET.forEach(k => $("#" + k).value = d[k] || "");
    $("#font").value = d.font || 0; $("#foil").value = d.foil || ""; $("#fx").value = d.fx ?? 2; $("#seal").value = d.seal_auto === false ? (d.seal ?? 1) : "auto";
    $("#sealStyle").value = d.seal_style || 0; $("#track").value = (d.music || {}).track ?? 2; $("#mp3").value = (d.music || {}).url || ""; $("#chapters").checked = d.chapters !== false;
    const r = d.rsvp || {};
    $("#r_phone").checked = !!r.phone; $("#r_email").checked = !!r.email; $("#r_diet").checked = !!r.diet; $("#r_song").checked = !!r.song; $("#r_note").checked = r.note !== false;
    $("#r_max").value = r.max_guests || 1; $("#r_meals").value = (r.meals || []).join("\n"); $("#r_q").value = r.question || "";
    $("#groups").value = (d.groups || []).join(", "); $("#guestList").value = d.guest_text || "";
    $("#pCode").value = store.get("lk_code", "");
    drawGuestSelect(); drawBlocks();
  }
  DET.forEach(k => $("#" + k).addEventListener("input", e => { D()[k] = e.target.value; changed(); }));
  $("#occ").onchange = e => { if (confirmSwap()) { const keep = { lang: D().lang }; st.data = { ...starter(e.target.value), ...keep }; fillForm(); loadThemes(); push(true); save(); } else e.target.value = D().occasion; };
  function confirmSwap() { return confirm("Switch occasion? Your wording and sections will be replaced with a starter for this occasion."); }
  $("#lang").onchange = e => { D().lang = e.target.value; changed(); };
  $("#font").onchange = e => { D().font = +e.target.value; changed(); };
  $("#foil").onchange = e => { D().foil = e.target.value; changed(); };
  $("#fx").onchange = e => { D().fx = +e.target.value; save(); push(true); };
  $("#seal").onchange = e => { if (e.target.value === "auto") { D().seal_auto = true; delete D().seal_color; } else { D().seal_auto = false; D().seal = +e.target.value; D().seal_color = LKFX.SEAL[+e.target.value][1]; } save(); push(true); };
  $("#sealStyle").onchange = e => { D().seal_style = +e.target.value; save(); push(true); };
  $("#track").onchange = e => { D().music = { ...(D().music || {}), track: +e.target.value }; changed(); try { LKFX.playMusic(+e.target.value); } catch {} };
  $("#mp3").onchange = e => { D().music = { ...(D().music || {}), url: e.target.value.trim() }; changed(); };
  $("#chapters").onchange = e => { D().chapters = e.target.checked; changed(); };

  /* ---------- sections ---------- */
  function drawBlocks() {
    const groups = D().groups || [];
    $("#blocks").innerHTML = (D().blocks || []).map((b, i) => {
      const def = BLOCKS[b.type]; if (!def) return "";
      return `<details class="blk" data-i="${i}"><summary><label class="sw2" onclick="event.stopPropagation()"><input type="checkbox" data-on ${b.on ? "checked" : ""} aria-label="Show ${esc(def.label)}"><span></span></label><b>${esc(def.label)}</b><button type="button" class="mv" data-mv="-1" aria-label="Move up">↑</button><button type="button" class="mv" data-mv="1" aria-label="Move down">↓</button></summary>
        <div class="body">${def.fields.map(([k, lab, kind]) => `<label>${esc(lab)}${kind === "area" ? `<textarea data-k="${k}" rows="5">${esc(b[k] || "")}</textarea>` : `<input data-k="${k}" value="${esc(b[k] || "")}">`}</label>`).join("")}
        ${groups.length ? `<label>Show to<select data-k="group"><option value="">Everyone</option>${groups.map(g => `<option ${b.group === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>` : ""}</div></details>`;
    }).join("");
  }
  $("#blocks").addEventListener("input", e => { const el = e.target, i = +el.closest(".blk").dataset.i, b = D().blocks[i]; if (el.dataset.on !== undefined) b.on = el.checked; else if (el.dataset.k) b[el.dataset.k] = el.value; changed(); });
  $("#blocks").addEventListener("change", e => { if (e.target.tagName === "SELECT") { const i = +e.target.closest(".blk").dataset.i; D().blocks[i].group = e.target.value; changed(); } });
  $("#blocks").addEventListener("click", e => { const m = e.target.closest("[data-mv]"); if (!m) return; e.preventDefault(); const i = +m.closest(".blk").dataset.i, j = i + +m.dataset.mv, a = D().blocks; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; drawBlocks(); changed(); });

  /* ---------- RSVP + guests ---------- */
  ["r_phone", "r_email", "r_diet", "r_song", "r_note"].forEach(id => $("#" + id).onchange = e => { D().rsvp = { ...D().rsvp, [id.slice(2)]: e.target.checked }; changed(); });
  $("#r_max").oninput = e => { D().rsvp = { ...D().rsvp, max_guests: Math.max(1, Math.min(20, +e.target.value || 1)) }; changed(); };
  $("#r_meals").oninput = e => { D().rsvp = { ...D().rsvp, meals: e.target.value.split("\n").map(s => s.trim()).filter(Boolean).slice(0, 8) }; changed(); };
  $("#r_q").oninput = e => { D().rsvp = { ...D().rsvp, question: e.target.value }; changed(); };
  $("#groups").onchange = e => { D().groups = e.target.value.split(",").map(s => s.trim()).filter(Boolean).slice(0, 8); drawBlocks(); changed(); };
  $("#guestList").oninput = e => { D().guest_text = e.target.value; D().guests = guestsParsed(); drawGuestSelect(); save(); };
  function drawGuestSelect() { const g = guestsParsed(); $("#pvGuest").innerHTML = `<option value="">Everyone (general link)</option>` + g.map((x, i) => `<option value="${i}">${esc(x.name)}${x.group ? " · " + esc(x.group) : ""}</option>`).join(""); }
  $("#pvGuest").onchange = () => push(true);

  /* ---------- publish ---------- */
  const base = () => location.href.replace(/studio\.html.*$/, "");
  const inviteUrl = (slug, extra = "") => `${base()}invite.html?i=${slug}${extra}`;
  const wa = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
  function renderPublish() {
    if (!st.slug) { $("#pubOut").innerHTML = ""; return; }
    const d = D(), msg = (who, url) => `${who ? "Dear " + who + ",\n" : ""}You're invited! ✉️\n${d.names} ${d.title}\nTap to open your invitation and RSVP:\n${url}`;
    const gen = inviteUrl(st.slug), guests = d.guests || [], groups = d.groups || [];
    $("#pubOut").innerHTML = `<h3 style="margin-top:16px">Your links</h3><div class="links">
      <div><span><b>Everyone</b><br><code>${esc(gen)}</code></span><span class="chips"><button class="chip" data-copy="${esc(gen)}">Copy</button><a class="chip" target="_blank" rel="noopener" href="${esc(wa(msg("", gen)))}">WhatsApp</a></span></div>
      ${groups.map(g => { const u = inviteUrl(st.slug, "&grp=" + encodeURIComponent(g)); return `<div><span><b>${esc(g)} group</b><br><code>${esc(u)}</code></span><span class="chips"><button class="chip" data-copy="${esc(u)}">Copy</button><a class="chip" target="_blank" rel="noopener" href="${esc(wa(msg("", u)))}">WhatsApp</a></span></div>`; }).join("")}
      ${guests.map((g, i) => { const u = inviteUrl(st.slug, "&g=" + i); return `<div><span><b>${esc(g.name)}</b>${g.group ? " · " + esc(g.group) : ""}<br><code>${esc(u)}</code></span><span class="chips"><button class="chip" data-copy="${esc(u)}">Copy</button><a class="chip" target="_blank" rel="noopener" href="${esc(wa(msg(g.name, u)))}">WhatsApp</a></span></div>`; }).join("")}
      </div><p class="note">Keep your private host link safe. It lets you see replies and edit: <a href="manage.html#${esc(st.slug)}.${esc(st.token)}">open my host dashboard</a></p>`;
    $$("#pubOut [data-copy]").forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast("Link copied"); } catch { prompt("Copy this link", b.dataset.copy); } });
  }
  $("#save").onclick = async () => {
    const b = $("#save"); b.disabled = true; b.textContent = "Saving…";
    try {
      const d = { ...D(), guests: guestsParsed() };
      const themeUuid = /^[0-9a-f-]{36}$/.test(st.themeId) ? st.themeId : null;
      if (!themeUuid) d.classic_theme = st.themeId;
      if (st.slug && st.token) await api.updateInvite(st.slug, st.token, d, themeUuid);
      else { const r = await api.createInvite(d, themeUuid); st.slug = r.slug; st.token = r.host_token; const mine = store.get("lk_hosted_invites", []); mine.unshift({ slug: r.slug, token: r.host_token, names: d.names, date: d.date }); store.set("lk_hosted_invites", mine.slice(0, 50)); }
      save(); renderPublish(); toast("Invitation saved");
    } catch (e) { toast(e.message); }
    b.disabled = false; b.textContent = "Save invitation";
  };
  $("#newInv").onclick = () => { if (!confirm("Start a new invitation? Your saved one stays in My invitations.")) return; st = { data: starter(D().occasion), themeId: st.themeId, theme: st.theme }; save(); fillForm(); renderPublish(); push(true); };

  /* ---------- edit an existing invitation (from the dashboard) ---------- */
  async function boot() {
    const m = location.hash.match(/^#edit=([a-z0-9]{6,12})\.([0-9a-f]{20,64})$/);
    if (m && LIVE) {
      try { const r = await api.host(m[1], m[2]); st = { data: r.data, slug: r.slug, token: m[2], themeId: r.theme_id || r.data.classic_theme || "classic-royal", theme: r.theme || { id: r.data.classic_theme || "classic-royal" } }; save(); history.replaceState(null, "", location.pathname); toast("Editing your invitation"); }
      catch (e) { toast(e.message); }
    }
    fillForm(); loadThemes(); push(true);
    const painting = store.get("lk_painting", null); if (painting && LIVE) { $("#paint").disabled = true; $("#paint").textContent = "Painting…"; poll(painting); }
  }
  boot();
})();
