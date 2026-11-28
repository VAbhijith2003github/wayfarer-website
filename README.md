<p align="center"><img src="docs/images/banner.svg" alt="Wayfarer website — a welcoming first step. An illustrated product page and browser sign-in." width="100%"></p>

<h1 align="center">Wayfarer · Website</h1>
<p align="center">The front door to Wayfarer: discover the app, find a release, and sign in through your browser.</p>

<p align="center">
  <a href="https://github.com/VAbhijith2003github/wayfarer-website/actions/workflows/test.yml"><img src="https://github.com/VAbhijith2003github/wayfarer-website/actions/workflows/test.yml/badge.svg" alt="Website and authentication check status"></a>
  &nbsp; <kbd>Responsive</kbd> &nbsp; <kbd>Firebase</kbd> &nbsp; <kbd>Node 22+</kbd> &nbsp; <kbd>No ads</kbd>
</p>

<p align="center">
  <a href="#a-small-tour">Explore</a> ·
  <a href="#preview-locally">Preview locally</a> ·
  <a href="#from-source-to-a-live-site">Deploy</a> ·
  <a href="docs/AUTHENTICATION.md">How sign-in works</a> ·
  <a href="https://github.com/VAbhijith2003github/wayfarer">Desktop repository</a>
</p>

---

## A small tour

A Porcelain Blue website built around a simple question: **what is Wayfarer, and how do I start?**

| Page or feature | What visitors get |
| :--- | :--- |
| **Product home** | An introduction to tasks, planning, focus, journals, and habits. |
| **Interactive workspace** | An illustrative focus timer, task check-offs, and theme previews to try in the browser. |
| **Download information** | Release details and a configurable installer link, with a clear unavailable state until a release is selected. |
| **Sign in** | Firebase Google/email sign-in, password recovery, and a secure return to the desktop test app. |
| **Privacy** | Clear information about local storage, Firebase sync, and current privacy limits. |
| **Every screen size** | Layouts checked at desktop and mobile widths; reduced-motion preferences are respected. |

*The banner and interactive workspace use illustrative content. They do not read personal desktop data.*

## What’s ready—and what’s next

| Component | Current state |
| :--- | :--- |
| Website and interactive previews | Built |
| Authentication handoff backend | Implemented and covered by policy tests |
| Companion desktop handoff adapter | Implemented in the [desktop repository](https://github.com/VAbhijith2003github/wayfarer) |
| Hosting and function deployment | Still required |
| Public Windows installer URL | Not selected yet |
| Deployed Google sign-in → desktop return | Live verification required after deployment |
| General public cloud accounts | Not open; preview access remains restricted |

> [!NOTE]
> **Code on GitHub is not a live deployment.** This repository does not publish Firebase resources, enable billing, or change existing Firestore rules.

## Preview locally

You’ll need **Node.js 22+**, Git, and access to this private repository.

```sh
git clone https://github.com/VAbhijith2003github/wayfarer-website.git
cd wayfarer-website
npm test
npm run preview
```

Open **[localhost:5180](http://localhost:5180)** to explore the site.

| Try this | You should see |
| :--- | :--- |
| Start focus in the illustrated workspace | The demonstration countdown begins; pause stops it. |
| Check off a demonstration task | The remaining-task count updates. |
| Choose Studio Black or Plum Smoke | The workspace illustration changes theme. |
| Open Sign in | A responsive Google/email form and password-recovery feedback. |

> [!TIP]
> The static preview is for pages and interactions. Desktop handoff requests need the Firebase backend or a configured emulator. Browser sign-in also needs an authorized domain.

## From source to a live site

| Step | Action | Guide |
| :--- | :--- | :--- |
| **Prepare Firebase** | Configure Hosting, preview UID, authorized domains, and function dependencies. | [Firebase setup](docs/DEPLOYMENT.md#firebase-setup) |
| **Publish** | Deploy Hosting and the function without replacing Firestore rules. | [Deployment command](docs/DEPLOYMENT.md#firebase-setup) |
| **Connect the desktop** | Configure `hostedAuthUrl` and verify the browser return. | [Desktop guide](https://github.com/VAbhijith2003github/wayfarer/blob/main/docs/CLOUD.md) |
| **Add the installer** | Set a verified HTTPS release URL and its channel. | [Download setup](docs/DEPLOYMENT.md#downloads) |
| **Add your domain** | Connect it to Hosting and update authentication configuration. | [Custom domain](docs/DEPLOYMENT.md#custom-domain) |

> [!IMPORTANT]
> The authentication function requires Firebase’s **Blaze billing plan** to deploy. Enabling billing remains the project owner’s decision. An empty backend account allowlist denies desktop handoffs by default.

<details>
<summary><strong>Why is the download button unavailable?</strong></summary>

[`public/release.json`](public/release.json) currently has `"url": null`. The site displays **Download not yet available** rather than sending visitors to a missing file.

When a verified release is ready, set its HTTPS URL, version, channel, and release note. A private GitHub release link does not work as an unauthenticated public download.

</details>

## Sign in once, return to your workspace

```mermaid
flowchart LR
    A[Wayfarer desktop] -->|Start sign-in| B[Hosted sign-in page]
    B -->|Verify account| C[Firebase Authentication]
    C --> D[One-time handoff]
    D -->|Open Wayfarer| A
```

The app keeps a secret verifier. The browser receives a short-lived, single-use code; only the app that started the request can exchange it for a session with the **same Firebase UID**.

| Protection | Why it matters |
| :--- | :--- |
| Verifier challenge and state | Binds the handoff to the app’s original request. |
| Five-minute expiry | Old requests cannot be redeemed indefinitely. |
| Transactional single-use exchange | Duplicate or simultaneous redemptions cannot both succeed. |
| Preview UID allowlist | Only configured accounts can complete a desktop handoff. |
| No session tokens in the return URL | The app link carries the short-lived code, not persistent credentials. |
| Separate `wayfarer-test://` handler | The preview does not take over the installed app’s future production handler. |

[Read the complete authentication design](docs/AUTHENTICATION.md) for endpoints, retry behavior, and the deployed live check still needed.

## Find the right file

```text
wayfarer-website/
├── public/                 Website pages and browser interactions
│   ├── index.html          Product home and interactive workspace
│   ├── sign-in.html        Browser sign-in page
│   ├── auth.js             Firebase sign-in and desktop handoff
│   ├── release.json        Installer URL and release information
│   └── privacy.html        Current data-handling explanation
├── functions/              Firebase authentication service
│   ├── bridge-core.cjs     Requests, verifier checks, and expiry
│   ├── index.cjs           HTTP routes, Firebase Admin, and rate limits
│   └── .env.example        Preview configuration template
├── test/                   Authentication policy tests
├── docs/                   Deployment and authentication guides
├── scripts/preview.cjs     Local static preview server
└── firebase.json           Hosting, headers, and emulator settings
```

## Privacy and product boundaries

- No ads or analytics are included in the website.
- The browser illustration does not connect to a visitor’s desktop records.
- Cloud records are **not end-to-end encrypted**; project administrators can currently access them.
- Account deletion and general multi-user cloud access are not implemented yet.
- Credentials, refresh tokens, personal saves, and service-account keys must never be committed.

See the [privacy page](public/privacy.html) and [deployment guide](docs/DEPLOYMENT.md) for details.

## One product, two repositories

| Repository | Role |
| :--- | :--- |
| **[wayfarer-website](https://github.com/VAbhijith2003github/wayfarer-website)** | Discovery, downloads, browser sign-in, and its backend |
| **[wayfarer](https://github.com/VAbhijith2003github/wayfarer)** | Desktop workspace, local data, running timers, and cloud sync |

---

<p align="center"><strong>A little more room for what matters.</strong><br>Built by <a href="https://github.com/VAbhijith2003github">Abhijith</a>.</p>

Private-source by default. Third-party assets retain their own licenses. Montserrat uses the [SIL Open Font License](public/assets/OFL.txt).
