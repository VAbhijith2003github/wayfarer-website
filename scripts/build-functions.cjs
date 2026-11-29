const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'functions/lib');
if (output !== path.resolve(root, 'functions/lib') || !output.startsWith(root + path.sep)) throw Error('Unexpected generated directory.');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
// Firebase uploads only functions/. Copy the canonical shared source during
// predeploy; never maintain a second hand-edited authentication implementation.
fs.cpSync(path.join(root, 'src/auth'), path.join(output, 'auth'), { recursive: true });
fs.cpSync(path.join(root, 'src/server'), path.join(output, 'server'), { recursive: true });
console.log('Prepared shared authentication service for Firebase Functions.');
