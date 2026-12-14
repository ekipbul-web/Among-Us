# Android APK — GitHub Actions

Kör Yörünge V3.0.0 is a Node.js + Express + Socket.IO web game. The Android APK is a **Capacitor WebView client** that connects to a deployed HTTPS game server. The APK does not embed or run the Node.js multiplayer server, database, Redis, TURN service or Sentry backend on the phone.

## 1. Deploy the game server first

Deploy this project using the existing Node.js hosting setup (for example Render) and confirm these endpoints work:

- `https://YOUR_GAME_HOST/`
- `https://YOUR_GAME_HOST/health`

Configure production environment variables on the server, including unique `AUTH_SECRET` and `ADMIN_TOKEN`, and the required persistent storage / optional Redis / TURN settings. Do not put server secrets in the Android app or GitHub repository.

## 2. Push the project to GitHub

Upload the full project contents to a GitHub repository, including `.github/workflows/android-apk.yml`, `capacitor.config.json`, `assets/` and `scripts/configure-capacitor.js`.

## 3. Configure the game server URL

Recommended: in GitHub repository **Settings → Secrets and variables → Actions → Variables**, create:

- Name: `GAME_SERVER_URL`
- Value: `https://your-deployed-game-domain.example`

The value must be the public HTTPS origin of the deployed game server. Do not use a URL ending in `/health`.

Alternatively, run the workflow manually from **Actions → Build Android APK → Run workflow** and enter the server URL in the `server_url` input.

## 4. Build the APK

Open **GitHub → Actions → Build Android APK → Run workflow**. The workflow installs Node dependencies, runs `npm test`, configures Capacitor, generates the Android project and builds a debug APK.

When complete, open the workflow run and download the artifact named `kor-yorunge-v3-android-debug`. The APK is inside that artifact as `app-debug.apk`.

A tag push such as `v3.0.0` also triggers the workflow, using the repository variable `GAME_SERVER_URL`.

## 5. Debug APK vs Play Store release

This workflow produces an unsigned-by-your-own-key **debug APK** suitable for device testing. It is not a Play Store release. For Play Store distribution, create and securely store a signing keystore, configure GitHub Actions secrets, and add a separate signed release/AAB workflow. Never commit the keystore, passwords, `ADMIN_TOKEN`, `AUTH_SECRET` or TURN shared secrets.

## Technical notes

- Android application ID: `com.koryorunge.game`
- App name: `Kör Yörünge`
- Android app minimum version follows Capacitor 7 defaults (Android API 23+).
- The client requires internet access and a reachable HTTPS game server for login, rooms, multiplayer, matchmaking and server-backed features.
- Offline PWA caching does not make the multiplayer game or backend work offline.
- Socket.IO WebSocket connections require the deployed host and proxy to support WebSocket upgrades; HTTPS pages should use secure `wss` connections.
- The workflow generates `android/` during CI; it is not committed to this source ZIP. The resulting APK is published as a GitHub Actions artifact.
