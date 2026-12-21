const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
// 呼吸节奏 4-4-6：吸气4秒，屏息4秒，呼气6秒
const PHASES = [
  { name: '吸气', secs: 4, scale: 1.35 },
  { name: '屏息', secs: 4, scale: 1.35 },
  { name: '呼气', secs: 6, scale: 1.0 }
];
Page({
  behaviors: [themeBehavior],
  data: { running: false, phase: '准备好了\n就开始', scale: 1, transSecs: 0, remain: 600, remainText: '10:00',
    reason: '', dayNumber: 1, done: false, intensity: 5, drank: false,
    actions: ['喝一大杯水', '下楼走十分钟', '吃点东西垫肚子', '刷牙或嚼口香糖', '给朋友打个电话', '洗个热水澡'] },
  onShow() {
    this.syncTheme();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 2 });
    const d = store.load();
    this.setData({ reason: d.settings.reason, dayNumber: store.stats(d).dayNumber });
  },
  onHide() { this.stopAll(); },
  onUnload() { this.stopAll(); },
  stopAll() { if (this.breathTimer) clearTimeout(this.breathTimer); if (this.countTimer) clearInterval(this.countTimer); },
  start() {
    this.setData({ running: true, done: false, remain: 600, remainText: '10:00' });
    this.runPhase(0);
    this.countTimer = setInterval(() => {
      const r = this.data.remain - 1;
      if (r <= 0) { this.finish(); return; }
      this.setData({ remain: r, remainText: Math.floor(r / 60) + ':' + store.pad(r % 60) });
    }, 1000);
  },
  runPhase(i) {
    if (!this.data.running) return;
    const p = PHASES[i % PHASES.length];
    this.setData({ phase: p.name, scale: p.scale, transSecs: p.secs });
    this.breathTimer = setTimeout(() => this.runPhase(i + 1), p.secs * 1000);
  },
  finish() {
    this.stopAll();
    this.setData({ running: false, done: true, phase: '这一波过去了', scale: 1, transSecs: 1, remain: 0, remainText: '0:00' });
  },
  stopEarly() { this.finish(); },
  intensityChange(e) { this.setData({ intensity: e.detail.value }); },
  drankChange(e) { this.setData({ drank: e.detail.value }); },
  saveRecord() {
    const d = store.load(); const now = new Date();
    d.cravings.push({ ts: now.getTime(), date: store.todayStr(), hour: now.getHours(), intensity: this.data.intensity, scene: 'SOS', drank: this.data.drank });
    store.save(d);
    wx.showToast({ title: this.data.drank ? '记下了，明天继续' : '扛过去了，记一功', icon: 'none' });
    this.setData({ done: false, phase: '准备好了\n就开始' });
  }
});
