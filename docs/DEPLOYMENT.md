# Publish the Wayfarer website

[Back to the website overview](../README.md)

> The website is currently deployed on **Vercel**. Follow the [Vercel authentication guide](VERCEL.md) for that deployment. The steps below are an alternative using Firebase Hosting and Cloud Functions.

## Firebase setup

1. Select project `wayfarer-11-2026` and enable Firebase Hosting. The provided web address is `https://wayfarer-11-2026.web.app` once Hosting is deployed.
2. Install the official Firebase CLI and log in to your account. Cloud Functions deployment requires the project's Blaze billing plan; do not enable billing or paid resources without the project owner's decision.
3. In `functions/`, run `npm ci` with Node 22+.
4. Copy `functions/.env.example` to `functions/.env.wayfarer-11-2026`. Set `CLOUD_ALLOWED_UIDS` to the preview account's UID. Keep this file untracked. An empty allowlist denies all desktop handoffs by default.
5. Confirm Google and Email/Password are enabled under Firebase Authentication and that the hosted domain is in Authorized domains. Google OAuth must allow `https://wayfarer-11-2026.firebaseapp.com/__/auth/handler`.
6. Deploy only these components:

```sh
firebase deploy --only functions,hosting --project wayfarer-11-2026
```

This command does not deploy Firestore rules. The backend uses the Admin SDK in the function runtime, with platform-managed credentials. **Never put a service-account key in the app or the website.** If custom-token signing reports a permissions error, configure the runtime service account's signing permissions using Firebase's official custom-token documentation.

7. Configure Firestore TTL for `deleteAfter` in the `desktopAuthRequests` and `desktopAuthRateLimits` collection groups. Expiry is checked in code even if TTL deletion is delayed. TTL is cleanup, not the access-control mechanism.
8. Keep direct client access to these two collections denied. The existing preview rules allow only the user's own `/users/{uid}` documents and therefore deny these collections already. Review rules before a multi-user launch; do not replace current rules with an allow-all rule.
9. In the desktop test build's `src/config/firebase-config.json`, add `"hostedAuthUrl": "https://wayfarer-11-2026.web.app"` and restart that build. Hosted mode registers `wayfarer-test://`, so it cannot steal the installed app's future `wayfarer://` handler. The desktop now defaults to the public sign-in website and does not fall back to localhost.

## Downloads

Set `public/release.json` to a verified **HTTPS** installer/ZIP URL, version, channel, and release note when ready. Leave `url: null` to show the honest unavailable state. Do not commit installed profiles, saves, backups, credentials, or large runtime binaries to this repository. A private GitHub release URL cannot serve unauthenticated public downloads.

## Custom domain

Connect a purchased domain in Firebase Hosting. Update `AUTH_ALLOWED_ORIGINS`, `public/assets/js/config.js` (`authDomain` when using a custom authentication handler domain), the CSP `frame-src` in `firebase.json`, Firebase Authorized domains, and the Google OAuth redirect-handler URI. Then update the desktop `hostedAuthUrl` to the chosen site origin.
