const assert = require('assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/recordSync/index.js'), 'utf8');
assert.ok(src.indexOf('wiped: true') >= 0);
assert.ok(src.indexOf('wipedAt') >= 0);
assert.ok(src.indexOf('local.updatedAt || 0) <= (cloudRaw.wipedAt || 0)') >= 0);
assert.ok(src.indexOf("return { ok: true, wiped: true, data: logic.emptyDoc() }") >= 0);
assert.ok(src.indexOf('云端读取失败') >= 0);
assert.ok(src.indexOf("name: 'recordSync'") < 0);
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'utils/sync.js'), 'utf8').indexOf('result.wiped') >= 0);
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);

console.log('wipe tombstone checks passed');
