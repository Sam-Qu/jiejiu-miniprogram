App({
  globalData: { theme: 'light' },
  onLaunch() {
    const saved = wx.getStorageSync('theme');
    let sys = '';
    try { sys = wx.getSystemInfoSync().theme; } catch (e) {}
    const hour = new Date().getHours();
    const byTime = (hour >= 7 && hour < 19) ? 'light' : 'dark';
    this.globalData.theme = saved || byTime || sys || 'light';
    this.applyChrome(this.globalData.theme);
    if (wx.cloud) {
      try { wx.cloud.init({ traceUser: true }); } catch (e) { console.warn('cloud init', e); }
    }
  },
  setTheme(theme) {
    this.globalData.theme = theme;
    wx.setStorageSync('theme', theme);
    this.applyChrome(theme);
  },
  applyChrome(theme) {
    const dark = theme === 'dark';
    wx.setNavigationBarColor({
      frontColor: dark ? '#ffffff' : '#000000',
      backgroundColor: dark ? '#0F1A1C' : '#F4F8F6'
    });
  }
});
