# LockIn Studio: art requests for ChatGPT (layer specs)

The vertical slice uses only the approved art. These new layers would lift the two flagship designs further. They are optional: each must be original, contain no text, logos, real people or copyrighted motifs, and passes owner review before use. Approved images are never edited; new layers are added beside them.

General rules for every layer:
- PNG, sRGB, no metadata.
- Transparent background where an alpha channel is stated; otherwise opaque.
- Same lighting as the existing scene: warm late-dusk light from the upper left for Royal Punjabi, soft morning light from the upper right for Château.
- Sizes are exact. Hand back one file per layer, named as below.

## Royal Punjabi (South Asian luxury)
| File | Size | Alpha | What it is |
|---|---|---|---|
| `rp-arch-front.png` | 1536 x 2304 | yes | Carved sandstone jharokha arch framing the hero, foreground layer only. Inner opening transparent, with its edge following an arch whose top sits at 14% of height and sides at 8% and 92% of width. Gold leaf inlay, marigold garland swags on the top third. Used in front of hero.jpg for parallax (moves slower than the scene). |
| `rp-mid-lanterns.png` | 1536 x 2304 | yes | Hanging brass lanterns and strings of fairy lights only, on transparent, top 45% of the frame; mid-depth parallax layer. |
| `rp-petals.png` | 1024 x 1024 | yes | Sprite sheet, 4 x 4 grid of single marigold petals and small jasmine flowers, each centred in a 256 px cell, varied angles, soft shadowless edges. Replaces the drawn petals. |
| `rp-medallion.png` | 1024 x 1024 | yes | Blank embossed gold-on-ivory medallion (no letters), circular, 900 px diameter centred; the monogram letters are added live in code. |
| `rp-paper.png` | 1024 x 1024 | no | Seamless ivory handmade-paper texture with faint gold flecks, tileable on all edges, low contrast (detail std under 6 levels). |

## Château Contemporary (European)
| File | Size | Alpha | What it is |
|---|---|---|---|
| `ec-moulding-front.png` | 1536 x 2304 | yes | Pale limestone arched window moulding with climbing white roses and eucalyptus, foreground only. Inner opening transparent, arch top at 10% height, sides at 7% and 93% width. |
| `ec-blossom.png` | 1024 x 1024 | yes | 4 x 4 sprite sheet of single white and blush rose petals, 256 px cells. |
| `ec-paper.png` | 1024 x 1024 | no | Seamless warm-white cotton paper texture, tileable, low contrast. |

## Open envelopes (still held)
See `OPEN-ENVELOPE-REQUEST.md`, sent separately. The approved closed envelopes are never altered. If continuity cannot be met, deliver a new matching closed and open pair as an optional set instead.
