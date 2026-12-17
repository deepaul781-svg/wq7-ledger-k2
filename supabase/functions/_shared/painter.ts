// Shared code for the LockIn AI painter (Supabase Edge Functions, Deno).
// Images: Google Nano Banana 2 on fal.ai. Video: Kling 2.5 Turbo Pro on fal.ai.
// Every model id can be changed with a secret, without touching code.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

export const env = (k: string, d = "") => Deno.env.get(k) ?? d;
export const MODELS = {
  image: () => env("IMAGE_MODEL", "fal-ai/nano-banana-2"),
  edit: () => env("EDIT_MODEL", "fal-ai/nano-banana-2/edit"),
  video: () => env("VIDEO_MODEL", "fal-ai/kling-video/v2.5-turbo/pro/image-to-video"),
};
export const BUCKET = "lockin-themes";

export function admin(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}

type Req = { status_url: string; response_url: string; done?: boolean; url?: string; failed?: string; submitted_at?: number };
export type Jobs = Record<string, Req>;

export async function falSubmit(model: string, input: Record<string, unknown>): Promise<Req> {
  const key = env("FAL_KEY");
  if (!key) throw new Error("The AI painter is not connected yet (FAL_KEY missing).");
  const r = await fetch(`https://queue.fal.run/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.status_url) throw new Error(`AI service error (${r.status}): ${JSON.stringify(d).slice(0, 300)}`);
  return { status_url: d.status_url, response_url: d.response_url, submitted_at: Date.now() };
}

// Checks a queued request. Returns the output file url when done, null while running.
export async function falCheck(req: Req): Promise<string | null> {
  const key = env("FAL_KEY");
  const s = await fetch(req.status_url, { headers: { Authorization: `Key ${key}` } });
  const sd = await s.json().catch(() => ({}));
  if (sd.status !== "COMPLETED") {
    if (sd.status === "FAILED" || (s.status >= 400 && s.status !== 404)) throw new Error(`AI job failed: ${JSON.stringify(sd).slice(0, 300)}`);
    if (req.submitted_at && Date.now() - req.submitted_at > 15 * 60 * 1000) throw new Error("AI job timed out");
    return null;
  }
  const r = await fetch(req.response_url, { headers: { Authorization: `Key ${key}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`AI result error (${r.status}): ${JSON.stringify(d).slice(0, 300)}`);
  const url = d?.images?.[0]?.url || d?.image?.url || d?.video?.url;
  if (!url) throw new Error(`AI returned no file: ${JSON.stringify(d).slice(0, 300)}`);
  return url;
}

// Copies a generated file into our own public storage (fal links are temporary).
export async function keep(sb: SupabaseClient, url: string, path: string): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not download the painted file (${r.status})`);
  const type = r.headers.get("content-type") || (path.endsWith(".mp4") ? "video/mp4" : "image/jpeg");
  const bytes = new Uint8Array(await r.arrayBuffer());
  const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: true, cacheControl: "31536000" });
  if (error) throw new Error(`Storage error: ${error.message}`);
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

const OCC: Record<string, string> = {
  wedding: "wedding", engagement: "engagement party", sangeet: "sangeet / mehndi night", birthday: "birthday party",
  kids: "children's birthday party", baby: "baby shower", anniversary: "anniversary celebration", diwali: "Diwali celebration",
  eid: "Eid celebration", christmas: "Christmas party", nye: "New Year's Eve party", cup: "Melbourne Cup race day party",
  footy: "footy grand final party", bbq: "backyard BBQ", housewarming: "housewarming party", corporate: "corporate gala",
  quince: "quinceañera", bridal: "bridal shower", graduation: "graduation party",
};

export function prompts(p: { prompt: string; occasion: string; tone: string; palette?: Record<string, string> }) {
  const occ = OCC[p.occasion] || "celebration";
  const pal = p.palette && Object.keys(p.palette).length ? ` Colour palette: ${Object.values(p.palette).join(", ")}.` : "";
  const style = `${p.prompt.trim()}.${pal} Luxury, premium, highly detailed, cohesive art direction, elegant and refined, like a high-end designer invitation suite.`;
  const paper = p.tone === "dark" ? "pure black" : "plain flat warm white";
  const no = "Absolutely no text, letters, words, numbers, initials, logos, signatures or watermarks anywhere.";
  return {
    bg: `Vertical 9:16 full-screen phone background for a luxury ${occ} digital invitation. ${style} Rich decorative artwork frames the top and bottom edges and corners, while the central area (about 60% of the height) stays calm, softly lit and almost empty so names and details can be written over it. ${no}`,
    env: `Using exactly the same art style, materials, textures and colours as the reference image, create a vertical 9:16 full-screen close-up of the back of a closed luxury envelope that fills the entire frame edge to edge. The triangular top flap points down to the exact centre of the image, and one round, glossy, blank wax seal sits exactly in the centre of the image, about a quarter of the image width across. Matching decorative motifs along the edges of the envelope. The seal face is smooth and empty. ${no}`,
    divider: `In exactly the same art style and colours as the reference image, draw one single horizontal decorative ornament divider, centred, isolated on a ${paper} background with nothing else in the image. Wide 4:1 composition. ${no}`,
    corner: `In exactly the same art style and colours as the reference image, draw one decorative corner arrangement of the main motifs, designed to sit in the top-left corner of a page, isolated on a ${paper} background with the rest of the image empty. Square. ${no}`,
    loop: `Very subtle, slow, elegant ambient motion only: the decorative elements sway gently, soft light shimmers, a few tiny sparkles or petals drift. The camera stays completely still, no zoom, no pan, no new objects, no people, no text. Calm and seamless so it can loop.`,
    open: `The round wax seal in the centre cracks softly, then the envelope's top flap slowly lifts and opens upward, warm golden light glows from inside the envelope and gently fills the whole frame. The camera stays still. Elegant, cinematic, no hands, no people, no text.`,
    venue: (name: string, extra: string) =>
      `In exactly the same art style and colours as the reference image, paint a beautiful illustration of the venue "${name}"${extra ? ` (${extra})` : ""}, isolated on a ${paper} background with soft edges. Landscape 4:3. ${no}`,
  };
}

export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "unknown").split(",")[0].trim().slice(0, 64);
}
