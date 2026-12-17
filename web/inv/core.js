/* LockIn Invites shared code: API, languages, occasions, section types, classic themes. */
(function () {
  const C = window.LOCKIN_CONFIG || {};
  const LIVE = !!C.SUPABASE_URL;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const randHex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
  const guestToken = () => { let t = store.get("lk_guest"); if (!t) { t = randHex(16); store.set("lk_guest", t); } return t; };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = u => /^https:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "";

  const net = p => p.catch(() => { throw new Error("Couldn't reach LockIn. Check your internet connection and try again."); });
  async function rpc(fn, args) {
    if (!LIVE) throw new Error("The database is not connected yet.");
    const r = await net(fetch(`${C.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: C.SUPABASE_ANON_KEY, Authorization: `Bearer ${C.SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(args)
    }));
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error((d && (d.message || d.hint)) || "Something went wrong. Please try again.");
    return d;
  }
  async function fn(name, body) {
    if (!LIVE) throw new Error("The database is not connected yet.");
    const r = await net(fetch(`${C.SUPABASE_URL}/functions/v1/${name}`, {
      method: "POST",
      headers: { apikey: C.SUPABASE_ANON_KEY, Authorization: `Bearer ${C.SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }));
    const d = await r.json().catch(() => null);
    if (!r.ok || (d && d.error)) throw new Error((d && d.error) || `The AI painter is not available yet (${r.status}).`);
    return d;
  }
  const api = {
    listThemes: occ => rpc("list_themes", { p_occasion: occ || null }),
    getTheme: id => rpc("get_theme", { p_id: id }),
    createInvite: (data, theme) => rpc("create_invite", { p: data, p_theme: theme || null }),
    updateInvite: (slug, token, data, theme) => rpc("update_invite", { p_slug: slug, p_host_token: token, p: data, p_theme: theme || null }),
    getInvite: (slug, ref) => rpc("get_invite", { p_slug: slug, p_guest_token: guestToken(), p_guest_ref: ref == null ? null : ref }),
    rsvp: (slug, p) => rpc("invite_rsvp", { p_slug: slug, p_guest_token: guestToken(), p }),
    host: (slug, token) => rpc("host_invite", { p_slug: slug, p_host_token: token }),
    remove: (slug, token) => rpc("delete_invite", { p_slug: slug, p_host_token: token }),
    paint: body => fn("paint-theme", body),
    themeStatus: id => fn("theme-status", { id })
  };

  /* ---------- languages for the guest screens ---------- */
  const L = {
    en: { tap: "Tap the seal to open", dear: "Dear", days: "Days", hours: "Hours", minutes: "Minutes", seconds: "Seconds", scroll: "Scroll",
      rsvp: "RSVP", replyBy: "Kindly reply by", name: "Full name", phone: "Phone number", email: "Email", attend: "Will you attend?", yes: "Joyfully accept", no: "Regretfully decline",
      guests: "Number of guests (including you)", diet: "Any food allergies or dietary needs?", dietOther: "Other allergies or needs", meal: "Which main course would you like?", song: "Song request for the dance floor",
      note: "A note for the hosts", send: "Send RSVP", sent: "Thank you! Your reply has been sent.", sentYes: "You're locked in! We can't wait to celebrate with you.", sentNo: "Thank you for letting us know. You'll be missed.",
      update: "Update my reply", already: "You have already replied. You can change your answer below.", directions: "Get directions", maps: "Open in Google Maps", calendar: "Add to calendar",
      women: "Women", men: "Men", colours: "Suggested colours", made: "Made with LockIn Invites", today: "Today is the day!", chapter: "Chapter", going: "guests are coming", fill: "Please fill in your name.",
      dietOpts: ["Vegetarian", "Vegan", "Gluten-free", "Lactose-free", "Nut allergy", "Seafood allergy", "Halal", "No beef"] },
    hi: { tap: "खोलने के लिए मुहर पर टैप करें", dear: "प्रिय", days: "दिन", hours: "घंटे", minutes: "मिनट", seconds: "सेकंड", scroll: "नीचे देखें",
      rsvp: "आपका जवाब", replyBy: "कृपया इस तारीख़ तक जवाब दें", name: "पूरा नाम", phone: "फ़ोन नंबर", email: "ईमेल", attend: "क्या आप आएँगे?", yes: "ज़रूर आएँगे", no: "माफ़ कीजिए, नहीं आ पाएँगे",
      guests: "कुल मेहमान (आप सहित)", diet: "कोई एलर्जी या खान-पान की ज़रूरत?", dietOther: "अन्य एलर्जी या ज़रूरतें", meal: "आप कौन सा मुख्य भोजन लेंगे?", song: "डांस फ़्लोर के लिए गाने की फ़रमाइश",
      note: "मेज़बानों के लिए संदेश", send: "जवाब भेजें", sent: "धन्यवाद! आपका जवाब भेज दिया गया है।", sentYes: "बहुत ख़ुशी हुई! आपके साथ जश्न का इंतज़ार है।", sentNo: "बताने के लिए धन्यवाद। आपकी कमी खलेगी।",
      update: "जवाब बदलें", already: "आप जवाब दे चुके हैं। नीचे बदल सकते हैं।", directions: "रास्ता देखें", maps: "Google Maps में खोलें", calendar: "कैलेंडर में जोड़ें",
      women: "महिलाएँ", men: "पुरुष", colours: "सुझाए गए रंग", made: "LockIn Invites से बनाया गया", today: "आज ही वह दिन है!", chapter: "अध्याय", going: "मेहमान आ रहे हैं", fill: "कृपया अपना नाम लिखें।",
      dietOpts: ["शाकाहारी", "वीगन", "ग्लूटेन-फ़्री", "लैक्टोज़-फ़्री", "मेवे से एलर्जी", "सी-फ़ूड से एलर्जी", "हलाल", "बीफ़ नहीं"] },
    pa: { tap: "ਖੋਲ੍ਹਣ ਲਈ ਮੋਹਰ 'ਤੇ ਟੈਪ ਕਰੋ", dear: "ਪਿਆਰੇ", days: "ਦਿਨ", hours: "ਘੰਟੇ", minutes: "ਮਿੰਟ", seconds: "ਸਕਿੰਟ", scroll: "ਹੇਠਾਂ ਵੇਖੋ",
      rsvp: "ਤੁਹਾਡਾ ਜਵਾਬ", replyBy: "ਕਿਰਪਾ ਕਰਕੇ ਇਸ ਤਾਰੀਖ਼ ਤੱਕ ਜਵਾਬ ਦਿਓ", name: "ਪੂਰਾ ਨਾਮ", phone: "ਫ਼ੋਨ ਨੰਬਰ", email: "ਈਮੇਲ", attend: "ਕੀ ਤੁਸੀਂ ਆਓਗੇ?", yes: "ਜ਼ਰੂਰ ਆਵਾਂਗੇ", no: "ਮਾਫ਼ ਕਰਨਾ, ਨਹੀਂ ਆ ਸਕਾਂਗੇ",
      guests: "ਕੁੱਲ ਮਹਿਮਾਨ (ਤੁਹਾਡੇ ਸਮੇਤ)", diet: "ਕੋਈ ਐਲਰਜੀ ਜਾਂ ਖਾਣ-ਪੀਣ ਦੀ ਲੋੜ?", dietOther: "ਹੋਰ ਐਲਰਜੀ ਜਾਂ ਲੋੜਾਂ", meal: "ਤੁਸੀਂ ਕਿਹੜਾ ਮੁੱਖ ਖਾਣਾ ਲਓਗੇ?", song: "ਡਾਂਸ ਫ਼ਲੋਰ ਲਈ ਗੀਤ ਦੀ ਫ਼ਰਮਾਇਸ਼",
      note: "ਮੇਜ਼ਬਾਨਾਂ ਲਈ ਸੁਨੇਹਾ", send: "ਜਵਾਬ ਭੇਜੋ", sent: "ਧੰਨਵਾਦ! ਤੁਹਾਡਾ ਜਵਾਬ ਭੇਜ ਦਿੱਤਾ ਗਿਆ ਹੈ।", sentYes: "ਬਹੁਤ ਖ਼ੁਸ਼ੀ ਹੋਈ! ਤੁਹਾਡੇ ਨਾਲ ਜਸ਼ਨ ਦੀ ਉਡੀਕ ਹੈ।", sentNo: "ਦੱਸਣ ਲਈ ਧੰਨਵਾਦ। ਤੁਹਾਡੀ ਕਮੀ ਮਹਿਸੂਸ ਹੋਵੇਗੀ।",
      update: "ਜਵਾਬ ਬਦਲੋ", already: "ਤੁਸੀਂ ਜਵਾਬ ਦੇ ਚੁੱਕੇ ਹੋ। ਹੇਠਾਂ ਬਦਲ ਸਕਦੇ ਹੋ।", directions: "ਰਸਤਾ ਵੇਖੋ", maps: "Google Maps ਵਿੱਚ ਖੋਲ੍ਹੋ", calendar: "ਕੈਲੰਡਰ ਵਿੱਚ ਜੋੜੋ",
      women: "ਔਰਤਾਂ", men: "ਮਰਦ", colours: "ਸੁਝਾਏ ਰੰਗ", made: "LockIn Invites ਨਾਲ ਬਣਾਇਆ", today: "ਅੱਜ ਉਹ ਦਿਨ ਹੈ!", chapter: "ਅਧਿਆਇ", going: "ਮਹਿਮਾਨ ਆ ਰਹੇ ਹਨ", fill: "ਕਿਰਪਾ ਕਰਕੇ ਆਪਣਾ ਨਾਮ ਲਿਖੋ।",
      dietOpts: ["ਸ਼ਾਕਾਹਾਰੀ", "ਵੀਗਨ", "ਗਲੂਟਨ-ਫ਼ਰੀ", "ਲੈਕਟੋਜ਼-ਫ਼ਰੀ", "ਮੇਵਿਆਂ ਤੋਂ ਐਲਰਜੀ", "ਸੀ-ਫ਼ੂਡ ਤੋਂ ਐਲਰਜੀ", "ਹਲਾਲ", "ਬੀਫ਼ ਨਹੀਂ"] }
  };
  const LANGS = [["en", "English"], ["hi", "हिन्दी (Hindi)"], ["pa", "ਪੰਜਾਬੀ (Punjabi)"]];

  /* ---------- section types ---------- */
  const BLOCKS = {
    countdown: { label: "Countdown", fields: [["title", "Heading", "text"], ["text", "Line under it", "text"]] },
    story: { label: "Our story", fields: [["title", "Heading", "text"], ["text", "Your story", "area"], ["photo", "Photo link (https://…)", "text"]] },
    schedule: { label: "Schedule / timeline", fields: [["title", "Heading", "text"], ["text", "One per line. Start a new day with  Day: Saturday . Then  4:00 pm | Ceremony | Under the oaks", "area"]] },
    venue: { label: "Venue & map", fields: [["title", "Heading", "text"], ["name", "Venue name", "text"], ["address", "Address", "text"], ["text", "Description", "area"]] },
    dress: { label: "Dress code", fields: [["title", "Heading", "text"], ["text", "Dress code", "text"], ["women", "Ideas for women", "text"], ["men", "Ideas for men", "text"], ["colours", "Suggested colours (comma separated, e.g. #e8d9c4, sage)", "text"]] },
    menu: { label: "Menu", fields: [["title", "Heading", "text"], ["text", "One per line.  — Entrée —  starts a course.  Dish | description", "area"]] },
    transport: { label: "Transport & parking", fields: [["title", "Heading", "text"], ["text", "Details", "area"]] },
    hotels: { label: "Where to stay", fields: [["title", "Heading", "text"], ["text", "One per line:  Name | distance | note | https://link", "area"]] },
    gifts: { label: "Gifts / registry", fields: [["title", "Heading", "text"], ["text", "Message", "area"], ["link", "Registry link (https://…)", "text"]] },
    faq: { label: "FAQ", fields: [["title", "Heading", "text"], ["text", "One per line:  Question? | Answer", "area"]] },
    gallery: { label: "Photo gallery", fields: [["title", "Heading", "text"], ["text", "Photo links, one per line (https://…)", "area"]] },
    things: { label: "Things to do", fields: [["title", "Heading", "text"], ["text", "One per line:  Place | note | https://link", "area"]] },
    boarding: { label: "Boarding pass", fields: [["title", "Heading", "text"], ["from", "From (e.g. ADL Adelaide)", "text"], ["to", "To (e.g. DPS Bali)", "text"], ["text", "Travel note", "area"]] },
    destination: { label: "Destination guide", fields: [["title", "Heading", "text"], ["text", "About the destination", "area"]] },
    custom: { label: "Custom text", fields: [["title", "Heading", "text"], ["text", "Text", "area"]] }
  };

  const OCCASIONS = [
    ["wedding", "Wedding"], ["engagement", "Engagement"], ["sangeet", "Sangeet / Mehndi"], ["birthday", "Birthday"], ["kids", "Kids party"], ["baby", "Baby shower"],
    ["bridal", "Bridal shower"], ["anniversary", "Anniversary"], ["diwali", "Diwali"], ["eid", "Eid"], ["christmas", "Christmas"], ["nye", "New Year's Eve"],
    ["cup", "Melbourne Cup"], ["footy", "Footy finals"], ["bbq", "Backyard BBQ"], ["housewarming", "Housewarming"], ["graduation", "Graduation"], ["quince", "Quinceañera"], ["corporate", "Corporate event"]
  ];

  function iso(d) { const p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
  function starter(occ) {
    const t = new Date(); t.setMonth(t.getMonth() + 4); t.setDate(20); const r = new Date(t); r.setDate(r.getDate() - 35);
    const wed = ["wedding", "engagement", "sangeet", "anniversary"].includes(occ);
    const base = {
      occasion: occ, lang: "en", intro: wed ? "Together with their families" : "You are invited to celebrate",
      names: wed ? "Priya & Arjun" : occ === "birthday" ? "Ava" : "The Aulakh family",
      title: wed ? "invite you to celebrate their wedding" : occ === "birthday" ? "is turning 30" : "would love you to join us",
      date: iso(t), time: "16:00", rsvp_by: iso(r), closing: "We can't wait to celebrate with you", music: { track: 2, url: "" },
      chapters: true,
      rsvp: { phone: true, email: false, max_guests: 4, diet: true, meals: wed ? ["Lamb", "Barramundi", "Vegetarian"] : [], song: true, question: "", note: true },
      guests: [],
      blocks: [
        { type: "countdown", on: true, title: "Counting down", text: "Every day brings us closer" },
        { type: "story", on: wed, title: "Our story", text: "We met at a friend's Diwali party in 2019 and have been dancing ever since. Now we can't wait to celebrate with the people we love most.", photo: "" },
        { type: "schedule", on: true, title: "The day", text: "Day: Saturday\n4:00 pm | Ceremony | Under the old oaks\n5:30 pm | Canapés & drinks | On the lawn\n7:00 pm | Dinner & dancing | In the ballroom" },
        { type: "venue", on: true, title: "Where", name: "Carrick Hill", address: "46 Carrick Hill Drive, Springfield SA 5062", text: "A 1930s manor house with English gardens at the foot of the Adelaide Hills." },
        { type: "dress", on: true, title: "What to wear", text: "Garden formal", women: "Flowing dresses or a beautiful saree; block heels for the lawn", men: "Light suits in sage, oat or sky blue", colours: "#f3ead8, #d5e6d9, #cfe1ef, #e9dfd0" },
        { type: "menu", on: wed, title: "At the table", text: "— To begin —\nRoasted pumpkin soup | sage and pepitas\n— The main —\nSlow-roast lamb | rosemary potatoes\nBarramundi | lemon butter\n— Dessert —\nPavlova | summer berries" },
        { type: "transport", on: false, title: "Getting there", text: "Free parking on site. A shuttle leaves the city at 3:15 pm." },
        { type: "hotels", on: false, title: "Where to stay", text: "Mayfair Hotel | 15 min | Use code LOCKIN for 10% off | https://www.example.com\nThe Playford | 12 min | Walk to the tram |" },
        { type: "gifts", on: wed, title: "Gifts", text: "Your presence is the greatest gift. If you wish to give, a wishing well will be at the reception.", link: "" },
        { type: "faq", on: true, title: "Good to know", text: "Can I bring my kids? | We love your little ones, but this is an adults-only celebration.\nIs there parking? | Yes, free parking on site." },
        { type: "gallery", on: false, title: "Snapshots", text: "" },
        { type: "things", on: false, title: "Things to do", text: "" },
        { type: "boarding", on: false, title: "Boarding pass", from: "ADL Adelaide", to: "DPS Bali", text: "" },
        { type: "destination", on: false, title: "The destination", text: "" },
        { type: "custom", on: false, title: "A little note", text: "" }
      ]
    };
    return base;
  }

  /* classic (drawn) themes used before AI-painted themes exist, and as instant previews */
  const CLASSIC = [
    { id: "classic-royal", name: "Royal plum & gold", tone: "dark", c: { scene: 0, a: "#2a0f22", b: "#4a1838", c: "#f2c56a", g1: "#f7e3a3", g2: "#c9973f", ink: "#fff4e2", env: 0, seal: 1, sealS: 0, lin: 0, art: 1 } },
    { id: "classic-pearl", name: "Ivory pearl", tone: "light", c: { scene: 5, a: "#fbf7f0", b: "#ece2d2", c: "#cfae7c", g1: "#b8893a", g2: "#7a5a22", ink: "#3b3128", env: 1, seal: 5, sealS: 1, lin: 0, art: 2 } },
    { id: "classic-sage", name: "Mint & sky", tone: "light", c: { scene: 4, a: "#e3f4ee", b: "#cfe6f5", c: "#ffffff", g1: "#4f9a82", g2: "#3d6f92", ink: "#2b4642", env: 4, seal: 3, sealS: 1, lin: 2, art: 2 } },
    { id: "classic-night", name: "Midnight vows", tone: "dark", c: { scene: 2, a: "#0b1026", b: "#1c2a55", c: "#e8c070", g1: "#f6e2a8", g2: "#c79a45", ink: "#f3efe6", env: 6, seal: 2, sealS: 0, lin: 3, art: 4 } },
    { id: "classic-blush", name: "Blush silk", tone: "light", c: { scene: 3, a: "#fde8ea", b: "#f3c4cc", c: "#ffffff", g1: "#c06c78", g2: "#8f4450", ink: "#4a2d33", env: 2, seal: 4, sealS: 1, lin: 0, art: 6 } },
    { id: "classic-marigold", name: "Marigold night", tone: "dark", c: { scene: 0, a: "#2a0e05", b: "#c8700e", c: "#ffd46b", g1: "#ffe7a3", g2: "#e59a1f", ink: "#fff4e0", env: 7, seal: 1, sealS: 1, lin: 0, art: 1 } }
  ];

  const fmtDate = (v, lang, o) => { if (!v) return ""; const [y, m, d] = v.split("-").map(Number); if (!y) return ""; return new Date(y, m - 1, d).toLocaleDateString(lang === "en" ? "en-AU" : lang + "-IN", o || { weekday: "long", day: "numeric", month: "long", year: "numeric" }); };
  const fmtTime = (v, lang) => { if (!v) return ""; const [h, m] = v.split(":").map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(lang === "en" ? "en-AU" : lang + "-IN", { hour: "numeric", minute: "2-digit" }); };

  window.LK = { C, LIVE, api, store, esc, safeUrl, guestToken, randHex, L, LANGS, BLOCKS, OCCASIONS, starter, CLASSIC, fmtDate, fmtTime };
})();
