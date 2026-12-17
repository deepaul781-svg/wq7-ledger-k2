/* Generative music made on the device with Web Audio (no audio files, nothing streamed). Starts only from a tap,
   stops when the page is hidden, and stops by itself after four minutes so it never runs on unattended. */
window.LuxMusic = (() => {
  let ctx = null, master = null, timer = 0, stopAt = 0, mood = "off", playing = false;
  const MOODS = {
    tanpura: { bpm: 72, root: 50, scale: [0, 2, 4, 7, 9, 12, 14], drone: true, voice: "pluck", drums: null },
    dhol:    { bpm: 96, root: 50, scale: [0, 2, 4, 7, 9, 12], drone: true, voice: "pluck", drums: "dhol" },
    strings: { bpm: 60, root: 53, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], voice: "pad" },
  };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(f, t, dur, type, peak) {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = type === "sawtooth" ? 1400 : 3200;
    o.connect(lp); lp.connect(g); g.connect(master); env(g, t, .01, peak, dur); o.start(t); o.stop(t + dur + .05);
  }
  function drone(t, len, root) {
    for (const [m, p] of [[root - 12, .05], [root - 5, .03], [root, .035]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = hz(m);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700;
      o.connect(lp); lp.connect(g); g.connect(master); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(p, t + 1.2);
      g.gain.setValueAtTime(p, t + len - 1); g.gain.linearRampToValueAtTime(.0001, t + len); o.start(t); o.stop(t + len + .1);
    }
  }
  function drum(t, low) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine";
    o.frequency.setValueAtTime(low ? 110 : 220, t); o.frequency.exponentialRampToValueAtTime(low ? 50 : 140, t + .18);
    o.connect(g); g.connect(master); env(g, t, .005, low ? .35 : .16, low ? .3 : .12); o.start(t); o.stop(t + .4);
  }
  function bar(t) {
    const M = MOODS[mood], beat = 60 / M.bpm, len = beat * 4;
    if (M.drone) drone(t, len + .3, M.root);
    if (M.prog) {
      const ch = M.prog[Math.floor(t / len) % M.prog.length];
      for (const n of ch) tone(hz(M.root + n), t, len * .95, "triangle", .05);
      tone(hz(M.root + 12 + ch[(Math.floor(t) % 3)]), t + beat * 2, beat * 1.6, "sine", .06);
    } else {
      for (let i = 0; i < 4; i++) if (Math.random() < .72) {
        const n = M.scale[Math.floor(Math.random() * M.scale.length)]; tone(hz(M.root + 12 + n), t + i * beat + (Math.random() < .3 ? beat / 2 : 0), beat * 1.4, "triangle", .07);
      }
    }
    if (M.drums === "dhol") for (let i = 0; i < 8; i++) { if ([0, 3, 4, 6].includes(i)) drum(t + i * beat / 2, i % 4 === 0); }
    return len;
  }
  function loop() {
    if (!playing) return;
    if (performance.now() > stopAt) return stop();
    let t = ctx.currentTime + .1; const len = bar(t); timer = setTimeout(loop, len * 1000 - 60);
  }
  function start(m) {
    if (!m || m === "off" || !MOODS[m]) return false;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (!master) { master = ctx.createGain(); master.gain.value = .55; master.connect(ctx.destination); }
      ctx.resume && ctx.resume();
    } catch (e) { return false; }
    stop(); mood = m; playing = true; stopAt = performance.now() + 4 * 60 * 1000; loop(); return true;
  }
  function stop() { playing = false; clearTimeout(timer); }
  /* Film export: schedule the same mood into an OfflineAudioContext from `from` to `to` seconds, fading out at the end.
     Borrows the module's ctx/master for the synchronous scheduling pass and puts the live ones back. */
  function renderInto(oc, dest, m, from, to) {
    if (!m || m === "off" || !MOODS[m]) return false;
    const keep = [ctx, master, mood]; ctx = oc; master = oc.createGain(); master.connect(dest); mood = m;
    master.gain.setValueAtTime(.55, 0); master.gain.setValueAtTime(.55, Math.max(from, to - 1.6)); master.gain.linearRampToValueAtTime(.0001, to);
    try { for (let t = from + .1; t < to; ) t += bar(t); } finally { [ctx, master, mood] = keep; }
    return true;
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  return { start, stop, renderInto, get playing() { return playing; }, get mood() { return mood; } };
})();
