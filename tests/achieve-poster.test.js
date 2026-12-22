const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const wxml = fs.readFileSync(path.join(root, 'pages/achieve/achieve.wxml'), 'utf8');
const js = fs.readFileSync(path.join(root, 'pages/achieve/achieve.js'), 'utf8');

assert.ok(wxml.indexOf('wx:if="{{!posterPath}}" class="btn-gold" bindtap="makePoster">生成海报</button>') >= 0);
assert.ok(wxml.indexOf('wx:if="{{posterPath}}" class="btn-gold" bindtap="sharePoster">分享给朋友</button>') >= 0);
assert.ok(wxml.indexOf('wx:if="{{posterPath}}" class="btn-ghost" style="margin-top:16rpx;" bindtap="savePoster">保存到相册</button>') >= 0);
assert.ok(wxml.indexOf('open-type="share"') < 0);
assert.ok(wxml.indexOf('wx:if="{{posterPath}}" src="{{posterPath}}"') >= 0);
assert.ok(wxml.indexOf('class="btn-gold" style="margin-top:16rpx;" bindtap="savePoster"') < 0);

assert.ok(js.indexOf('sharePoster()') >= 0);
assert.ok(js.indexOf('wx.showShareImageMenu') >= 0);
assert.ok(js.indexOf('path: this.data.posterPath') >= 0);
assert.ok(js.indexOf('needShowEntrance: false') >= 0);
assert.ok(js.indexOf("this.setData({ posterPath: '' })") >= 0);
assert.ok(js.indexOf("wx.showToast({ title: '已保存到相册' })") >= 0);
assert.ok(js.indexOf('onShareAppMessage()') >= 0);
assert.ok(js.indexOf("path: '/pages/index/index'") >= 0);
assert.ok(js.indexOf('patch.posterPath = \'\'') >= 0);
assert.ok(fs.readFileSync(path.join(root, 'cloudfunctions/recordSync/index.js'), 'utf8').indexOf('云端清空失败') >= 0);
assert.ok(fs.readFileSync(path.join(root, 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);

console.log('achieve poster checks passed');
