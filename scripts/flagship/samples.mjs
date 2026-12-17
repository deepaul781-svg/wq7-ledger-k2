// Art direction for the five LockIn flagship invitations.
// Each "shot" is one AI generation. The runner resolves dependencies (refs / first / last) automatically.
//
// kinds:
//   image   Nano Banana Pro text-to-image
//   edit    Nano Banana Pro edit, using earlier shots as references (keeps style and identity consistent)
//   flf     Veo 3.1 first + last frame to video (cinematic transitions, seamless loops)
//   t2v     Veo 3.1 text to video (overlay effects filmed on pure black, blended on screen)
//   i2v     Kling 3.0 Pro image to video (character animation)
//   music   ElevenLabs Music (licensed training data, cleared for commercial use)

const PHOTO = "Ultra-detailed luxury product photograph, shot on a medium-format camera with a 100mm lens, soft directional window light, gentle realistic shadows, rich fabric and paper texture, shallow depth of field, photorealistic, 8k detail";
const NO_TEXT = "No words, letters, numbers or watermarks anywhere in the image";
const ENVELOPE_FRAME = "Shot straight on from directly above. The envelope is vertical (portrait orientation) and fills the entire 9:16 frame edge to edge, so no table or background is visible. Its triangular top flap is closed and points down to the exact centre of the image, where a single thick, glossy wax seal sits exactly in the middle";
const OPEN_END = "Same envelope, same camera, same lighting, same framing. The top flap is now fully open and folded upward. A thick cream invitation card with gilded gold edges has slid halfway out of the envelope. The wax seal has cracked into two halves that stay on the flap edges. Warm golden light glows softly from inside the envelope. The card is blank, with no text";
const OPEN_FILM = "Cinematic macro film, locked-off camera with a very slow, subtle push-in. The wax seal cracks gently, the flap lifts open in smooth slow motion and the gilded invitation card glides upward out of the envelope as warm golden light spills out. Elegant, luxurious, realistic physics, soft shadows";
const VIDEO_NEG = "text, letters, words, subtitles, watermark, hands, fingers, people, morphing, warping, flicker, jitter, low quality, blurry";
const LOOP = "Calm, seamless ambient loop. The camera stays completely still. Only gentle natural motion: soft light shimmer, slight sway of flowers and fabric, a few drifting particles. No new objects appear, nothing changes position permanently, no people, no text";
const OVERLAY = "Shot against a pure, perfectly black background with nothing else in the frame, for use as a screen-blend overlay. Locked-off camera, no background detail, no text";

export const SAMPLES = [
  {
    slug: "royal-punjabi",
    name: "Royal Punjabi Wedding",
    tone: "dark",
    fonts: { script: "Great Vibes", serif: "Cormorant Garamond", scale: 1 },
    colors: { ink: "#fff3df", g1: "#f6dc98", g2: "#c08a2e", card: "#fffaf0", cardink: "#3d2418", accent: "#a5741f" },
    style: "opulent royal Rajasthani style, deep maroon velvet, antique gold zardozi embroidery, marigold orange, ivory pearls",
    paint: "rich Indian miniature painting style with gouache and gold leaf on handmade cotton paper, intricate borders, jewel tones of maroon, saffron, emerald and gold",
    shots: {
      envelope: { kind: "image", ar: "9:16", prompt: `${PHOTO}. ${ENVELOPE_FRAME}. A royal Indian wedding envelope made of deep maroon velvet, hand-embroidered with antique gold zardozi thread, marigold flowers, paisleys and tiny seed pearls, with a fine gold-thread border. The wax seal is antique gold, pressed with an ornate serif monogram reading "S & A" inside a ring of tiny marigold petals. A single gold silk tassel rests beside the seal` },
      envelope_open: { kind: "edit", refs: ["envelope"], ar: "9:16", prompt: OPEN_END },
      open: { kind: "flf", first: "envelope", last: "envelope_open", dur: "8s", prompt: OPEN_FILM },
      gate_closed: { kind: "image", ar: "9:16", prompt: `Cinematic wide photograph at blue-hour dusk, low symmetrical camera. A towering carved Rajasthani palace gateway of pink sandstone with an enormous pair of closed wooden doors studded with brass, framed by hanging marigold and jasmine garlands. Two gentle elephants adorned with gold-embroidered caparisons and painted trunks stand on either side. Hundreds of glowing brass diyas line the steps, soft haze, warm golden light, majestic and grand. ${NO_TEXT}` },
      gate_open: { kind: "edit", refs: ["gate_closed"], ar: "9:16", prompt: "Same gateway, same elephants, same camera and lighting. The great doors have now swung fully open, revealing a breathtaking illuminated palace courtyard beyond: a long reflecting pool lined with diyas, canopies of marigold garlands, glowing lanterns, and golden fireworks bursting in the twilight sky above the palace domes" },
      entrance: { kind: "flf", first: "gate_closed", last: "gate_open", dur: "8s", prompt: "Grand cinematic establishing shot. The camera slowly glides forward toward the palace gateway as the two massive carved doors swing open in perfect symmetry, revealing the glowing courtyard; the elephants raise their trunks gracefully, diyas flicker, golden fireworks bloom in the sky. Majestic, slow, smooth, realistic lighting and depth" },
      hero: { kind: "edit", refs: ["gate_open"], ar: "9:16", prompt: "Recompose as a vertical background for a wedding invitation: we now stand inside the palace courtyard looking up. Carved jharokha arches and hanging marigold garlands frame the top of the image, glowing lanterns and diyas frame the bottom, and the centre of the image is open twilight sky with a soft warm glow and gentle bokeh, calm and uncluttered so names can be written over it. Same palace, same golden-hour palette. No people, no animals, no text" },
      loop: { kind: "flf", first: "hero", last: "hero", dur: "8s", prompt: `${LOOP}. Diyas flicker, lanterns sway slightly, marigold garlands move in a light breeze, distant golden sparkles twinkle in the sky` },
      overlay: { kind: "t2v", dur: "8s", prompt: `${OVERLAY}. Bright orange and yellow marigold petals and a few deep red rose petals tumble slowly downward from the top of the frame, with tiny drifting golden sparkles, elegant slow motion` },
      portrait: { kind: "image", ar: "4:5", prompt: `Charming stylised 3D caricature illustration in a premium animated-film style of a happy Punjabi Sikh couple at their wedding: the groom in an ivory sherwani with a maroon and gold pagri turban and a pearl kalgi, the bride in a deep red and gold embroidered lehenga with red and ivory chooda bangles and kaleere. They stand close, smiling warmly, soft studio lighting, against a softly blurred palace courtyard with marigolds. Big expressive eyes, refined and elegant, not childish. ${NO_TEXT}` },
      portrait_anim: { kind: "i2v", first: "portrait", dur: "5", prompt: "The couple smile at each other, the bride laughs softly and her embroidered dupatta flutters, the groom adjusts his turban proudly, marigold petals drift down. Static camera, gentle natural motion, stylised animation" },
      venue: { kind: "image", ar: "4:3", prompt: `A ${"rich Indian miniature painting style with gouache and gold leaf on handmade cotton paper"} illustration of Samode Palace near Jaipur, Rajasthan: the ornate pale sandstone facade with domed chhatris and arched windows, an illuminated courtyard with fountains, a gentle twilight sky. The painting fades softly into plain warm white paper at its edges, isolated on a white background. ${NO_TEXT}` },
      corner: { kind: "edit", refs: ["envelope"], ar: "1:1", prompt: "Using the same motifs as the reference (marigolds, paisleys, gold zardozi embroidery), paint one decorative corner ornament of marigolds, paisleys and fine gold filigree designed to sit in the top-left corner of a page, in Indian miniature gouache style with gold leaf, isolated on a pure plain white background, the rest of the image empty white. No text" },
      divider: { kind: "edit", refs: ["envelope"], ar: "4:1", prompt: "Using the same motifs as the reference, paint one horizontal ornamental divider: a central small marigold medallion with symmetrical gold paisley filigree flourishes, Indian miniature gouache style with gold leaf, isolated on a pure plain white background with nothing else. No text" },
      music: { kind: "music", ms: 90000, prompt: "Joyful royal Punjabi wedding instrumental. It opens with 12 seconds of soft, majestic shehnai and santoor over a gentle drone, then at about 14 seconds a powerful dhol groove kicks in with tumbi, sarangi and festive brass in a celebratory bhangra rhythm, rich and cinematic, no vocals" }
    },
    invite: {
      intro: "With the blessings of Waheguru and our families",
      names: "Simran & Arjun",
      title: "request the pleasure of your company at their wedding celebrations",
      date: "2027-03-20", time: "10:00", rsvp_by: "2027-02-01", closing: "Your presence will make our celebration complete",
      blocks: [
        { type: "countdown", title: "The countdown begins", text: "Dhol, dance and a lifetime of love" },
        { type: "schedule", title: "The celebrations", text: "Day: Thursday 18 March\n6:00 pm | Mehndi | Henna, music and chai in the garden\nDay: Friday 19 March\n7:30 pm | Sangeet | A night of bhangra and Bollywood\nDay: Saturday 20 March\n10:00 am | Anand Karaj | At the palace gurdwara\n7:00 pm | Reception | Dinner and dancing under the stars" },
        { type: "story", title: "Our story", text: "We met at a cousin's Lohri bonfire in Adelaide and argued all night about the best butter chicken in town. Six years later, we are still arguing, and still in love." },
        { type: "venue", title: "The palace", name: "Samode Palace", address: "Samode, Jaipur, Rajasthan 303806, India", text: "A 475-year-old palace in the Aravalli hills, an hour from Jaipur." },
        { type: "dress", title: "What to wear", text: "Traditional and festive", women: "Lehengas, sarees or suits in jewel tones", men: "Sherwanis or kurta pyjamas; turbans provided for the baraat", colours: "#8c1d2a, #d99a29, #1f6b52, #f3e3c0" },
        { type: "menu", title: "From the royal kitchen", text: "— Starters —\nAmritsari fish | carom and lemon\nPaneer tikka | smoked in the tandoor\n— Mains —\nDal makhani | slow-cooked overnight\nButter chicken | the one we argued about\n— Sweets —\nGajar halwa | with saffron and pistachio" },
        { type: "hotels", title: "Where to stay", text: "Samode Palace | On site | Rooms held for family |\nSamode Bagh | 3 km | Luxury tents in a Mughal garden |" },
        { type: "faq", title: "Good to know", text: "Do I need a visa? | Yes, Australian passport holders can apply for an Indian e-Visa online.\nWill there be transport from Jaipur? | Yes, coaches leave the Rambagh Palace at 8:30 am each day." }
      ]
    }
  },
  {
    slug: "european-chateau",
    name: "Luxury European Wedding",
    tone: "light",
    fonts: { script: "Pinyon Script", serif: "Cormorant Garamond", scale: .95 },
    colors: { ink: "#3a3128", g1: "#c9a86a", g2: "#8a6a32", card: "#fffdf8", cardink: "#3a3128", accent: "#8a6a32" },
    style: "refined French château elegance, ivory silk, white garden roses, sage and silver",
    paint: "delicate loose watercolour on cold-pressed cotton paper with fine ink lines and touches of gold leaf, soft ivory, sage green and blush",
    shots: {
      envelope: { kind: "image", ar: "9:16", prompt: `${PHOTO}. ${ENVELOPE_FRAME}. A couture wedding envelope of ivory silk-linen, hand-embroidered with tone-on-tone white garden roses, trailing sage-green leaves and fine silver thread, with a deckled edge. The wax seal is soft ivory pearl wax, pressed with a classic French serif monogram reading "C & O" encircled by a laurel wreath, with a small sprig of dried lavender tucked under it` },
      envelope_open: { kind: "edit", refs: ["envelope"], ar: "9:16", prompt: OPEN_END },
      open: { kind: "flf", first: "envelope", last: "envelope_open", dur: "8s", prompt: OPEN_FILM },
      gate_closed: { kind: "image", ar: "9:16", prompt: `Cinematic photograph at golden hour, symmetrical low camera. A pair of tall, ornate black wrought-iron château gates, closed, with gilded finials, set between pale limestone pillars wrapped in climbing white roses and wisteria. Through the bars a long gravel avenue lined with clipped topiary and candle lanterns leads toward a softly blurred French château. Warm hazy sunlight, romantic and timeless. ${NO_TEXT}` },
      gate_open: { kind: "edit", refs: ["gate_closed"], ar: "9:16", prompt: "Same gates, same pillars and roses, same camera and light. The gates have now swung fully open inward, revealing the candle-lined gravel avenue leading clearly to the elegant pale château with glowing windows, a gentle sunset sky behind it" },
      entrance: { kind: "flf", first: "gate_closed", last: "gate_open", dur: "8s", prompt: "Romantic cinematic shot. The ornate iron gates slowly swing open as the camera glides gently forward along the gravel avenue toward the château; rose petals drift on the warm breeze, candle lanterns flicker, golden sunlight flares softly. Smooth, slow, elegant" },
      hero: { kind: "edit", refs: ["gate_open"], ar: "9:16", prompt: "Recompose as a vertical background for a wedding invitation: an elegant château garden terrace at golden hour. Cascading white garden roses and wisteria frame the top, a balustrade with candles and roses frames the bottom, the centre is soft luminous blurred garden and sky, calm and uncluttered so names can be written over it. No people, no text" },
      loop: { kind: "flf", first: "hero", last: "hero", dur: "8s", prompt: `${LOOP}. Wisteria and roses sway softly, candle flames flicker, warm sunlight shimmers through the leaves` },
      overlay: { kind: "t2v", dur: "8s", prompt: `${OVERLAY}. Soft white and blush rose petals drift slowly down through the frame while two delicate white butterflies flutter gracefully across, dreamy slow motion` },
      portrait: { kind: "image", ar: "4:5", prompt: `Elegant stylised 3D caricature illustration in a premium animated-film style of a European bride and groom: the bride in a fitted ivory lace gown with a long cathedral veil and a small bouquet of white roses, the groom in a classic black tuxedo with a white rose boutonniere. They stand close, smiling, soft romantic lighting, softly blurred château garden behind them. Refined, charming, not childish. ${NO_TEXT}` },
      portrait_anim: { kind: "i2v", first: "portrait", dur: "5", prompt: "The bride and groom gaze at each other and smile, her veil lifts gently in the breeze, he gives a playful little bow, rose petals float down. Static camera, gentle natural motion, stylised animation" },
      venue: { kind: "image", ar: "4:3", prompt: `A delicate loose watercolour illustration with fine ink lines and touches of gold leaf of Château de Chantilly in France: the château reflected in its moat, formal gardens, soft summer sky. The painting fades softly into plain white paper at its edges, isolated on a white background. ${NO_TEXT}` },
      corner: { kind: "edit", refs: ["envelope"], ar: "1:1", prompt: "In the same style and colours as the reference, paint one watercolour corner spray of white garden roses, sage eucalyptus leaves and fine gold ink tendrils, designed to sit in the top-left corner of a page, isolated on a pure plain white background, the rest of the image empty white. No text" },
      divider: { kind: "edit", refs: ["envelope"], ar: "4:1", prompt: "In the same style and colours as the reference, paint one slim horizontal divider: a small white rose in the centre with symmetrical sage leaf sprigs and fine gold ink flourishes, isolated on a pure plain white background with nothing else. No text" },
      music: { kind: "music", ms: 90000, prompt: "Romantic luxury wedding instrumental for string quartet and piano. It opens with 12 seconds of delicate solo piano, then at about 14 seconds lush strings swell in with a soaring, elegant waltz-like melody, timeless and cinematic, no vocals" }
    },
    invite: {
      intro: "Together with their families",
      names: "Charlotte & Oliver",
      title: "invite you to celebrate their marriage",
      date: "2027-06-12", time: "16:00", rsvp_by: "2027-04-12", closing: "À bientôt",
      blocks: [
        { type: "countdown", title: "Until we say I do", text: "Every day brings us closer" },
        { type: "story", title: "Our story", text: "We met in a Paris bookshop reaching for the same copy of Madame Bovary. Ten years, two cities and one very patient dog later, we are getting married in the place we fell in love with France." },
        { type: "schedule", title: "The weekend", text: "Day: Friday\n7:00 pm | Welcome drinks | In the orangery\nDay: Saturday\n4:00 pm | Ceremony | In the rose garden\n6:00 pm | Champagne & canapés | On the terrace\n8:00 pm | Dinner & dancing | In the Grande Salle\nDay: Sunday\n11:00 am | Farewell brunch | By the moat" },
        { type: "venue", title: "The château", name: "Château de Chantilly", address: "7 Rue du Connétable, 60500 Chantilly, France", text: "Forty minutes from Paris by train from Gare du Nord." },
        { type: "dress", title: "What to wear", text: "Black tie", women: "Floor-length gowns in soft pastels", men: "Tuxedos; a boutonniere will be waiting for you", colours: "#f4efe6, #dfe7dc, #efd9d6, #d8dde3" },
        { type: "menu", title: "At the table", text: "— Entrée —\nBurrata | heirloom tomatoes and basil\n— Plat —\nFilet de bœuf | truffle jus\nSea bass | beurre blanc\n— Dessert —\nTarte aux fraises | Chantilly cream, of course" },
        { type: "hotels", title: "Where to stay", text: "Auberge du Jeu de Paume | 2 min walk | Rooms held for our guests |\nHôtel Le Chantilly | 5 min | Charming and quiet |" },
        { type: "gifts", title: "Gifts", text: "Your presence is the greatest gift. If you wish, a contribution to our honeymoon in Provence would make us smile." },
        { type: "faq", title: "Good to know", text: "Are children welcome? | We adore your little ones, but this is an adults-only celebration.\nIs there parking? | Yes, free parking at the château." }
      ]
    }
  },
  {
    slug: "cinematic-birthday",
    name: "Cinematic Birthday",
    tone: "dark",
    fonts: { script: "Yeseva One", serif: "Josefin Sans", scale: .7 },
    colors: { ink: "#fff6ee", g1: "#ffe2b8", g2: "#d9a05b", card: "#fffaf3", cardink: "#3a2a20", accent: "#b9813f" },
    style: "glamorous champagne and blush rooftop party, gold sequins, city lights, art deco glamour",
    paint: "glamorous fashion-illustration style with gouache, metallic gold ink and soft blush watercolour",
    shots: {
      envelope: { kind: "image", ar: "9:16", prompt: `${PHOTO}. ${ENVELOPE_FRAME}. A glamorous party envelope made of champagne-gold satin densely embroidered with shimmering gold sequins and tiny blush crystals in an art deco fan pattern. The wax seal is metallic blush-pink wax, pressed with bold art deco numerals reading "30" inside a sunburst. A few loose gold sequins and a curl of blush ribbon lie beside it` },
      envelope_open: { kind: "edit", refs: ["envelope"], ar: "9:16", prompt: OPEN_END },
      open: { kind: "flf", first: "envelope", last: "envelope_open", dur: "8s", prompt: OPEN_FILM },
      gate_closed: { kind: "image", ar: "9:16", prompt: `Cinematic photograph, symmetrical straight-on camera. A pair of closed, gleaming polished-brass art deco elevator doors with geometric sunburst engravings, in a luxurious marble lobby lit by warm sconces, a soft glamorous glow leaking through the gap between the doors. Rich, moody, elegant. ${NO_TEXT}` },
      gate_open: { kind: "edit", refs: ["gate_closed"], ar: "9:16", prompt: "Same brass elevator doors, same camera. The doors have slid fully open, revealing a spectacular rooftop party at night beyond: a city skyline glittering with lights, a glowing disco ball, clusters of gold and blush balloons, champagne towers, warm string lights and gold fireworks in the sky. No people" },
      entrance: { kind: "flf", first: "gate_closed", last: "gate_open", dur: "8s", prompt: "Glamorous cinematic shot. The brass elevator doors glide open and the camera moves smoothly forward out onto the rooftop party, the disco ball sparkles, balloons bob, gold fireworks burst over the city skyline, light flares. Smooth, stylish, exciting" },
      hero: { kind: "edit", refs: ["gate_open"], ar: "9:16", prompt: "Recompose as a vertical party background: clusters of gold and blush balloons and a sparkling disco ball frame the top, a glowing champagne tower and string lights frame the bottom, the centre is a soft night sky with dreamy golden bokeh of the city, calm and uncluttered so a name can be written over it. No people, no text" },
      loop: { kind: "flf", first: "hero", last: "hero", dur: "8s", prompt: `${LOOP}. The disco ball turns slowly casting sparkles, balloons bob gently, champagne bubbles rise, city lights twinkle` },
      overlay: { kind: "t2v", dur: "8s", prompt: `${OVERLAY}. Shimmering gold and blush metallic confetti and glitter flutter down slowly through the frame, catching the light, celebratory slow motion` },
      portrait: { kind: "image", ar: "4:5", prompt: `Glamorous stylised 3D caricature illustration in a premium animated-film style of a stylish woman celebrating her 30th birthday: glossy wavy hair, a champagne-gold sequin dress, raising a glass of champagne and laughing, surrounded by gold and blush balloons, soft party lighting, softly blurred rooftop city lights behind her. Chic and fun, not childish. ${NO_TEXT}` },
      portrait_anim: { kind: "i2v", first: "portrait", dur: "5", prompt: "She laughs and raises her champagne glass in a toast, her hair sways, sequins sparkle, balloons bob and confetti falls. Static camera, lively natural motion, stylised animation" },
      venue: { kind: "image", ar: "4:3", prompt: `A glamorous fashion-illustration style painting with gouache and metallic gold ink of an elegant rooftop bar at night above a city skyline, string lights, lounge seating, palms in planters and a starry sky. The painting fades softly into plain white paper at its edges, isolated on a white background. ${NO_TEXT}` },
      corner: { kind: "edit", refs: ["envelope"], ar: "1:1", prompt: "In the same colours as the reference, paint one festive corner arrangement of gold and blush balloons, a small champagne coupe and gold art deco streamers, in glamorous gouache and metallic gold ink, designed to sit in the top-left corner of a page, isolated on a pure plain white background, the rest of the image empty white. No text" },
      divider: { kind: "edit", refs: ["envelope"], ar: "4:1", prompt: "In the same colours as the reference, paint one slim horizontal art deco divider in metallic gold ink with a small sunburst in the centre and symmetrical geometric lines, isolated on a pure plain white background with nothing else. No text" },
      music: { kind: "music", ms: 90000, prompt: "Glamorous, upbeat nu-disco party instrumental. It opens with 12 seconds of shimmering synth pads and a filtered beat building anticipation, then at about 14 seconds the full groove drops with funky bass, disco strings and handclaps, celebratory and stylish, no vocals" }
    },
    invite: {
      intro: "Pop the champagne",
      names: "Ava",
      title: "is turning thirty",
      date: "2027-02-27", time: "19:30", rsvp_by: "2027-02-10", closing: "Dress up, dance hard, toast to thirty",
      blocks: [
        { type: "countdown", title: "Counting down", text: "Thirty, flirty and thriving" },
        { type: "schedule", title: "The night", text: "7:30 pm | Champagne arrival | Welcome cocktails at sunset\n8:30 pm | Dinner | Shared plates by the pool\n10:00 pm | Cake & toasts | Bring your best story\n10:30 pm | Dance floor | Until late" },
        { type: "venue", title: "The rooftop", name: "The Skyline Rooftop", address: "Adelaide SA 5000", text: "Take the lift to level 12 and follow the music." },
        { type: "dress", title: "Dress code", text: "Champagne glam", women: "Sequins, satin, sparkle", men: "Velvet blazers and sharp suits", colours: "#f3e2c4, #efc9c3, #d9b57a, #ffffff" },
        { type: "gifts", title: "Gifts", text: "No gifts, please. Your company and a heartfelt toast are more than enough." },
        { type: "faq", title: "Good to know", text: "Is there parking? | Wilson car park next door; rideshare recommended.\nCan I bring a plus-one? | Your invite shows how many seats we have saved for you." }
      ]
    }
  },
  {
    slug: "santorini-destination",
    name: "Romantic Destination Wedding",
    tone: "light",
    fonts: { script: "Parisienne", serif: "Cormorant Garamond", scale: .95 },
    colors: { ink: "#23415a", g1: "#9fc3d9", g2: "#3d6f92", card: "#fffefa", cardink: "#23415a", accent: "#3d6f92" },
    style: "sun-washed Santorini romance, whitewashed walls, Aegean blue, magenta bougainvillea, olive branches",
    paint: "airy loose watercolour on cotton paper with soft Aegean blues, whites, olive green and bougainvillea pink",
    shots: {
      envelope: { kind: "image", ar: "9:16", prompt: `${PHOTO}. ${ENVELOPE_FRAME}. A wedding envelope of soft pale-blue Belgian linen, hand-embroidered with delicate olive branches, magenta bougainvillea blossoms and a tiny white chapel dome in fine thread, with natural deckled edges. The wax seal is crisp white wax with a fine blue marbling, pressed with an elegant script monogram reading "I & M" and a small embossed scallop shell. A sprig of olive leaves rests beside it` },
      envelope_open: { kind: "edit", refs: ["envelope"], ar: "9:16", prompt: OPEN_END },
      open: { kind: "flf", first: "envelope", last: "envelope_open", dur: "8s", prompt: OPEN_FILM },
      gate_closed: { kind: "image", ar: "9:16", prompt: `Cinematic photograph in warm late-afternoon sun, symmetrical straight-on camera. A pair of closed, weathered Aegean-blue wooden double doors set in a gleaming whitewashed Cycladic wall, framed by cascading magenta bougainvillea and a terracotta pot of olive tree, with bright sunlight glowing around the door frame. Fresh, romantic, Mediterranean. ${NO_TEXT}` },
      gate_open: { kind: "edit", refs: ["gate_closed"], ar: "9:16", prompt: "Same blue doors, same wall and bougainvillea, same camera. The doors have now swung fully open, revealing a breathtaking view of the Santorini caldera at sunset: whitewashed houses and blue domes cascading down the cliff, a sparkling sea with a white sailboat, and a sky of peach and gold" },
      entrance: { kind: "flf", first: "gate_closed", last: "gate_open", dur: "8s", prompt: "Romantic cinematic shot. The blue wooden doors swing open and the camera glides gently forward through the doorway toward the glittering Santorini caldera at sunset; bougainvillea petals drift on the sea breeze, sunlight flares softly. Smooth, slow, dreamy" },
      hero: { kind: "edit", refs: ["gate_open"], ar: "9:16", prompt: "Recompose as a vertical background for a wedding invitation: magenta bougainvillea and a whitewashed arch frame the top, a white terrace with olive branches and candles frames the bottom, the centre is the soft glowing sunset sky over the Aegean sea, calm and uncluttered so names can be written over it. No people, no text" },
      loop: { kind: "flf", first: "hero", last: "hero", dur: "8s", prompt: `${LOOP}. The sea sparkles and gently ripples, bougainvillea sways in the breeze, candle flames flicker, soft sunset light glimmers` },
      overlay: { kind: "t2v", dur: "8s", prompt: `${OVERLAY}. Delicate magenta bougainvillea petals and a few white petals drift slowly sideways and downward as if on a gentle sea breeze, with soft glints of sunlight, dreamy slow motion` },
      portrait: { kind: "image", ar: "4:5", prompt: `Romantic stylised 3D caricature illustration in a premium animated-film style of a couple riding a mint-green Vespa scooter along a Santorini cliff path: the bride in a flowing white boho dress with a flower crown and her veil streaming behind, the groom in a light linen suit, both laughing, whitewashed houses and blue domes behind them in warm sunset light. Charming, refined, not childish. ${NO_TEXT}` },
      portrait_anim: { kind: "i2v", first: "portrait", dur: "5", prompt: "The couple ride the Vespa happily, her veil and dress flow in the wind, they laugh and he glances back at her, bougainvillea petals swirl. Gentle motion, stylised animation" },
      venue: { kind: "image", ar: "4:3", prompt: `An airy loose watercolour illustration of Santo Wines winery terrace in Pyrgos, Santorini: whitewashed terraces overlooking the caldera at sunset, string lights, the sea and Thirasia island beyond. The painting fades softly into plain white paper at its edges, isolated on a white background. ${NO_TEXT}` },
      corner: { kind: "edit", refs: ["envelope"], ar: "1:1", prompt: "In the same style and colours as the reference, paint one watercolour corner spray of magenta bougainvillea, olive branches and a tiny blue Cycladic dome, designed to sit in the top-left corner of a page, isolated on a pure plain white background, the rest of the image empty white. No text" },
      divider: { kind: "edit", refs: ["envelope"], ar: "4:1", prompt: "In the same style and colours as the reference, paint one slim horizontal watercolour divider: a small scallop shell in the centre with symmetrical olive sprigs, isolated on a pure plain white background with nothing else. No text" },
      music: { kind: "music", ms: 90000, prompt: "Romantic Mediterranean wedding instrumental. It opens with 12 seconds of gentle fingerpicked Spanish guitar and soft sea-like pads, then at about 14 seconds a warm melody enters on bouzouki, accordion and strings with a light, sunny rhythm, cinematic and dreamy, no vocals" }
    },
    invite: {
      intro: "Join us on the island of light",
      names: "Isla & Mateo",
      title: "are getting married in Santorini",
      date: "2027-09-18", time: "18:00", rsvp_by: "2027-05-30", closing: "See you by the sea",
      blocks: [
        { type: "countdown", title: "Island time", text: "Until sunset, vows and the sea" },
        { type: "boarding", title: "Your boarding pass", from: "ADL Adelaide", to: "JTR Santorini", text: "We recommend flying via Athens. Book early; September fills fast." },
        { type: "schedule", title: "The celebrations", text: "Day: Friday\n7:00 pm | Welcome night | Souvlaki and sunset in Oia\nDay: Saturday\n6:00 pm | Ceremony | On the caldera terrace at sunset\n7:30 pm | Dinner & dancing | Under the string lights\nDay: Sunday\n12:00 pm | Catamaran recovery cruise | Swim, sun and leftover cake" },
        { type: "venue", title: "The venue", name: "Santo Wines", address: "Pyrgos 847 00, Santorini, Greece", text: "A clifftop winery with the best sunset on the island." },
        { type: "dress", title: "What to wear", text: "Mediterranean chic", women: "Flowing dresses; flat sandals for the terraces", men: "Linen suits in white, sand or sky blue", colours: "#ffffff, #cfe3f2, #e9d8c4, #b6c7a2" },
        { type: "things", title: "Things to do", text: "Oia sunset | Get there by 6 pm for a spot |\nAmmoudi Bay | Swim off the rocks and eat grilled octopus |\nAkrotiri ruins | A Bronze Age town frozen in ash |" },
        { type: "hotels", title: "Where to stay", text: "Canaves Oia | Oia | Cave suites with plunge pools |\nAstra Suites | Imerovigli | Ask for the caldera view |" },
        { type: "faq", title: "Good to know", text: "How do we get around? | ATVs, taxis or our shuttle from Fira on the wedding day.\nWill it be hot? | Around 25 degrees in September, with a lovely evening breeze." }
      ]
    }
  },
  {
    slug: "cloud-baby-shower",
    name: "Luxury Baby Shower",
    tone: "light",
    fonts: { script: "Sacramento", serif: "Cormorant Garamond", scale: 1.05 },
    colors: { ink: "#3b4a52", g1: "#c7b07a", g2: "#8c7340", card: "#fffefb", cardink: "#3b4a52", accent: "#7aa7a0" },
    style: "dreamy luxury nursery, cloud white, soft mint and sky blue, pearls, baby's breath, silver",
    paint: "soft dreamy watercolour with pearl and silver accents, cloud white, pale mint, sky blue and cream",
    shots: {
      envelope: { kind: "image", ar: "9:16", prompt: `${PHOTO}. ${ENVELOPE_FRAME}. A luxurious baby shower envelope of cloud-white velvet, hand-embroidered with delicate baby's breath, tiny pearl beads, soft mint leaves and a small embroidered hot-air balloon in silver thread. The wax seal is soft pale-mint wax with pearl shimmer, pressed with a tiny stork carrying a bundle above the initial "C" in a dainty serif. A short silver satin ribbon rests beside it` },
      envelope_open: { kind: "edit", refs: ["envelope"], ar: "9:16", prompt: OPEN_END },
      open: { kind: "flf", first: "envelope", last: "envelope_open", dur: "8s", prompt: OPEN_FILM },
      gate_closed: { kind: "image", ar: "9:16", prompt: `Dreamy cinematic photograph, symmetrical straight-on camera. A pair of closed, elegant cream-painted nursery doors with silver handles, framed by an arch of white roses, baby's breath and pastel mint and sky-blue balloons, with soft heavenly light glowing around the door edges. Gentle, magical, luxurious. ${NO_TEXT}` },
      gate_open: { kind: "edit", refs: ["gate_closed"], ar: "9:16", prompt: "Same doors and floral arch, same camera. The doors have now swung fully open, revealing a magical sky world beyond: soft fluffy clouds, pastel hot-air balloons in mint, sky blue and cream floating gently, tiny twinkling stars and a crescent moon in a dreamy dawn sky" },
      entrance: { kind: "flf", first: "gate_closed", last: "gate_open", dur: "8s", prompt: "Magical cinematic shot. The nursery doors open softly and the camera floats gently forward into a dreamy sky of clouds and pastel hot-air balloons, stars twinkle, soft light glows, a few soap bubbles float by. Gentle, slow, enchanting" },
      hero: { kind: "edit", refs: ["gate_open"], ar: "9:16", prompt: "Recompose as a vertical background for a baby shower invitation: pastel hot-air balloons and fluffy clouds frame the top, soft clouds, white roses and baby's breath frame the bottom, the centre is calm luminous pastel sky with a few tiny stars, uncluttered so names can be written over it. No people, no text" },
      loop: { kind: "flf", first: "hero", last: "hero", dur: "8s", prompt: `${LOOP}. Clouds drift very slowly, balloons bob gently, tiny stars twinkle, soft light glows` },
      overlay: { kind: "t2v", dur: "8s", prompt: `${OVERLAY}. Iridescent soap bubbles of different sizes float slowly upward through the frame with tiny twinkling silver star sparkles, gentle and magical` },
      portrait: { kind: "image", ar: "4:5", prompt: `Adorable stylised 3D illustration in a premium animated-film style of a happy expecting couple: the mother-to-be in a flowing mint dress cradling her baby bump, her partner hugging her from behind, both smiling, surrounded by pastel balloons and soft clouds, a sleepy plush teddy bear at their feet, gentle soft lighting. Sweet, refined, not childish. ${NO_TEXT}` },
      portrait_anim: { kind: "i2v", first: "portrait", dur: "5", prompt: "The couple sway gently and smile, she rests her hand on her bump, he kisses her cheek, balloons bob and soft bubbles float by. Static camera, tender natural motion, stylised animation" },
      venue: { kind: "image", ar: "4:3", prompt: `A soft dreamy watercolour illustration of an elegant garden tea room with white wrought-iron furniture, pastel balloons, hydrangeas and a glass conservatory, in cloud white, mint and sky blue with silver accents. The painting fades softly into plain white paper at its edges, isolated on a white background. ${NO_TEXT}` },
      corner: { kind: "edit", refs: ["envelope"], ar: "1:1", prompt: "In the same colours as the reference, paint one soft watercolour corner arrangement of baby's breath, mint leaves, a tiny pastel hot-air balloon and pearl dots, designed to sit in the top-left corner of a page, isolated on a pure plain white background, the rest of the image empty white. No text" },
      divider: { kind: "edit", refs: ["envelope"], ar: "4:1", prompt: "In the same colours as the reference, paint one slim horizontal watercolour divider: a tiny cloud with a crescent moon in the centre and symmetrical sprigs of baby's breath with pearl dots, isolated on a pure plain white background with nothing else. No text" },
      music: { kind: "music", ms: 90000, prompt: "Tender, magical baby shower instrumental. It opens with 12 seconds of a delicate music box and celesta lullaby, then at about 14 seconds soft strings, harp and gentle piano join with a warm, joyful, floating melody, dreamy and luxurious, no vocals" }
    },
    invite: {
      intro: "Oh baby, a little one is on the way",
      names: "Chloe & Sam",
      title: "invite you to a baby shower",
      date: "2027-04-17", time: "14:00", rsvp_by: "2027-04-01", closing: "With love from the three of us",
      blocks: [
        { type: "countdown", title: "Not long now", text: "Tiny toes are on their way" },
        { type: "schedule", title: "The afternoon", text: "2:00 pm | High tea | Finger sandwiches and scones\n3:00 pm | Games | Guess the bump and baby bingo\n4:00 pm | Wishes for baby | Write a note for the time capsule" },
        { type: "venue", title: "Where", name: "The Glasshouse Tea Room", address: "Adelaide Botanic Garden, North Terrace, Adelaide SA 5000", text: "Inside the Botanic Garden; enter from the Hackney Road gate." },
        { type: "dress", title: "What to wear", text: "Garden party pastels", women: "Soft florals and pastels", men: "Light linen and smart casual", colours: "#ffffff, #d8efe6, #d6e8f5, #f3ead8" },
        { type: "gifts", title: "Gifts", text: "We would love a favourite children's book with a note inside instead of a card. Our registry is below if you would like it.", link: "" },
        { type: "faq", title: "Good to know", text: "Is it boys and girls? | Everyone is welcome!\nIs there parking? | Paid parking on Hackney Road and Plane Tree Drive." }
      ]
    }
  }
];

// Prices in US dollars at fal.ai (checked December 2026). Used to stop before going over budget.
export const PRICES = {
  image: () => 0.15, edit: () => 0.15,
  flf: s => 0.20 * parseInt(s.dur || "8"), t2v: s => 0.20 * parseInt(s.dur || "8"),
  i2v: s => 0.112 * parseInt(s.dur || "5"), music: s => 0.6 * Math.ceil((s.ms || 60000) / 60000)
};
export const ENDPOINTS = {
  image: "fal-ai/nano-banana-pro", edit: "fal-ai/nano-banana-pro/edit",
  flf: "fal-ai/veo3.1/first-last-frame-to-video", t2v: "fal-ai/veo3.1",
  i2v: "fal-ai/kling-video/v3/pro/image-to-video", music: "fal-ai/elevenlabs/music"
};
