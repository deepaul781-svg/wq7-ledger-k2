// Unit checks for web/lux/drafts.js (fake storage, revisions, previews, replies). Run: node tools/qa/drafts-unit.cjs
const path = require("path");
const D = require(path.join(__dirname, "../../web/lux/drafts.js"));
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (detail !== undefined ? "  [" + JSON.stringify(detail) + "]" : "")); } };

let clock = Date.UTC(2026, 11, 10);
const A = D.memoryAdapter();
const S = D.createStore({ adapter: A, now: () => clock });
const c = S.create("european-chateau", "Our wedding");
ok("create returns a draft id", c.ok && D.patterns.ID.test(c.id), c);
ok("new draft listed with names", S.list().length === 1 && S.list()[0].names === "Avery & Jordan");
ok("new draft gets the synthetic households", S.get(c.id).guests.length === D.FIXTURE_GUESTS.length);

const d = S.get(c.id).head; d.a = "Charlotte"; d.b = "Oliver"; clock += 1000;
const s1 = S.save(c.id, d, "Our names");
ok("save creates revision 2", s1.ok && s1.rev === 2 && s1.changed);
ok("saving unchanged content adds no revision", S.save(c.id, d).changed === false && S.revisions(c.id).length === 2);
const bad = { ...d, a: " ", date: "2027-13-45" };
const sv = S.save(c.id, bad);
ok("invalid draft is refused with field errors", !sv.ok && sv.code === "invalid" && sv.errors.a && sv.errors.date, sv);
ok("refused save leaves the head untouched", S.get(c.id).head.a === "Charlotte");
ok("over-long field refused", S.save(c.id, { ...d, caption: "x".repeat(200) }).errors.caption);

for (let i = 0; i < 25; i++) { clock += 1000; S.save(c.id, { ...d, caption: "v" + i }); }
ok(`revisions capped at ${D.MAX_REVISIONS}`, S.revisions(c.id).length === D.MAX_REVISIONS, S.revisions(c.id).length);
ok("revisions listed newest first", S.revisions(c.id)[0].rev > S.revisions(c.id)[1].rev);
const oldest = S.revisions(c.id).slice(-1)[0].rev, oldCaption = S.revision(c.id, oldest).caption;
const rs = S.restore(c.id, oldest);
ok("restore an old revision makes a new head revision", rs.ok && S.get(c.id).head.caption === oldCaption && S.revisions(c.id)[0].note === `Restored revision ${oldest}`, [oldCaption, S.get(c.id).head.caption]);
ok("restore of a dropped revision is refused", S.restore(c.id, 1).code === "no-revision");

ok("missing id: get is null", S.get("d_zzzzzzzz") === null);
ok("malformed id rejected", S.get("../../etc") === null && S.save("<x>", d).code === "missing");

const pub = S.publish(c.id);
ok("publish gives a 12-char token", pub.ok && D.patterns.TOKEN.test(pub.token), pub);
ok("preview resolves ok with a snapshot", S.resolve(pub.token).status === "ok" && S.resolve(pub.token).preview.snapshot.a === "Charlotte");
clock += 1000; S.save(c.id, { ...S.get(c.id).head, a: "Lottie" });
ok("later edits do not change a published preview", S.resolve(pub.token).preview.snapshot.a === "Charlotte");
ok("preview is marked stale after edits", S.previews(c.id)[0].stale === true);
ok("unknown token is missing", S.resolve("abcdefabcdef").status === "missing");
ok("malformed token is invalid", S.resolve("<script>").status === "invalid" && S.resolve("").status === "invalid");

const r1 = S.reply(pub.token, "walker", { people: [{ name: "Tom Walker", go: { ceremony: true }, diet: "Vegetarian" }], song: "", msg: "See you there" });
ok("guest reply saved", r1.ok, r1);
ok("host sees the reply on the household", S.replies(c.id).find(h => h.id === "walker").reply.people[0].diet === "Vegetarian");
ok("reply for unknown household refused", S.reply(pub.token, "nobody", { people: [] }).code === "unknown-household");
ok("reply text is trimmed to limits", (S.reply(pub.token, "bennett", { people: [{ name: "x".repeat(500), go: {} }] }), S.getReply(pub.token, "bennett").people[0].name.length === 60));

S.revoke(pub.token);
ok("revoked preview reports revoked", S.resolve(pub.token).status === "revoked");
ok("no replies accepted on a revoked preview", S.reply(pub.token, "walker", { people: [] }).code === "revoked");
const pub2 = S.publish(c.id);
clock += (D.TTL_DAYS + 1) * 864e5;
ok("preview expires after the time limit", S.resolve(pub2.token).status === "expired");
ok("no replies accepted on an expired preview", S.reply(pub2.token, "walker", { people: [] }).code === "expired");

A.failWrites = true;
ok("storage failure on save is reported, head unchanged", S.save(c.id, { ...S.get(c.id).head, a: "Nope" }).code === "storage");
A.failWrites = false;
A.set("draft." + c.id, { garbage: true });
ok("corrupt record reads as missing, not a crash", S.get(c.id) === null && S.list().length === 0);

const c2 = S.create("royal-punjabi"); const p3 = S.publish(c2.id);
ok("remove deletes the draft", S.remove(c2.id).ok && S.get(c2.id) === null);
ok("removing a draft revokes its previews", S.resolve(p3.token).status === "revoked");
ok("removing twice reports missing", S.remove(c2.id).code === "missing");

/* ---------- host media (photo + music), synthetic bytes only ---------- */
{
  let t2 = Date.UTC(2026, 11, 11); const MA = D.memoryAdapter(), M = D.createStore({ adapter: MA, now: () => t2 });
  const url = (type, buf) => `data:${type};base64,${Buffer.from(buf).toString("base64")}`;
  const pad = (head, n) => Buffer.concat([Buffer.from(head), Buffer.alloc(Math.max(0, n - head.length), 7)]);
  const PNG = pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 400);
  const JPG = pad([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1], 300);
  const WAV = pad([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WAVEfmt ")], 500);
  const MP3 = pad([...Buffer.from("ID3"), 4, 0, 0, 0, 0, 0, 0, 0, 0], 500);
  const file = (name, type, buf) => ({ name, type, size: buf.length, dataUrl: url(type || "application/octet-stream", buf) });

  ok("media: PNG photo accepted, type from its bytes", D.checkMedia("photo", file("me.png", "image/png", PNG)).type === "image/png");
  ok("media: JPEG named .png is still read as JPEG", D.checkMedia("photo", file("me.png", "image/png", JPG)).type === "image/jpeg");
  ok("media: WAV and MP3 tracks accepted", D.checkMedia("music", file("t.wav", "audio/wav", WAV)).ok && D.checkMedia("music", file("t.mp3", "audio/mpeg", MP3)).ok);
  ok("media: type missing but extension known is accepted", D.checkMedia("music", file("t.mp3", "", MP3)).ok);
  ok("media: empty file refused", D.checkMedia("photo", { name: "e.png", type: "image/png", size: 0, dataUrl: "data:image/png;base64," }).code === "empty");
  ok("media: text file refused as unsupported", D.checkMedia("photo", file("notes.txt", "text/plain", Buffer.from("hello there, not a picture"))).code === "unsupported");
  ok("media: GIF refused as unsupported", D.checkMedia("photo", file("a.gif", "image/gif", pad([...Buffer.from("GIF89a")], 50))).code === "unsupported");
  ok("media: audio picked as a photo is refused as unsupported", D.checkMedia("photo", file("x.png", "image/png", WAV)).code === "unsupported");
  ok("media: PNG name with random bytes is corrupt", D.checkMedia("photo", file("fake.png", "image/png", Buffer.alloc(200, 65))).code === "corrupt");
  ok("media: broken data URL is corrupt", D.checkMedia("photo", { name: "a.png", type: "image/png", size: 10, dataUrl: "data:image/png;base64,@@@" }).code === "corrupt");
  const big = pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13], D.MEDIA.KINDS.photo.max + 1);
  ok("media: photo over the limit refused as too large", D.checkMedia("photo", file("big.png", "image/png", big)).code === "too-large");
  ok("media: claimed small size but large bytes still too large", D.checkMedia("photo", { ...file("big.png", "image/png", big), size: 10 }).code === "too-large");
  ok("media: unknown kind refused", D.checkMedia("video", file("a.png", "image/png", PNG)).code === "kind");
  ok("media: every refusal carries a friendly message", ["empty", "unsupported", "too-large", "corrupt", "quota", "storage"].every(c => D.mediaMessage(c, "photo").length > 10));

  const dr = M.create("AU101", "Media test"); let h = M.get(dr.id).head;
  const p1 = M.addMedia("photo", file("../../secret/me.png", "image/png", PNG));
  ok("media: addMedia stores a photo with an m_ id", p1.ok && D.patterns.MID.test(p1.id), p1);
  ok("media: file name is stripped of folders", M.mediaInfo(p1.id).name === "me.png");
  ok("media: info never carries the file data", !("dataUrl" in M.mediaInfo(p1.id)));
  ok("media: refused file is not stored", !M.addMedia("photo", file("n.txt", "text/plain", Buffer.from("nope nope nope"))).ok && M.mediaUsage() === url("image/png", PNG).length);
  t2 += 1000; h = { ...h, media: { photo: p1.id } };
  ok("media: saving a draft with a photo makes a revision", M.save(dr.id, h, "Added photo").rev === 2);
  ok("media: mediaFor resolves the saved photo", M.mediaFor(M.get(dr.id).head).photo.url.startsWith("data:image/png"));
  const p2 = M.addMedia("photo", file("new.jpg", "image/jpeg", JPG)), m1 = M.addMedia("music", file("song.wav", "audio/wav", WAV));
  t2 += 1000; M.save(dr.id, { ...h, media: { photo: p2.id, music: m1.id } }, "Replaced photo, added music");
  ok("media: replace keeps the old photo for history", M.mediaInfo(p1.id) && M.gc() === 0);
  ok("media: restoring revision 2 brings the first photo back", M.restore(dr.id, 2).ok && M.get(dr.id).head.media.photo === p1.id && !M.get(dr.id).head.media.music);
  const orphan = M.addMedia("music", file("o.mp3", "audio/mpeg", MP3));
  ok("media: grace period spares a recent unsaved pick", M.gc({ graceMs: 864e5 }) === 0 && M.mediaInfo(orphan.id));
  ok("media: keep protects an unsaved pick", M.gc({ keep: [orphan.id] }) === 0 && M.mediaInfo(orphan.id));
  ok("media: an unreferenced pick is cleaned up (cancel)", M.gc() === 1 && M.mediaInfo(orphan.id) === null);
  ok("media: bad reference refused by validation", M.save(dr.id, { ...M.get(dr.id).head, media: { photo: "../x" } }).errors.media);
  ok("media: unknown media slot refused", M.save(dr.id, { ...M.get(dr.id).head, media: { video: p1.id } }).errors.media);
  ok("media: inline data photos refused (kept separately)", M.save(dr.id, { ...M.get(dr.id).head, photos: ["data:image/png;base64,AAAA"] }).errors.media);
  const pv = M.publish(dr.id);
  ok("media: preview snapshot keeps the photo reference", pv.ok && M.resolve(pv.token).preview.snapshot.media.photo === p1.id);
  MA.del("media." + p1.id);
  ok("media: missing file reported, not a crash", M.mediaFor(M.get(dr.id).head).photo.missing === true);
  const pm = M.publish(dr.id);
  ok("media: publishing with a missing file is refused", pm.code === "missing-media" && pm.missing[0] === "photo", pm);
  t2 += 1000; M.save(dr.id, { ...M.get(dr.id).head, media: {} }, "Removed photo");
  ok("media: removing the photo allows publishing again", M.publish(dr.id).ok);
  MA.set("media." + p2.id, { id: p2.id, garbage: true });
  ok("media: corrupt stored record reads as missing", M.mediaInfo(p2.id) === null);

  const Q = D.createStore({ adapter: D.memoryAdapter(), now: () => t2 });
  const chunk = file("t.wav", "audio/wav", pad([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WAVEfmt ")], 1.2 * 1048576));
  const got = [1, 2, 3, 4].map(() => Q.addMedia("music", chunk).code || "ok");
  ok("media: store budget refuses once full (quota)", got.join() === "ok,ok,quota,quota", got);
  const QA = D.memoryAdapter(), Q2 = D.createStore({ adapter: QA, now: () => t2 }); QA.failWrites = true;
  ok("media: browser refusing the write reports quota", Q2.addMedia("photo", file("a.png", "image/png", PNG)).code === "quota");

  const R = D.createStore({ adapter: D.memoryAdapter(), now: () => t2 }), rd = R.create("AU101");
  const rp = R.addMedia("photo", file("a.png", "image/png", PNG)); R.save(rd.id, { ...R.get(rd.id).head, media: { photo: rp.id } });
  ok("media: deleting a draft deletes its files", R.remove(rd.id).ok && R.mediaInfo(rp.id) === null && R.mediaUsage() === 0);
}

/* ---------- host RSVP settings, guest checks, travel, icons ---------- */
{
  let t3 = Date.UTC(2026, 11, 11, 3); const CA = D.memoryAdapter(), K = D.createStore({ adapter: CA, now: () => t3, ttlDays: 400 });
  const dr = K.create("AU101", "Config"); const base = K.get(dr.id).head;
  const cfg = { ...base, rsvpBy: "2027-01-31",
    rsvp: { meals: ["Roast lamb", "Market fish", "Garden risotto (V)"], questions: [{ id: "qbus", type: "choice", label: "Will you take the shuttle?", options: ["Yes", "No"], required: true }, { id: "qwish", type: "text", label: "A wish for the couple", required: false }] },
    travel: { hotels: [{ name: "Harbour View Hotel", code: "LOCKIN-27", note: "Ask for the wedding rate" }], airport: "Sydney Airport is 25 minutes away.", transit: "Ferry to Circular Quay" },
    events: base.events.map((e, i) => i === 0 ? { ...e, icon: "rings", iconAlt: "Rings" } : e) };
  const sv = K.save(dr.id, cfg, "Settings");
  ok("config: meals, questions, travel and an icon save", sv.ok && sv.changed, sv);
  const bad = (patch, key) => { const r = K.save(dr.id, { ...cfg, ...patch }); return !r.ok && r.errors && r.errors[key]; };
  ok("config: more than 6 meals refused", bad({ rsvp: { ...cfg.rsvp, meals: ["a", "b", "c", "d", "e", "f", "g"] } }, "meals"));
  ok("config: duplicate meals refused", bad({ rsvp: { ...cfg.rsvp, meals: ["Fish", "fish"] } }, "meals"));
  ok("config: empty meal name refused", bad({ rsvp: { ...cfg.rsvp, meals: ["  "] } }, "meals"));
  ok("config: choice question needs two options", bad({ rsvp: { ...cfg.rsvp, questions: [{ id: "qa", type: "choice", label: "Pick", options: ["Only"] }] } }, "q.0"));
  ok("config: question without text refused", bad({ rsvp: { ...cfg.rsvp, questions: [{ id: "qa", type: "text", label: " " }] } }, "q.0"));
  ok("config: unknown question type refused", bad({ rsvp: { ...cfg.rsvp, questions: [{ id: "qa", type: "file", label: "Upload" }] } }, "q.0"));
  ok("config: duplicate question ids refused", bad({ rsvp: { ...cfg.rsvp, questions: [{ id: "qa", type: "text", label: "A" }, { id: "qa", type: "text", label: "B" }] } }, "q.1"));
  ok("config: more than 5 questions refused", bad({ rsvp: { ...cfg.rsvp, questions: Array.from({ length: 6 }, (_, i) => ({ id: "q" + i, type: "text", label: "Q" + i })) } }, "questions"));
  ok("config: booking code with spaces or symbols refused", bad({ travel: { ...cfg.travel, hotels: [{ name: "Inn", code: "AB 12<" }] } }, "hotel.0"));
  ok("config: hotel without a name refused", bad({ travel: { ...cfg.travel, hotels: [{ name: "", code: "X1" }] } }, "hotel.0"));
  ok("config: more than 4 hotels refused", bad({ travel: { hotels: Array.from({ length: 5 }, (_, i) => ({ name: "H" + i })) } }, "hotels"));
  ok("config: over-long airport note refused", bad({ travel: { ...cfg.travel, airport: "x".repeat(300) } }, "airport"));
  ok("config: unknown built-in icon refused", bad({ events: cfg.events.map((e, i) => i ? e : { ...e, icon: "rocket" }) }, "icon.0"));
  ok("config: custom icon without a description refused", bad({ events: cfg.events.map((e, i) => i ? e : { ...e, icon: "m_abcdefghij", iconAlt: "" }) }, "icon.0"));
  ok("config: bad reply-by date refused", bad({ rsvpBy: "31/01/2027" }, "rsvpBy"));
  ok("config: settings survive a reload of the store", (() => { const K2 = D.createStore({ adapter: CA, now: () => t3 }), h = K2.get(dr.id).head; return h.rsvp.meals.length === 3 && h.travel.hotels[0].code === "LOCKIN-27" && h.events[0].icon === "rings"; })());
  ok("config: restoring revision 1 drops the settings", K.restore(dr.id, 1).ok && !K.get(dr.id).head.rsvp && K.restore(dr.id, 2).ok && K.get(dr.id).head.rsvp.meals.length === 3);

  ok("plus-one: off by default", K.get(dr.id).guests.every(g => !g.plusOne));
  ok("plus-one: host switches it on for one household", K.setPlusOne(dr.id, "walker", true).ok && K.get(dr.id).guests.find(g => g.id === "walker").plusOne && !K.get(dr.id).guests.find(g => g.id === "bennett").plusOne);
  ok("plus-one: unknown household refused", K.setPlusOne(dr.id, "nobody", true).code === "unknown-household" && K.setPlusOne("d_zzzzzzzz", "walker", true).code === "missing");
  const pv = K.publish(dr.id), tk = pv.token;
  const Hw = K.resolve(tk).preview.guests.find(g => g.id === "walker");
  const good = { people: [{ name: "Tom Walker", go: { main: true }, meal: "Roast lamb" }, { name: "Jess Walker", go: {}, meal: "" }], plusOne: { name: "Sam Lee", meal: "Market fish", go: { main: true } }, answers: { qbus: "Yes", qwish: "Be happy" }, song: "", msg: "" };
  const now = Date.UTC(2027, 0, 10);
  ok("guest: a complete reply passes", D.checkReply(cfg, Hw, good, now).ok);
  const e1 = D.checkReply(cfg, Hw, { ...good, people: [{ name: "Tom", go: { main: true } }] }, now);
  ok("guest: attending without a meal is refused", !e1.ok && e1.errors["meal.0"], e1.errors);
  ok("guest: not attending needs no meal", D.checkReply(cfg, Hw, { ...good, people: [{ name: "Jess", go: {} }] }, now).ok);
  ok("guest: a meal the host didn't offer is refused", D.checkReply(cfg, Hw, { ...good, people: [{ name: "Tom", go: { main: true }, meal: "Lobster" }] }, now).errors["meal.0"]);
  ok("guest: plus-one needs a name and a meal", (r => r.errors["plus.name"] && r.errors["plus.meal"])(D.checkReply(cfg, Hw, { ...good, plusOne: { name: " ", meal: "" } }, now)));
  const Hb = K.resolve(tk).preview.guests.find(g => g.id === "bennett");
  ok("guest: plus-one refused when the host hasn't allowed one", D.checkReply(cfg, Hb, good, now).errors.plus);
  ok("guest: required question must be answered", D.checkReply(cfg, Hw, { ...good, answers: {} }, now).errors["q.qbus"]);
  ok("guest: choice answer must be one of the options", D.checkReply(cfg, Hw, { ...good, answers: { qbus: "Maybe" } }, now).errors["q.qbus"]);
  ok("guest: optional question may be left blank", D.checkReply(cfg, Hw, { ...good, answers: { qbus: "No" } }, now).ok);
  ok("guest: over-long text answer refused", D.checkReply(cfg, Hw, { ...good, answers: { qbus: "No", qwish: "x".repeat(250) } }, now).errors["q.qwish"]);
  ok("guest: answers to unknown questions are dropped", D.checkReply(cfg, Hw, { ...good, answers: { qbus: "No", qhack: "<script>" } }, now).value.answers.qhack === undefined);
  ok("guest: replies close after the reply-by date", D.checkReply(cfg, Hw, good, Date.UTC(2027, 1, 2)).code === "closed");
  t3 = Date.UTC(2027, 0, 10);
  ok("store: a valid reply is kept with meal, plus-one and answers", K.reply(tk, "walker", good).ok && (r => r.people[0].meal === "Roast lamb" && r.plusOne.name === "Sam Lee" && r.answers.qbus === "Yes")(K.getReply(tk, "walker")));
  ok("store: an invalid reply is refused with field errors", (r => r.code === "invalid" && r.errors["meal.0"])(K.reply(tk, "walker", { ...good, people: [{ name: "Tom", go: { main: true } }] })));
  ok("store: host sees plus-one status and the reply", (h => h.plusOne && h.reply.plusOne.meal === "Market fish")(K.replies(dr.id).find(h => h.id === "walker")));
  t3 = Date.UTC(2027, 1, 3);
  ok("store: replies refused after the deadline", K.reply(tk, "walker", good).code === "closed");
  ok("store: switching plus-one off later doesn't change a shared preview", (K.setPlusOne(dr.id, "walker", false), K.resolve(tk).preview.guests.find(g => g.id === "walker").plusOne === true));

  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]), Buffer.alloc(300, 3)]);
  const f = (n, t, b) => ({ name: n, type: t, size: b.length, dataUrl: `data:${t};base64,${b.toString("base64")}` });
  ok("icon: PNG icon accepted", K.addMedia("icon", f("rings.png", "image/png", png)).ok);
  ok("icon: JPEG icon refused (PNG or WebP only)", K.addMedia("icon", f("x.jpg", "image/jpeg", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]))).code === "unsupported");
  ok("icon: SVG icon refused", K.addMedia("icon", f("x.svg", "image/svg+xml", Buffer.from("<svg onload=alert(1)></svg>"))).code === "unsupported");
  ok("icon: over 200 KB refused", K.addMedia("icon", f("big.png", "image/png", Buffer.concat([png, Buffer.alloc(210 * 1024)]))).code === "too-large");
  const ic = K.addMedia("icon", f("dance.png", "image/png", png)); t3 += 1000;
  const evs = K.get(dr.id).head.events.map((e, i) => i === 0 ? { ...e, icon: ic.id, iconAlt: "Dancing shoes" } : e);
  ok("icon: custom icon with a description saves and resolves", K.save(dr.id, { ...K.get(dr.id).head, events: evs }).ok && K.mediaInfo(ic.id).kind === "icon");
  ok("icon: kept while a revision uses it", K.gc() >= 0 && K.mediaInfo(ic.id) !== null);
  ok("icon: iconsFor resolves it with its description", (m => m.url.startsWith("data:image/png") && m.alt === "Dancing shoes")(K.iconsFor(K.get(dr.id).head)[K.get(dr.id).head.events[0].id]));
  CA.del("media." + ic.id);
  ok("icon: a missing icon file reports missing with its text fallback", (m => m.missing && m.alt === "Dancing shoes")(K.iconsFor(K.get(dr.id).head)[K.get(dr.id).head.events[0].id]));
}

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
