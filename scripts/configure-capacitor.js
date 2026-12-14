'use strict';
const fs = require('node:fs');
const path = require('node:path');

const configPath = path.join(__dirname, '..', 'capacitor.config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const raw = String(process.env.GAME_SERVER_URL || '').trim();
if (!raw) {
  console.error('GAME_SERVER_URL is required. Set the GitHub Actions variable GAME_SERVER_URL or workflow_dispatch input.');
  process.exit(1);
}
let url;
try { url = new URL(raw); } catch { console.error('GAME_SERVER_URL must be a valid absolute URL.'); process.exit(1); }
if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
  console.error('Production Android builds require HTTPS.');
  process.exit(1);
}
if (url.pathname !== '/' && url.pathname !== '') {
  console.error('GAME_SERVER_URL must be the server origin, without an application subpath.');
  process.exit(1);
}
url.hash = '';
url.search = '';
url.pathname = url.pathname.replace(/\/$/, '') || '/';
config.server = {
  ...(config.server || {}),
  url: url.toString().replace(/\/$/, ''),
  androidScheme: 'https',
  cleartext: false,
  allowNavigation: [url.hostname]
};
fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
console.log(`Capacitor Android will load the game from ${url.origin}`);
