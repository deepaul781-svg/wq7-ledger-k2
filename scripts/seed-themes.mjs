// Paints the public starter themes for the LockIn Invites gallery.
// Run by .github/workflows/seed-themes.yml. Needs the ADMIN_CODE secret.
import { readFileSync } from "node:fs";

const cfg = readFileSync(new URL("../web/config.js", import.meta.url), "utf8");
const URL_ = cfg.match(/SUPABASE_URL:\s*"([^"]+)"/)?.[1];
const KEY = cfg.match(/SUPABASE_ANON_KEY:\s*"([^"]+)"/)?.[1];
const CODE = process.env.ADMIN_CODE;
if (!URL_ || !KEY) throw new Error("web/config.js has no Supabase URL or key");
if (!CODE) throw new Error("Add the ADMIN_CODE repository secret first");

const THEMES = [
  ["Peony Garden", "wedding", "light", "Hand-painted watercolour garden of blush peonies, garden roses and eucalyptus with delicate gold leaf accents on textured cream linen paper"],
  ["Wildflower Stitch", "wedding", "light", "Hand-embroidered wildflower meadow stitched in soft pastel silk thread on natural oatmeal linen, daisies, cornflowers and tiny buds, visible stitch texture"],
  ["Royal Rajwada", "wedding", "dark", "Opulent Rajasthani palace at night, carved jharokha arches, marigold garlands, peacock feathers and glowing brass diyas, deep maroon and antique gold, Indian miniature painting style"],
  ["Mehndi Night", "sangeet", "dark", "Emerald green and gold mehndi night, intricate paisley henna patterns, hanging lanterns, jasmine strings and soft bokeh lights"],
  ["Bali Sunset", "wedding", "light", "Tropical Balinese beach at golden hour, frangipani flowers, palm leaf shadows, warm peach and sand tones, painterly and dreamy"],
  ["Art Deco Gala", "corporate", "dark", "Glamorous 1920s art deco gala, ivory and silver geometric fans and sunbursts on deep midnight, metallic foil lines"],
  ["Enchanted Forest", "wedding", "dark", "Misty fairytale forest at dusk with fireflies, hanging moss, white roses and a distant castle silhouette, magical storybook painting"],
  ["Coastal Balcony", "wedding", "light", "Sunlit Mediterranean balcony overlooking a turquoise sea, whitewashed stone, trailing bougainvillea and olive branches, soft watercolour"],
  ["Little Cloud", "baby", "light", "Dreamy pastel sky with fluffy clouds, soft balloons and tiny stars in baby blue, mint and cream, gentle children's book illustration"],
  ["Diwali Lights", "diwali", "dark", "Festive Diwali night, rows of glowing clay diyas, colourful rangoli, marigold garlands and soft fireworks, rich jewel tones and gold"],
  ["Race Day Roses", "cup", "light", "Elegant Melbourne Cup garden party, red and cream roses along a white racecourse rail, striped racing silks, champagne and spring florals, refined illustration"],
  ["Aussie Christmas", "christmas", "light", "Australian summer Christmas, native waratahs, gum leaves, gum nuts, wattle and golden baubles on a sunny cream background, botanical illustration"],
  ["Finals Night", "footy", "dark", "Footy grand final night, glowing stadium floodlights, falling confetti in green and gold, sparkles, energetic but stylish"],
  ["Champagne Birthday", "birthday", "dark", "Glamorous birthday, champagne coupes, gold balloons, disco-ball sparkles and streamers on deep plum, luxurious and fun"],
];

async function call(fn, body) {
  const r = await fetch(`${URL_}/functions/v1/${fn}`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(`${fn}: ${d.error || r.status}`);
  return d;
}

const only = (process.env.ONLY || "").toLowerCase();
const list = THEMES.filter(([n]) => !only || n.toLowerCase().includes(only));
const jobs = [];
for (const [i, [name, occasion, tone, prompt]] of list.entries()) {
  try {
    const { id } = await call("paint-theme", { name, occasion, tone, prompt, code: CODE, public: true, sort: 10 + i });
    jobs.push({ id, name, status: "painting" });
    console.log(`Started ${name} (${id})`);
  } catch (e) { console.log(`Could not start ${name}: ${e.message}`); }
  await new Promise(r => setTimeout(r, 1500));
}
const start = Date.now();
while (jobs.some(j => j.status !== "ready" && j.status !== "failed") && Date.now() - start < 40 * 60 * 1000) {
  await new Promise(r => setTimeout(r, 12000));
  for (const j of jobs.filter(j => j.status !== "ready" && j.status !== "failed")) {
    try { const t = await call("theme-status", { id: j.id }); j.status = t.status; j.error = t.error; } catch (e) { console.log(`${j.name}: ${e.message}`); }
  }
  console.log(jobs.map(j => `${j.name}: ${j.status}`).join(" | "));
}
for (const j of jobs) console.log(`${j.name}: ${j.status}${j.error ? " (" + j.error + ")" : ""}`);
if (jobs.some(j => j.status === "failed")) process.exitCode = 1;
