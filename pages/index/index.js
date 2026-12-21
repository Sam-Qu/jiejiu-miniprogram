const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
Page({
  noop() {},
  behaviors: [themeBehavior],
  data: { st: null, clock: '', ringDeg: 0, showCheckin: false, mood: 3, craving: 0, drank: false, moods: ['很差', '低落', '一般', '不错', '很好'] },
  onShow() {
    this.syncTheme();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 0 });
    const d = store.load();
    if (!d.setupDone) { wx.navigateTo({ url: '/pages/setup/setup' }); return; }
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 1000);
  },
  onHide() { if (this.timer) clearInterval(this.timer); },
  onUnload() { if (this.timer) clearInterval(this.timer); },
  refresh() {
    const d = store.load();
    const st = store.stats(d);
    const clock = st.totalDays + '天 ' + store.pad(st.hours % 24) + ':' + store.pad(st.mins) + ':' + store.pad(st.secs);
    this.setData({
      st, clock, ringDeg: st.ringPct * 3.6,
      money: st.moneySaved.toFixed(0), pure: st.pureSaved.toFixed(0),
      bottles: st.bottlesSaved.toFixed(1), perDay: st.savedPerDay.toFixed(0),
      daysLeft: st.nextMilestone ? (st.nextMilestone - st.frac).toFixed(1) : '',
      stageText: st.stage ? st.stage.title + '：' + st.stage.text : (st.nextStage ? '正在走向' + st.nextStage.title + '——' + st.nextStage.text : '')
    });
  },
  openCheckin() { this.setData({ showCheckin: true }); },
  closeCheckin() { this.setData({ showCheckin: false }); },
  pickMood(e) { this.setData({ mood: +e.currentTarget.dataset.i }); },
  cravingChange(e) { this.setData({ craving: e.detail.value }); },
  drankChange(e) { this.setData({ drank: e.detail.value }); },
  submitCheckin() {
    const d = store.load();
    d.checkins[store.todayStr()] = { mood: this.data.mood, craving: this.data.craving, drank: this.data.drank, ts: Date.now() };
    store.save(d);
    this.setData({ showCheckin: false });
    wx.showToast({ title: this.data.drank ? '记下了，明天继续' : '打卡成功', icon: 'none' });
    this.refresh();
  },
  goRecords() { wx.switchTab({ url: '/pages/records/records' }); },
  goSettings() { wx.navigateTo({ url: '/pages/settings/settings' }); },
  goSos() { wx.switchTab({ url: '/pages/sos/sos' }); }
});
