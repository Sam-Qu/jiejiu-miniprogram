const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const sync = require('../../utils/sync.js');
Page({
  behaviors: [themeBehavior],
  onShow() {
    this.syncTheme();
    this.enterHomeIfReady();
  },
  data: { s: null, liang: 2, today: '' },
  onLoad() {
    this.fillForm();
  },
  fillForm() {
    const d = store.load();
    this.setData({ s: d.settings, liang: +(d.settings.dailyMl / 50).toFixed(1), today: store.todayStr() });
  },
  enterHomeIfReady() {
    if (store.load().setupDone) wx.switchTab({ url: '/pages/index/index' });
  },
  onCloudData() {
    this.fillForm();
    this.enterHomeIfReady();
  },
  field(e) {
    const k = e.currentTarget.dataset.k; const s = this.data.s;
    s[k] = e.detail.value; this.setData({ s });
  },
  numField(e) {
    const k = e.currentTarget.dataset.k; const s = this.data.s;
    s[k] = parseFloat(e.detail.value) || 0; this.setData({ s });
  },
  liangField(e) {
    const liang = parseFloat(e.detail.value) || 0; const s = this.data.s;
    s.dailyMl = Math.round(liang * 50); this.setData({ s, liang });
  },
  dateChange(e) {
    const next = e.detail.value;
    const prev = this.data.s && this.data.s.startDate;
    const s = this.data.s; s.startDate = next; this.setData({ s });
    if (next && next !== prev) sync.markStartDateEdited();
  },
  pickWine(e) {
    const presets = [
      { wineName: '白酒', degree: 52, bottleMl: 500 },
      { wineName: '啤酒', degree: 4, bottleMl: 500 },
      { wineName: '红酒', degree: 13, bottleMl: 750 },
      { wineName: '洋酒', degree: 40, bottleMl: 700 }
    ];
    const s = Object.assign({}, this.data.s, presets[+e.currentTarget.dataset.i]);
    this.setData({ s });
  },
  pickMode(e) { const s = this.data.s; s.mode = e.currentTarget.dataset.m; this.setData({ s }); },
  goPrivacy() { wx.navigateTo({ url: '/pages/privacy/privacy' }); },
  confirm() {
    const s = sync.settingsAfterWipe(this.data.s);
    this.setData({ s });
    const err = store.validateSettings(s);
    if (err) { wx.showToast({ title: err, icon: 'none' }); return; }
    const d = store.load();
    d.settings = s; d.setupDone = true;
    if (!store.save(d, { settings: true })) { wx.showToast({ title: '保存失败，请检查存储空间', icon: 'none' }); return; }
    wx.switchTab({ url: '/pages/index/index' });
  }
});
