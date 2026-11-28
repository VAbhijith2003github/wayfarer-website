const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'functions/lib');
fs.mkdirSync(output, { recursive: true });
// Firebase uploads only functions/. Copy the canonical shared source during
// predeploy; never maintain a second hand-edited authentication implementation.
fs.copyFileSync(path.join(root, 'src/auth/bridge-core.cjs'), path.join(output, 'bridge-core.cjs'));
console.log('Prepared shared authentication core for Firebase Functions.');
