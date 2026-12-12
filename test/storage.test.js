const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ky-storage-'));
process.env.LOCAL_DATA_FILE = path.join(dir, 'records.json');
const store = require('../storage');
test('local fallback persists records and supports prefix listing', async () => {
  await store.put('account:pilot', { username: 'pilot' });
  assert.deepEqual(await store.get('account:pilot'), { username: 'pilot' });
  assert.equal((await store.list('account:')).length, 1);
  assert.equal(await store.create('account:pilot', { username: 'other' }), false);
  await store.del('account:pilot');
  assert.equal(await store.get('account:pilot'), null);
  fs.rmSync(dir, { recursive: true, force: true });
});
