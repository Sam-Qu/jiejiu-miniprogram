const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
Page({
  noop() {},
  behaviors: [themeBehavior],
  data: { year: 0, month: 0, cells: [], cravings: [], hours: [], peakHour: -1, soberPct: 100, drankDays: 0,
    showAdd: false, date: '', maxDate: '', time: '', intensity: 5, scene: '', drank: false, scenes: ['下班后', '吃饭时', '应酬', '压力大', '睡前', '朋友劝酒', '其他'] },
  onShow() {
    this.syncTheme();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 1 });
    const now = new Date();
    if (!this.data.year) this.setData({ year: now.getFullYear(), month: now.getMonth() + 1 }, () => this.refresh());
    else this.refresh();
  },
  refresh() {
    const d = store.load();
    const { year, month } = this.data;
    const first = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push({ empty: true });
    for (let day = 1; day <= daysInMonth; day++) {
      const ds = year + '-' + store.pad(month) + '-' + store.pad(day);
      const c = d.checkins[ds];
      let cls = '';
      if (ds === store.todayStr()) cls += ' today';
      if (c) cls += c.drank ? ' drank' : ' ok';
      cells.push({ day, ds, cls, craving: c ? c.craving : null });
    }
    const cravings = d.cravings.slice().sort((a, b) => b.ts - a.ts).slice(0, 50).map((c, i) => Object.assign({}, c, {
      id: store.cravingKey(c) + '-' + i,
      key: store.cravingKey(c),
      timeText: c.date + ' ' + store.pad(c.hour) + ':' + store.pad(new Date(c.ts).getMinutes())
    }));
    const hourCount = new Array(24).fill(0);
    d.cravings.forEach(c => { hourCount[c.hour]++; });
    const max = Math.max(1, Math.max.apply(null, hourCount));
    const hours = hourCount.map((n, h) => ({ h, n, pct: Math.round(n / max * 100) }));
    let peakHour = -1, peakN = 0;
    hourCount.forEach((n, h) => { if (n > peakN) { peakN = n; peakHour = h; } });
    const st = store.stats(d);
    this.setData({ cells, cravings, hours, peakHour: peakN ? peakHour : -1, soberPct: st.soberPct, drankDays: st.drankDays, soberDays: st.soberDays, dayNumber: st.dayNumber });
  },
  onCloudData() { this.refresh(); },
  prevMonth() { let { year, month } = this.data; month--; if (month < 1) { month = 12; year--; } this.setData({ year, month }, () => this.refresh()); },
  nextMonth() { let { year, month } = this.data; month++; if (month > 12) { month = 1; year++; } this.setData({ year, month }, () => this.refresh()); },
  openAdd() { const n=new Date(); const t=String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0'); const today=store.todayStr(); this.setData({ showAdd: true, date: today, maxDate: today, time: t, intensity: 5, scene: '', drank: false }); },
  dateChange(e) { this.setData({ date: e.detail.value }); },
  timeChange(e) { this.setData({ time: e.detail.value }); },
  closeAdd() { this.setData({ showAdd: false }); },
  intensityChange(e) { this.setData({ intensity: e.detail.value }); },
  pickScene(e) { this.setData({ scene: e.currentTarget.dataset.s }); },
  pickDrank(e) { this.setData({ drank: e.currentTarget.dataset.v === '1' }); },
  submitAdd() {
    if (!this.data.scene) { wx.showToast({ title: '选一下什么场景', icon: 'none' }); return; }
    const d = store.load(); const now = new Date();
    const dp=(this.data.date||store.todayStr()).split('-'); const tp=(this.data.time||'').split(':');
    const yy=parseInt(dp[0],10), mo=parseInt(dp[1],10), dd=parseInt(dp[2],10);
    const hh=parseInt(tp[0],10); const mm=parseInt(tp[1],10);
    const when=new Date(isNaN(yy)?now.getFullYear():yy, isNaN(mo)?now.getMonth():mo-1, isNaN(dd)?now.getDate():dd, isNaN(hh)?now.getHours():hh, isNaN(mm)?now.getMinutes():mm);
    if (when.getTime() > now.getTime() + 60000) { wx.showToast({ title: '这个时间还没到，选现在或之前', icon: 'none' }); return; }
    d.cravings.push({ ts: when.getTime(), date: store.dateStr(when.getTime()), hour: when.getHours(), intensity: this.data.intensity, scene: this.data.scene || '未填写', drank: this.data.drank });
    if (!store.save(d)) { wx.showToast({ title: '保存失败，请检查存储空间', icon: 'none' }); return; }
    this.setData({ showAdd: false }); this.refresh();
    wx.showToast({ title: '记下了', icon: 'none' });
  },
  deleteCraving(e) {
    const key = e.currentTarget.dataset.key;
    if (!key) return;
    wx.showModal({
      title: '删除这条渴望记录？',
      content: '删除后不能恢复。列表、时段分析和清醒统计会马上更新。',
      confirmText: '删除',
      success: res => {
        if (!res.confirm) return;
        const d = store.load();
        if (!store.removeCraving(d, key)) {
          wx.showToast({ title: '这条记录已经不在了', icon: 'none' });
          this.refresh();
          return;
        }
        if (!store.save(d)) {
          wx.showToast({ title: '删除失败，请检查存储空间', icon: 'none' });
          return;
        }
        this.refresh();
        wx.showToast({ title: '已删除', icon: 'none' });
      }
    });
  }
});
