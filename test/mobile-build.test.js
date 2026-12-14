const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('Capacitor Android app configuration is present and uses HTTPS', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
  assert.equal(config.appId, 'com.koryorunge.game');
  assert.equal(config.webDir, 'public');
  assert.equal(config.server.androidScheme, 'https');
  assert.equal(config.server.cleartext, false);
  assert.equal(Object.hasOwn(config.server, 'url'), false, 'deployment URL must be injected by CI, not committed');
});

test('GitHub Actions builds and uploads the Android debug APK', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/android-apk.yml'), 'utf8');
  assert.match(workflow, /npx cap add android/);
  assert.match(workflow, /npx cap sync android/);
  assert.match(workflow, /assembleDebug/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
  assert.match(workflow, /GAME_SERVER_URL/);
});

test('mobile build documentation explains remote backend requirement', () => {
  const docs = fs.readFileSync(path.join(root, 'MOBILE_BUILD.md'), 'utf8');
  assert.match(docs, /does not embed or run the Node\.js multiplayer server/);
  assert.match(docs, /GAME_SERVER_URL/);
  assert.match(docs, /debug APK/);
});
