'use strict';
const fs = require('node:fs');
const path = require('node:path');

const gradlePath = path.resolve(process.cwd(), 'android/app/build.gradle');
const versionCode = Number(process.env.ANDROID_VERSION_CODE);
const versionName = String(process.env.ANDROID_VERSION_NAME || '3.0.2').trim();
const required = ['KEYSTORE_PATH', 'KEYSTORE_PASSWORD', 'KEY_ALIAS', 'KEY_PASSWORD'];
for (const name of required) {
  if (!process.env[name]) {
    console.error(`${name} is required to create a signed release build.`);
    process.exit(1);
  }
}
if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2100000000) {
  console.error('ANDROID_VERSION_CODE must be an integer between 1 and 2100000000.');
  process.exit(1);
}
if (!fs.existsSync(gradlePath)) {
  console.error(`Android Gradle file not found: ${gradlePath}`);
  process.exit(1);
}
let gradle = fs.readFileSync(gradlePath, 'utf8');
if (!/applicationId\s+["']com\.koryorunge\.game["']/.test(gradle)) {
  console.error('Unexpected applicationId. Refusing to sign an app with a different package identity.');
  process.exit(1);
}
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+["'][^"']+["']/, `versionName "${versionName.replace(/"/g, '')}"`);
if (!/versionCode\s+\d+/.test(gradle) || !/versionName\s+["'][^"']+["']/.test(gradle)) {
  console.error('Could not set Android versionCode/versionName in app/build.gradle.');
  process.exit(1);
}
if (!/signingConfigs\s*\{/.test(gradle)) {
  const signing = `signingConfigs {\n        release {\n            storeFile file(System.getenv("KEYSTORE_PATH"))\n            storePassword System.getenv("KEYSTORE_PASSWORD")\n            keyAlias System.getenv("KEY_ALIAS")\n            keyPassword System.getenv("KEY_PASSWORD")\n        }\n    }\n\n    `;
  if (!/\bbuildTypes\s*\{/.test(gradle)) {
    console.error('Could not locate Android buildTypes block.');
    process.exit(1);
  }
  gradle = gradle.replace(/(\bbuildTypes\s*\{)/, `${signing}$1`);
}
const buildTypesMatch = /\bbuildTypes\s*\{/.exec(gradle);
if (!buildTypesMatch) {
  console.error('Could not locate Android buildTypes block.');
  process.exit(1);
}
const afterBuildTypes = gradle.slice(buildTypesMatch.index + buildTypesMatch[0].length);
const releaseMatch = /\brelease\s*\{/.exec(afterBuildTypes);
if (!releaseMatch) {
  console.error('Could not locate release build type inside buildTypes.');
  process.exit(1);
}
const afterOpen = buildTypesMatch.index + buildTypesMatch[0].length + releaseMatch.index + releaseMatch[0].length;
const remainder = gradle.slice(afterOpen);
if (!/signingConfig\s+signingConfigs\.release/.test(remainder.slice(0, 500))) {
  gradle = gradle.slice(0, afterOpen) + '\n            signingConfig signingConfigs.release' + gradle.slice(afterOpen);
}
fs.writeFileSync(gradlePath, gradle);
console.log(`Configured signed Android release: com.koryorunge.game v${versionName} (${versionCode})`);
