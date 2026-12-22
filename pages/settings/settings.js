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
  },
  markEdited() { if (sync.wipedAt()) sync.setEditedAfterWipe(true); },
  field(e) { const s = this.data.s; s[e.currentTarget.dataset.k] = e.detail.value; this.setData({ s }); this.markEdited(); },
  numField(e) { const s = this.data.s; s[e.currentTarget.dataset.k] = parseFloat(e.detail.value) || 0; this.setData({ s }); this.markEdited(); },
  liangField(e) { const liang = parseFloat(e.detail.value) || 0; const s = this.data.s; s.dailyMl = Math.round(liang * 50); this.setData({ s, liang }); this.markEdited(); },
  dateChange(e) {
    const next = e.detail.value;
    const prev = this.data.s && this.data.s.startDate;
    const s = this.data.s; s.startDate = next; this.setData({ s });
    this.markEdited();
    // 打开选择器后直接确定，日期没变也会触发 change。只有日期真的变了，才算用户改过起始日。
    if (next && next !== prev) sync.markStartDateEdited();
  },
  pickMode(e) { const s = this.data.s; s.mode = e.currentTarget.dataset.m; this.setData({ s }); this.markEdited(); },
  save() {
    // 清空后的保存不看有没有触发过输入事件。只有用户自己改过起始日，才保存表单里的日期。
    const s = sync.settingsAfterWipe(this.data.s);
    this.setData({ s });
    const err = store.validateSettings(s);
    if (err) { wx.showToast({ title: err, icon: 'none' }); return; }
    const d = store.load(); d.settings = s; d.setupDone = true;
    if (!store.save(d, { settings: true })) { wx.showToast({ title: '保存失败，请检查存储空间', icon: 'none' }); return; }
    wx.showToast({ title: '已保存' });
    wx.switchTab({ url: '/pages/index/index' });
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
