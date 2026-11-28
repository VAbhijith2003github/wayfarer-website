# Wayfarer website

The public-facing website for the Wayfarer Windows app. Separate desktop source: [wayfarer](https://github.com/VAbhijith2003github/wayfarer).

Includes a responsive Porcelain Blue landing page, interactive illustrative workspace, theme previews, download-release configuration, Firebase Google/email sign-in, password recovery, privacy information, and a PKCE-bound desktop authentication handoff backend.

## Run locally

Use Node 22 or newer.

```sh
npm test
npm run preview
```

Open `http://localhost:5180`. The static preview deliberately returns a clear unavailable response for authentication API requests; use deployed Firebase Hosting or the Firebase emulators for the backend. Browser Google sign-in requires an authorized domain in Firebase Authentication.

## Deployment status

This repository contains deployable code. Pushing it to GitHub does **not** deploy Firebase Hosting or the authentication function. No existing Firestore rules or user saves were changed. The public installer URL remains unset until a release artifact is chosen; the page states this instead of offering a broken download.

## Firebase setup

1. Select project `wayfarer-2223` and enable Firebase Hosting. The provided web address is `https://wayfarer-2223.web.app` once Hosting is deployed.
2. Install the official Firebase CLI and log in to your account. Cloud Functions deployment requires the project's Blaze billing plan; do not enable billing or paid resources without the project owner's decision.
3. In `functions/`, run `npm ci` with Node 22+.
4. Copy `functions/.env.example` to `functions/.env.wayfarer-2223`. Set `CLOUD_ALLOWED_UIDS` to the preview account's UID. Keep this file untracked. An empty allowlist denies all desktop handoffs by default.
5. Confirm Google and Email/Password are enabled under Firebase Authentication and that the hosted domain is in Authorized domains. Google OAuth must allow `https://wayfarer-2223.firebaseapp.com/__/auth/handler`.
6. Deploy only these components:

```sh
firebase deploy --only functions,hosting --project wayfarer-2223
```

This command does not deploy Firestore rules. The backend uses the Admin SDK in the function runtime, with platform-managed credentials. **Never put a service-account key in the app or the website.** If custom-token signing reports a permissions error, configure the runtime service account's signing permissions using Firebase's official custom-token documentation.

7. Configure Firestore TTL for `deleteAfter` in the `desktopAuthRequests` and `desktopAuthRateLimits` collection groups. Expiry is checked in code even if TTL deletion is delayed. TTL is cleanup, not the access-control mechanism.
8. Keep direct client access to these two collections denied. The existing preview rules allow only the user's own `/users/{uid}` documents and therefore deny these collections already. Review rules before a multi-user launch; do not replace current rules with an allow-all rule.
9. In the desktop test build's `firebase-config.json`, add `"hostedAuthUrl": "https://wayfarer-2223.web.app"` and restart that build. Hosted mode registers `wayfarer-test://`, so it cannot steal the installed app's future `wayfarer://` handler. The existing app code keeps localhost sign-in unless this option is explicitly configured.

## Authentication design

1. Desktop generates a random verifier and state and sends only the SHA-256 verifier challenge to `POST /api/auth/begin`.
2. Browser opens `sign-in.html?request=…&state=…` and signs in using Firebase.
3. `POST /api/auth/complete` verifies the browser's Firebase ID token, the preview allowlist, state, request expiry, and pending status. It returns a random one-time code; only its hash is stored.
4. The website's **Open Wayfarer** link carries the request ID, state, and short-lived code. It contains no Google token, Firebase session token, refresh token, or password.
5. Desktop exchanges the code together with its secret verifier. A Firestore transaction consumes the request once. Firebase Admin mints a custom token for the **same existing UID**. Desktop exchanges it for a normal Firebase ID/refresh session and stores that session using Windows-protected storage.

Requests expire after five minutes. Wrong verifiers, altered state, unapproved identities, expired requests, repeated browser completion, and duplicate exchanges are rejected. API routes reject unexpected browser origins and apply per-IP-derived, ten-minute request limits. Single-use handoff consumption happens before token minting: if minting fails, the user starts a fresh sign-in rather than replaying a consumed handoff.

No public sign-up flow is advertised. Standalone browser sign-in does not display workspace records and does not by itself sign the desktop app in. Do not claim general public cloud access while the app and Firestore rules are still preview-restricted.

## Downloads

Set `public/release.json` to a verified **HTTPS** installer/ZIP URL, version, channel, and release note when ready. Leave `url: null` to show the honest unavailable state. Do not commit installed profiles, saves, backups, credentials, or large runtime binaries to this repository. A private GitHub release URL cannot serve unauthenticated public downloads.

## Custom domain

Connect a purchased domain in Firebase Hosting. Update `AUTH_ALLOWED_ORIGINS`, `public/config.js` (`authDomain` when using a custom authentication handler domain), the CSP `frame-src` in `firebase.json`, Firebase Authorized domains, and the Google OAuth redirect-handler URI. Then update the desktop `hostedAuthUrl` to the chosen site origin.

## Verification and release limits

- Tests cover single-use exchanges, simultaneous redemption, expiry, PKCE/state mismatch, identity restrictions, and handoff replacement.
- Browser QA covers the illustrative focus timer, task checks, theme controls, responsive layout, and sign-in UI.
- Complete Google sign-in → deployed function → packaged desktop deep-link return must be tested after deployment and protocol registration. Local policy tests are not a substitute for that check.
- End-to-end encryption, general multi-user rollout, and account deletion remain work in the desktop/cloud product. The site's privacy page states this explicitly.
- No ads or analytics are included.

Font: Montserrat, SIL Open Font License (see `public/assets/OFL.txt`). Application and website code are private-source by default; third-party assets retain their own licenses.
