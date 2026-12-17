# RSVP contract: formal invitations

This file is for the LockIn app chat and anyone building a client. It is the one RSVP shape for formal invitations (weddings, birthdays and other designed invitations), on the web and later in the iOS app. Party events (BBQs, footy) keep their own `rsvp` call; the bottom section shows how the two line up.

Source of truth: `supabase/invites.sql`. Machine-readable payload: `docs/rsvp-contract.schema.json`. Reference client: `web/demo/guest.html`.

## The call

```
rpc invite_rsvp(p_slug text, p_guest_token text, p jsonb) → { "ok": true }
```

| Argument | Rule |
| --- | --- |
| `p_slug` | The invitation's slug from its link. |
| `p_guest_token` | 32 lowercase hex characters (16 random bytes), made once per device and invitation and kept. The server stores only its hash. Same token = same reply, so **sending again edits the reply**. Fewer than 16 characters is refused. |
| `p` | See below. |

### `p` fields

| Field | Type | Rule |
| --- | --- | --- |
| `name` | string | Required, 1–80 characters after trimming. |
| `attending` | boolean | Required. `true` = coming, `false` = not coming. There is no "maybe" on formal invitations. |
| `party_size` | integer | Includes the guest. `0` when not attending. When attending, `1` to the invitation's `rsvp.max_guests` (the server clamps it). |
| `diet` | string[] | Optional, up to 12 tags of 40 characters. The web uses: Vegetarian, Vegan, Gluten free, Dairy free, Nut allergy, Halal. |
| `diet_other` | string | Optional, 200 characters. |
| `meal` | string | Optional, 80 characters (for invitations with meal choices). |
| `song` | string | Optional, 120 characters. |
| `answer` | string | Optional, 500 characters (the host's custom question). |
| `note` | string | Optional, 500 characters. |
| `phone`, `email` | string | Optional, 30 and 120 characters. |
| `guest_ref` | string of digits | Optional, the guest-list row a personal link was made for. |

Clients send only fields they collect. When `attending` is `false`, clients send empty diet, song and party size 0.

### Errors (the exception text is shown to the guest as-is)

| Message | When |
| --- | --- |
| `Please add your name` | Name empty after trimming. |
| `Please refresh the page and try again` | Guest token missing or too short. |
| `Replies have closed` | Now is after the end of the `rsvp_by` day in the invitation's time zone (`data.tz`, default `Australia/Melbourne`). **Added on `preview/guest-demo`; not deployed yet.** |
| `This invitation has reached its reply limit` | 2,000 replies. |
| Network failure | The client keeps the guest's answers, shows "Your reply wasn't sent. Check your connection and try again." and lets them retry. |

### Reading replies

`host_invite(p_slug, p_host_token)` returns `rsvps[]` with every field above plus `updated_at`, newest first.

## Line-up with the party-event `rsvp` used by the iOS app today

The iOS app (`ios/LockIn/Core/API.swift`) calls `rsvp(p_slug, p_guest_token, p_name, p_status, p_plus_ones)` with status `going | maybe | no` and plus-ones `0–5`. When the app shows formal-invitation replies, map them like this:

| invite_rsvp | party-event equivalent |
| --- | --- |
| `attending: true` | `status: "going"` |
| `attending: false` | `status: "no"` |
| (no equivalent) | `status: "maybe"` is not offered on formal invitations |
| `party_size: n` (n ≥ 1) | `plusOnes: n - 1` |
| `party_size: 0` | `plusOnes: 0` |

The guest token rule is the same in both: at least 16 characters, one per device, hashed on the server.

**For the app chat:** no iOS files were changed. When the app gains formal invitations, it can send `p` exactly as above. `docs/rsvp-contract.schema.json` validates it, and `scripts/demo-tests/rsvp_contract_test.py` shows the round trip against the real SQL.
