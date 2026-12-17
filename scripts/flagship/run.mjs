// LockIn flagship generator. Paints, films and scores the sample invitations with real AI,
// encodes web-ready files, detects the music drop for syncing, and renders a shareable story video.
//
// Env: FAL_KEY (required), SAMPLES=all|slug,slug  SHOTS=all|shot,shot  REDO=shot|slug:shot,...  MAX_USD=70  OUT=review
// Resumable: finished shots are recorded in OUT/<slug>/manifest.json and skipped next time unless listed in REDO.
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { SAMPLES, PRICES, ENDPOINTS } from "./samples.mjs";

const KEY = process.env.FAL_KEY;
const OUT = process.env.OUT || "review";
const MAX = Number(process.env.MAX_USD || 70);
const pickS = (process.env.SAMPLES || "all").split(",").map(s => s.trim()).filter(Boolean);
const pickShots = (process.env.SHOTS || "all").split(",").map(s => s.trim()).filter(Boolean);
const redo = new Set((process.env.REDO || "").split(",").map(s => s.trim()).filter(Boolean));
const DRY = process.env.DRY === "1";
if (!KEY && !DRY) { console.error("FAL_KEY is missing. Add it as a repository secret."); process.exit(1); }

mkdirSync(OUT, { recursive: true });
const ledgerPath = join(OUT, "ledger.json");
const ledger = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, "utf8")) : { spent: 0, entries: [] };
const saveLedger = () => writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
const ff = (...a) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...a], { stdio: ["ignore", "inherit", "inherit"] });
const ffOut = (...a) => execFileSync("ffmpeg", ["-hide_banner", "-nostats", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 }).toString();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function falRun(endpoint, input) {
  const sub = await fetch(`https://queue.fal.run/${endpoint}`, { method: "POST", headers: { Authorization: `Key ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(input) });
  const s = await sub.json().catch(() => ({}));
  if (!sub.ok || !s.status_url) throw new Error(`submit ${endpoint} ${sub.status}: ${JSON.stringify(s).slice(0, 400)}`);
  const t0 = Date.now();
  for (;;) {
    await sleep(5000);
    const st = await fetch(s.status_url, { headers: { Authorization: `Key ${KEY}` } }).then(r => r.json()).catch(() => ({}));
    if (st.status === "COMPLETED") break;
    if (st.status === "FAILED" || st.error) throw new Error(`${endpoint} failed: ${JSON.stringify(st).slice(0, 400)}`);
    if (Date.now() - t0 > 25 * 60e3) throw new Error(`${endpoint} timed out`);
  }
  const r = await fetch(s.response_url, { headers: { Authorization: `Key ${KEY}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`result ${endpoint} ${r.status}: ${JSON.stringify(d).slice(0, 400)}`);
  return { data: d, request_id: s.request_id };
}
const outUrl = d => d?.images?.[0]?.url || d?.image?.url || d?.video?.url || d?.audio?.url;
const dataUri = file => `data:image/jpeg;base64,${readFileSync(file).toString("base64")}`;

// Reference images are sent as compact JPEG data URIs (no temporary hosting needed).
function refJpeg(file) {
  const small = file.replace(/\.(\w+)$/, ".ref.jpg");
  if (!existsSync(small)) ff("-i", file, "-vf", "scale='min(1536,iw)':-2", "-q:v", "3", small);
  return dataUri(small);
}

function inputFor(kind, shot, raw) {
  const ref = name => refJpeg(raw[name]);
  switch (kind) {
    case "image": return { prompt: shot.prompt, aspect_ratio: shot.ar || "9:16", resolution: "2K", output_format: "jpeg", num_images: 1, safety_tolerance: "4" };
    case "edit": return { prompt: shot.prompt, image_urls: shot.refs.map(ref), aspect_ratio: shot.ar || "auto", resolution: "2K", output_format: "jpeg", num_images: 1, safety_tolerance: "4" };
    case "flf": return { prompt: shot.prompt, first_frame_url: ref(shot.first), last_frame_url: ref(shot.last), aspect_ratio: "9:16", duration: shot.dur || "8s", resolution: "1080p", generate_audio: false, negative_prompt: "text, letters, words, subtitles, watermark, hands, people, morphing, warping, flicker, low quality" };
    case "t2v": return { prompt: shot.prompt, aspect_ratio: "9:16", duration: shot.dur || "8s", resolution: "1080p", generate_audio: false, negative_prompt: "background, scenery, table, text, watermark, people, low quality" };
    case "i2v": return { prompt: shot.prompt, start_image_url: ref(shot.first), duration: shot.dur || "5", generate_audio: false, negative_prompt: "blur, distort, low quality, extra limbs, deformed hands, text" };
    case "music": return { prompt: shot.prompt, music_length_ms: shot.ms || 90000, force_instrumental: true, output_format: "mp3_44100_128" };
  }
}

function encode(name, kind, rawFile, webDir) {
  if (kind === "music") {
    const f = join(webDir, "music.mp3");
    ff("-i", rawFile, "-c:a", "libmp3lame", "-b:a", "160k", f);
    return { file: "music.mp3", drop_ms: detectDrop(rawFile) };
  }
  if (["flf", "t2v", "i2v"].includes(kind)) {
    const f = join(webDir, `${name}.mp4`), p = join(webDir, `${name}.jpg`);
    const scale = kind === "i2v" ? "scale=720:-2" : "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280";
    ff("-i", rawFile, "-an", "-vf", `${scale},fps=30,format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", kind === "t2v" ? "24" : "21", "-movflags", "+faststart", f);
    ff("-i", f, "-frames:v", "1", "-q:v", "3", p);
    return { file: `${name}.mp4`, poster: `${name}.jpg`, bytes: statSync(f).size };
  }
  if (name === "corner" || name === "divider") {
    const f = join(webDir, `${name}.png`);
    ff("-i", rawFile, "-vf", "scale='min(1024,iw)':-2,format=rgba,colorkey=0xffffff:0.10:0.25", f);
    return { file: `${name}.png` };
  }
  const f = join(webDir, `${name}.jpg`);
  ff("-i", rawFile, "-vf", "scale='min(1600,iw)':-2", "-q:v", "3", f);
  return { file: `${name}.jpg` };
}

// Finds when the music "drops" (the full arrangement enters) so the names reveal lands on it.
function detectDrop(file) {
  try {
    const tmp = file + ".rms.txt";
    ffOut("-i", file, "-af", `aresample=8000,asetnsamples=n=800,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=${tmp}`, "-f", "null", "-");
    const txt = readFileSync(tmp, "utf8");
    const vals = [...txt.matchAll(/RMS_level=(-?[\d.]+|-inf)/g)].map(m => m[1] === "-inf" ? -90 : Number(m[1]));
    const step = 0.1, smooth = vals.map((_, i) => { const w = vals.slice(Math.max(0, i - 5), i + 5); return w.reduce((a, b) => a + b, 0) / w.length; });
    const base = smooth.slice(20, 80).sort((a, b) => a - b)[30] ?? -30;
    for (let i = 80; i < Math.min(smooth.length, 300); i++) if (smooth[i] > base + 6) return Math.round(i * step * 1000);
  } catch (e) { log("drop detection failed", e.message); }
  return 14000;
}

async function fontFile(family, dir) {
  const f = join(dir, family.replace(/\W+/g, "") + ".ttf");
  if (existsSync(f)) return f;
  try {
    const css = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}`, { headers: { "User-Agent": "curl/8" } }).then(r => r.text());
    const url = css.match(/url\((https:[^)]+\.ttf)\)/)?.[1];
    if (!url) throw new Error("no ttf");
    writeFileSync(f, Buffer.from(await (await fetch(url)).arrayBuffer()));
    return f;
  } catch { return "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"; }
}

// A 9:16 film for Instagram, TikTok and WhatsApp: envelope opens, grand entrance, names reveal over the living background, music.
async function storyVideo(s, webDir, m) {
  const need = ["open", "entrance", "loop", "music"]; if (!need.every(k => m.shots[k])) return null;
  const fonts = join(OUT, "_fonts"); mkdirSync(fonts, { recursive: true });
  const script = await fontFile(s.fonts.script, fonts), serif = await fontFile(s.fonts.serif, fonts);
  const esc = t => String(t).replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\u2019").replace(/%/g, "\\%");
  const inv = s.invite, out = join(webDir, "story.mp4");
  const date = new Date(inv.date + "T00:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  const ink = s.colors.ink.replace("#", "0x"), gold = s.colors.g1.replace("#", "0x");
  const names = inv.names.split("&").map(x => x.trim());
  const nameLines = names.length > 1 ? [names[0], "&", names[1]] : [inv.names];
  const T = 23; // open 6s + entrance 8s + reveal over the living background
  const R = Math.max(13.6, Math.min(16, (m.shots.music.drop_ms || 14000) / 1000 + .4)); // names land on the music drop
  const overlay = m.shots.overlay ? join(webDir, "overlay.mp4") : null;
  const draw = [
    `drawtext=fontfile='${serif}':text='${esc(inv.intro.toUpperCase())}':fontcolor=${ink}:fontsize=26:x=(w-tw)/2:y=h*0.30:alpha='if(lt(t,${R}),0,min(1,(t-${R})/1.2))'`,
    ...nameLines.map((l, i) => `drawtext=fontfile='${script}':text='${esc(l)}':fontcolor=${gold}:fontsize=${l === "&" ? 70 : Math.round(118 * (s.fonts.scale || 1))}:shadowcolor=black@0.35:shadowx=2:shadowy=2:x=(w-tw)/2:y=h*${(0.37 + i * 0.1).toFixed(2)}:alpha='if(lt(t,${(R + .6 + i * .5).toFixed(1)}),0,min(1,(t-${(R + .6 + i * .5).toFixed(1)})/1.4))'`),
    `drawtext=fontfile='${serif}':text='${esc(date.toUpperCase())}':fontcolor=${ink}:fontsize=30:x=(w-tw)/2:y=h*${(0.37 + nameLines.length * 0.1 + 0.03).toFixed(2)}:alpha='if(lt(t,${(R + 3).toFixed(1)}),0,min(1,(t-${(R + 3).toFixed(1)})/1.2))'`
  ].join(",");
  const inputs = ["-i", join(webDir, "open.mp4"), "-i", join(webDir, "entrance.mp4"), "-stream_loop", "2", "-i", join(webDir, "loop.mp4"), "-i", join(webDir, "music.mp3")];
  if (overlay) inputs.push("-stream_loop", "2", "-i", overlay);
  const fc = [
    "[0:v]trim=0:6,setpts=PTS-STARTPTS[a]", "[1:v]trim=0:8,setpts=PTS-STARTPTS[b]", "[2:v]trim=0:11,setpts=PTS-STARTPTS[c]",
    "[a][b]xfade=transition=fade:duration=0.8:offset=5.2[ab]", "[ab][c]xfade=transition=fadewhite:duration=1:offset=12.4[abc]",
    overlay ? "[4:v]trim=0:11,setpts=PTS-STARTPTS,tpad=start_duration=12.4:color=black,format=yuv420p[ov];[abc]format=yuv420p[abc2];[abc2][ov]blend=all_mode=screen:shortest=1[vv]" : "[abc]null[vv]",
    `[vv]${draw},format=yuv420p[v]`,
    `[3:a]atrim=0:${T},afade=t=out:st=${T - 2}:d=2[aud]`
  ].join(";");
  try {
    ff(...inputs, "-filter_complex", fc, "-map", "[v]", "-map", "[aud]", "-t", String(T), "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out);
    return "story.mp4";
  } catch (e) { log("story video failed", e.message); return null; }
}

async function runSample(s) {
  const dir = join(OUT, s.slug), rawDir = join(dir, "raw"), webDir = join(dir, "web");
  [dir, rawDir, webDir].forEach(d => mkdirSync(d, { recursive: true }));
  const mPath = join(dir, "manifest.json");
  const m = existsSync(mPath) ? JSON.parse(readFileSync(mPath, "utf8")) : { slug: s.slug, shots: {} };
  const save = () => writeFileSync(mPath, JSON.stringify(m, null, 2));
  const raw = {}; for (const [k, v] of Object.entries(m.shots)) if (v.raw) raw[k] = join(dir, v.raw);
  const want = Object.keys(s.shots).filter(k => pickShots.includes("all") || pickShots.includes(k));
  for (const k of want) if (redo.has(k) || redo.has(`${s.slug}:${k}`)) { delete m.shots[k]; delete raw[k]; }
  const deps = sh => [...(sh.refs || []), sh.first, sh.last].filter(Boolean);
  const todo = new Set(want.filter(k => !m.shots[k]));
  // pull in missing dependencies
  for (let changed = true; changed;) { changed = false; for (const k of [...todo]) for (const d of deps(s.shots[k])) if (!m.shots[d] && !todo.has(d)) { todo.add(d); changed = true; } }
  const running = new Map();
  const failed = new Set();
  while (todo.size || running.size) {
    for (const k of [...todo]) {
      if (running.size >= 4) break;
      const sh = s.shots[k];
      if (deps(sh).some(d => failed.has(d))) { todo.delete(k); failed.add(k); log(`${s.slug}/${k}: skipped, a dependency failed`); continue; }
      if (!deps(sh).every(d => raw[d])) continue;
      const cost = PRICES[sh.kind](sh);
      if (ledger.spent + cost > MAX) { log(`Budget cap US$${MAX} reached; stopping before ${s.slug}/${k}.`); todo.clear(); break; }
      todo.delete(k);
      ledger.spent = +(ledger.spent + cost).toFixed(3); ledger.entries.push({ at: new Date().toISOString(), sample: s.slug, shot: k, kind: sh.kind, usd: cost }); saveLedger();
      log(`${s.slug}/${k}: ${sh.kind} via ${ENDPOINTS[sh.kind]} (~US$${cost.toFixed(2)})`);
      if (DRY) { raw[k] = "dry"; m.shots[k] = { dry: true }; continue; }
      const job = (async () => {
        const { data, request_id } = await falRun(ENDPOINTS[sh.kind], inputFor(sh.kind, sh, raw));
        const url = outUrl(data); if (!url) throw new Error(`no output: ${JSON.stringify(data).slice(0, 300)}`);
        const ext = sh.kind === "music" ? "mp3" : ["flf", "t2v", "i2v"].includes(sh.kind) ? "mp4" : "jpg";
        const rf = join(rawDir, `${k}.${ext}`);
        writeFileSync(rf, Buffer.from(await (await fetch(url)).arrayBuffer()));
        raw[k] = rf;
        const web = encode(k, sh.kind, rf, webDir);
        m.shots[k] = { kind: sh.kind, endpoint: ENDPOINTS[sh.kind], request_id, raw: `raw/${k}.${ext}`, ...web, usd: cost, at: new Date().toISOString() };
        save(); log(`${s.slug}/${k}: done`);
      })().catch(e => { failed.add(k); log(`${s.slug}/${k}: FAILED ${e.message}`); m.errors = { ...(m.errors || {}), [k]: e.message.slice(0, 500) }; save(); })
        .finally(() => running.delete(k));
      running.set(k, job);
    }
    if (running.size) await Promise.race(running.values()); else if (todo.size) { log(`${s.slug}: waiting on dependencies that cannot run: ${[...todo].join(", ")}`); break; }
  }
  if (!DRY) {
    const story = await storyVideo(s, webDir, m); if (story) m.story = story;
    m.player = {
      name: s.name, tone: s.tone, fonts: s.fonts, colors: s.colors, invite: s.invite,
      assets: Object.fromEntries(Object.entries(m.shots).map(([k, v]) => [k, v.file && `web/${v.file}`]).filter(([, v]) => v)),
      posters: Object.fromEntries(Object.entries(m.shots).filter(([, v]) => v.poster).map(([k, v]) => [k, `web/${v.poster}`])),
      drop_ms: m.shots.music?.drop_ms || 14000, story: m.story ? `web/${m.story}` : null
    };
    save();
  }
}

for (const s of SAMPLES.filter(s => pickS.includes("all") || pickS.includes(s.slug))) await runSample(s);
log(`Total spent so far: US$${ledger.spent.toFixed(2)} of a US$${MAX} cap`);
