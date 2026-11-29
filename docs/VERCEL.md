# Authentication on Vercel

[Back to the website](../README.md)

Production website: **https://wayfarer-website.vercel.app**

The website uses Vercel Functions for the desktop authentication handoff and Firebase Authentication/Firestore for identity and temporary requests. This path does not deploy Firebase Cloud Functions. The Blaze requirement in the alternate Firebase Hosting guide applies to that alternate deployment, not automatically to this Vercel setup. Provider quotas and the project's existing plan still apply.

## 1. Keep the repository root as the Vercel project root

The project root must contain `package.json`, `vercel.json`, `api/`, `src/server/`, and `public/`. Do not set Vercel's Root Directory to `public`: that would exclude the API code. The output directory is `public`; build command is `npm run build`; Node runtime is 22.x.

The API files map to:

| Endpoint | Purpose |
| --- | --- |
| `POST /api/auth/begin` | Start an expiring desktop request bound to the verifier challenge |
| `POST /api/auth/complete` | Verify the browser's Firebase identity and issue a one-time code |
| `POST /api/auth/exchange` | Redeem the code and secret verifier for a session token for the same UID |

`GET` returns 405. A POST without server configuration returns a safe 503 rather than an unhandled crash.

## 2. Authorize the website in Firebase

In Firebase Authentication → Settings → Authorized domains, add exactly:

```text
wayfarer-website.vercel.app
```

Keep `authDomain` in the browser config as `wayfarer-11-2026.firebaseapp.com`. Google OAuth continues to return to `https://wayfarer-11-2026.firebaseapp.com/__/auth/handler`; the public page itself is on Vercel. A custom auth-handler domain is not required.

## 3. Set server-only environment variables

In **Vercel → wayfarer-website → Settings → Environment Variables**, add these for **Production**:

| Name | Value |
| --- | --- |
| `FIREBASE_PROJECT_ID` | `wayfarer-11-2026` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | The complete JSON credential for a dedicated Firebase server service account |
| `CLOUD_ALLOWED_UIDS` | The permitted Firebase preview UID(s), comma-separated |
| `AUTH_ALLOWED_ORIGINS` | `https://wayfarer-website.vercel.app` |

Use a dedicated service account with only the Firestore and Firebase Authentication permissions needed by this backend. Enter credentials directly in Vercel's environment-variable controls. Do not paste them into chat, source code, the website's `public/` files, or GitHub. Do not prefix server credentials with `NEXT_PUBLIC_` or `VITE_`.

An alternative to the JSON variable is setting `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` separately, along with `FIREBASE_PROJECT_ID`. Do not configure both styles unless they describe the same account. The backend validates the expected project and denies an empty or wildcard preview allowlist.

If a new key is needed, the project owner creates it in Firebase Project settings → Service accounts and stores it directly in Vercel. Never commit the downloaded credential file. If a key is exposed, revoke it and replace it.

After changing environment variables, **redeploy** the production deployment so the function runtime receives them. Preview deployments are not automatically trusted origins; production credentials should not be exposed to untrusted branches.

## 4. Keep the temporary Firestore collections private

The backend uses `desktopAuthRequests` and `desktopAuthRateLimits`. Keep direct browser/app access to both denied; the server service account accesses them through the Admin SDK. Existing `/users/{uid}` client rules must remain intact.

Requests expire after five minutes in code, independently of cleanup. Configure a supported cleanup/TTL policy on `deleteAfter` for both collection groups. An expired record remaining in storage cannot be redeemed, but it still consumes storage until deleted.

## 5. Connect only the desktop test build first

In the desktop test build's `src/config/firebase-config.json`, add:

```json
"hostedAuthUrl": "https://wayfarer-website.vercel.app"
```

Preserve the existing Firebase configuration fields. Use the desktop source repository that includes `hosted-sign-in.js` and its `main.js` integration. Do not copy only the config field into an older app that lacks the adapter.

The test build registers `wayfarer-test://`; the existing installed app stays separate. Restart the test build, begin Google sign-in from the app, finish in the browser, and choose **Open Wayfarer**. Browser sign-in by itself does not transfer a session to an app that did not initiate a request.

## 6. Live verification checklist

The committed `vercel.json` enables `NODE_OPTIONS=--experimental-require-module` for function execution. Firebase Admin's authentication dependency loads the ESM-only `jose` package through CommonJS; Vercel disables that support by default. Without this flag, requests fail during startup with `AUTH_RUNTIME_ESM`. See [Vercel's Node.js runtime guidance](https://vercel.com/docs/functions/runtimes/node-js/advanced-node-configuration).

Firestore read quota must also be available. A `RESOURCE_EXHAUSTED` response can cause SDK retries to outlast the function timeout, even when writes and token creation still work. Check **Firestore → Usage** before changing credentials or transport. Spark's free quotas reset around midnight Pacific time; see [Firestore quotas](https://firebase.google.com/docs/firestore/quotas).

- Homepage and sign-in page still load after deployment.
- Firebase accepts Google sign-in from the Vercel domain.
- Begin returns an expiring request; no session token or verifier appears in the browser URL.
- Complete rejects unapproved accounts and returns only the single-use handoff.
- Open Wayfarer reaches the correct test profile.
- Exchange creates a desktop session for the same existing Firebase UID.
- A reused code, wrong state/verifier, expired request, and cancelled sign-in fail safely.
- Persistent sign-in and existing local/cloud records remain intact.

Public multi-user access, end-to-end encryption, and account deletion remain separate product work. Do not widen existing Firestore access rules as part of this deployment.

## November 2026 project replacement

The browser and desktop now target `wayfarer-11-2026`. Set `CLOUD_ALLOWED_UIDS=87xIyB3vhoSuZQ8dr6RzsCSJ8rP2` and replace the Vercel service credential with one from this project. Old-project server configuration fails closed rather than silently reading the old database. Redeploy after importing the new environment.

Authentication storage uses explicit REST calls, a nine-second shared storage deadline, and at most one compare-and-swap conflict retry. Quota errors stop subsequent storage calls in that server instance until the next Pacific day. A cheap pre-storage gate allows at most 10 requests per IP/operation/minute and 60 per runtime/minute. A shared counter limits admitted auth operations to 1,000 per Pacific day. Rejected requests can still read the counter; use hosting-level abuse controls for public release.

The optional Firebase Functions adapter is generated from and uses the same canonical server implementation. Do not run an older adapter against the replacement project.
