const fs = require('fs');
const path = require('path');
const vm = require('vm');

const roots = ['app.js', 'utils', 'pages', 'custom-tab-bar', 'cloudfunctions', 'behaviors'];
const files = [];

function walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    fs.readdirSync(p).forEach(name => walk(path.join(p, name)));
    return;
  }
  if (p.endsWith('.js')) files.push(p);
}

roots.forEach(r => walk(path.join(__dirname, '..', r)));

files.forEach(file => {
  const code = fs.readFileSync(file, 'utf8');
  new vm.Script(code, { filename: file });
});

['app.json', 'project.config.json', 'sitemap.json',
  'cloudfunctions/aiChat/config.json', 'cloudfunctions/voice/config.json',
  'cloudfunctions/sync/config.json', 'cloudfunctions/recordSync/config.json',
  'cloudfunctions/aiChat/package.json', 'cloudfunctions/voice/package.json',
  'cloudfunctions/sync/package.json', 'cloudfunctions/recordSync/package.json'
].forEach(file => {
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
});

console.log('syntax ok:', files.length, 'js files');
