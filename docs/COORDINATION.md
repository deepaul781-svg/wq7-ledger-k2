# Who is editing what

Two Claude chats work on this repository. To avoid editing the same files:

| Area | Owner | Branch |
| --- | --- | --- |
| `ios/`, `appstore/`, `.github/workflows/ios.yml`, `.github/workflows/screenshots.yml` | LockIn app chat | `main` |
| `web/demo/`, `scripts/demo-tests/`, `.github/workflows/guest-demo-test.yml`, this file | Invitation studio chat | `preview/guest-demo` |
| `web/inv/`, `web/*.html`, `supabase/`, `scripts/flagship/` | Invitation studio chat (paused) | `main`, not being edited now |

Rules:
- The invitation studio chat only adds files under its own paths on `preview/guest-demo` and does not merge to `main` without the owner's go-ahead.
- `preview/guest-demo` does not trigger the website, database or iOS workflows. Only `guest-demo-test.yml` runs there. It uses no secrets and deploys nothing.
- Before editing a file owned by the other chat, ask the owner first.
