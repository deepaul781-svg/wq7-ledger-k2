// POST { prompt, occasion, tone, palette?, name?, code?, venue?: {name, extra}, public? }
// Starts painting a new theme kit. Returns { id } at once; the studio then polls theme-status.
import { admin, clientIp, CORS, env, falSubmit, json, MODELS, prompts } from "../_shared/painter.ts";

const OCCASIONS = new Set(["wedding","engagement","sangeet","birthday","kids","baby","anniversary","diwali","eid","christmas","nye","cup","footy","bbq","housewarming","corporate","quince","bridal","graduation"]);
const clean = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const code = clean(b.code, 80);
    const adminCode = env("ADMIN_CODE");
    const isAdmin = !!adminCode && code === adminCode;
    const studioCode = env("STUDIO_CODE");
    if (studioCode && !isAdmin && code !== studioCode) return json({ error: "Enter your LockIn studio code to paint a custom theme." }, 403);

    const prompt = clean(b.prompt, 500);
    if (prompt.length < 8) return json({ error: "Describe your theme in a few more words." }, 400);
    const occasion = OCCASIONS.has(b.occasion) ? b.occasion : "wedding";
    const tone = b.tone === "dark" ? "dark" : "light";
    const palette: Record<string, string> = {};
    if (b.palette && typeof b.palette === "object") for (const [k, v] of Object.entries(b.palette).slice(0, 6)) palette[clean(k, 20)] = clean(v, 40);
    const venue = b.venue && clean(b.venue.name, 120) ? { name: clean(b.venue.name, 120), extra: clean(b.venue.extra, 200) } : null;

    const sb = admin();
    if (!isAdmin) {
      const { data: ok, error } = await sb.rpc("bump_gen_usage", {
        p_who: clientIp(req), p_limit: Number(env("PER_PERSON_DAILY", "4")), p_global_limit: Number(env("DAILY_LIMIT", "40")),
      });
      if (error) throw new Error(error.message);
      if (!ok) return json({ error: "The AI painter has reached today's limit. Please try again tomorrow." }, 429);
    }

    const P = prompts({ prompt, occasion, tone, palette });
    const bg = await falSubmit(MODELS.image(), { prompt: P.bg, aspect_ratio: "9:16", resolution: "2K", output_format: "jpeg", num_images: 1 });
    const { data, error } = await sb.from("themes").insert({
      name: clean(b.name, 60) || "Custom theme", occasion, prompt, tone, palette,
      status: "painting", is_public: isAdmin && !!b.public, sort: Number(b.sort) || 100,
      jobs: { bg, venue_req: venue },
    }).select("id").single();
    if (error) throw new Error(error.message);
    return json({ id: data.id });
  } catch (e) {
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});
