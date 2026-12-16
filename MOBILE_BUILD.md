# Android build — signed release (V3.1.0)

Kör Yörünge is a Node.js + Express + Socket.IO web game. The Android APK is a Capacitor WebView client that connects to a deployed HTTPS game server. The APK does not embed or run the Node.js multiplayer server, database, Redis, TURN service or Sentry backend on the phone.

## 1. Deploy the game server first

Deploy this project using the existing Node.js hosting setup and confirm `https://YOUR_GAME_HOST/` and `/health` work. Configure production secrets on the server. Do not put server secrets in the Android app or GitHub repository.

## 2. Push the project to GitHub

Upload the full project, including `.github/workflows/android-apk.yml`, `capacitor.config.json`, `assets/` and `scripts/`.

## 3. Configure the server URL

In repository Settings → Secrets and variables → Actions → Variables, add `GAME_SERVER_URL` with the public HTTPS origin of the game server. Alternatively, enter the URL when manually running the workflow.

## 4. Configure permanent Android signing

Follow `ANDROID_SIGNING.md`. Add these repository Actions secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. The private `.jks` file and credentials are delivered separately and must never be committed.

## 5. Build

Set the `GAME_SERVER_URL` Actions variable to the deployed HTTPS origin for this game (do not reuse another game's Render URL). Open Actions → Build signed Android release → Run workflow. The workflow runs project tests, configures Capacitor, restores the private key in the temporary runner, creates the signed release APK and AAB, verifies the APK signature and uploads both as an artifact.

Artifact: `kor-yorunge-v3-android-release-*`

- `app-release.apk`: install or update on Android.
- `app-release.aab`: Google Play Console upload.

## 6. Updating without uninstalling

All future APKs must retain application ID `com.koryorunge.game` and use the exact same private signing keystore. The workflow sets `versionCode` to the increasing GitHub Actions `run_number`; do not reset workflow run history or lower it. Bump `ANDROID_VERSION_NAME` for future releases.

The earlier V3.0.1 debug APK was signed with Android's debug certificate, which differs from this new release key. If that debug build is already installed, Android requires a one-time uninstall before installing the first privately signed V3.1.0 APK. This can remove local app data, so back it up first. After this one-time migration, future APKs signed with this same keystore can update in place.

## Technical notes

- Application ID: `com.koryorunge.game`
- Android minimum version follows Capacitor 7 defaults (Android API 23+).
- The app requires internet access and a reachable HTTPS game server for online play.
- Keep the release keystore and passwords in at least two secure backups. Losing the key prevents ordinary sideloaded updates signed with a replacement key.
