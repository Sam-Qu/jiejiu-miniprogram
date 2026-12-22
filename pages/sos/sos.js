const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const copy = require('../../utils/copy.js');
const privacy = require('../../utils/privacy.js');
// 呼吸节奏 4-4-6：吸气4秒，屏息4秒，呼气6秒
const PHASES = [
  { name: '吸气', secs: 4, scale: 1.35 },
  { name: '屏息', secs: 4, scale: 1.35 },
  { name: '呼气', secs: 6, scale: 1.0 }
];
const DURATIONS = [3, 5, 10];
const DEFAULT_MIN = 10;

function sessionSecs(min) { return min * 60; }
function timeText(secs) {
  return Math.floor(secs / 60) + ':' + store.pad(secs % 60);
}
function usedText(remain, completed, total) {
  const left = completed ? 0 : Math.max(0, remain || 0);
  const elapsed = Math.min(total, total - left);
  return '用时 ' + timeText(elapsed);
}
function ringDeg(remain, total) {
  const span = total || 1;
  const left = Math.max(0, Math.min(span, remain || 0));
  return Math.round(left / span * 360);
}
Page({
  behaviors: [themeBehavior],
  data: { running: false, phase: '准备好了\n就开始', scale: 1, transSecs: 0, durationMin: DEFAULT_MIN, sessionSecs: 600, durations: DURATIONS, remain: 600, remainText: '10:00', ringDeg: 360,
    reason: '', dayNumber: 1, done: false, intensity: 5, drank: false,
    actions: ['喝一大杯水', '下楼走十分钟', '吃点东西垫肚子', '刷牙或嚼口香糖', '给朋友打个电话', '洗个热水澡'],
    cards: copy.COPING_CARDS, cardId: copy.COPING_CARDS[0].id, card: copy.COPING_CARDS[0],
    refusals: copy.REFUSAL_LINES },
  onShow() {
    this.syncTheme();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 2 });
    const d = store.load();
    this.setData({ reason: d.settings.reason, dayNumber: store.stats(d).dayNumber });
    if (this._paused && this.data.running) {
      this._paused = false;
      this.resumeTimers();
    }
  },
  onHide() {
    if (this.data.running) {
      this.stopAll();
      this._paused = true;
    } else {
      this.stopAll();
    }
  },
  onUnload() { this.stopAll(); this._paused = false; },
  stopAll() { if (this.breathTimer) clearTimeout(this.breathTimer); if (this.countTimer) clearInterval(this.countTimer); this.breathTimer = null; this.countTimer = null; },
  pickDuration(e) {
    if (this.data.running || this.data.done) return;
    const min = Number(e.currentTarget.dataset.min);
    if (DURATIONS.indexOf(min) < 0) return;
    const secs = sessionSecs(min);
    this.setData({ durationMin: min, sessionSecs: secs, remain: secs, remainText: timeText(secs), ringDeg: 360 });
  },
  start() {
    this._phaseIndex = 0;
    this._paused = false;
    const secs = this.data.sessionSecs;
    this.setData({ running: true, done: false, remain: secs, remainText: timeText(secs), ringDeg: 360 });
    this.resumeTimers();
  },
  resumeTimers() {
    this.stopAll();
    this.runPhase(this._phaseIndex || 0);
    this.countTimer = setInterval(() => {
      const r = this.data.remain - 1;
      if (r <= 0) { this.finish(true); return; }
      this.setData({ remain: r, remainText: timeText(r), ringDeg: ringDeg(r, this.data.sessionSecs) });
    }, 1000);
  },
  runPhase(i) {
    if (!this.data.running) return;
    this._phaseIndex = i;
    const p = PHASES[i % PHASES.length];
    this.setData({ phase: p.name, scale: p.scale, transSecs: p.secs });
    this.breathTimer = setTimeout(() => this.runPhase(i + 1), p.secs * 1000);
  },
  finish(completed) {
    this.stopAll();
    this._paused = false;
    const remain = completed ? 0 : this.data.remain;
    this.setData({
      running: false, done: true, phase: '这一波过去了', scale: 1, transSecs: 1,
      remain, remainText: usedText(this.data.remain, !!completed, this.data.sessionSecs), ringDeg: 0
    });
  },
  stopEarly() { this.finish(false); },
  pickCard(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ cardId: id, card: copy.cardById(id) });
  },
  copyRefusal(e) {
    const text = e.currentTarget.dataset.t;
    if (!text) return;
    // 必须在点击回调里同步调用。先等隐私授权再复制，手势会失效，手机上会复制失败。
    privacy.copyText(text, '已复制，可以直接说或发出去', '复制失败，直接照着说也可以');
  },
  intensityChange(e) { this.setData({ intensity: e.detail.value }); },
  drankChange(e) { this.setData({ drank: e.detail.value }); },
  onCloudData() {
    const d = store.load();
    this.setData({ reason: d.settings.reason, dayNumber: store.stats(d).dayNumber });
  },
  saveRecord() {
    const d = store.load(); const now = new Date();
    d.cravings.push({ ts: now.getTime(), date: store.todayStr(), hour: now.getHours(), intensity: this.data.intensity, scene: 'SOS', drank: this.data.drank });
    if (!store.save(d)) {
      wx.showToast({ title: '保存失败，请检查存储空间', icon: 'none' });
      return;
    }
    wx.showToast({ title: this.data.drank ? '记下了，明天继续' : '扛过去了，记一功', icon: 'none' });
    const secs = this.data.sessionSecs;
    this.setData({ done: false, phase: '准备好了\n就开始', intensity: 5, drank: false, remain: secs, remainText: timeText(secs), ringDeg: 360 });
  }
});
