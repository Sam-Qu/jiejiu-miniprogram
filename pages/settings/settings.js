const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const privacy = require('../../utils/privacy.js');
Page({
  behaviors: [themeBehavior],
  data: { s: null, liang: 2, today: '' },
  onShow() {
    this.syncTheme();
    const d = store.load();
    this.setData({ s: d.settings, liang: +(d.settings.dailyMl / 50).toFixed(1), today: store.todayStr() });
  },
  field(e) { const s = this.data.s; s[e.currentTarget.dataset.k] = e.detail.value; this.setData({ s }); },
  numField(e) { const s = this.data.s; s[e.currentTarget.dataset.k] = parseFloat(e.detail.value) || 0; this.setData({ s }); },
  liangField(e) { const liang = parseFloat(e.detail.value) || 0; const s = this.data.s; s.dailyMl = Math.round(liang * 50); this.setData({ s, liang }); },
  dateChange(e) { const s = this.data.s; s.startDate = e.detail.value; this.setData({ s }); },
  pickMode(e) { const s = this.data.s; s.mode = e.currentTarget.dataset.m; this.setData({ s }); },
  save() {
    const err = store.validateSettings(this.data.s);
    if (err) { wx.showToast({ title: err, icon: 'none' }); return; }
    const d = store.load(); d.settings = this.data.s; d.setupDone = true;
    if (!store.save(d)) { wx.showToast({ title: '保存失败，请检查存储空间', icon: 'none' }); return; }
    wx.showToast({ title: '已保存' });
  },
  exportData() {
    privacy.requirePrivacy().then(ok => {
      if (!ok) return;
      const d = store.load();
      wx.setClipboardData({ data: JSON.stringify(d, null, 2),
        success: () => wx.showToast({ title: '数据已复制到剪贴板', icon: 'none' }),
        fail: () => wx.showToast({ title: '复制失败，请稍后重试', icon: 'none' }) });
    });
  },
  resetAll() {
    wx.showModal({ title: '清空全部数据？', content: '打卡、渴望记录和设置都会删掉，无法恢复。', confirmText: '清空',
      success: res => { if (res.confirm) { try { wx.removeStorageSync(store.KEY); } catch (e) {}
        wx.showToast({ title: '已清空', icon: 'none' }); this.onShow(); } } });
  },
  goPrivacy() { wx.navigateTo({ url: '/pages/privacy/privacy' }); },
  openWxPrivacy() { privacy.openPrivacyContract(); }
});
