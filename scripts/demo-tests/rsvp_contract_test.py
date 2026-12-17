"""RSVP contract test: the demo's real payloads, the JSON schema, and invite_rsvp in a local Postgres.

Usage: python3 rsvp_contract_test.py <web dir>      (needs a local Postgres with schema.sql + invites.sql applied;
       PSQL env var, default: psql -h /tmp -p 5499 -U postgres -d lkc)
"""
import asyncio, functools, http.server, json, os, shlex, subprocess, sys, threading
import jsonschema
from playwright.async_api import async_playwright

WEB = sys.argv[1]; PORT = 8793; BASE = f"http://127.0.0.1:{PORT}/demo/guest.html"
PSQL = shlex.split(os.environ.get("PSQL", "psql -h /tmp -p 5499 -U postgres -d lkc"))
SCHEMA = json.load(open(os.path.join(os.path.dirname(__file__), "../../docs/rsvp-contract.schema.json")))
FAILS = []
def check(n, ok, d=""):
    print(f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d else ''}", flush=True)
    if not ok: FAILS.append(n)

def sql(q, **vars):
    args = PSQL + ["-v", "ON_ERROR_STOP=1", "-At", "-q"] + sum([["-v", f"{k}={v}"] for k, v in vars.items()], []) + ["-c", q] if not vars else \
           PSQL + ["-v", "ON_ERROR_STOP=1", "-At", "-q"] + sum([["-v", f"{k}={v}"] for k, v in vars.items()], [])
    r = subprocess.run(args, input=None if not vars else q, capture_output=True, text=True)
    return r.returncode, (r.stdout.strip() or r.stderr.strip())

def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

async def capture():
    calls = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); c = await b.new_context(**p.devices["Pixel 7"]); pg = await c.new_page()
        await pg.goto(BASE + "?open=1"); await pg.wait_for_function("window.__lkOpened === true")
        await pg.check("input[name=att][value=yes]"); await pg.select_option("#f-count", "2")
        for d in ("Vegetarian", "Gluten free"): await pg.check(f"input[name=diet][value='{d}']", force=True)
        await pg.fill("#f-diet", "No shellfish"); await pg.fill("#f-song", "September"); await pg.fill("#f-note", "Can't wait!")
        await pg.click("#send"); await pg.wait_for_selector("#replyCard"); calls.append(await pg.evaluate("window.__lkLastCall"))
        await pg.click("#edit"); await pg.check("input[name=att][value=no]"); await pg.fill("#f-note", "Sorry, overseas.")
        await pg.click("#send"); await pg.wait_for_selector("#replyCard"); calls.append(await pg.evaluate("window.__lkLastCall"))
        tok = await pg.evaluate("JSON.parse(localStorage.getItem('lk.tok.mia-theo-2027'))")
        await b.close()
    return calls, tok

async def main():
    threading.Thread(target=serve, daemon=True).start(); await asyncio.sleep(.4)
    calls, tok = await capture()
    check("demo produced two invite_rsvp calls (send, then edit)", len(calls) == 2 and all(c and c["fn"] == "invite_rsvp" for c in calls))
    check("guest token is 32 hex characters and kept for the edit", len(tok) == 32 and calls[0]["args"]["p_guest_token"] == calls[1]["args"]["p_guest_token"] == tok)
    for i, c in enumerate(calls):
        try: jsonschema.validate(c["args"]["p"], SCHEMA); check(f"payload {i+1} matches docs/rsvp-contract.schema.json", True, json.dumps(c["args"]["p"]))
        except jsonschema.ValidationError as e: check(f"payload {i+1} matches schema", False, e.message)
    bad = dict(calls[1]["args"]["p"], party_size=2)
    try: jsonschema.validate(bad, SCHEMA); check("schema rejects a decline with guests", False)
    except jsonschema.ValidationError: check("schema rejects a decline with guests", True)

    rc, out = sql("select public.create_invite('{\"names\":\"Mia & Theo\",\"rsvp_by\":\"2027-02-20\",\"rsvp\":{\"max_guests\":2}}'::jsonb)")
    check("local Postgres: create_invite", rc == 0, out); inv = json.loads(out)
    slug, host = inv["slug"], inv["host_token"]
    for i, c in enumerate(calls):
        rc, out = sql("select public.invite_rsvp(:'s', :'t', :'p'::jsonb)", s=slug, t=c["args"]["p_guest_token"], p=json.dumps(c["args"]["p"]))
        check(f"local Postgres: invite_rsvp accepts payload {i+1}", rc == 0 and '"ok": true' in out, out)
        if i == 0:
            rc, row = sql("select json_build_object('n',name,'a',attending,'ps',party_size,'d',diet,'do',diet_other,'s',song,'note',note) from public.invite_rsvps r join public.invites i on i.id=r.invite_id where i.slug=:'s'", s=slug)
            r = json.loads(row)
            check("stored reply matches what the guest entered", r == {"n": "Priya Sharma", "a": True, "ps": 2, "d": ["Vegetarian", "Gluten free"], "do": "No shellfish", "s": "September", "note": "Can't wait!"}, r)
    rc, out = sql("select json_build_object('rows',count(*),'att',bool_and(attending),'ps',max(party_size),'note',max(note)) from public.invite_rsvps r join public.invites i on i.id=r.invite_id where i.slug=:'s'", s=slug)
    r = json.loads(out)
    check("edit updated the same row (one reply, now declined, 0 guests)", r == {"rows": 1, "att": False, "ps": 0, "note": "Sorry, overseas."}, r)
    rc, out = sql("select public.host_invite(:'s', :'h')->'rsvps'", s=slug, h=host)
    check("host_invite shows the reply to the host", rc == 0 and '"attending": false' in out and "Priya Sharma" in out)
    # clamp, name and token rules
    rc, out = sql("select public.invite_rsvp(:'s', :'t', '{\"name\":\"Sam\",\"attending\":true,\"party_size\":9}'::jsonb)", s=slug, t="b" * 32)
    rc2, ps = sql("select party_size from public.invite_rsvps r join public.invites i on i.id = r.invite_id where i.slug = :'s' and r.name = 'Sam'", s=slug)
    check("server clamps party size to max_guests", rc == 0 and ps == "2", ps)
    rc, out = sql("select public.invite_rsvp(:'s', :'t', '{\"name\":\"   \",\"attending\":true}'::jsonb)", s=slug, t="c" * 32)
    check("server refuses an empty name with the guest-facing message", rc != 0 and "Please add your name" in out)
    rc, out = sql("select public.invite_rsvp(:'s', 'short', '{\"name\":\"Al\",\"attending\":true}'::jsonb)", s=slug)
    check("server refuses a short guest token", rc != 0 and "refresh the page" in out)
    # deadline: yesterday closed, today still open (Melbourne), unknown tz falls back
    rc, out = sql("select public.create_invite(jsonb_build_object('names','A & B','rsvp_by',to_char((now() at time zone 'Australia/Melbourne')::date - 1,'YYYY-MM-DD')))->>'slug'")
    rc, out = sql("select public.invite_rsvp(:'s', :'t', '{\"name\":\"Late\",\"attending\":true,\"party_size\":1}'::jsonb)", s=out, t="d" * 32)
    check("server closes replies after the rsvp_by day", rc != 0 and "Replies have closed" in out, out.splitlines()[0][:80])
    rc, out = sql("select public.create_invite(jsonb_build_object('names','A & B','tz','Not/AZone','rsvp_by',to_char((now() at time zone 'Australia/Melbourne')::date,'YYYY-MM-DD')))->>'slug'")
    rc, out = sql("select public.invite_rsvp(:'s', :'t', '{\"name\":\"OnTime\",\"attending\":true,\"party_size\":1}'::jsonb)", s=out, t="e" * 32)
    check("server still accepts on the rsvp_by day (unknown tz falls back to Melbourne)", rc == 0, out)
    print(f"\n{'FAILED: ' + ', '.join(FAILS) if FAILS else 'all contract checks passed'}")
    sys.exit(1 if FAILS else 0)

asyncio.run(main())
