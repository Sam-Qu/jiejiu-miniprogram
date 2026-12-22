const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const privacy = require('../../utils/privacy.js');
const sync = require('../../utils/sync.js');
Page({
  behaviors: [themeBehavior],
  data: { s: null, liang: 2, today: '' },
  onShow() {
    this.syncTheme();
    const d = store.load();
    this.setData({ s: d.settings, liang: +(d.settings.dailyMl / 50).toFixed(1), today: store.todayStr() });
    this._formStaleAfterClear = false;
  },
  field(e) { const s = this.data.s; s[e.currentTarget.dataset.k] = e.detail.value; this.setData({ s }); },
  numField(e) { const s = this.data.s; s[e.currentTarget.dataset.k] = parseFloat(e.detail.value) || 0; this.setData({ s }); },
  liangField(e) { const liang = parseFloat(e.detail.value) || 0; const s = this.data.s; s.dailyMl = Math.round(liang * 50); this.setData({ s, liang }); },
  dateChange(e) { const s = this.data.s; s.startDate = e.detail.value; this.setData({ s }); this._formStaleAfterClear = false; },
  pickMode(e) { const s = this.data.s; s.mode = e.currentTarget.dataset.m; this.setData({ s }); },
  save() {
    if (this._formStaleAfterClear) this.onShow();
    const err = store.validateSettings(this.data.s);
    if (err) { wx.showToast({ title: err, icon: 'none' }); return; }
    const d = store.load(); d.settings = this.data.s; d.setupDone = true;
    if (!store.save(d, { settings: true })) { wx.showToast({ title: '保存失败，请检查存储空间', icon: 'none' }); return; }
    wx.showToast({ title: '已保存' });
  },
  exportData() {
    const d = store.load();
    // 与拒酒复制相同：必须在点击回调里同步写入剪贴板。
    privacy.copyText(JSON.stringify(d, null, 2), '数据已复制到剪贴板', '复制失败，请稍后重试');
  },
  resetAll() {
    wx.showModal({ title: '清空全部数据？', content: '打卡、渴望记录和设置都会删掉。如果已经同步到云端，云端这份也会一起删掉。', confirmText: '清空',
      success: res => {
        if (!res.confirm) return;
        this._formStaleAfterClear = true;
        Promise.resolve(sync.wipe()).catch(() => {}).then(() => {
          wx.showToast({ title: '已清空', icon: 'none' });
          this.onShow();
        });
      } });
  },
  onCloudData() { this.onShow(); },
  goPrivacy() { wx.navigateTo({ url: '/pages/privacy/privacy' }); },
  openWxPrivacy() { privacy.openPrivacyContract(); }
});
