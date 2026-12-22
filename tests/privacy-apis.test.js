const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const clientRoots = ['app.js', 'utils', 'pages', 'custom-tab-bar', 'behaviors'];
const files = [];

function walk(p) {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    fs.readdirSync(p).forEach(name => walk(path.join(p, name)));
    return;
  }
  if (/\.(js|wxml|json)$/.test(p)) files.push(p);
}

clientRoots.forEach(name => walk(path.join(root, name)));

const mic = [
  'scope.record',
  'getRecorderManager',
  'startRecord',
  'RecorderManager',
  'live-pusher',
  'joinVoIPChat',
  'ensureRecord'
];
const unusedPrivacy = [
  'getLocation',
  'chooseLocation',
  'choosePoi',
  'chooseAddress',
  'chooseInvoice',
  'getWeRunData',
  'chooseLicensePlate',
  'chooseImage',
  'chooseMedia',
  'chooseVideo',
  'chooseMessageFile',
  'scope.camera',
  'createVKSession',
  'openBluetoothAdapter',
  'addPhoneContact',
  'addPhoneCalendar',
  'startAccelerometer',
  'startCompass',
  'startDeviceMotionListening',
  'startGyroscope',
  'getClipboardData',
  'getUserProfile',
  'getUserInfo'
];

const hits = [];
files.forEach(file => {
  const text = fs.readFileSync(file, 'utf8');
  mic.concat(unusedPrivacy).forEach(token => {
    if (text.indexOf(token) >= 0) hits.push(path.relative(root, file) + ' ' + token);
  });
});
assert.deepStrictEqual(hits, [], 'upload package still has unused privacy APIs: ' + hits.join(', '));

const client = files.map(file => fs.readFileSync(file, 'utf8')).join('\n');
assert.ok(client.indexOf('saveImageToPhotosAlbum') >= 0, 'album write must stay');
assert.ok(client.indexOf('scope.writePhotosAlbum') >= 0, 'album scope must stay');
assert.ok(client.indexOf('setClipboardData') >= 0, 'clipboard copy must stay');

console.log('privacy api checks passed');
