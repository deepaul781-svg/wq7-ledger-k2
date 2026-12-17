/* LockIn Studio scene and template schema (v1).
   One template = art layers + opening + palette + type + ornament + default content. The invite renderer, the studio and the
   dashboard read only this schema and a draft object, so a new template is data, not new code.
   All artwork below is the approved LockIn art in ../demo/films/<slug>/ (unchanged); ornaments are drawn in code. */
window.LUX = (() => {
  const ART = slug => f => `../demo/films/${slug}/${f}`;

  /* every approved envelope can be used with any template; seal = [x%, y%, width%] of the 2:3 picture */
  const envelopes = {
    "royal-punjabi":        { name: "Marigold silk", seal: [49.8, 50.3, 23],   img: ART("royal-punjabi")("envelope.jpg"),        gate: ART("royal-punjabi")("gate.jpg") },
    "european-chateau":     { name: "Ivory rose",    seal: [50.1, 58.1, 18.9], img: ART("european-chateau")("envelope.jpg"),     gate: ART("european-chateau")("gate.jpg") },
    "cinematic-birthday":   { name: "Golden hour",   seal: [49.8, 50.6, 31.3], img: ART("cinematic-birthday")("envelope.jpg"),   gate: ART("cinematic-birthday")("gate.jpg") },
    "santorini-destination":{ name: "Aegean linen",  seal: [49.9, 50.2, 22.8], img: ART("santorini-destination")("envelope.jpg"),gate: ART("santorini-destination")("gate.jpg") },
    "cloud-baby-shower":    { name: "Cloud felt",    seal: [49.6, 49.7, 21.1], img: ART("cloud-baby-shower")("envelope.jpg"),    gate: ART("cloud-baby-shower")("gate.jpg") },
  };

  const openings = {
    doors:     { name: "Palace doors",  note: "Rack focus from the seal, then the doors swing open" },
    rackfocus: { name: "Rack focus",    note: "The envelope melts into light and the scene comes into focus" },
    instant:   { name: "Simple fade",   note: "A quiet two-second fade" },
  };

  const fontPairs = {
    "great-vibes":  { name: "Great Vibes & Cormorant",  display: "'Great Vibes',cursive",   serif: "'Cormorant Garamond',Georgia,serif", scale: 1 },
    "pinyon":       { name: "Pinyon Script & Cormorant",display: "'Pinyon Script',cursive", serif: "'Cormorant Garamond',Georgia,serif", scale: .92 },
    "parisienne":   { name: "Parisienne & Josefin",     display: "'Parisienne',cursive",    serif: "'Josefin Sans',system-ui,sans-serif", scale: .9 },
    "yeseva":       { name: "Yeseva One & Cormorant",   display: "'Yeseva One',Georgia,serif", serif: "'Cormorant Garamond',Georgia,serif", scale: .8 },
    "sacramento":   { name: "Sacramento & Josefin",     display: "'Sacramento',cursive",    serif: "'Josefin Sans',system-ui,sans-serif", scale: 1.05 },
  };

  const music = {
    off:     { name: "No music" },
    tanpura: { name: "Tanpura & santoor", note: "Warm drone with a slow plucked melody" },
    dhol:    { name: "Dhol celebration",  note: "Soft dhol groove over a drone" },
    strings: { name: "Strings & piano",   note: "Slow, romantic chords" },
  };

  const langs = { en: "English", "en-pa": "English + ਪੰਜਾਬੀ", "en-hi": "English + हिन्दी", pa: "ਪੰਜਾਬੀ (Punjabi)", hi: "हिन्दी (Hindi)" };
  const sections = {
    countdown: "Countdown", events: "Celebrations", story: "Our story", venue: "Venue", gallery: "Gallery",
    dress: "Dress code", menu: "Menu", stay: "Where to stay", faq: "Good to know", rsvp: "RSVP",
  };

  const templates = {
    "royal-punjabi": {
      id: "royal-punjabi", name: "Royal Punjabi", pathway: "South Asian luxury", occasion: ["wedding", "south-asian"],
      art: { hero: ART("royal-punjabi")("hero.jpg"), venue: ART("royal-punjabi")("venue.jpg"), portrait: ART("royal-punjabi")("portrait.jpg"), corner: ART("royal-punjabi")("corner.png") },
      envelope: "royal-punjabi", opening: "doors", frame: "jharokha", particles: { kind: "marigold", colors: ["#f59e2b", "#f7b733", "#e8781e", "#ffd27a", "#fff3d6"] },
      fonts: "great-vibes", music: "tanpura",
      palette: { bg: "#fbf3e4", ink: "#3f2116", soft: "#6b5242", gold: "#c39136", gold2: "#f3d48f", accent: "#a8431f", card: "#fffaf0", night: "#2a140c" },
      heroTone: "dusk",
      defaults: {
        a: "Simran", b: "Arjun", intro: "With the blessings of Waheguru and our families",
        title: "request the pleasure of your company at their wedding celebrations",
        date: "2027-03-20", time: "10:00", tz: "Asia/Kolkata", rsvpBy: "2027-02-01", closing: "Your presence will make our celebration complete",
        events: [
          { id: "mehndi",    name: "Mehndi",      date: "2027-03-18", time: "18:00", place: "Garden pavilion", note: "Henna, music and chai under the stars", dress: "Greens and yellows", tone: "#5f8a3a" },
          { id: "sangeet",   name: "Sangeet",     date: "2027-03-19", time: "19:30", place: "Durbar Hall",     note: "A night of bhangra and Bollywood",      dress: "Bright and sparkly", tone: "#b3407a" },
          { id: "ceremony",  name: "Anand Karaj", date: "2027-03-20", time: "10:00", place: "Palace gurdwara", note: "The wedding ceremony",                  dress: "Traditional; heads covered", tone: "#d27d1c" },
          { id: "reception", name: "Reception",   date: "2027-03-20", time: "19:00", place: "Palace courtyard", note: "Dinner and dancing under the stars",   dress: "Black tie, Indian or Western", tone: "#b8862f" },
        ],
        story: "We met at a cousin's Lohri bonfire in Adelaide and argued all night about the best butter chicken in town. Six years later, we are still arguing, and still in love.",
        venue: { name: "Samode Palace", address: "Samode, Jaipur, Rajasthan 303806, India", note: "A 475-year-old palace in the Aravalli hills, an hour from Jaipur." },
        dress: { text: "Traditional and festive", women: "Lehengas, sarees or suits in jewel tones", men: "Sherwanis or kurta pyjamas; turbans provided for the baraat", colours: ["#8c1d2a", "#d99a29", "#1f6b52", "#f3e3c0"] },
        menu: [["Starters", "Amritsari fish · Paneer tikka from the tandoor"], ["Mains", "Dal makhani slow-cooked overnight · Butter chicken, the one we argued about"], ["Sweets", "Gajar halwa with saffron and pistachio"]],
        stay: [["Samode Palace", "On site", "Rooms held for family"], ["Samode Bagh", "3 km", "Luxury tents in a Mughal garden"]],
        faq: [["Do I need a visa?", "Australian passport holders can apply for an Indian e-Visa online."], ["Is there transport from Jaipur?", "Coaches leave the Rambagh Palace at 8:30 am each day."]],
        diets: ["Vegetarian", "Vegan", "Jain", "Gluten free", "Nut allergy", "Halal", "No alcohol"],
      },
    },
    "european-chateau": {
      id: "european-chateau", name: "Château Contemporary", pathway: "Contemporary European", occasion: ["wedding", "european", "destination"],
      art: { hero: ART("european-chateau")("hero.jpg"), venue: ART("european-chateau")("venue.jpg"), portrait: ART("european-chateau")("portrait.jpg"), corner: ART("european-chateau")("corner.png") },
      envelope: "european-chateau", opening: "rackfocus", frame: "moulding", particles: { kind: "blossom", colors: ["#ffffff", "#fbeeee", "#f6e6e2", "#fffaf0"] },
      fonts: "pinyon", music: "strings",
      palette: { bg: "#f7f5ef", ink: "#2f3a36", soft: "#5f6b66", gold: "#a8895a", gold2: "#e9dcc0", accent: "#5b7a6c", card: "#fffdf8", night: "#26302c" },
      heroTone: "light",
      defaults: {
        a: "Charlotte", b: "Oliver", intro: "Together with their families", title: "invite you to celebrate their marriage",
        date: "2027-06-12", time: "16:00", tz: "Europe/Paris", rsvpBy: "2027-04-12", closing: "À bientôt",
        events: [
          { id: "welcome",  name: "Welcome drinks",  date: "2027-06-11", time: "19:00", place: "The orangery",     note: "Aperitifs as the sun goes down", dress: "Garden smart", tone: "#7d9a7f" },
          { id: "ceremony", name: "Ceremony",        date: "2027-06-12", time: "16:00", place: "The rose garden",  note: "We say I do",                   dress: "Black tie", tone: "#a8895a" },
          { id: "dinner",   name: "Dinner & dancing",date: "2027-06-12", time: "20:00", place: "The Grande Salle", note: "Dinner, toasts and a long night", dress: "Black tie", tone: "#8a7f9e" },
          { id: "brunch",   name: "Farewell brunch", date: "2027-06-13", time: "11:00", place: "By the moat",      note: "Coffee, croissants and goodbyes", dress: "Relaxed", tone: "#7fa1b0" },
        ],
        story: "We met in a Paris bookshop reaching for the same copy of Madame Bovary. Ten years, two cities and one very patient dog later, we are getting married in the place we fell in love with France.",
        venue: { name: "Château de Chantilly", address: "7 Rue du Connétable, 60500 Chantilly, France", note: "Forty minutes from Paris by train from Gare du Nord." },
        dress: { text: "Black tie", women: "Floor-length gowns in soft pastels", men: "Tuxedos; a boutonnière will be waiting for you", colours: ["#f4efe6", "#dfe7dc", "#efd9d6", "#d8dde3"] },
        menu: [["Entrée", "Burrata with heirloom tomatoes and basil"], ["Plat", "Filet de bœuf, truffle jus · Sea bass, beurre blanc"], ["Dessert", "Tarte aux fraises with Chantilly cream, of course"]],
        stay: [["Auberge du Jeu de Paume", "2 min walk", "Rooms held for our guests"], ["Hôtel Le Chantilly", "5 min", "Charming and quiet"]],
        faq: [["Are children welcome?", "We adore your little ones, but this is an adults-only celebration."], ["Is there parking?", "Yes, free parking at the château."]],
        diets: ["Vegetarian", "Vegan", "Pescatarian", "Gluten free", "Dairy free", "Nut allergy", "No alcohol"],
      },
    },
  };

  templates["cinematic-birthday"] = {
    id: "cinematic-birthday", name: "Golden Hour Birthday", pathway: "Champagne glam", occasion: ["birthday"],
    art: { hero: ART("cinematic-birthday")("hero.jpg"), venue: ART("cinematic-birthday")("venue.jpg"), portrait: ART("cinematic-birthday")("portrait.jpg"), corner: ART("cinematic-birthday")("corner.png") },
    envelope: "cinematic-birthday", opening: "doors", frame: "moulding", particles: { kind: "blossom", colors: ["#f3d08a", "#f4b8b0", "#ffffff", "#e8c27a"] },
    fonts: "yeseva", music: "strings", heroTone: "dusk", heroPos: "50% 80%",
    palette: { bg: "#fbf4ea", ink: "#3d2a3a", soft: "#6b5562", gold: "#c9944f", gold2: "#ffe2b8", accent: "#9a6527", card: "#fffaf3", night: "#2b1d2a" },
    defaults: { a: "Ava", b: "", intro: "Pop the champagne", title: "is turning thirty", date: "2027-02-27", time: "19:30", tz: "Australia/Adelaide", rsvpBy: "2027-02-10", closing: "Dress up, dance hard, toast to thirty",
      events: [
        { id: "arrival", name: "Champagne arrival", date: "2027-02-27", time: "19:30", place: "The terrace", note: "Welcome cocktails at sunset", dress: "Champagne glam", tone: "#c9944f" },
        { id: "dinner", name: "Dinner", date: "2027-02-27", time: "20:30", place: "By the pool", note: "Shared plates", dress: "", tone: "#b07a7a" },
        { id: "cake", name: "Cake & toasts", date: "2027-02-27", time: "22:00", place: "The lounge", note: "Bring your best story", dress: "", tone: "#9a6527" },
        { id: "dance", name: "Dance floor", date: "2027-02-27", time: "22:30", place: "The rooftop", note: "Until late", dress: "", tone: "#7d6b9a" } ],
      story: "From her first birthday cake to her first champagne toast, Ava has never missed a reason to celebrate. Come and help her toast to thirty in style.",
      venue: { name: "The Skyline Rooftop", address: "Adelaide SA 5000", note: "Take the lift to level 12 and follow the music." },
      dress: { text: "Champagne glam", women: "Sequins, satin, sparkle", men: "Velvet blazers and sharp suits", colours: ["#f3e2c4", "#efc9c3", "#d9b57a", "#ffffff"] },
      menu: [["Shared plates", "Burrata, charred broccolini, wood-fired flatbreads"], ["Cake", "Champagne and raspberry layer cake"]],
      stay: [], faq: [["Is there parking?", "Wilson car park next door; rideshare recommended."], ["Can I bring a plus-one?", "Your invite shows how many seats we have saved for you."]],
      diets: ["Vegetarian", "Vegan", "Gluten free", "Dairy free", "Nut allergy", "No alcohol"] } };
  templates["santorini-destination"] = {
    id: "santorini-destination", name: "Santorini Sunset", pathway: "Destination", occasion: ["wedding", "destination", "european"],
    art: { hero: ART("santorini-destination")("hero.jpg"), venue: ART("santorini-destination")("venue.jpg"), portrait: ART("santorini-destination")("portrait.jpg"), corner: ART("santorini-destination")("corner.png") },
    envelope: "santorini-destination", opening: "doors", frame: "moulding", particles: { kind: "blossom", colors: ["#d6357c", "#e85d9b", "#f39cc0", "#ffffff"] },
    fonts: "parisienne", music: "strings", heroTone: "light",
    palette: { bg: "#f6f9fb", ink: "#23415a", soft: "#4f6170", gold: "#b79a6b", gold2: "#e9dcc0", accent: "#2f5d7c", card: "#fffefa", night: "#1d3346" },
    defaults: { a: "Isla", b: "Mateo", intro: "Join us on the island of light", title: "are getting married in Santorini", date: "2027-09-18", time: "18:00", tz: "Europe/Athens", rsvpBy: "2027-05-30", closing: "See you by the sea",
      events: [
        { id: "welcome", name: "Welcome night", date: "2027-09-17", time: "19:00", place: "Oia", note: "Souvlaki and sunset", dress: "Island casual", tone: "#d6357c" },
        { id: "ceremony", name: "Ceremony", date: "2027-09-18", time: "18:00", place: "Caldera terrace", note: "Vows at sunset", dress: "Mediterranean chic", tone: "#2f5d7c" },
        { id: "dinner", name: "Dinner & dancing", date: "2027-09-18", time: "19:30", place: "Under the string lights", note: "Long tables and a long night", dress: "Mediterranean chic", tone: "#b79a6b" },
        { id: "cruise", name: "Recovery cruise", date: "2027-09-19", time: "12:00", place: "Ammoudi Bay", note: "Swim, sun and leftover cake", dress: "Swimwear", tone: "#5f9fb3" } ],
      story: "We met on a ferry between two Greek islands when Isla dropped her map and Mateo caught it. One sunset later we were planning the next trip, and now we are planning this one.",
      venue: { name: "Santo Wines", address: "Pyrgos 847 00, Santorini, Greece", note: "A clifftop winery with the best sunset on the island." },
      dress: { text: "Mediterranean chic", women: "Flowing dresses; flat sandals for the terraces", men: "Linen suits in white, sand or sky blue", colours: ["#ffffff", "#cfe3f2", "#e9d8c4", "#b6c7a2"] },
      menu: [["Meze", "Fava, tomato keftedes, grilled octopus"], ["Mains", "Lamb kleftiko · Sea bream with lemon and capers"]],
      stay: [["Canaves Oia", "Oia", "Cave suites with plunge pools"], ["Astra Suites", "Imerovigli", "Ask for the caldera view"]],
      faq: [["How do we get around?", "ATVs, taxis or our shuttle from Fira on the wedding day."], ["Will it be hot?", "Around 25 degrees in September, with a lovely evening breeze."]],
      diets: ["Vegetarian", "Vegan", "Pescatarian", "Gluten free", "Nut allergy", "No alcohol"] } };
  templates["cloud-baby-shower"] = {
    id: "cloud-baby-shower", name: "Cloud Nine Baby Shower", pathway: "Soft and airy", occasion: ["baby-shower"],
    art: { hero: ART("cloud-baby-shower")("hero.jpg"), venue: ART("cloud-baby-shower")("venue.jpg"), portrait: ART("cloud-baby-shower")("portrait.jpg"), corner: ART("cloud-baby-shower")("corner.png") },
    envelope: "cloud-baby-shower", opening: "rackfocus", frame: "moulding", particles: { kind: "blossom", colors: ["#ffffff", "#cfe7e3", "#d9e9f5"] },
    fonts: "sacramento", music: "strings", heroTone: "light",
    palette: { bg: "#f6f9f9", ink: "#3b4a52", soft: "#55636a", gold: "#9bb7bd", gold2: "#e8f1f4", accent: "#4f7d77", card: "#fffefb", night: "#2c3a40" },
    defaults: { a: "Chloe", b: "Sam", intro: "Oh baby, a little one is on the way", title: "invite you to a baby shower", date: "2027-04-17", time: "14:00", tz: "Australia/Adelaide", rsvpBy: "2027-04-01", closing: "With love from the three of us",
      events: [
        { id: "tea", name: "High tea", date: "2027-04-17", time: "14:00", place: "The Glasshouse", note: "Finger sandwiches and scones", dress: "Garden pastels", tone: "#4f7d77" },
        { id: "games", name: "Games", date: "2027-04-17", time: "15:00", place: "The lawn", note: "Guess the bump and baby bingo", dress: "", tone: "#7fa1b0" },
        { id: "wishes", name: "Wishes for baby", date: "2027-04-17", time: "16:00", place: "The Glasshouse", note: "A note for the time capsule", dress: "", tone: "#9bb7bd" } ],
      story: "We found out on a rainy Sunday and told our parents over pancakes. Now we are counting the weeks, folding tiny clothes and choosing names, and we would love to celebrate with you.",
      venue: { name: "The Glasshouse Tea Room", address: "Adelaide Botanic Garden, North Terrace, Adelaide SA 5000", note: "Inside the Botanic Garden; enter from the Hackney Road gate." },
      dress: { text: "Garden party pastels", women: "Soft florals and pastels", men: "Light linen and smart casual", colours: ["#ffffff", "#d8efe6", "#d6e8f5", "#f3ead8"] },
      menu: [["High tea", "Cucumber sandwiches, scones with jam and cream, lemon tarts"]],
      stay: [], faq: [["Is it boys and girls?", "Everyone is welcome!"], ["Is there parking?", "Paid parking on Hackney Road and Plane Tree Drive."]],
      diets: ["Vegetarian", "Vegan", "Gluten free", "Dairy free", "Nut allergy", "Pregnancy safe"] } };

  /* the other approved templates still open in the classic player */
  const classic = [].concat([
    { id: "cinematic-birthday", name: "Cinematic Birthday", occasion: ["birthday"], img: ART("cinematic-birthday")("envelope.jpg"), hero: ART("cinematic-birthday")("hero.jpg"), href: "../demo/film.html?x=cinematic-birthday" },
    { id: "santorini-destination", name: "Santorini Destination", occasion: ["wedding", "destination", "european"], img: ART("santorini-destination")("envelope.jpg"), hero: ART("santorini-destination")("hero.jpg"), href: "../demo/film.html?x=santorini-destination" },
    { id: "cloud-baby-shower", name: "Cloud Baby Shower", occasion: ["baby-shower"], img: ART("cloud-baby-shower")("envelope.jpg"), hero: ART("cloud-baby-shower")("hero.jpg"), href: "../demo/film.html?x=cloud-baby-shower" },
  ]).filter(c => !templates[c.id]);   /* every approved design now runs on the schema */

  /* living-scene effects over the approved painted scenes (the art itself is unchanged) */
  const AMBIENT = { "royal-punjabi": ["parallax", "foil-sweep", "lantern-glow"], "european-chateau": ["parallax", "foil-sweep", "sway", "light-rays"],
    "cinematic-birthday": ["parallax", "foil-sweep", "bokeh"], "santorini-destination": ["parallax", "foil-sweep", "water-shimmer", "light-rays"], "cloud-baby-shower": ["parallax", "cloud-drift", "twinkle"] };
  for (const [k, v] of Object.entries(AMBIENT)) if (templates[k]) templates[k].ambient = v;

  /* demo households for the dashboard and the guest links (all made up) */
  const households = {
    "royal-punjabi": [
      { id: "sharma", name: "The Sharma family", group: "Bride's family", members: ["Priya Sharma", "Rohit Sharma", "Anaya Sharma (8)"], events: ["mehndi", "sangeet", "ceremony", "reception"], demo: { status: "yes", attending: { mehndi: 3, sangeet: 3, ceremony: 3, reception: 2 }, diets: ["Vegetarian", "Vegetarian", "Nut allergy"] } },
      { id: "gill", name: "Harpreet & Jas Gill", group: "Groom's family", members: ["Harpreet Gill", "Jasleen Gill"], events: ["mehndi", "sangeet", "ceremony", "reception"], demo: { status: "yes", attending: { mehndi: 2, sangeet: 2, ceremony: 2, reception: 2 }, diets: ["Jain", ""] } },
      { id: "kapoor", name: "Nisha Kapoor", group: "Friends", members: ["Nisha Kapoor", "Guest"], events: ["sangeet", "ceremony", "reception"], demo: { status: "pending" } },
      { id: "dhillon", name: "The Dhillon family", group: "Groom's family", members: ["Gurpreet Dhillon", "Manpreet Dhillon", "Arjan Dhillon (12)", "Sehaj Dhillon (6)"], events: ["mehndi", "sangeet", "ceremony", "reception"], demo: { status: "partial", attending: { mehndi: 0, sangeet: 4, ceremony: 4, reception: 4 }, diets: ["Vegetarian", "", "", "Gluten free"] } },
      { id: "nguyen", name: "Linh & Tom Nguyen", group: "Colleagues", members: ["Linh Nguyen", "Tom Nguyen"], events: ["reception"], demo: { status: "no" } },
      { id: "brar", name: "Bebe ji Brar", group: "Bride's family", members: ["Kuldip Brar"], events: ["mehndi", "ceremony", "reception"], demo: { status: "yes", attending: { mehndi: 1, ceremony: 1, reception: 1 }, diets: ["Vegetarian"] } },
      { id: "oconnor", name: "Siobhan O'Connor", group: "Friends", members: ["Siobhan O'Connor", "Guest"], events: ["sangeet", "ceremony", "reception"], demo: { status: "pending" } },
      { id: "sidhu", name: "The Sidhu family", group: "Bride's family", members: ["Balwinder Sidhu", "Rajinder Sidhu", "Navi Sidhu"], events: ["mehndi", "sangeet", "ceremony", "reception"], demo: { status: "yes", attending: { mehndi: 3, sangeet: 2, ceremony: 3, reception: 3 }, diets: ["Halal", "", "Vegan"] } },
    ],
  };
  households["european-chateau"] = [
    { id: "martin", name: "Claire & Hugo Martin", group: "Bride's family", members: ["Claire Martin", "Hugo Martin"], events: ["welcome", "ceremony", "dinner", "brunch"], demo: { status: "yes", attending: { welcome: 2, ceremony: 2, dinner: 2, brunch: 1 }, diets: ["", "Pescatarian"] } },
    { id: "bennett", name: "Hannah Bennett", group: "Friends", members: ["Hannah Bennett", "Guest"], events: ["ceremony", "dinner"], demo: { status: "pending" } },
    { id: "wright", name: "The Wright family", group: "Groom's family", members: ["James Wright", "Eleanor Wright", "Sophie Wright"], events: ["welcome", "ceremony", "dinner", "brunch"], demo: { status: "partial", attending: { welcome: 0, ceremony: 3, dinner: 3, brunch: 2 }, diets: ["Gluten free", "", ""] } },
    { id: "rossi", name: "Giulia Rossi", group: "Friends", members: ["Giulia Rossi"], events: ["ceremony", "dinner"], demo: { status: "no" } },
  ];

  households["cinematic-birthday"] = [
    { id: "lee", name: "Mia & Jordan Lee", group: "Friends", members: ["Mia Lee", "Jordan Lee"], events: ["arrival", "dinner", "cake", "dance"], demo: { status: "yes", attending: { arrival: 2, dinner: 2, cake: 2, dance: 2 }, diets: ["Vegetarian", ""] } },
    { id: "walker", name: "Jess Walker", group: "Work", members: ["Jess Walker"], events: ["arrival", "dinner", "cake", "dance"], demo: { status: "pending" } } ];
  households["santorini-destination"] = [
    { id: "costa", name: "The Costa family", group: "Groom's family", members: ["Elena Costa", "Nikos Costa"], events: ["welcome", "ceremony", "dinner", "cruise"], demo: { status: "yes", attending: { welcome: 2, ceremony: 2, dinner: 2, cruise: 1 }, diets: ["Pescatarian", ""] } },
    { id: "miller", name: "Rachel & Tyler Miller", group: "Friends", members: ["Rachel Miller", "Tyler Miller"], events: ["ceremony", "dinner"], demo: { status: "pending" } } ];
  households["cloud-baby-shower"] = [
    { id: "nguyen", name: "Grandma Linh", group: "Family", members: ["Linh Nguyen"], events: ["tea", "games", "wishes"], demo: { status: "yes", attending: { tea: 1, games: 1, wishes: 1 }, diets: ["Gluten free"] } },
    { id: "hughes", name: "Emily Hughes", group: "Friends", members: ["Emily Hughes", "Poppy Hughes (8)"], events: ["tea", "games", "wishes"], demo: { status: "pending" } } ];

  const KEY = "lux.draft.v1";
  function draftFor(tid) {
    const t = templates[tid] || templates["royal-punjabi"];
    return JSON.parse(JSON.stringify({ v: 1, template: t.id, envelope: t.envelope, opening: t.opening, fonts: t.fonts, music: t.music,
      accent: t.palette.accent, lang: t.id === "royal-punjabi" ? "en-pa" : "en", photos: [], hero: "", sections: Object.keys(sections).map(id => ({ id, on: true })), ...t.defaults }));
  }
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  const loadDraft = () => { const d = store.get(KEY); return d && d.v === 1 && templates[d.template] ? d : null; };
  const saveDraft = d => store.set(KEY, d);
  const rsvpKey = (tid, hid) => `lux.rsvp.${tid}.${hid}`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { langs, envelopes, openings, fontPairs, music, sections, templates, classic, households, draftFor, loadDraft, saveDraft, KEY, store, rsvpKey, esc, reduced };
})();
