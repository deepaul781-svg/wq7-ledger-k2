/* LockIn design catalogue engine.
   Every row of window.LUX_CATALOG (built from data/catalog/*.csv) is an original design brief. This file turns each brief into a
   full schema template: a drawn envelope with a wax seal, an entrance with doors or drapes, a hero scene, a venue view and a crest,
   all as SVG drawn from the brief's palette, motif, materials and scene words. Nothing here is copied from any other site.
   Art is generated lazily (on first use) and cached, so a thousand designs cost nothing until one is opened. */
(() => {
  const L = window.LUX, ROWS = window.LUX_CATALOG || [];
  if (!L) return;

  /* ---------- colour ---------- */
  const rgb = h => { if (h.length === 4) h = "#" + [...h.slice(1)].map(c => c + c).join(""); return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const hex = a => "#" + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const hsl = h => { const [r, g, b] = rgb(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(H * 60 + 360) % 360, s, l]; };
  const toward = (c, bg, target, to = "#1b1410") => { let t = 0, o = c; while (contrast(o, bg) < target && t < 1) { t += .06; o = mix(c, to, t); } return o; };

  /* ---------- seeded randomness, so a design always draws the same way ---------- */
  const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const has = (s, re) => re.test(s.toLowerCase());
  const f1 = n => Math.round(n * 10) / 10;

  /* ---------- motif glyphs, drawn in a 100-unit box around 0,0 ---------- */
  const G = {
    flower: (c, k) => [0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-24" rx="15" ry="25" transform="rotate(${a})" fill="${c}"/>`).join("") + `<circle r="10" fill="${k}"/>`,
    lotus: c => [-70, -35, 35, 70, 0].map(a => `<path transform="rotate(${a} 0 30)" d="M0 30C-15 6-12-20 0-40C12-20 15 6 0 30Z" fill="${c}" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/>`).join(""),
    leaf: (c, k) => `<path d="M0-46C27-24 26 22 0 46C-26 22-27-24 0-46Z" fill="${c}"/><path d="M0-40V44" stroke="${k}" stroke-width="2" opacity=".6"/>`,
    fern: c => `<path d="M0 48C2 10 1-20-2-48" stroke="${c}" stroke-width="3" fill="none"/>` + [36, 22, 8, -6, -20, -34].map((y, i) => { const w = 26 - i * 3; return `<path d="M0 ${y}c${w * .5}-6 ${w}-10 ${w}-14c-${w * .4} 0-${w * .8} 6-${w} 14zM0 ${y}c-${w * .5}-6-${w}-10-${w}-14c${w * .4} 0 ${w * .8} 6 ${w} 14z" fill="${c}"/>`; }).join(""),
    star: (c, k) => `<path d="M0-48L11-27 34-34 27-11 48 0 27 11 34 34 11 27 0 48-11 27-34 34-27 11-48 0-27-11-34-34-11-27Z" fill="${c}"/><circle r="15" fill="${k}"/><circle r="7" fill="${c}"/>`,
    pearl: (c, k) => `<circle r="22" fill="${c}"/><circle cx="-7" cy="-8" r="7" fill="#fff" opacity=".55"/>` + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<circle cx="0" cy="-38" r="7" transform="rotate(${a})" fill="${k}"/>`).join(""),
    wave: c => [-22, 0, 22].map(y => `<path d="M-48 ${y}c12-14 24-14 32 0s20 14 32 0 24-14 32 0" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/>`).join(""),
    deco: (c, k) => `<path d="M-48 30A48 48 0 0 1 48 30Z" fill="${c}"/>` + [-60, -40, -20, 0, 20, 40, 60].map(a => `<path d="M0 30L0-14" transform="rotate(${a} 0 30)" stroke="${k}" stroke-width="3"/>`).join("") + `<circle cy="30" r="12" fill="${k}"/>`,
    palm: c => `<path d="M2 48C-2 20 0 0 4-12" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/>` + [-150, -115, -80, -45, -10, 20].map(a => `<path transform="translate(4 -12) rotate(${a})" d="M0 0C14-6 30-4 42 6C28 2 14 4 0 0Z" fill="${c}"/>`).join(""),
    paisley: (c, k) => `<path d="M0 44C-32 44-40 6-22-18C-9-36 20-44 24-22C28-5 6-1 6 12C6 26 20 32 0 44Z" fill="${c}"/><circle cx="-10" cy="10" r="8" fill="${k}"/><circle cx="-10" cy="10" r="3.5" fill="${c}"/>`,
    ring: c => `<circle cx="-13" r="24" fill="none" stroke="${c}" stroke-width="8"/><circle cx="13" r="24" fill="none" stroke="${c}" stroke-width="8"/><path d="M-13-24l-7-10h14z" fill="${c}"/>`,
    diamond: (c, k) => `<path d="M-40-14L-22-36H22L40-14 0 42Z" fill="${c}"/><path d="M-40-14H40M-22-36L-8-14 0 42 8-14 22-36M-8-14L0-36 8-14" stroke="${k}" stroke-width="2" fill="none" opacity=".7"/>`,
    shell: (c, k) => `<path d="M0 40L-44-8C-30-40 30-40 44-8Z" fill="${c}"/>` + [-34, -17, 0, 17, 34].map(x => `<path d="M0 40L${x} -30" stroke="${k}" stroke-width="2.5" opacity=".6"/>`).join(""),
    crescent: (c, k) => `<path d="M10-44A44 44 0 1 0 10 44A34 34 0 1 1 10-44Z" fill="${c}"/><path d="M24-8l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="${k}"/>`,
    feather: (c, k) => `<path d="M-6 48C-10 14 4-26 26-48C32-20 22 18-6 48Z" fill="${c}"/><path d="M-6 48C2 14 12-14 24-44" stroke="${k}" stroke-width="2" fill="none"/><circle cx="16" cy="-24" r="7" fill="${k}" opacity=".8"/>`,
    maple: c => `<path d="M0-46L9-26 24-34 20-12 42-14 30 2 40 12 14 14 18 34 0 22-18 34-14 14-40 12-30 2-42-14-20-12-24-34-9-26Z" fill="${c}"/><path d="M0 22V48" stroke="${c}" stroke-width="4"/>`,
    heart: c => `<path d="M0 40C-44 10-44-30-20-36C-8-39 0-28 0-22C0-28 8-39 20-36C44-30 44 10 0 40Z" fill="${c}"/>`,
    balloon: (c, k) => `<ellipse cx="0" cy="-10" rx="28" ry="34" fill="${c}"/><ellipse cx="-9" cy="-22" rx="7" ry="11" fill="#fff" opacity=".4"/><path d="M-4 24h8l-4 6z" fill="${c}"/><path d="M0 30c-8 8 8 12 0 20" stroke="${k}" stroke-width="2" fill="none"/>`,
    bubbles: (c, k) => [[0, 0, 16], [-22, 20, 9], [20, 24, 11], [-14, -30, 8], [22, -20, 6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="3"/><circle cx="${x - r * .35}" cy="${y - r * .35}" r="${r * .25}" fill="${k}"/>`).join(""),
    record: (c, k) => `<circle r="44" fill="${c}"/><circle r="34" fill="none" stroke="${k}" stroke-opacity=".35" stroke-width="2"/><circle r="24" fill="none" stroke="${k}" stroke-opacity=".3" stroke-width="2"/><circle r="12" fill="${k}"/><circle r="3" fill="${c}"/>`,
    confetti: (c, k) => [[-30, -28, 20], [12, -36, -30], [34, -4, 60], [-8, 6, 10], [-36, 22, -50], [20, 30, 35]].map(([x, y, a], i) => `<rect x="${x}" y="${y}" width="16" height="7" rx="2" transform="rotate(${a} ${x} ${y})" fill="${i % 2 ? c : k}"/>`).join("") + `<circle cx="2" cy="-12" r="5" fill="${c}"/><circle cx="-18" cy="38" r="4" fill="${k}"/>`,
    key: (c, k) => `<circle cx="-22" cy="-22" r="22" fill="none" stroke="${c}" stroke-width="9"/><path d="M-6-6L40 40M26 26l-9 9M36 36l-9 9" stroke="${c}" stroke-width="9" stroke-linecap="round"/><circle cx="-22" cy="-22" r="6" fill="${k}"/>`,
    crown: (c, k) => `<path d="M-42 30L-46-18-22 6 0-34 22 6 46-18 42 30Z" fill="${c}"/><rect x="-42" y="30" width="84" height="12" rx="3" fill="${c}"/>${[-46, 0, 46].map(x => `<circle cx="${x}" cy="${x ? -18 : -34}" r="6" fill="${k}"/>`).join("")}`,
    rocket: (c, k) => `<path d="M0-48C20-30 22 4 14 26H-14C-22 4-20-30 0-48Z" fill="${c}"/><circle cy="-12" r="9" fill="${k}"/><path d="M-14 6L-30 32-12 26ZM14 6L30 32 12 26Z" fill="${c}"/><path d="M-8 28L0 48 8 28Z" fill="#f6a23a"/>`,
    dino: (c, k) => `<path d="M-46 30C-40 0-20-6 0-4C10-30 26-40 40-34C46-30 44-22 36-22C28-22 26-14 26 0C30 14 24 30 14 30V40H4V30H-18V40H-28V30Z" fill="${c}"/>${[-30, -16, -2].map(x => `<path d="M${x}-6l7-12 7 12z" fill="${k}"/>`).join("")}<circle cx="34" cy="-28" r="3" fill="${k}"/>`,
    bear: (c, k) => `<circle cx="-24" cy="-30" r="13" fill="${c}"/><circle cx="24" cy="-30" r="13" fill="${c}"/><circle r="36" fill="${c}"/><ellipse cy="12" rx="15" ry="11" fill="${k}"/><circle cx="-12" cy="-6" r="4" fill="#3a2a20"/><circle cx="12" cy="-6" r="4" fill="#3a2a20"/><circle cy="6" r="5" fill="#3a2a20"/>`,
    fish: (c, k) => `<path d="M-40 0C-20-30 20-30 30 0C20 30-20 30-40 0Z" fill="${c}"/><path d="M28 0L48-20V20Z" fill="${c}"/><circle cx="-22" cy="-4" r="5" fill="${k}"/><path d="M-4-18C4-6 4 6-4 18" stroke="${k}" stroke-width="3" fill="none"/>`,
    car: (c, k) => `<path d="M-46 14V-2C-46-8-40-10-34-10L-20-28H18L34-10C42-10 46-6 46 2V14Z" fill="${c}"/><path d="M-16-22H-2V-10H-28ZM4-22H16L28-10H4Z" fill="${k}" opacity=".8"/><circle cx="-26" cy="16" r="11" fill="#3a3a3a"/><circle cx="26" cy="16" r="11" fill="#3a3a3a"/><circle cx="-26" cy="16" r="4" fill="${k}"/><circle cx="26" cy="16" r="4" fill="${k}"/>`,
    tent: (c, k) => `<path d="M0-48L44 30H-44Z" fill="${c}"/><path d="M0-48L-14 30H14Z" fill="${k}"/><path d="M0-48V-60" stroke="${c}" stroke-width="3"/><path d="M0-60l14 5-14 5z" fill="${k}"/>`,
    cloud: (c, k) => `<path d="M-40 22C-56 22-56-4-38-6C-38-28-10-34 0-18C10-40 44-30 38-6C56-4 54 22 38 22Z" fill="${c}"/><circle cx="-10" cy="4" r="3" fill="${k}"/><circle cx="12" cy="4" r="3" fill="${k}"/>`,
    note: (c, k) => `<path d="M-12 30V-34L32-44V20" stroke="${c}" stroke-width="7" fill="none"/><ellipse cx="-22" cy="30" rx="14" ry="10" fill="${c}"/><ellipse cx="22" cy="20" rx="14" ry="10" fill="${c}"/><path d="M-12-20L32-30" stroke="${k}" stroke-width="5"/>`,
    paw: c => `<ellipse cy="14" rx="22" ry="19" fill="${c}"/>${[[-26, -12], [-10, -30], [10, -30], [26, -12]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="11" fill="${c}"/>`).join("")}`,
    butterfly: (c, k) => `<path d="M0 0C-10-30-46-40-44-10C-42 6-18 6 0 0ZM0 0C10-30 46-40 44-10C42 6 18 6 0 0ZM0 2C-8 22-34 34-34 16C-34 6-14 4 0 2ZM0 2C8 22 34 34 34 16C34 6 14 4 0 2Z" fill="${c}"/><rect x="-3" y="-18" width="6" height="40" rx="3" fill="${k}"/>`,
    rainbow: c => ["#e9a0a8", "#f1c27d", "#a9cfa2", "#9ec3e0"].map((col, i) => `<path d="M${-44 + i * 9} 24A${44 - i * 9} ${44 - i * 9} 0 0 1 ${44 - i * 9} 24" stroke="${col}" stroke-width="9" fill="none"/>`).join("") + `<circle cx="-40" cy="26" r="11" fill="#fff"/><circle cx="40" cy="26" r="11" fill="#fff"/>`,
    snowflake: c => [0, 60, 120].map(a => `<g transform="rotate(${a})"><path d="M0-46V46M0-30l-10-10M0-30l10-10M0 30l-10 10M0 30l10 10" stroke="${c}" stroke-width="5" stroke-linecap="round"/></g>`).join(""),
    boat: (c, k) => `<path d="M-44 18H44L30 38H-30Z" fill="${c}"/><path d="M2 14V-46L36 10Z" fill="${k}"/><path d="M-4 14V-34L-34 10Z" fill="${c}" opacity=".7"/>`,
    drum: (c, k) => `<ellipse cy="-22" rx="40" ry="12" fill="${k}"/><path d="M-40-22V24C-40 34 40 34 40 24V-22C40-12-40-12-40-22Z" fill="${c}"/>${[-30, -10, 10, 30].map(x => `<path d="M${x}-14L${x + 10} 26" stroke="${k}" stroke-width="2.5"/>`).join("")}`,
    feet: c => [[-16, 1], [16, -1]].map(([x, f]) => `<g transform="translate(${x} ${f * 8})"><ellipse cy="10" rx="11" ry="18" fill="${c}"/>${[-8, -3, 2, 7].map((dx, i) => `<circle cx="${dx}" cy="${-14 + Math.abs(i - 1.5) * 2}" r="${3.6 - i * .4}" fill="${c}"/>`).join("")}</g>`).join(""),
    bunny: (c, k) => `<ellipse cx="-12" cy="-28" rx="8" ry="22" fill="${c}"/><ellipse cx="12" cy="-28" rx="8" ry="22" fill="${c}"/><ellipse cx="-12" cy="-26" rx="3.5" ry="14" fill="${k}"/><ellipse cx="12" cy="-26" rx="3.5" ry="14" fill="${k}"/><circle cy="10" r="28" fill="${c}"/><circle cx="-9" cy="6" r="3" fill="#3a2a20"/><circle cx="9" cy="6" r="3" fill="#3a2a20"/>`,
    dove: (c, k) => `<path d="M-46 4C-30-6-14-4 0 2C6-14 20-34 40-40C34-22 30-6 20 6C32 6 42 10 48 16C30 20 10 20-6 16C-20 22-34 18-46 4Z" fill="${c}"/><circle cx="-34" cy="2" r="2.6" fill="${k}"/><path d="M-46 4l-8 3 8 2z" fill="${k}"/>`,
    cross: (c, k) => `<path d="M-7-46H7V-18H30V-4H7V46H-7V-4H-30V-18H-7Z" fill="${c}"/><circle cy="-11" r="5" fill="${k}"/>`,
    house: (c, k) => `<path d="M-40 0L0-40 40 0V42H-40Z" fill="${c}"/><path d="M-12 42V12H12V42Z" fill="${k}"/><rect x="18" y="4" width="12" height="12" fill="${k}"/><path d="M-48 4L0-48 48 4" stroke="${c}" stroke-width="6" fill="none"/>`,
    diya: (c, k) => `<path d="M-40 6C-30 30 30 30 40 6Z" fill="${c}"/><path d="M0 2C-10-14-2-34 0-46C2-34 10-14 0 2Z" fill="#f6b23a"/><path d="M0-4C-5-12-1-24 0-30C1-24 5-12 0-4Z" fill="#fff3c4"/><path d="M-40 6H40" stroke="${k}" stroke-width="3"/>`,
    lantern: (c, k) => `<path d="M0-48V-36" stroke="${c}" stroke-width="3"/><rect x="-16" y="-36" width="32" height="8" rx="2" fill="${c}"/><path d="M-22-28H22L18 30H-18Z" fill="${c}" opacity=".9"/><path d="M-12-20H12L10 22H-10Z" fill="#ffe2a0"/><rect x="-16" y="30" width="32" height="8" rx="2" fill="${c}"/><path d="M0 38V48" stroke="${k}" stroke-width="3"/>`,
    cap: (c, k) => `<path d="M0-30L48-12 0 6-48-12Z" fill="${c}"/><path d="M-26-2V18C-26 30 26 30 26 18V-2L0 8Z" fill="${c}"/><path d="M40-10V20" stroke="${k}" stroke-width="3"/><circle cx="40" cy="22" r="5" fill="${k}"/>`,
    tree: (c, k) => `<path d="M0-48L22-14H10L30 14H14L36 40H-36L-14 14H-30L-10-14H-22Z" fill="${c}"/><rect x="-6" y="40" width="12" height="8" fill="${k}"/><path d="M0-56l4 8h-8z" fill="${k}"/>`,
    ball: (c, k) => `<circle r="40" fill="${c}"/><path d="M-40 0H40M0-40C-18-20-18 20 0 40M0-40C18-20 18 20 0 40" stroke="${k}" stroke-width="3" fill="none"/>`,
    oval: (c, k) => `<ellipse rx="44" ry="28" fill="${c}"/><path d="M-20 0H20M-12-6V6M-4-6V6M4-6V6M12-6V6" stroke="${k}" stroke-width="3"/>`,
    question: (c, k) => `<path d="M-20-20C-20-46 22-48 24-24C26-6 4-4 4 14" stroke="${c}" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="4" cy="36" r="8" fill="${c}"/><circle cx="-20" cy="-20" r="3" fill="${k}"/>`,
    grill: (c, k) => `<path d="M-40-6H40C40 22 22 34 0 34S-40 22-40-6Z" fill="${c}"/><path d="M-30 30L-38 48M30 30L38 48M-40-6H40" stroke="${c}" stroke-width="5"/>${[-24, -8, 8, 24].map(x => `<path d="M${x}-14C${x - 6}-24 ${x + 6}-30 ${x}-42" stroke="${k}" stroke-width="3" fill="none" opacity=".7"/>`).join("")}`,
  };
  const PICK = [[/rugby|oval football|footy/, "oval"], [/cricket|football|soccer|basketball|\bball/, "ball"], [/question|quiz|trivia/, "question"], [/grill|barbecue|bbq|cookout/, "grill"], [/horseshoe|fascinator/, "feather"], [/bonfire|flame|ember|fireworks?/, "deco"], [/\bhouse|home|threshold|door knocker|toran/, "house"], [/diya|deepavali|diwali|candle/, "diya"], [/lantern|fanoos|ketupat/, "lantern"], [/graduat|mortarboard|\bcap\b|diploma|scroll/, "cap"], [/christmas|fir|pine tree|bauble/, "tree"], [/dove|angel|wings/, "dove"], [/\bcross\b|rosary/, "cross"], [/lamb/, "cloud"], [/drum|dhol/, "drum"], [/footprint|feet/, "feet"], [/bunny|bunnies|rabbit/, "bunny"], [/mirror/, "star"], [/paw|safari|\bcubs?\b|\blion|panda|koala|joey|kangaroo|llama|monkey|jungle animal|forest animal|polar/, "paw"], [/butterfl|fair(y|ies)/, "butterfly"], [/rainbow|unicorn/, "rainbow"],
    [/snowflake|arctic|frost/, "snowflake"], [/sail|boat|canoe|nautical/, "boat"], [/wheel/, "car"], [/egg|fossil/, "dino"], [/\bkey|keys\b|21st|eighteen/, "key"], [/vinyl|record\b|records/, "record"], [/confetti|party popper/, "confetti"], [/crown|tiara|queen|king|prince/, "crown"],
    [/rocket|space|astronaut|planet|galaxy/, "rocket"], [/dino|dinosaur|jurassic/, "dino"], [/teddy|bear/, "bear"], [/fish|under the sea|mermaid|ocean friends|whale/, "fish"],
    [/\bcar\b|cars|racing|truck|train/, "car"], [/circus|carnival|big top/, "tent"], [/cloud/, "cloud"], [/music|dj|disco ball|karaoke|note/, "note"], [/disco|sphere/, "star"], [/martini|cocktail|fizz/, "bubbles"], [/peacock|feather|fascinator/, "feather"], [/lotus/, "lotus"], [/paisley|henna|mehndi/, "paisley"], [/\bring|rings\b/, "ring"],
    [/diamond|crystal|gem|sapphire|emerald|ruby|garnet|amethyst|quartz/, "diamond"], [/pearl|bead|moonstone|opal|capiz/, "pearl"],
    [/shell|coral|seashell/, "shell"], [/wave|ripple|water|ocean|harbour/, "wave"], [/deco|sunburst|\bsun\b/, "deco"], [/palm|coconut|agave/, "palm"],
    [/maple/, "maple"], [/fern|pine/, "fern"], [/eucalypt|gum|ivy|vine|leaf|leaves|olive|grass|foliage|botanical/, "leaf"], [/crescent|moon/, "crescent"],
    [/star|geometr|lattice|mosaic|tile|adire|ajrak|woven|songket|porcelain|ceramic/, "star"], [/balloon/, "balloon"], [/champagne|bubble|sparkl/, "bubbles"],
    [/heart/, "heart"]];
  const glyphOf = s => (PICK.find(([re]) => has(s, re)) || [0, "flower"])[1];
  const use = (g, x, y, s, c, k, rot = 0, op = 1) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${s})" opacity="${op}">${G[g](c, k)}</g>`;

  /* ---------- the brief, read into roles ---------- */
  const COUNTRY = {
    "India": { tz: "Asia/Kolkata", city: "Jaipur, India", names: [["Aanya", "Kabir"], ["Meera", "Arjun"], ["Isha", "Rohan"]], hon: "Riya", music: "tanpura" },
    "Pakistan": { tz: "Asia/Karachi", city: "Lahore, Pakistan", names: [["Ayesha", "Hamza"], ["Zara", "Ali"], ["Mahnoor", "Bilal"]], hon: "Hira", music: "tanpura" },
    "UAE/Gulf": { tz: "Asia/Dubai", city: "Dubai, UAE", names: [["Layla", "Omar"], ["Noor", "Yousef"], ["Mariam", "Khalid"]], hon: "Sara" },
    "UK": { tz: "Europe/London", city: "Cotswolds, England", names: [["Eleanor", "James"], ["Amelia", "Harry"], ["Grace", "Oliver"]], hon: "Lily" },
    "USA": { tz: "America/New_York", city: "Napa, California", names: [["Madison", "Ethan"], ["Harper", "Logan"], ["Ava", "Mason"]], hon: "Chloe" },
    "Canada": { tz: "America/Toronto", city: "Banff, Alberta", names: [["Claire", "Liam"], ["Maya", "Noah"], ["Sophie", "Lucas"]], hon: "Emma" },
    "Australia": { tz: "Australia/Adelaide", city: "Barossa Valley, SA", names: [["Ruby", "Jack"], ["Matilda", "Lachlan"], ["Isla", "Cooper"]], hon: "Charlotte" },
    "NZ": { tz: "Pacific/Auckland", city: "Queenstown, New Zealand", names: [["Aroha", "Tama"], ["Ella", "Finn"], ["Mia", "Nikau"]], hon: "Ava" },
    "Nigeria": { tz: "Africa/Lagos", city: "Lagos, Nigeria", names: [["Adaeze", "Tobi"], ["Funmi", "Chidi"], ["Amara", "Seun"]], hon: "Ifeoma" },
    "Malaysia/Singapore": { tz: "Asia/Singapore", city: "Singapore", names: [["Mei", "Darren"], ["Aisyah", "Haziq"], ["Priya", "Ravi"]], hon: "Nadia" },
    "Philippines": { tz: "Asia/Manila", city: "Tagaytay, Philippines", names: [["Bea", "Paolo"], ["Andrea", "Miguel"], ["Nica", "Rafael"]], hon: "Sofia" },
    "France": { tz: "Europe/Paris", city: "Provence, France", names: [["Camille", "Louis"], ["Chloé", "Hugo"], ["Léa", "Gabriel"]], hon: "Inès", music: "strings" },
    "Italy": { tz: "Europe/Rome", city: "Amalfi Coast, Italy", names: [["Giulia", "Marco"], ["Sofia", "Luca"], ["Chiara", "Matteo"]], hon: "Aurora" },
    "Greece": { tz: "Europe/Athens", city: "Santorini, Greece", names: [["Eleni", "Nikos"], ["Maria", "Yannis"], ["Sofia", "Dimitris"]], hon: "Katerina" },
    "Spain": { tz: "Europe/Madrid", city: "Seville, Spain", names: [["Lucía", "Javier"], ["Carmen", "Pablo"], ["Elena", "Diego"]], hon: "Martina" },
    "Portugal": { tz: "Europe/Lisbon", city: "Sintra, Portugal", names: [["Beatriz", "Tiago"], ["Inês", "João"], ["Mariana", "Rui"]], hon: "Leonor" },
    "Ireland": { tz: "Europe/Dublin", city: "County Kerry, Ireland", names: [["Aoife", "Cian"], ["Saoirse", "Oisín"], ["Niamh", "Conor"]], hon: "Ciara" },
    "Germany/Austria": { tz: "Europe/Vienna", city: "Salzburg, Austria", names: [["Lena", "Felix"], ["Anna", "Maximilian"], ["Sophie", "Jonas"]], hon: "Mia" },
    "Netherlands": { tz: "Europe/Amsterdam", city: "Amsterdam, Netherlands", names: [["Sanne", "Daan"], ["Fleur", "Bram"], ["Julia", "Sem"]], hon: "Tess" },
    "Scandinavia": { tz: "Europe/Stockholm", city: "Lake Siljan, Sweden", names: [["Astrid", "Erik"], ["Freja", "Lars"], ["Ingrid", "Nils"]], hon: "Elsa" },
    "Mexico/LatAm": { tz: "America/Mexico_City", city: "San Miguel de Allende, Mexico", names: [["Valentina", "Mateo"], ["Camila", "Diego"], ["Lucía", "Santiago"]], hon: "Ximena" },
  };
  const OCC = {
    party: { re: /harvest party|summer party|hockey|brunch|bbq|footy|melbourne cup|picnic|pool|trivia|rugby|cricket|australia day|game day|christmas in july|backyard/, pair: false, intro: "Grab your mates", title: "is throwing a party", closing: "BYO good vibes",
      ev: [["arrival", "Kick-off", 0, "13:00"], ["food", "Food & drinks", 0, "14:00"]], story: "Good food, good company and a few friendly arguments. Come along." },
    grad: { re: /graduat|farewell|convocation/, pair: false, intro: "Caps off to", title: "is graduating", closing: "Come and celebrate this milestone with us",
      ev: [["ceremony", "Graduation ceremony", 0, "10:00"], ["party", "Celebration party", 0, "18:00"]], story: "Years of late nights, deadlines and coffee, all leading to this. Come and celebrate with us." },
    fest: { re: /diwali|eid|iftar|christmas|lunar|lohri|vaisakhi|holi|hari raya|new year|thanksgiving|festival|deepavali|ramadan|easter|oktoberfest|midsummer|st patrick|king's day|halloween|july 4|independence day|canada day|hanukkah/, pair: true, intro: "Season's warmest wishes", title: "invite you to a festive celebration", closing: "From our home to yours",
      ev: [["gathering", "Festive gathering", 0, "18:00"], ["dinner", "Dinner", 0, "19:30"]], story: "The best part of every festival is the people. Come and share food, lights and laughter with us." },
    corp: { re: /corporate|gala|launch|conference|awards|business|networking/, pair: false, intro: "You are cordially invited", title: "invites you to an evening of celebration", closing: "We look forward to welcoming you",
      ev: [["arrival", "Arrival & drinks", 0, "18:00"], ["program", "Programme", 0, "19:00"], ["dinner", "Dinner", 0, "20:00"]], story: "An evening to celebrate the people and partners who made this year possible." },
    bridal: { re: /bridal|hens|bachelorette/, pair: false, intro: "Calling all her favourite people", title: "is getting married, so let's celebrate the bride-to-be", closing: "Bring your best stories and your dancing shoes",
      ev: [["arrival", "Arrival & bubbles", 0, "13:00"], ["brunch", "Brunch & games", 0, "14:00"]], story: "Before she says yes at the altar, we are stealing her away for one last celebration with the girls." },
    home: { re: /housewarm|griha|new home|home blessing/, pair: true, intro: "We found our place", title: "invite you to our housewarming", closing: "Come and see where the next chapter happens",
      ev: [["blessing", "Home blessing", 0, "11:00"], ["lunch", "Lunch & tour", 0, "12:30"]], story: "New keys, new walls, the same people we love. Come and help us make this house a home." },
    anniversary: { re: /anniversar|jubilee/, pair: true, intro: "Love, then and now", title: "are celebrating their anniversary", closing: "Here's to many more years together",
      ev: [["dinner", "Anniversary dinner", 0, "19:00"], ["toasts", "Toasts & dancing", 0, "21:00"]], story: "Years of laughter, adventures and love. We would be so happy to celebrate them with you." },
    mehndi: { re: /mehndi|haldi|sangeet|mayun|dholki|henna/, pair: true, intro: "Music, colour and henna", title: "invite you to the pre-wedding celebrations", closing: "Come ready to dance",
      ev: [["mehndi", "Mehndi", 0, "17:00"], ["music", "Music & dancing", 0, "19:30"]], story: "Before the big day, the songs, the henna and the dancing. Come and celebrate with our families." },
    wedding: { re: /wedding|nikah|walima|anand|vivah/, pair: true, intro: "Together with their families", title: "invite you to celebrate their marriage", closing: "We can't wait to celebrate with you",
      ev: [["welcome", "Welcome evening", -1, "19:00"], ["ceremony", "Ceremony", 0, "16:00"], ["reception", "Reception", 0, "19:00"]], story: "Two families, one celebration. We would love you there as we begin our next chapter together." },
    engagement: { re: /engage|ring|roka|sagan|mangni|promise/, pair: true, intro: "With joy in our hearts", title: "are getting engaged", closing: "Come and celebrate the start of forever",
      ev: [["ceremony", "Ring ceremony", 0, "17:00"], ["dinner", "Dinner & dancing", 0, "19:30"]], story: "The question was asked, the answer was yes, and now we want to celebrate with the people we love most." },
    birthday: { re: /birthday|bday|sweet 16|\d+(st|nd|rd|th)/, pair: false, intro: "You're invited", title: "is celebrating a birthday", closing: "Bring your dancing shoes",
      ev: [["arrival", "Arrival drinks", 0, "19:00"], ["dinner", "Dinner", 0, "20:00"], ["cake", "Cake & toasts", 0, "21:30"]], story: "Another year, another reason to gather everyone we love. Come and help us celebrate." },
    naming: { re: /naming|christen|baptism|aqiqah/, pair: true, intro: "With grateful hearts", title: "invite you to celebrate our little one", closing: "With love from our family",
      ev: [["ceremony", "Ceremony", 0, "11:00"], ["lunch", "Family lunch", 0, "12:30"]], story: "Our little one has a name, and we would love you there as we celebrate it together." },
    baby: { re: /baby|shower|gender|sip/, pair: true, intro: "A little one is on the way", title: "invite you to celebrate", closing: "With love from our growing family",
      ev: [["tea", "Afternoon tea", 0, "14:00"], ["games", "Games & wishes", 0, "15:00"]], story: "We are counting the weeks and folding tiny clothes, and we would love to celebrate with you." },
    other: { re: /./, pair: true, intro: "Please join us", title: "invite you to celebrate", closing: "We hope to see you there",
      ev: [["arrival", "Arrival", 0, "18:00"], ["celebration", "Celebration", 0, "19:00"]], story: "A gathering of the people we love most. We would be so glad to see you there." },
  };
  const occOf = o => Object.values(OCC).find(x => x.re.test(o.toLowerCase()));
  const metalOf = (seal, pal) => {
    if (has(seal, /silver|platinum|pewter/)) return "#c3c8cf";
    if (has(seal, /pearl|ivory|white|opal|moonstone/)) return "#e9e2d2";
    if (has(seal, /copper|bronze|rose-gold|rose gold/)) return "#b87a4b";
    const g = pal.map(c => [c, hsl(c)]).filter(([, [h, s, l]]) => h >= 28 && h <= 56 && s > .25 && l > .38 && l < .78).sort((a, b) => b[1][1] - a[1][1])[0];
    return g ? g[0] : "#c6a25a";
  };

  function read(r) {
    const [id, name, occasion, country, palette, motif, envelope, seal, gate, scene, font, opening, fx = "", prio = ""] = r;
    const pal = palette.split(/\s+/), byL = [...pal].sort((a, b) => lum(b) - lum(a)), light = byL[0], dark = byL[3];
    const metal = metalOf(seal, pal), env = pal[0];
    const bg = mix(light, "#ffffff", lum(light) > .75 ? .35 : .7), ink = toward(dark, bg, 9);
    const accent = toward([...pal].sort((a, b) => hsl(b)[1] - hsl(a)[1]).find(c => c !== light) || dark, bg, 4.6);
    const sealC = has(seal, /silver|platinum|pearl|ivory|white|opal|moonstone|shell/) ? metal : has(seal, /gold|brass|bronze|copper|amber|champagne/) ? metal : toward(pal[0], "#ffffff", 2.2);
    const w = (scene + " " + gate).toLowerCase();
    const night = /night|moon|twilight|evening|candle|blue-hour|blue hour|northern lights|aurora|midnight|after ?glow|lantern-lit|glittering|luminous rooftop/.test(w);
    const warm = /sunset|golden|dusk|amber|ember|copper|sunlit|sun\b|warm/.test(w);
    const soft = /sunrise|dawn|mist|cloud|spring|pastel|meadow|morning/.test(w);
    return { id, name, occasion, country, pal, motif, envelope, seal, gate, scene, font, opening, fx: fx ? fx.split(" ") : null, prio, light, dark, metal, env, bg, ink, accent, sealC, night, warm, soft,
      g1: glyphOf(motif), g2: glyphOf(seal + " " + motif), C: COUNTRY[country] || COUNTRY.Australia, O: occOf(occasion), seed: hash(id) };
  }

  /* ---------- the envelope: linen surface, folded envelope, wax seal at 50% / 50% ---------- */
  function envelopeSvg(d) {
    const R = rng(d.seed), W = 1024, H = 1536, surf = mix(d.pal[3], d.light, .35), body = d.env, k = mix(d.metal, "#fff", .25);
    const props = Array.from({ length: 9 }, (_, i) => { const top = i % 2, x = 80 + R() * 864, y = top ? 120 + R() * 220 : 1190 + R() * 260;
      return use(i % 3 ? d.g1 : d.g2, x, y, .5 + R() * .6, i % 2 ? d.pal[(i % 3) + 1] : mix(d.metal, d.light, .2), mix(d.light, "#fff", .5), R() * 360, .9); }).join("");
    const bumps = Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2, r = 104 * (1 + (R() - .5) * .07); return `${f1(512 + Math.cos(a) * r)},${f1(768 + Math.sin(a) * r)}`; }).join(" ");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(surf, "#fff", .18)}"/><stop offset="1" stop-color="${mix(surf, "#000", .14)}"/></linearGradient>
<pattern id="l" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 .5H6M0 3.5H6" stroke="#000" stroke-opacity=".05"/><path d="M.5 0V6M3.5 0V6" stroke="#fff" stroke-opacity=".07"/></pattern>
<linearGradient id="e" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(body, "#fff", .16)}"/><stop offset="1" stop-color="${mix(body, "#000", .12)}"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(body, "#fff", .1)}"/><stop offset="1" stop-color="${mix(body, "#000", .06)}"/></linearGradient>
<radialGradient id="w" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${mix(d.sealC, "#fff", .45)}"/><stop offset=".55" stop-color="${d.sealC}"/><stop offset="1" stop-color="${mix(d.sealC, "#000", .35)}"/></radialGradient>
<radialGradient id="v" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>
<filter id="d" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="16" stdDeviation="20" flood-color="#2a1a10" flood-opacity=".3"/></filter>
<pattern id="m" width="120" height="120" patternUnits="userSpaceOnUse">${use(d.g1, 30, 30, .28, d.metal, body, 0, .3)}${use(d.g1, 90, 90, .28, d.metal, body, 45, .3)}</pattern></defs>
<rect width="${W}" height="${H}" fill="url(#s)"/><rect width="${W}" height="${H}" fill="url(#l)"/>${props}
<path d="M-40 ${1180 + R() * 60}C300 ${1060 + R() * 80} 700 ${1240 + R() * 60} 1064 ${1120 + R() * 60}" stroke="${d.accent}" stroke-opacity=".75" stroke-width="22" fill="none" filter="url(#d)"/>
<g filter="url(#d)"><rect x="112" y="448" width="800" height="640" rx="10" fill="url(#e)"/><rect x="112" y="448" width="800" height="640" rx="10" fill="url(#m)"/><rect x="112" y="448" width="800" height="640" rx="10" fill="url(#l)"/>
<path d="M112 1088L512 800 912 1088" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="3"/><path d="M112 448L470 800M912 448L554 800" stroke="#fff" stroke-opacity=".18" stroke-width="2"/>
<rect x="140" y="476" width="744" height="584" rx="4" fill="none" stroke="${d.metal}" stroke-opacity=".75" stroke-width="2.5"/>
<path d="M112 448L512 768 912 448Z" fill="url(#f)" stroke="${d.metal}" stroke-width="3" stroke-opacity=".8"/><path d="M150 460L512 750 874 460" fill="none" stroke="${k}" stroke-opacity=".55" stroke-width="1.5"/></g>
<g filter="url(#d)"><polygon points="${bumps}" fill="url(#w)"/><circle cx="512" cy="768" r="76" fill="none" stroke="${mix(d.sealC, "#000", .3)}" stroke-width="3" opacity=".55"/>
<circle cx="512" cy="768" r="70" fill="none" stroke="#fff" stroke-width="1.5" opacity=".35"/>${use(d.g2, 512, 768, 1.05, mix(d.sealC, "#000", .28), mix(d.sealC, "#fff", .35), 0, .9)}</g>
<rect width="${W}" height="${H}" fill="url(#v)"/></svg>`;
  }

  /* ---------- the same envelope split into 3D parts: base (surface + back + lining), front pocket, flap faces, seal halves ---------- */
  function envParts(d) {
    const R = rng(d.seed), W = 1024, H = 1536, surf = mix(d.pal[3], d.light, .35), body = d.env, k = mix(d.metal, "#fff", .25), lining = mix(d.light, d.pal[1], .3);
    const props = Array.from({ length: 9 }, (_, i) => { const top = i % 2, x = 80 + R() * 864, y = top ? 120 + R() * 220 : 1190 + R() * 260;
      return use(i % 3 ? d.g1 : d.g2, x, y, .5 + R() * .6, i % 2 ? d.pal[(i % 3) + 1] : mix(d.metal, d.light, .2), mix(d.light, "#fff", .5), R() * 360, .9); }).join("");
    const bumps = Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2, r = 104 * (1 + (R() - .5) * .07); return `${f1(512 + Math.cos(a) * r)},${f1(768 + Math.sin(a) * r)}`; }).join(" ");
    const ribbon = `<path d="M-40 ${1180 + R() * 60}C300 ${1060 + R() * 80} 700 ${1240 + R() * 60} 1064 ${1120 + R() * 60}" stroke="${d.accent}" stroke-opacity=".75" stroke-width="22" fill="none" filter="url(#d)"/>`;
    const defs = `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(surf, "#fff", .18)}"/><stop offset="1" stop-color="${mix(surf, "#000", .14)}"/></linearGradient>
<pattern id="l" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 .5H6M0 3.5H6" stroke="#000" stroke-opacity=".05"/><path d="M.5 0V6M3.5 0V6" stroke="#fff" stroke-opacity=".07"/></pattern>
<linearGradient id="e" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(body, "#fff", .16)}"/><stop offset="1" stop-color="${mix(body, "#000", .12)}"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(body, "#fff", .1)}"/><stop offset="1" stop-color="${mix(body, "#000", .06)}"/></linearGradient>
<linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(lining, "#000", .18)}"/><stop offset="1" stop-color="${lining}"/></linearGradient>
<radialGradient id="w" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${mix(d.sealC, "#fff", .45)}"/><stop offset=".55" stop-color="${d.sealC}"/><stop offset="1" stop-color="${mix(d.sealC, "#000", .35)}"/></radialGradient>
<radialGradient id="v" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>
<filter id="d" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="16" stdDeviation="20" flood-color="#2a1a10" flood-opacity=".3"/></filter>
<pattern id="m" width="120" height="120" patternUnits="userSpaceOnUse">${use(d.g1, 30, 30, .28, d.metal, body, 0, .3)}${use(d.g1, 90, 90, .28, d.metal, body, 45, .3)}</pattern></defs>`;
    const svg = (vb, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${defs}${inner}</svg>`;
    const pocketPath = "M112 448L512 800 912 448V1078Q912 1088 902 1088H122Q112 1088 112 1078Z";
    const seal = `<polygon points="${bumps}" fill="url(#w)"/><circle cx="512" cy="768" r="76" fill="none" stroke="${mix(d.sealC, "#000", .3)}" stroke-width="3" opacity=".55"/>
<circle cx="512" cy="768" r="70" fill="none" stroke="#fff" stroke-width="1.5" opacity=".35"/>${use(d.g2, 512, 768, 1.05, mix(d.sealC, "#000", .28), mix(d.sealC, "#fff", .35), 0, .9)}`;
    const crack = "512,652 505,700 519,734 503,768 520,804 506,842 512,884";
    return {
      base: svg(`0 0 ${W} ${H}`, `<rect width="${W}" height="${H}" fill="url(#s)"/><rect width="${W}" height="${H}" fill="url(#l)"/>${props}${ribbon}
<g filter="url(#d)"><rect x="112" y="448" width="800" height="640" rx="10" fill="url(#e)"/></g><path d="M118 452L512 796 906 452Z" fill="url(#n)"/>
<path d="M118 452L512 796 906 452Z" fill="url(#l)"/><rect width="${W}" height="${H}" fill="url(#v)" opacity=".6"/>`),
      pocket: svg(`0 0 ${W} ${H}`, `<clipPath id="pc"><path d="${pocketPath}"/></clipPath><g clip-path="url(#pc)"><rect x="112" y="448" width="800" height="640" fill="url(#e)"/>
<rect x="112" y="448" width="800" height="640" fill="url(#m)"/><rect x="112" y="448" width="800" height="640" fill="url(#l)"/>
<rect x="140" y="476" width="744" height="584" rx="4" fill="none" stroke="${d.metal}" stroke-opacity=".75" stroke-width="2.5"/>
<path d="M112 1088L512 800 912 1088" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="3"/></g>
<path d="M112 448L512 800 912 448" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>`),
      flapF: svg("112 448 800 322", `<path d="M112 448L512 768 912 448Z" fill="url(#f)" stroke="${d.metal}" stroke-width="3" stroke-opacity=".8"/>
<path d="M150 460L512 750 874 460" fill="none" stroke="${k}" stroke-opacity=".55" stroke-width="1.5"/>`),
      flapB: svg("112 448 800 322", `<path d="M112 448L512 768 912 448Z" fill="${lining}"/><path d="M112 448L512 768 912 448Z" fill="url(#l)"/>
<path d="M150 460L512 750 874 460" fill="none" stroke="${d.metal}" stroke-opacity=".5" stroke-width="2"/>`),
      sealL: svg("400 656 224 224", `<clipPath id="cl"><polygon points="400,656 ${crack} 400,880"/></clipPath><g clip-path="url(#cl)">${seal}</g>`),
      sealR: svg("400 656 224 224", `<clipPath id="cr"><polygon points="624,656 ${crack} 624,880"/></clipPath><g clip-path="url(#cr)">${seal}</g>`),
      card: mix(d.light, "#fff", .72), ink: d.ink, metal: toward(d.metal, mix(d.light, "#fff", .72), 2.6),
    };
  }

  /* ---------- the entrance: a wall, an opening at rect R, and closed doors or drapes inside it ---------- */
  const RECT = [17, 17, 83, 88];
  const arched = d => has(d.gate, /arch|palace|temple|haveli|mashrabiya|mahal|gateway|scalloped|mughal|horseshoe|sandstone|alabaster|marble|carved|heritage/);
  function doorTone(d) {
    const g = d.gate.toLowerCase();
    if (/glass|glasshouse|conservatory/.test(g)) return ["glass", "#dfe9ea"];
    if (/timber|wood|teak|walnut|oak|hardwood|rosewood|driftwood|bamboo|lodge|library|hacienda/.test(g)) return ["wood", mix("#7b5338", d.env, .18)];
    if (/marble|alabaster|stone|sandstone|castle|winery/.test(g)) return ["stone", mix("#efe6d6", d.light, .4)];
    if (/brass|bronze|iron|gold|elevator|deco/.test(g)) return ["metal", mix(d.metal, "#6b5434", .25)];
    if (/white|ivory/.test(g)) return ["paint", "#f6f2ea"];
    if (/flower|floral|botanical|garden|trellis|blossom/.test(g)) return ["garden", mix(d.pal[3], "#6f8b67", .45)];
    return ["paint", mix(d.env, "#000", .08)];
  }
  function gateSvg(d) {
    const R = rng(d.seed + 7), W = 1024, H = 1536, [x0, y0, x1, y1] = [RECT[0] * W / 100, RECT[1] * H / 100, RECT[2] * W / 100, RECT[3] * H / 100];
    const arch = arched(d) ? .16 : 0, ah = (y1 - y0) * arch, mid = (x0 + x1) / 2, [kind, door] = doorTone(d), curtain = d.opening === "curtain";
    const wall = mix(d.light, d.dark, .1), wall2 = mix(d.light, d.dark, .22), floor = mix(d.dark, d.light, .45);
    const open = `M${x0} ${y1}V${y0 + ah}${ah ? `A${(x1 - x0) / 2} ${ah} 0 0 1 ${x1} ${y0 + ah}` : `H${x1}`}V${y1}Z`;
    const leaf = (lx, rx, side) => {
      if (curtain) { const n = 7, w = (rx - lx) / n;
        return Array.from({ length: n }, (_, i) => `<rect x="${f1(lx + i * w)}" y="${y0}" width="${f1(w + 1)}" height="${y1 - y0}" fill="url(#cf${i % 2})"/>`).join("") +
          `<path d="M${side ? rx : lx} ${y0 + (y1 - y0) * .55}Q${(lx + rx) / 2} ${y0 + (y1 - y0) * .6} ${side ? lx + 10 : rx - 10} ${y0 + (y1 - y0) * .5}" stroke="${d.metal}" stroke-width="8" fill="none"/>`; }
      const pw = rx - lx, px = lx + pw * .14, pwi = pw * .72, top = y0 + ah + 40, h = y1 - top - 50;
      const panels = kind === "glass" ? [0, 1, 2, 3].map(i => `<rect x="${f1(px)}" y="${f1(top + i * h / 4)}" width="${f1(pwi)}" height="${f1(h / 4 - 14)}" fill="#fff" fill-opacity=".35" stroke="${d.metal}" stroke-width="5"/>`).join("")
        : kind === "garden" ? Array.from({ length: 9 }, (_, i) => `<path d="M${lx} ${f1(top + i * h / 8)}L${rx} ${f1(top + i * h / 8 + 60)}M${rx} ${f1(top + i * h / 8)}L${lx} ${f1(top + i * h / 8 + 60)}" stroke="${mix(door, "#fff", .35)}" stroke-width="5"/>`).join("") +
          Array.from({ length: 10 }, () => use(d.g1, lx + R() * pw, top + R() * h, .32 + R() * .2, d.pal[1 + Math.floor(R() * 3)], "#fff", R() * 360)).join("")
        : [[top, h * .42], [top + h * .5, h * .5]].map(([y, hh]) => `<rect x="${f1(px)}" y="${f1(y)}" width="${f1(pwi)}" height="${f1(hh)}" rx="4" fill="none" stroke="${d.metal}" stroke-width="4" opacity=".85"/><rect x="${f1(px + 12)}" y="${f1(y + 12)}" width="${f1(pwi - 24)}" height="${f1(hh - 24)}" rx="3" fill="#000" fill-opacity=".06"/>`).join("") +
          use(d.g1, lx + pw / 2, top + h * .21, .7, d.metal, door, 0, .9) + use(d.g2, lx + pw / 2, top + h * .75, .6, d.metal, door, 0, .85);
      return `<rect x="${lx}" y="${y0}" width="${rx - lx}" height="${y1 - y0}" fill="url(#dr)"/>${panels}<circle cx="${side ? lx + 26 : rx - 26}" cy="${f1(y0 + (y1 - y0) * .55)}" r="11" fill="${d.metal}" stroke="#000" stroke-opacity=".25"/>`;
    };
    const frieze = Array.from({ length: 9 }, (_, i) => use(d.g1, 112 + i * 100, y0 - (ah ? 0 : 70) - 40, .42, d.metal, wall, 0, .85)).join("");
    const lamp = x => `<path d="M${x} 0V${y0 - 40}" stroke="${d.metal}" stroke-width="3"/><path d="M${x - 26} ${y0 - 40}h52l-10 70h-32z" fill="${d.metal}"/><circle cx="${x}" cy="${y0 + 2}" r="40" fill="#ffd98a" opacity=".35"/>`;
    const lanterns = has(d.scene + d.gate, /lantern|night|evening|candle|twilight|moon/) ? lamp(90) + lamp(934) : "";
    const pots = [x0 - 60, x1 + 60].map(x => `<path d="M${x - 50} ${y1 - 90}h100l-14 90h-72z" fill="${mix(d.metal, wall2, .4)}"/>` +
      Array.from({ length: 6 }, () => use(d.g1, x - 50 + R() * 100, y1 - 130 - R() * 110, .5 + R() * .3, d.pal[1 + Math.floor(R() * 3)], "#fff", R() * 360)).join("")).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs>
<linearGradient id="wl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(wall, "#fff", .12)}"/><stop offset="1" stop-color="${wall2}"/></linearGradient>
<pattern id="bk" width="128" height="64" patternUnits="userSpaceOnUse"><path d="M0 63.5H128M64 0V32M0 31.5H128M0 32V64" stroke="#000" stroke-opacity=".045"/></pattern>
<linearGradient id="dr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(door, "#000", .12)}"/><stop offset=".5" stop-color="${mix(door, "#fff", .08)}"/><stop offset="1" stop-color="${mix(door, "#000", .12)}"/></linearGradient>
<linearGradient id="cf0" x1="0" x2="1"><stop offset="0" stop-color="${mix(d.env, "#000", .25)}"/><stop offset=".5" stop-color="${mix(d.env, "#fff", .12)}"/><stop offset="1" stop-color="${mix(d.env, "#000", .2)}"/></linearGradient>
<linearGradient id="cf1" x1="0" x2="1"><stop offset="0" stop-color="${mix(d.env, "#000", .18)}"/><stop offset=".5" stop-color="${mix(d.env, "#fff", .2)}"/><stop offset="1" stop-color="${mix(d.env, "#000", .25)}"/></linearGradient>
<clipPath id="o"><path d="${open}"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="url(#wl)"/><rect width="${W}" height="${H}" fill="url(#bk)"/>
<rect x="0" y="${y1}" width="${W}" height="${H - y1}" fill="${floor}"/><rect x="0" y="${y1}" width="${W}" height="10" fill="#000" opacity=".12"/>
${[x0 - 64, x1 + 14].map(x => `<rect x="${x}" y="${y0 - 20}" width="50" height="${y1 - y0 + 20}" fill="${wall2}"/><rect x="${x + 8}" y="${y0}" width="34" height="${y1 - y0}" fill="none" stroke="${d.metal}" stroke-opacity=".5" stroke-width="2"/>`).join("")}
<rect x="${x0 - 90}" y="${y0 - (ah ? 30 : 100) - 70}" width="${x1 - x0 + 180}" height="34" fill="${wall2}"/>${frieze}${lanterns}
<path d="${open}" fill="none" stroke="${d.metal}" stroke-width="26"/><path d="${open}" fill="none" stroke="${mix(d.metal, "#fff", .4)}" stroke-width="6" transform="translate(0 0)"/>
<g clip-path="url(#o)">${leaf(x0, mid, 0)}${leaf(mid, x1, 1)}<path d="M${mid} ${y0}V${y1}" stroke="#000" stroke-opacity=".35" stroke-width="3"/></g>${pots}</svg>`;
  }

  /* ---------- the hero scene (also used, wider, for the venue) ---------- */
  function sceneSvg(d, W, H, salt) {
    const R = rng(d.seed + salt), s = (d.scene + " " + d.motif).toLowerCase(), hz = H * (W > H ? .62 : .5), playful = /kid|1st|18th|21st|birthday|shower|reveal/i.test(d.occasion);
    const sky = d.night ? [mix(d.dark, "#0d1426", .55), mix(d.dark, "#2a2440", .3), mix(d.accent, d.metal, .5)]
      : d.warm ? [mix("#e9b47e", d.pal[1], .25), mix("#f6cf9a", d.light, .3), mix("#fbe6c2", d.light, .4)]
      : d.soft ? [mix("#cddff0", d.light, .4), mix("#e9e3ef", d.light, .4), mix("#f7e6d8", d.light, .5)]
      : [mix("#a9cde4", d.light, .35), mix("#d6e8f0", d.light, .45), d.light];
    let o = "";
    if (d.night) o += Array.from({ length: 70 }, () => `<circle cx="${f1(R() * W)}" cy="${f1(R() * hz * .8)}" r="${f1(.6 + R() * 1.6)}" fill="#fff" opacity="${f1(.3 + R() * .6)}"/>`).join("");
    if (/aurora|northern/.test(s)) o += [0, 1, 2].map(i => `<path d="M${-50} ${hz * (.25 + i * .08)}C${W * .3} ${hz * (.1 + i * .1)} ${W * .6} ${hz * (.45 + i * .05)} ${W + 50} ${hz * (.2 + i * .06)}" stroke="${["#8fe3c2", "#a9d6f0", "#cdb5ee"][i]}" stroke-width="${60 - i * 14}" opacity=".35" fill="none" filter="url(#bl)"/>`).join("");
    o += `<circle cx="${W * (.3 + R() * .4)}" cy="${hz * (d.night ? .25 : .62)}" r="${d.night ? 46 : 80}" fill="${d.night ? "#f7f1dc" : "#fff6dc"}" opacity="${d.night ? .9 : .75}" filter="url(#bl)"/>`;
    const ridge = (y, amp, col, n) => { let p = `M0 ${H}V${y}`; for (let i = 0; i <= n; i++) p += `L${f1(i / n * W)} ${f1(y - R() * amp)}`; return `<path d="${p}V${H}Z" fill="${col}"/>`; };
    const hor = sky[2];
    if (/mountain|alpine|valley|highland|andean|peak|lodge|hunza|kashmir|lake/.test(s)) { o += ridge(hz - 40, 260, mix(hor, d.dark, .28), 9) + ridge(hz + 10, 150, mix(hor, d.dark, .45), 12);
      if (/alpine|snow|ice|peak|banff/.test(s)) o += `<path d="M0 ${hz - 120}C${W * .3} ${hz - 190} ${W * .6} ${hz - 150} ${W} ${hz - 200}" stroke="#fff" stroke-opacity=".5" stroke-width="10" fill="none" filter="url(#bl)"/>`; }
    else if (/desert|dune|oasis/.test(s)) o += [0, 1].map(i => `<path d="M0 ${hz + i * 60}C${W * .3} ${hz - 70 + i * 50} ${W * .6} ${hz + 50 + i * 40} ${W} ${hz - 20 + i * 70}V${H}H0Z" fill="${mix("#e7c595", d.dark, .12 + i * .1)}"/>`).join("");
    else if (/skyline|rooftop|city|penthouse|metropolitan|waterfront|harbour/.test(s)) { let x = 0; while (x < W) { const w = 40 + R() * 70, h = 80 + R() * 300;
      o += `<rect x="${f1(x)}" y="${f1(hz - h)}" width="${f1(w)}" height="${f1(h + 40)}" fill="${mix(hor, d.dark, d.night ? .7 : .35)}"/>` + (d.night ? Array.from({ length: Math.floor(h / 24) }, (_, j) => `<rect x="${f1(x + 8 + R() * (w - 18))}" y="${f1(hz - h + 10 + j * 22)}" width="5" height="7" fill="#ffd98a" opacity="${f1(.4 + R() * .5)}"/>`).join("") : ""); x += w + 4; } }
    else if (/vineyard|hills|countryside|meadow|estate|manor|winery|barossa|napa/.test(s)) o += ridge(hz + 30, 60, mix(hor, "#7d8f62", .45), 5) + ridge(hz + 90, 40, mix(d.pal[3], "#8b9a6a", .5), 4);
    const water = /water|lake|ocean|sea|coast|beach|island|bay|harbour|backwater|river|pool|reflect|caribbean|palawan|shore|santorini/.test(s);
    if (water) o += `<rect x="0" y="${hz + 20}" width="${W}" height="${H * .2}" fill="url(#wa)"/>` + Array.from({ length: 22 }, () => `<path d="M${f1(R() * W)} ${f1(hz + 30 + R() * H * .18)}h${f1(20 + R() * 60)}" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>`).join("");
    const inside = /lounge|ballroom|salon|hall|dance|party|stage|disco|club|cocktail|banquet|reception|tea|music|gala|theatre|library|townhouse|candlelit/.test(s) && !/garden|beach|lake|mountain|desert|coast|island|vineyard|rooftop|terrace|meadow|forest/.test(s);
    if (inside) { const wl = d.night ? mix(d.dark, "#1b1420", .35) : mix(d.light, d.pal[3], .35);
      o = `<rect width="${W}" height="${H}" fill="${wl}"/>` + Array.from({ length: 5 }, (_, i) => `<rect x="${f1(W * (.04 + i * .19))}" y="${f1(H * .2)}" width="${f1(W * .15)}" height="${f1(H * .42)}" rx="6" fill="none" stroke="${d.metal}" stroke-opacity=".45" stroke-width="3"/>`).join("") +
        Array.from({ length: 40 }, () => `<circle cx="${f1(R() * W)}" cy="${f1(R() * H * .6)}" r="${f1(10 + R() * 34)}" fill="${R() > .5 ? "#ffe2a8" : mix(d.pal[1], "#fff", .4)}" opacity="${f1(.1 + R() * .25)}" filter="url(#bl)"/>`).join("") +
        [W * .3, W * .7].map(x => `<path d="M${x} 0V${H * .12}" stroke="${d.metal}" stroke-width="3"/><circle cx="${x}" cy="${H * .17}" r="90" fill="#ffe0a0" opacity=".35" filter="url(#bl)"/>` +
          Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return `<path d="M${x} ${H * .12}Q${f1(x + Math.cos(a) * 80)} ${H * .14} ${f1(x + Math.cos(a) * 70)} ${f1(H * .19)}" stroke="${d.metal}" stroke-width="3" fill="none"/><path d="M${f1(x + Math.cos(a) * 70)} ${f1(H * .19)}l-5 14h10z" fill="#fff4d6"/>`; }).join("")).join("") +
        [0, 1].map(i => `<path d="M${i ? W : 0} 0${i ? `H${W - 170}C${W - 120} ${H * .3} ${W - 60} ${H * .6} ${W - 30} ${H}H${W}Z` : `H170C120 ${H * .3} 60 ${H * .6} 30 ${H}H0Z`}" fill="${mix(d.env, "#000", .1)}" opacity=".92"/>`).join("");
    }
    /* floating motifs in the sky: lots for parties, a few for formal designs */
    o += Array.from({ length: playful ? 12 : 5 }, (_, i) => use(i % 3 === 2 ? d.g2 : d.g1, W * (.08 + R() * .84), hz * (.12 + R() * .62), (playful ? .7 : .45) + R() * (playful ? .9 : .4), d.pal[(i % 3) + 1], mix(d.light, "#fff", .5), (R() - .5) * 40, playful ? .92 : .55)).join("");
    /* hanging floral strands at both sides */
    if (!playful || /1st|shower/i.test(d.occasion)) o += [0, 1, 2, 3].map(j => { const x = W * [.2, .27, .73, .8][j], n = 6 + Math.floor(R() * 4);
      return `<path d="M${x} 0V${n * 46}" stroke="${d.metal}" stroke-opacity=".5" stroke-width="2"/>` + Array.from({ length: n }, (_, k) => use(d.g1, x, 30 + k * 46, .34, d.pal[1 + ((j + k) % 3)], mix(d.light, "#fff", .5), k * 40)).join(""); }).join("");
    o += Array.from({ length: 13 }, (_, i) => use(d.g1, (i / 12) * W, 30 + Math.sin(i / 12 * Math.PI) * 70, .55, d.pal[1 + (i % 3)], mix(d.light, "#fff", .4), i * 27, .9)).join("") +
      `<path d="M0 26Q${W / 2} 200 ${W} 26" stroke="${d.metal}" stroke-width="3" fill="none" opacity=".6"/>`;
    const ground = inside ? H * .66 : hz + (water ? H * .2 + 20 : 40);
    o += `<rect x="0" y="${ground}" width="${W}" height="${H - ground}" fill="url(#gr)"/>`;
    if (/courtyard|palace|pavilion|haveli|mandap|hacienda|ballroom|salon|terrace|conservatory|glasshouse|mahal|court|veranda|heritage|colonial|townhouse|library/.test(s)) {
      const n = 5, aw = W / n, top = ground - H * .3, st = mix(d.light, d.metal, .18);
      o += `<path d="M0 ${top - 40}H${W}V${ground}H0Z${Array.from({ length: n }, (_, i) => { const x = i * aw + aw * .18, w = aw * .64; return `M${f1(x)} ${ground}V${f1(top + w * .5)}A${f1(w / 2)} ${f1(w * .5)} 0 0 1 ${f1(x + w)} ${f1(top + w * .5)}V${ground}Z`; }).join("")}" fill="${st}" fill-rule="evenodd" opacity=".96"/>`;
      o += `<rect x="0" y="${top - 52}" width="${W}" height="14" fill="${d.metal}" opacity=".7"/>` + Array.from({ length: n }, (_, i) => use(d.g1, i * aw + aw / 2, top - 6, .3, d.metal, st)).join("");
      if (/palace|haveli|mahal|mandap|court|mughal/.test(s)) o += [W * .5].map(x => `<path d="M${x - 90} ${top - 52}C${x - 90} ${top - 160} ${x} ${top - 190} ${x} ${top - 230}C${x} ${top - 190} ${x + 90} ${top - 160} ${x + 90} ${top - 52}Z" fill="${st}"/>`).join("");
    }
    if (/palm|tropical|oasis|island|beach|backwater|caribbean|coconut/.test(s)) o += [W * .06, W * .9, W * .8].map((x, i) => use("palm", x, ground - 220 - i * 30, 5 - i, mix(d.dark, "#2f4a35", .4), "#fff", i ? -6 : 8, .95)).join("");
    if (/forest|woodland|birch|pine|lodge|alpine/.test(s)) o += Array.from({ length: 14 }, () => { const x = R() * W, h = 120 + R() * 140; return `<path d="M${f1(x)} ${f1(ground - h)}l${f1(h * .28)} ${f1(h)}h-${f1(h * .56)}z" fill="${mix(d.dark, "#2d4a3a", .5)}" opacity=".9"/>`; }).join("");
    if (d.night || /lantern|string|candle|lights|evening/.test(s)) o += [0, 1].map(j => { const y = ground - H * .36 + j * 60; let p = ""; for (let i = 0; i < 14; i++) { const t = i / 13; p += `<circle cx="${f1(t * W)}" cy="${f1(y + Math.sin(t * Math.PI) * 70)}" r="6" fill="#ffe3a0"/><circle cx="${f1(t * W)}" cy="${f1(y + Math.sin(t * Math.PI) * 70)}" r="18" fill="#ffd98a" opacity=".25"/>`; }
      return `<path d="M0 ${y}Q${W / 2} ${y + 140} ${W} ${y}" stroke="#3b2c22" stroke-opacity=".5" fill="none"/>${p}`; }).join("");
    o += Array.from({ length: 16 }, (_, i) => use(d.g1, (i / 15) * W + (R() - .5) * 40, H - 40 - R() * H * .12, .9 + R() * .7, d.pal[1 + (i % 3)], mix(d.light, "#fff", .4), R() * 360, .95)).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>
<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".6" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
<linearGradient id="wa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(sky[2], "#5c8ea0", .35)}"/><stop offset="1" stop-color="${mix(sky[0], "#2f5d70", .5)}"/></linearGradient>
<linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(d.pal[3], d.dark, .25)}"/><stop offset="1" stop-color="${mix(d.dark, "#000", .2)}"/></linearGradient>
<linearGradient id="cv" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="${d.night ? mix(d.dark, "#000", .5) : d.bg}" stop-opacity="0"/><stop offset=".72" stop-color="${d.night ? mix(d.dark, "#000", .5) : d.bg}" stop-opacity="${salt === 1 ? .82 : .25}"/><stop offset="1" stop-color="${d.night ? mix(d.dark, "#000", .5) : d.bg}" stop-opacity="${salt === 1 ? .95 : .4}"/></linearGradient>
<filter id="bl"><feGaussianBlur stdDeviation="18"/></filter></defs><rect width="${W}" height="${H}" fill="url(#sk)"/>${o}<rect width="${W}" height="${H}" fill="url(#cv)"/></svg>`;
  }

  /* ---------- the crest (the story picture) ---------- */
  function crestSvg(d) {
    const R = rng(d.seed + 3), W = 720, H = 900, cx = 360, cy = 430;
    const wreath = Array.from({ length: 26 }, (_, i) => { const a = -Math.PI / 2 + (i / 25) * Math.PI * 1.7 - Math.PI * .35, r = 250 + (R() - .5) * 16;
      return use(i % 3 ? "leaf" : d.g1, cx + Math.cos(a) * r, cy + Math.sin(a) * r, .55 + R() * .2, i % 3 ? mix(d.pal[3], "#5f7a58", .4) : d.pal[1 + (i % 3)], mix(d.light, "#fff", .4), a * 57.3 + 90); }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs><radialGradient id="p" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="${mix(d.light, "#fff", .6)}"/><stop offset="1" stop-color="${mix(d.light, d.pal[3], .25)}"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#p)"/>${wreath}<circle cx="${cx}" cy="${cy}" r="176" fill="${mix(d.light, "#fff", .5)}" stroke="${d.metal}" stroke-width="6"/>
<circle cx="${cx}" cy="${cy}" r="160" fill="none" stroke="${d.metal}" stroke-width="1.5" stroke-dasharray="3 8"/>${use(d.g1, cx, cy, 2.4, d.env, d.metal)}</svg>`;
  }

  /* ---------- registry ---------- */
  const uri = s => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.replace(/\n/g, ""));
  /* theme effect after the doors open, chosen from the brief's words */
  const fxKind = d => { const w = [d.name, d.occasion, d.motif, d.scene, d.gate].join(" ").toLowerCase();
    return /snow|winter|christmas|noël|noel|alpine|arctic|ice |icy|frost|polar|lodge/.test(w) ? "snow"
      : /autumn|maple|harvest|thanksgiving|leaves|october|pumpkin/.test(w) ? "leaf"
      : /bubble|champagne|pool|under ?water|under the sea|reef|mermaid|splash|fizz/.test(w) ? "bubble"
      : /night|lantern|firefl|july|halloween|diwali|deepavali|midnight|starlight|fireworks|new year|moonlit|candlelit|aurora/.test(w) ? "firefly"
      : /birthday|sweet 16|party|kids|graduat|confetti|disco|fiesta|festival|trivia|bbq|footy|gender reveal|hens|bachelorette|cup day|carnival|circus/.test(w) ? "confetti"
      : /marigold|haldi|mehndi/.test(w) ? "marigold" : "blossom"; };
  /* living-scene effects after the opening. A reviewed design uses its chosen tokens; the rest are inferred from the brief. */
  const PART = { "petal-fall": "blossom", snow: "snow", fireflies: "firefly", bubbles: "bubble", "confetti-burst": "confetti", "marigold-rain": "marigold", "leaf-fall": "leaf" };
  const AMB = new Set(["foil-sweep", "light-rays", "parallax", "sway", "twinkle", "water-shimmer", "cloud-drift", "lantern-glow", "candle-flicker", "bokeh", "fireworks", "balloons-rise"]);
  const ambOf = d => {
    if (d.fx) return [...new Set(["parallax", ...d.fx.filter(t => AMB.has(t))])];   // the slow depth drift is the base layer for every design
    const w = [d.name, d.occasion, d.motif, d.scene, d.gate].join(" ").toLowerCase(), a = ["parallax"];
    if (/wedding|engage|anniversar|nikah|vow|gala|awards|jubilee|roka|sagan/.test(w)) a.push("foil-sweep");
    if (/lantern|diwali|deepavali|eid|ramadan|iftar|lunar|lohri/.test(w)) a.push("lantern-glow");
    else if (d.night) a.push("twinkle");
    else if (/candle/.test(w)) a.push("candle-flicker");
    if (/sea|ocean|lake|harbour|harbor|beach|coast|river|backwater|pool|lagoon|bay|waterfront|santorini|canal|fjord|island/.test(w)) a.push("water-shimmer");
    else if (/garden|vineyard|forest|meadow|orchard|wisteria|jacaranda|bush|palm|willow|blossom|floral|grove|olive/.test(w)) a.push("sway");
    if (/firework|new year|july 4|independence|bonfire|guy fawkes/.test(w)) a.push("fireworks");
    else if (/birthday|party|disco|sweet 16|kids|graduat|celebrat/.test(w) && !d.night) a.push("balloons-rise");
    else if (/cloud|sky|baby|dream|heaven/.test(w)) a.push("cloud-drift");
    if (a.length < 4 && !d.night && /sun|golden|morning|dawn|chapel|cathedral|forest|garden|light/.test(w)) a.push("light-rays");
    if (a.length < 4 && d.night && !a.includes("twinkle")) a.push("bokeh");
    return [...new Set(a)].slice(0, 4);
  };
  const rigOf = d => { const p = envParts(d); for (const k of ["base", "pocket", "flapF", "flapB", "sealL", "sealR"]) p[k] = uri(p[k]); return p; };
  const lazy = (o, k, f) => { let v; Object.defineProperty(o, k, { enumerable: true, configurable: true, get: () => v || (v = f()) }); };
  const FONT = f => /script|handwritten/.test(f) ? "great-vibes" : /deco|geometric|statement|regal|retro|ornament|decorative|opulent|formal/.test(f) ? "yeseva"
    : /modern|minimal|editorial|airy|clean|contemporary|architectural|luminous|organic/.test(f) ? "parisienne" : "pinyon";
  const byId = {};
  const mkDate = (n, off) => { const d = new Date(Date.UTC(2027, 2 + (n % 9), 6 + (n % 20) + off)); return d.toISOString().slice(0, 10); };

  const DRAWN = {};
  ROWS.forEach((row, n) => {
    const d = read(row); DRAWN[d.id] = d; const O = d.O, C = d.C, age = (d.occasion.match(/(\d+)(st|nd|rd|th)/) || d.occasion.match(/sweet (16)/i) || [])[1], surprise = has(d.occasion, /surprise/), nm = C.names[n % C.names.length], date = mkDate(n, 0);
    const env = { name: d.envelope, seal: [50, 50, 20.3], r: RECT, arch: arched(d) ? .16 : 0 };
    lazy(env, "img", () => uri(envelopeSvg(d))); lazy(env, "gate", () => uri(gateSvg(d))); lazy(env, "parts", () => rigOf(d));
    L.envelopes[d.id] = env;
    const art = { heroAlt: `A drawn ${d.scene.toLowerCase()} scene`, venueAlt: `A drawn view of ${d.scene.toLowerCase()}`, portraitAlt: `A drawn crest with ${d.motif.toLowerCase()}` };
    lazy(art, "hero", () => uri(sceneSvg(d, 1200, 1600, 1))); lazy(art, "venue", () => uri(sceneSvg(d, 1200, 800, 2))); lazy(art, "portrait", () => uri(crestSvg(d)));
    const t = {
      id: d.id, name: d.name, catalog: true, brief: { occasion: d.occasion, country: d.country, motif: d.motif, envelope: d.envelope, seal: d.seal, gate: d.gate, scene: d.scene, font: d.font, opening: d.opening },
      pathway: d.country, occasion: [d.occasion.toLowerCase().replace(/[^a-z0-9]+/g, "-")], art, envelope: d.id,
      opening: d.opening === "doors" || d.opening === "curtain" ? "doors" : "rackfocus", frame: "moulding",
      ambient: ambOf(d), artPriority: d.prio || "",
      particles: { kind: (d.fx && PART[d.fx.find(t => PART[t])]) || fxKind(d), colors: [d.pal[1], d.pal[2], d.pal[3], mix(d.metal, "#fff", .4), "#ffffff"] },
      accents: [...new Set([d.accent, ...d.pal.map(c => toward(c, d.bg, 4.6))])].slice(0, 5),
      fonts: FONT(d.font.toLowerCase()), music: C.music || "strings", heroTone: d.night ? "dusk" : "light",
      palette: { bg: d.bg, ink: d.ink, soft: mix(d.ink, d.bg, .3), gold: toward(d.metal, d.bg, 3), gold2: mix(d.metal, "#fff", .55), accent: d.accent, card: mix(d.light, "#fff", .7), night: mix(d.dark, "#000", .55) },
      defaults: {
        a: O.pair ? nm[0] : C.hon, b: O.pair ? nm[1] : "", intro: surprise ? "Shh, it's a surprise" : O.intro, title: age ? (O === OCC.anniversary ? `are celebrating ${age} years together` : O === OCC.birthday ? `is turning ${age}` : O.title) : O.title, date, time: O.ev.find(e => !e[2])[3], tz: C.tz, rsvpBy: mkDate(n, -28), closing: O.closing,
        events: O.ev.map(([id, name, off, time], i) => ({ id, name, date: mkDate(n, off), time, place: d.scene, note: "", dress: "", tone: [d.accent, d.metal, d.pal[1]][i % 3] })),
        story: O.story, venue: { name: d.scene, address: C.city, note: "Your venue, address and directions go here." },
        dress: { text: "Smart and festive", women: "", men: "", colours: d.pal },
        menu: [], stay: [], faq: [["Can I bring a plus-one?", "Your invite shows how many seats we have saved for you."]],
        diets: ["Vegetarian", "Vegan", "Gluten free", "Dairy free", "Nut allergy", "Halal", "No alcohol"],
      },
    };
    L.templates[d.id] = byId[d.id] = t;
  });
  L.catalog = { ids: Object.keys(byId), byId, countries: Object.keys(COUNTRY) };

  /* ---------- drawn fallback for any template: used when a painted file is missing or fails to load ---------- */
  const FB = {};
  L.fallbackArt = T => {
    if (FB[T.id]) return FB[T.id];
    const hex6 = c => /^#[0-9a-f]{6}$/i.test(c) ? c : "#c9a25a", p = T.palette;
    const d = DRAWN[T.id] || read([T.id, T.name, (T.occasion || ["celebration"])[0], "Australia", [p.accent, p.gold, p.bg, p.soft].map(hex6).join(" "),
      T.name, "Cotton paper", "Gold seal", "Carved doors", T.heroTone === "dusk" ? "Evening garden with lanterns" : "Sunlit garden", "Classic serif", "doors"]);
    const f = { env: { name: "Drawn envelope", seal: [50, 50, 20.3], r: RECT, arch: arched(d) ? .16 : 0 } };
    lazy(f.env, "img", () => uri(envelopeSvg(d))); lazy(f.env, "gate", () => uri(gateSvg(d))); lazy(f.env, "parts", () => rigOf(d));
    lazy(f, "hero", () => uri(sceneSvg(d, 1200, 1600, 1))); lazy(f, "venue", () => uri(sceneSvg(d, 1200, 800, 2))); lazy(f, "portrait", () => uri(crestSvg(d)));
    return (FB[T.id] = f);
  };

  /* ---------- painted kits: a design switches to its painted files only once its kit is marked imported ---------- */
  for (const [id, k] of Object.entries(window.LUX_KITS || {})) {
    const t = L.templates[id], e = L.envelopes[id];
    if (!t || !e || k.status !== "imported" || !k.files || !k.seal || !k.door) continue;
    const base = k.dir.replace(/\/?$/, "/");
    Object.defineProperty(e, "img", { value: base + k.files.closed, enumerable: true, configurable: true });
    Object.defineProperty(e, "gate", { value: base + k.files.entrance, enumerable: true, configurable: true });
    e.seal = k.seal; e.r = k.door; e.arch = k.arch || 0; e.painted = true;
    Object.defineProperty(e, "parts", { value: null, enumerable: true, configurable: true });
    Object.defineProperty(t.art, "hero", { value: base + k.files.scene, enumerable: true, configurable: true });
    t.art.envelopeOpen = base + k.files.open;   /* held: the open-envelope transition is not wired until its gate passes */
    t.painted = true;
  }
})();
