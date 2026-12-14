# V3.0.2 — Android signed release pipeline

- Added GitHub Actions release workflow that produces a privately signed APK and AAB.
- Added secure keystore restoration from GitHub Actions secrets; the keystore is never committed or embedded in the source archive.
- Pinned update identity to `com.koryorunge.game`.
- Set Android `versionCode` from the workflow run number and `versionName` to `3.0.2`.
- Added APK signature verification before artifact upload.
- Documented the one-time migration required from the earlier debug-signed V3.0.1 APK.
