# LockIn painted-kit intake manifest

Local only. Nothing below is live, downloaded or published. Six kits were painted in ChatGPT ("Help Digital Invitation Website" chat).
The machine-readable manifest is `web/lux/kits.js`. A design switches to painted art only when its entry says `status: "imported"`
**and** has measured `seal` and `door` values; until then it keeps its drawn art.

## The six kits

Each kit has four images, all portrait 2:3 (1024 x 1536): **A** closed envelope, **B** open envelope, **C** entrance (two closed doors), **D** scene.
After intake each lands in `web/lux/art/kits/<id>/` as `closed.jpg`, `open.jpg`, `entrance.jpg`, `scene.jpg` (JPEG, quality ~86, target <= 450 KB each).

| Kit | Design | Occasion | In ChatGPT | Source names / titles seen | Target folder | Status |
|---|---|---|---|---|---|---|
| K1 | W001 Peacock Mandap | Hindu wedding | A B C D | K1-A..D (titles to be read at download) | art/kits/w001 | awaiting download |
| K2 | W006 Emerald Nikah | Nikah | A B C D | K2-A..D (titles to be read at download) | art/kits/w006 | awaiting download |
| K3 | P028 Cup Day Garden Party | Melbourne Cup | A B only | blush linen envelope, ivory rose seal; open version | art/kits/p028 | **incomplete: C and D not painted** |
| K4 | W004 Malabar Moonwater | Kerala wedding | A B C D | "Ivory kasavu envelope with jasmine…", "Open ivory envelope with cracked…", "Jasmine-adorned Malabar teak…", "Moonlit Kerala Backwater Wedding…" | art/kits/w004 | awaiting download |
| K5 | W011 Desert Pearl Mirage | UAE wedding | A B C D | desert-pearl-mirage-closed.png, -open.png, -entrance.png, -scene.png | art/kits/w011 | awaiting download; B-D not yet reviewed by eye |
| K6 | W015 English Wisteria House | UK wedding | A B C D | wisteria-house-open.png, -entrance.png, -scene.png (closed name not confirmed) | art/kits/w015 | awaiting download; ChatGPT flagged a hinge shift A to B |

## Intake criteria (checked by `tools/kit-intake-check.py`)

Gates (any failure blocks the import):

1. **Files and format.** All four present; portrait 2:3 within 0.75%; at least 1024 px wide.
2. **Hinge and registration (A to B).** B must be an in-place edit of A: the whole-picture shift between A and B, measured by phase correlation, is at most 0.6% of width and height. This catches a moved envelope or a shifted flap hinge.
3. **Background unchanged.** The outer 8% frame differs by at most 8/255 on average between A and B.
4. **Envelope body below the seal unchanged.** The region from 0.65 to 2.6 seal radii below the seal centre differs by at most 10/255.
5. **Lower half of the seal stays in place.** The lower part of the seal disc differs by at most 16/255 between A and B (cracked edge allowed).
6. **Seal hotspot within the renderer's tolerance.** Measured seal centre x 45-55%, y 40-60%, diameter 12-34% of width. The measured value is written into `kits.js` and drives the tap target.
7. **Door opening.** The measured opening is within 16-84% x 18-90% (+-4 points), written into `kits.js` as `door`.
8. **Door seam.** The strongest vertical edge in the middle 30% of the opening is within 1.5% of its centre, so the two leaves split on the real seam.
9. **Room for names.** The lower 40% of the scene has edge density <= 0.020, or <= half that of the middle band.

Warnings (reported, never block): upper half of the seal visibly broken in B; door leaves roughly mirrored; upper 45% of the scene calm.

The checker writes overlays (`overlay-closed.png`, `overlay-open.png`, `overlay-entrance.png`) with the seal circle, body region, opening and detected seam drawn on, for a person to confirm by eye. **Never auto-accept art on an automated pass alone.**

## Local evidence (10 Dec 2026)

- Checker against synthetic stubs: the good stub kit passed every gate. The bad stub kit failed the 5 gates it was built to break: shift of 3.12%, body differs by 10.5, seal lower half differs by 53.6, seam at 56.5%, busy lower band at 0.032. Without measurements it refuses, with "seal measured" and "door measured" failing.
- `tools/qa/lux-qa.py`: 136/136 checks passed on 320x568, 390x844, 768x1024, 1024x768 and 1366x1024. It covers:
  - layouts: no sideways scroll, seal at least 44 px and on screen, names fit, no page errors
  - reduced motion: opens in under 400 ms, nothing running, no petals, focus on the names
  - missing art: a blocked envelope, gate, hero, story and venue each swap to drawn art and the opening still completes
  - a kit marked imported whose files are missing falls back
  - the stub kit drives the envelope, doors, hero and seal hotspot
  - the committed tree switches no design to painted art
- Fixed during QA: the home page "Explore all designs" link scrolled sideways at 320 px; the drawn-art getters could not be overridden by an imported kit.

## Remaining import gates, in order

1. **Download approval.** Owner says yes to downloading the kit images from ChatGPT (file names, source and size confirmed first).
2. **Unresolved ChatGPT draft.** The composer holds a draft not written by Claude ("W015 approved. Next W019 Napa Golden Hour…"). The owner decides: send it or discard it. The kit queue stays paused until then.
3. **K3 completion.** P028 needs C (entrance) and D (scene) painted before it can be imported.
4. **Per-kit measurement.** Measure seal [x, y, d] on A and door [x0, y0, x1, y1] on C; run `kit-intake-check.py` with them; every gate passes.
5. **Human review of overlays.** The owner, or a reviewer who did not make the art, confirms the overlays: seal on the seal, seam on the seam, nothing cropped.
6. **K6 hinge shift.** The A to B hinge displacement ChatGPT flagged must pass gate 2. If it fails, request a re-edit of B; do not warp it locally.
7. **Convert and set.** Convert to JPEG in `art/kits/<id>/`, set `status: "imported"` with the measured values, and re-run `tools/qa/lux-qa.py` against the real files.
8. **Open-envelope transition (B).** B is stored as `art.envelopeOpen` but stays **unwired**. The real open-envelope requirement remains held until a pair passes gates 2-5 and the owner approves the motion.
9. **Publishing.** Any republish of the preview, push or deploy needs separate owner approval.
