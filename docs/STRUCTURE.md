# Website repository structure

Public pages, shared authentication logic and platform entry points have separate
homes. Existing page URLs and `/api/auth/*` endpoints are preserved.

| Directory | Responsibility |
| --- | --- |
| `public/` | Homepage, sign-in, privacy and release metadata |
| `public/assets/js/` | Browser behavior and public Firebase configuration |
| `public/assets/css/` | Website and authentication styles |
| `public/assets/fonts/` | Montserrat and its license |
| `public/assets/images/` | Branding images |
| `src/auth/` | Canonical, platform-independent handoff policy |
| `src/server/` | Server-only Firebase service and HTTP/Vercel handling |
| `api/auth/` | Vercel-discovered route adapters; no business logic |
| `functions/` | Optional Firebase Functions deployment adapter |
| `tests/` | Security policy, HTTP behavior and browser authentication tests |
| `scripts/` | Build preparation, asset checks and local preview |

`npm run build` validates local page/style asset references and compatibility
destinations, then prepares `functions/lib/bridge-core.cjs` from the single source
in `src/auth/`. This generated copy is ignored by Git; Firebase's predeploy hook
prepares it automatically. The Firebase source upload therefore remains
self-contained without maintaining duplicate authentication code.

Vercel uses `npm run build` and serves `public/`. Do not change its project root
to `public/`: endpoint adapters and server source must remain available.

Legacy top-level JS/CSS and asset URLs are rewritten to their new locations in
both Vercel and Firebase Hosting configuration, so cached pages and existing
links remain usable. New pages reference the organized asset paths directly.

The Firebase project, authentication flow, environment variables, access rules
and user records are unchanged by this reorganization.

The auth service uses Firebase Admin for token verification/minting and its bounded REST storage adapter for server-side handoffs. The unused direct Firestore SDK dependency and duplicate generated bridge alias have been removed. Browser authentication already uses the Firebase client SDK.
