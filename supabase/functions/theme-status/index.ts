// POST { id } -> moves a theme's painting forward one step and returns it.
// Pipeline: background painting -> (envelope, divider, corner, venue, looping video) -> envelope opening video -> ready.
import { admin, CORS, falCheck, falSubmit, Jobs, json, keep, MODELS, prompts } from "../_shared/painter.ts";

const PUBLIC = (t: Record<string, unknown>) => ({
  id: t.id, name: t.name, occasion: t.occasion, tone: t.tone, palette: t.palette, status: t.status, assets: t.assets, error: t.error,
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { id } = await req.json().catch(() => ({}));
    if (!/^[0-9a-f-]{36}$/.test(String(id))) return json({ error: "Bad theme id" }, 400);
    const sb = admin();
    const { data: t0, error: e0 } = await sb.from("themes").select("*").eq("id", id).single();
    if (e0 || !t0) return json({ error: "Theme not found" }, 404);
    if (t0.status === "ready" || t0.status === "failed") return json(PUBLIC(t0));

    // one worker at a time per theme
    const until = new Date(Date.now() + 45_000).toISOString();
    const { data: locked } = await sb.from("themes").update({ locked_until: until }).eq("id", id)
      .or(`locked_until.is.null,locked_until.lt.${new Date().toISOString()}`).select("*");
    if (!locked || !locked.length) return json(PUBLIC(t0));
    const t = locked[0];
    const jobs: Jobs & { venue_req?: { name: string; extra: string } | null } = t.jobs || {};
    const assets: Record<string, string> = t.assets || {};
    const P = prompts({ prompt: t.prompt, occasion: t.occasion, tone: t.tone, palette: t.palette });
    const ext = (k: string) => (k === "loop" || k === "open" ? "mp4" : "jpg");
    let status = t.status, error: string | null = null;

    try {
      // collect finished jobs
      for (const k of ["bg", "env", "divider", "corner", "venue", "loop", "open"]) {
        const j = jobs[k];
        if (!j || j.done) continue;
        try {
          const url = await falCheck(j);
          if (url) {
            assets[k] = await keep(sb, url, `${t.id}/${k}-${Date.now().toString(36)}.${ext(k)}`);
            j.done = true;
          }
        } catch (e) {
          j.done = true;
          j.failed = (e as Error).message.slice(0, 300);
          if (k === "bg") throw e;
        }
      }
      if (jobs.env?.failed && !jobs.open) jobs.open = { status_url: "", response_url: "", done: true, failed: "no envelope" };
      // start the next steps
      if (assets.bg && !jobs.env) {
        const ref = { image_urls: [assets.bg], output_format: "jpeg", num_images: 1 };
        jobs.env = await falSubmit(MODELS.edit(), { ...ref, prompt: P.env, aspect_ratio: "9:16", resolution: "2K" });
        jobs.divider = await falSubmit(MODELS.edit(), { ...ref, prompt: P.divider, aspect_ratio: "4:1", resolution: "1K" });
        jobs.corner = await falSubmit(MODELS.edit(), { ...ref, prompt: P.corner, aspect_ratio: "1:1", resolution: "1K" });
        if (jobs.venue_req) jobs.venue = await falSubmit(MODELS.edit(), { ...ref, prompt: P.venue(jobs.venue_req.name, jobs.venue_req.extra), aspect_ratio: "4:3", resolution: "1K" });
        jobs.loop = await falSubmit(MODELS.video(), { prompt: P.loop, image_url: assets.bg, tail_image_url: assets.bg, duration: "5", negative_prompt: "text, letters, people, faces, blur, distortion, camera movement" });
        status = "animating";
      }
      if (assets.env && !jobs.open) {
        jobs.open = await falSubmit(MODELS.video(), { prompt: P.open, image_url: assets.env, duration: "5", negative_prompt: "text, letters, hands, people, blur, distortion, camera movement" });
      }
      const need = ["bg", "env", "divider", "corner", "loop", "open"].concat(jobs.venue_req ? ["venue"] : []);
      if (need.every((k) => assets[k] || jobs[k]?.failed)) {
        status = "ready";
        const failed = need.filter((k) => jobs[k]?.failed);
        if (failed.length) error = `Some parts could not be painted: ${failed.join(", ")}`;
      }
    } catch (e) {
      error = (e as Error).message;
      const tries = ((jobs as Record<string, unknown>).errors as number || 0) + 1;
      (jobs as Record<string, unknown>).errors = tries;
      // the background failed, or something keeps failing: stop. Otherwise retry on the next check.
      if (!assets.bg || tries > 8) status = assets.bg && assets.env ? "ready" : "failed";
    }

    const { data: saved } = await sb.from("themes").update({ jobs, assets, status, error, locked_until: null, updated_at: new Date().toISOString() })
      .eq("id", id).select("*").single();
    return json(PUBLIC(saved || { ...t, jobs, assets, status, error }));
  } catch (e) {
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});
