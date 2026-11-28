const fs = require('node:fs');
const path = require('node:path');
require('./build-functions.cjs');
const root = path.resolve(__dirname, '../public');
function verify(file, reference) {
  const value = reference.split(/[?#]/)[0];
  if (!value || /^(https?:|data:|mailto:)/.test(value)) return;
  const target = value.startsWith('/') ? path.join(root, value) : path.resolve(path.dirname(file), value);
  if (!target.startsWith(root + path.sep) && target !== root) throw Error('Unexpected public asset path: ' + reference);
  if (!fs.existsSync(target)) throw Error('Missing public asset: ' + reference + ' in ' + path.relative(root, file));
}
for (const name of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
  const file = path.join(root, name), html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) verify(file, match[1]);
}
for (const name of fs.readdirSync(path.join(root, 'assets/css'))) {
  const file = path.join(root, 'assets/css', name), css = fs.readFileSync(file, 'utf8');
  for (const match of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) verify(file, match[1]);
}
const config = require('../vercel.json');
for (const route of config.rewrites) verify(path.join(root, 'index.html'), route.destination);
console.log('Verified website assets and compatibility routes.');
