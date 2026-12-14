# Kör Yörünge Android Release Signing (V3.0.2)

This project now builds a **signed release APK** and a Play Store-ready **AAB** through GitHub Actions.

## Critical update compatibility rule

Android accepts an in-place update only when the new APK has the same application ID and is signed by the same signing certificate as the installed app. This project pins the application ID to `com.koryorunge.game` and uses one private release keystore. Keep that keystore and its passwords backed up permanently. Never generate a replacement keystore for a later update.

The earlier V3.0.1 workflow generated a debug APK signed with Android's temporary debug key. A release APK signed with this new private key **cannot update that debug APK in place**. If a V3.0.1 debug APK is already installed, uninstall it once before installing the first V3.0.2 signed release. After that one-time migration, future releases signed with this same keystore can update in place. App data may be lost during that one-time uninstall; back up anything important first.

## GitHub Actions secrets

In GitHub repository Settings → Secrets and variables → Actions → New repository secret, add:

- `ANDROID_KEYSTORE_BASE64`: Base64-encoded contents of `KOR_YORUNGE_ANDROID_RELEASE.jks`
- `ANDROID_KEYSTORE_PASSWORD`: keystore password from the separate credentials file
- `ANDROID_KEY_ALIAS`: `koryorunge-release`
- `ANDROID_KEY_PASSWORD`: key password from the credentials file (same as keystore password for this generated key)

On Linux/macOS, create the base64 value with:

```bash
base64 -w 0 KOR_YORUNGE_ANDROID_RELEASE.jks
```

On macOS, use `base64 < KOR_YORUNGE_ANDROID_RELEASE.jks | tr -d '\n'`.

On PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('.\KOR_YORUNGE_ANDROID_RELEASE.jks'))
```

Also configure the repository Actions variable `GAME_SERVER_URL` with the public HTTPS origin of the deployed game server.

## Build

Open Actions → Build signed Android release → Run workflow. The workflow runs tests, generates the Capacitor Android project, restores the keystore only in the ephemeral runner, signs the release APK, verifies its signature and also builds an AAB.

Download artifact `kor-yorunge-v3-android-release-*`. It contains:

- `app-release.apk` — install/update on Android devices
- `app-release.aab` — upload to Google Play Console

## Versioning

The workflow uses the monotonically increasing GitHub Actions `run_number` as Android `versionCode` and `3.0.2` as `versionName`. Do not reset the workflow run history or manually lower versionCode. Bump `ANDROID_VERSION_NAME` in the workflow for later releases.

## Key custody

- Keep the `.jks` and password file offline in at least two secure backups.
- Never commit the keystore, passwords, or base64 secret to Git.
- Do not send the keystore or passwords to other people.
- If this key is lost, ordinary sideloaded installations cannot be updated with a differently signed APK. Google Play App Signing has a separate key recovery process when enrolled.
