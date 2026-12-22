const sync = require('./utils/sync.js');

App({
  globalData: { theme: 'light' },
  onLaunch() {
    const saved = wx.getStorageSync('theme');
    let sys = '';
    try { sys = wx.getSystemInfoSync().theme; } catch (e) {}
    const hour = new Date().getHours();
    const byTime = (hour >= 7 && hour < 19) ? 'light' : 'dark';
    // 首次未选手动主题时跟随系统；系统主题拿不到再按时段兜底。
    this.globalData.theme = saved || sys || byTime || 'light';
    this.applyChrome(this.globalData.theme);
    if (wx.cloud) {
      try { wx.cloud.init({ traceUser: true }); } catch (e) { console.warn('cloud init', e); }
    }
    // 无感同步：失败也不挡首页，本地记录继续用。
    try { sync.start(); } catch (e) { console.warn('cloud sync', e); }
  },
  onShow() {
    try { sync.syncNow(); } catch (e) {}
  },
  setTheme(theme, opts) {
    this.globalData.theme = theme;
    wx.setStorageSync('theme', theme);
    this.applyChrome(theme);
    if (!(opts && opts.silent)) {
      try { sync.schedulePush(); } catch (e) {}
    }
  },
  applyChrome(theme) {
    const dark = theme === 'dark';
    wx.setNavigationBarColor({
      frontColor: dark ? '#ffffff' : '#000000',
      backgroundColor: dark ? '#0F1A1C' : '#F4F8F6'
    });
  }
});
