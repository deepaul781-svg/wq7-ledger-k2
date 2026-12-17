# Guest demo checks (local only)

All of these run on a local checkout with no hosted jobs, keys or paid services. They exercise `web/demo/guest.html`.

| Suite | Engine | What it covers |
| --- | --- | --- |
| `guest_demo_test.py` | Chromium (Playwright, Pixel 7 profile) | Open, details, RSVP send, reload, edit, reduced motion, missing film, no audio, blocked storage, failed send and retry, no-name links, deadline, slow 3G, offline, fast mode |
| `a11y_layout_test.py` | Chromium | Keyboard and focus order, focus rings, axe-core (WCAG 2.2 AA plus best practice) in 5 states, reduced motion, audio blocked/working, calendar download and blocked, RSVP repeated failure, 8 device layouts |
| `webkitgtk_smoke.py` | WebKitGTK MiniBrowser (Safari's engine family) via Selenium | The guest flow, the Safari clipping fix, tap latency, axe in WebKit, failure recovery, reduced motion (page setting), small and landscape windows |
| `rsvp_contract_test.py` | Chromium + local PostgreSQL 16 | Demo payloads against `docs/rsvp-contract.schema.json` and the real `invite_rsvp` SQL |

```sh
# one-time tools (free, no sign-up)
pip install --break-system-packages playwright selenium jsonschema && python3 -m playwright install chromium
apt-get install -y webkit2gtk-driver xvfb postgresql-16
(mkdir -p /tmp/nm && cd /tmp/nm && npm i axe-core)

BROWSERS=chromium python3 scripts/demo-tests/guest_demo_test.py web /tmp/ev
AXE=/tmp/nm/node_modules/axe-core/axe.min.js python3 scripts/demo-tests/a11y_layout_test.py web /tmp/a11y
xvfb-run -a python3 scripts/demo-tests/webkitgtk_smoke.py web /tmp/wk
# contract: a local database with supabase/schema.sql then supabase/invites.sql applied (stub roles anon,
# authenticated, service_role and schemas extensions, storage(buckets), auth first)
PSQL="psql -h /tmp -p 5499 -U postgres -d lkc" python3 scripts/demo-tests/rsvp_contract_test.py web
```

Not covered here: real iPhones and iPads, Safari on iOS, Firefox (its download is blocked in this workspace), the system reduced-motion setting inside WebKit (WebDriver can't set it, so the page's own setting is used), and screen readers (VoiceOver, TalkBack).

## Cinematic player: keyboard, reduced motion and blocked audio/calendar (all five templates)

`film_fallback_test.py` (Chromium) runs `web/demo/film.html` for every sample in `samples.js` at 390x844 and 1180x820, on 127.0.0.1 only (any other host is refused and must not be requested; the Google Calendar link is checked, never followed):
reduced-motion keyboard opening with no animation, transition or script animation from the key press on and no envelope or gate scene; reduced motion while `samples.js` loads 300 ms late; the music button by keyboard; Add to calendar by keyboard (`<slug>.ics`, fallback link, next Tab stop); calendar blocked; no Web Audio; audio blocked; music and calendar failing together.

```sh
python3 scripts/demo-tests/film_fallback_test.py web /tmp/ff
```

Known failure at f0a6a9a (an app finding, left unfixed because that QA task excluded web changes): with the system reduced-motion setting, the envelope screen's breathe, sheen and ring animations run until the player script applies it, which a slow `samples.js` makes visible. The 10 "slow connection" checks fail until the motion setting is applied before first paint.
