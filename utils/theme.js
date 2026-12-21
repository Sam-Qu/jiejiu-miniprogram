module.exports = Behavior({
  data: { theme: 'light' },
  methods: {
    syncTheme() {
      const app = getApp();
      const theme = app.globalData.theme || 'light';
      this.setData({ theme });
      if (typeof this.getTabBar === 'function' && this.getTabBar()) {
        this.getTabBar().setData({ theme });
      }
    },
    toggleTheme() {
      const app = getApp();
      const theme = app.globalData.theme === 'dark' ? 'light' : 'dark';
      app.setTheme(theme);
      this.syncTheme();
    },
    onThemeChange(e) {
      const app = getApp();
      app.setTheme(e.detail.value ? 'dark' : 'light');
      this.syncTheme();
    }
  }
});
