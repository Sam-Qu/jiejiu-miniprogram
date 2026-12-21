Component({
  data: {
    theme: 'light',
    selected: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: '⌂' },
      { pagePath: '/pages/records/records', text: '记录', icon: '▦' },
      { pagePath: '/pages/sos/sos', text: 'SOS', icon: 'SOS' },
      { pagePath: '/pages/achieve/achieve', text: '成就', icon: '★' }
    ]
  },
  lifetimes: {
    attached() {
      const app = getApp();
      if (app && app.globalData) this.setData({ theme: app.globalData.theme || 'light' });
    }
  },
  methods: {
    switchTab(e) {
      const i = e.currentTarget.dataset.index;
      wx.switchTab({ url: this.data.list[i].pagePath });
    }
  }
});
