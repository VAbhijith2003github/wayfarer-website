# How desktop sign-in works

[Back to the website overview](../README.md)

The current production website is https://wayfarer-website.vercel.app. Its same-origin `/api/auth/*` routes run as Vercel Functions, while Firebase still handles identity and temporary handoff storage. See [Vercel setup](VERCEL.md) for server credentials and domain authorization.

## Authentication design

1. Desktop generates a random verifier and state, then immediately opens `sign-in.html?challenge=…&state=…&scheme=wayfarer-test`. The verifier remains in the desktop process.
2. The browser sends the public challenge and state to `POST /api/auth/begin`, then enables Firebase sign-in once the request is ready. Preparation has a 12-second timeout and a visible retry action; existing request-ID links remain supported.
3. `POST /api/auth/complete` verifies the browser's Firebase ID token, the preview allowlist, state, request expiry, and pending status. It returns a random one-time code; only its hash is stored.
4. The website's **Open Wayfarer** link carries the request ID, state, and short-lived code. It contains no Google token, Firebase session token, refresh token, or password.
5. Desktop exchanges the code together with its secret verifier. A Firestore transaction consumes the request once. Firebase Admin mints a custom token for the **same existing UID**. Desktop exchanges it for a normal Firebase ID/refresh session and stores that session using Windows-protected storage.

Requests expire after five minutes. Wrong verifiers, altered state, unapproved identities, expired requests, repeated browser completion, and duplicate exchanges are rejected. API routes reject unexpected browser origins and apply per-IP-derived, ten-minute request limits. Single-use handoff consumption happens before token minting: if minting fails, the user starts a fresh sign-in rather than replaying a consumed handoff.

No public sign-up flow is advertised. Standalone browser sign-in does not display workspace records and does not by itself sign the desktop app in. Do not claim general public cloud access while the app and Firestore rules are still preview-restricted.
