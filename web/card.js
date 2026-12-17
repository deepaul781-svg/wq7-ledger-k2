/* Invitation card image (Instagram Story 9:16 or feed post 4:5) drawn on a canvas. */
(function () {
  const SIZES = { story: [1080, 1920], post: [1080, 1350] };
  const DISPLAY = '"Bricolage Grotesque", "Trebuchet MS", system-ui, sans-serif';
  const BODY = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function wrap(ctx, text, maxW) {
    const words = text.split(/\s+/), lines = [];
    let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  async function draw(e, format = "story") {
    const { THEMES, INK, fmtLong, C } = window.LK;
    const th = THEMES[e.theme] || THEMES.bbq;
    const [W, H] = SIZES[format];
    try { await document.fonts.load(`800 100px ${DISPLAY}`); } catch {}
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");

    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // scattered faded emoji
    ctx.globalAlpha = 0.16; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const spots = [[0.12, 0.08, 150, -15], [0.88, 0.16, 120, 18], [0.1, 0.62, 110, 12], [0.9, 0.78, 170, -12], [0.14, 0.9, 100, 6]];
    for (const [x, y, s, r] of spots) { ctx.save(); ctx.translate(W * x, H * y); ctx.rotate(r * Math.PI / 180); ctx.font = `${s}px serif`; ctx.fillText(th.emoji, 0, 0); ctx.restore(); }
    ctx.globalAlpha = 1;

    // content is laid out first, then the white panel is sized to fit and centred
    const ops = [], cw = W - 260;
    let y = 0;
    const text = (font, str, gap, alpha = 1) => { ctx.font = font; ops.push({ font, str, y: y + gap / 2, alpha }); y += gap; };
    text(`700 34px ${BODY}`, "YOU'RE INVITED", 70);
    text(`150px serif`, th.emoji, 190);
    let size = 110, lines;
    do { ctx.font = `800 ${size}px ${DISPLAY}`; lines = wrap(ctx, e.title, cw); size -= 6; } while ((lines.length > 3 || lines.some(l => ctx.measureText(l).width > cw)) && size > 50);
    for (const l of lines) text(`800 ${size + 6}px ${DISPLAY}`, l, (size + 6) * 1.12);
    y += 24;
    ctx.font = `600 44px ${BODY}`; for (const l of wrap(ctx, "🗓  " + fmtLong(e.starts_at), cw)) text(`600 44px ${BODY}`, l, 62);
    if (e.location) { ctx.font = `500 40px ${BODY}`; for (const l of wrap(ctx, "📍 " + e.location, cw).slice(0, 2)) text(`500 40px ${BODY}`, l, 58); }
    if (e.host_name) text(`500 36px ${BODY}`, `Hosted by ${e.host_name}`, 60, 0.75);
    const going = e.counts?.going || 0, pill = going > 1 ? `🔥 ${going} mates locked in` : null;
    if (pill) { y += 24; ops.push({ pill, y: y + 40 }); y += 80; }

    const pad = 70, innerPad = 80, panelH = y + innerPad * 2;
    const areaTop = format === "story" ? 260 : 60, areaBottom = format === "story" ? H - 300 : H - 150;
    const panelTop = Math.max(areaTop, areaTop + (areaBottom - areaTop - panelH) / 2);
    ctx.shadowColor = "rgba(30,77,63,0.18)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
    ctx.fillStyle = "rgba(255,255,255,0.9)"; roundRect(ctx, pad, panelTop, W - pad * 2, panelH, 56); ctx.fill();
    ctx.shadowColor = "transparent"; ctx.strokeStyle = "#D9DEE3"; ctx.lineWidth = 3; ctx.stroke();
    const oy = panelTop + innerPad;
    for (const o of ops) {
      if (o.pill) {
        ctx.font = `700 40px ${BODY}`; const w = ctx.measureText(o.pill).width + 80;
        ctx.fillStyle = INK; roundRect(ctx, W / 2 - w / 2, oy + o.y - 40, w, 80, 40); ctx.fill();
        ctx.fillStyle = "#FBF8F1"; ctx.fillText(o.pill, W / 2, oy + o.y + 2); continue;
      }
      ctx.font = o.font; ctx.fillStyle = INK; ctx.globalAlpha = o.alpha;
      ctx.letterSpacing = o.str === "YOU'RE INVITED" ? "6px" : "0px";
      ctx.fillText(o.str, W / 2, oy + o.y); ctx.globalAlpha = 1;
    }
    ctx.letterSpacing = "0px";

    // footer
    ctx.fillStyle = INK; ctx.font = `800 54px ${DISPLAY}`;
    const fy = format === "story" ? H - 190 : H - 75;
    ctx.fillText("Tap the link to RSVP", W / 2, fy);
    ctx.font = `600 34px ${BODY}`; ctx.globalAlpha = 0.7;
    if (format === "story") ctx.fillText(`${C.APP_NAME || "LockIn"} · free party invites`, W / 2, fy + 70);
    ctx.globalAlpha = 1;
    if (format === "story") { ctx.font = `800 40px ${DISPLAY}`; ctx.fillText(`🔒 ${C.APP_NAME || "LockIn"}`, W / 2, 170); }
    return cv;
  }

  async function shareCard(e, format) {
    const cv = await draw(e, format);
    const blob = await new Promise(r => cv.toBlob(r, "image/png"));
    const file = new File([blob], `${e.title.replace(/[^\w]+/g, "-").toLowerCase()}-invite.png`, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: e.title }); return; } catch (err) { if (err.name === "AbortError") return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    window.LK.toast("Card saved — drop it in your Story or group chat 📸");
  }

  window.LKCard = { draw, shareCard };
})();
