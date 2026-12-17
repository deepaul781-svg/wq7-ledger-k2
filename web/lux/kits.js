/* LockIn painted-kit intake manifest (six kits painted in ChatGPT).
   Nothing here is live art yet: every kit is "awaiting-download". catalog.js switches a design to its painted files only when
   status is "imported" AND seal and door have been measured, so a half-imported kit can never reach a guest.
   Each kit: A closed envelope, B open envelope, C entrance (two closed doors), D scene; all portrait 1024 x 1536.
   Target files (after intake): <dir>/closed.jpg, open.jpg, entrance.jpg, scene.jpg.
   seal = [x%, y%, diameter% of width] measured on closed.jpg; door = [x0, y0, x1, y1] in % measured on entrance.jpg. */
window.LUX_KITS = {
  W001: { kit: "K1", name: "Peacock Mandap", status: "awaiting-download", dir: "art/kits/w001",
    files: { closed: "closed.jpg", open: "open.jpg", entrance: "entrance.jpg", scene: "scene.jpg" },
    source: { chat: "Help Digital Invitation Website", images: ["K1-A closed", "K1-B open", "K1-C entrance", "K1-D scene"] },
    seal: null, door: null, arch: 0 },
  W006: { kit: "K2", name: "Emerald Nikah", status: "awaiting-download", dir: "art/kits/w006",
    files: { closed: "closed.jpg", open: "open.jpg", entrance: "entrance.jpg", scene: "scene.jpg" },
    source: { chat: "Help Digital Invitation Website", images: ["K2-A closed", "K2-B open", "K2-C entrance", "K2-D scene"] },
    seal: null, door: null, arch: 0 },
  P028: { kit: "K3", name: "Cup Day Garden Party", status: "incomplete", missing: ["entrance", "scene"], dir: "art/kits/p028",
    files: { closed: "closed.jpg", open: "open.jpg", entrance: "entrance.jpg", scene: "scene.jpg" },
    source: { chat: "Help Digital Invitation Website", images: ["K3-A closed (blush linen, ivory rose seal)", "K3-B open"] },
    seal: null, door: null, arch: 0 },
  W004: { kit: "K4", name: "Malabar Moonwater", status: "awaiting-download", dir: "art/kits/w004",
    files: { closed: "closed.jpg", open: "open.jpg", entrance: "entrance.jpg", scene: "scene.jpg" },
    source: { chat: "Help Digital Invitation Website", images: ["Ivory kasavu envelope with jasmine…", "Open ivory envelope with cracked…", "Jasmine-adorned Malabar teak…", "Moonlit Kerala Backwater Wedding…"] },
    seal: null, door: null, arch: 0 },
  W011: { kit: "K5", name: "Desert Pearl Mirage", status: "awaiting-download", dir: "art/kits/w011",
    files: { closed: "closed.jpg", open: "open.jpg", entrance: "entrance.jpg", scene: "scene.jpg" },
    source: { chat: "Help Digital Invitation Website", images: ["desert-pearl-mirage-closed.png", "desert-pearl-mirage-open.png", "desert-pearl-mirage-entrance.png", "desert-pearl-mirage-scene.png"] },
    seal: null, door: null, arch: .16 },
  W015: { kit: "K6", name: "English Wisteria House", status: "awaiting-download", dir: "art/kits/w015",
    files: { closed: "closed.jpg", open: "open.jpg", entrance: "entrance.jpg", scene: "scene.jpg" },
    source: { chat: "Help Digital Invitation Website", images: ["wisteria-house-closed.png (name not yet confirmed)", "wisteria-house-open.png", "wisteria-house-entrance.png", "wisteria-house-scene.png"] },
    notes: "ChatGPT flagged a slight hinge displacement between A and B.", seal: null, door: null, arch: 0 },
};
