const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('release metadata is v2.3.0', () => {
  assert.equal(pkg.version, '2.3.0');
});

test('server enforces four players before starting', () => {
  assert.match(server, /if\s*\(ids\.length\s*<\s*4\)\s*return/);
});

test('reactor sabotage is thirty seconds on the server', () => {
  assert.match(server, /G\.react\s*=\s*\{\s*end\s*:\s*t\s*\+\s*30000/);
});

test('client loops the reactor alarm and stops it when resolved', () => {
  assert.match(client, /if\(name==='sabotage'\)a\.loop=true/);
  assert.match(client, /stopSound\('sabotage'\);reactorBeepAt=0/);
});

test('client lobby requires four players', () => {
  assert.match(client, /En az 4 oyuncu gerek/);
});

test('station includes laboratory and living quarters', () => {
  assert.match(server, /'Laboratuvar'/);
  assert.match(server, /'Yaşam Alanları'/);
  assert.match(client, /'Laboratuvar'/);
  assert.match(client, /'Yaşam Alanları'/);
});

test('old six-hat and five-visor profile schema remains supported', () => {
  assert.match(server, /l\.h<6/);
  assert.match(server, /l\.v<5/);
  assert.match(client, /l\.h<6&&l\.v>=0&&l\.v<5/);
});

test('account system uses hashed passwords and no email verification', () => {
  assert.match(server, /crypto\.scryptSync/);
  assert.match(server, /api\/account\/register/);
  assert.doesNotMatch(server, /emailVerification|verifyEmail|sendVerification/);
});
test('Supabase persistent storage adapter and schema exist', () => {
  const storage = fs.readFileSync(path.join(root, 'storage.js'), 'utf8');
  assert.match(storage, /SUPABASE_URL/);
  assert.match(storage, /ky_records/);
  assert.ok(fs.existsSync(path.join(root, 'supabase-schema.sql')));
});
test('15 astronaut suit variants and wardrobe exist', () => {
  assert.match(client, /const SKINS=\[/);
  assert.match(client, /Karakter dolabı/);
  assert.match(client, /skin\|\|0/);
});
test('new sabotage and mission minigames are present', () => {
  assert.match(server, /m\.t==='oxygen'/);
  assert.match(server, /m\.t==='cameras'/);
  assert.match(client, /if\(type===9\)/);
  assert.match(client, /if\(type===8\)/);
});

test('expanded station has four additional named rooms', () => {
  for (const name of ['Hava Kilidi','Gözlem Güvertesi','Biyoloji Serası','Kargo Ek Deposu']) { assert.match(server, new RegExp(name)); assert.match(client, new RegExp(name)); }
});
