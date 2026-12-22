const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const privacy = require('../../utils/privacy.js');
Page({
  behaviors: [themeBehavior],
  data: { badges: [], recovery: [], dayNumber: 1, posterPath: '', money: '0', soberPct: 100 },
  onShow() {
    this.syncTheme();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 3 });
    const d = store.load(); const st = store.stats(d);
    const badges = store.MILESTONES.slice(0, 9).map(m => ({ days: m, got: st.frac >= m, label: m >= 365 ? (m / 365) + ' 年' : m + ' 天' }));
    const elapsedHours = st.frac * 24;
    const recovery = store.RECOVERY.map(r => Object.assign({}, r, { reached: elapsedHours >= r.hours }));
    const money = st.moneySaved.toFixed(0);
    const patch = { badges, recovery, dayNumber: st.dayNumber, money, soberPct: st.soberPct };
    if (this.data.posterPath && (this._posterDay !== st.dayNumber || this._posterMoney !== money || this._posterPct !== st.soberPct || !d.setupDone)) {
      patch.posterPath = '';
    }
    this.setData(patch);
  },
  onCloudData() { this.onShow(); },
  makePoster() {
    wx.showLoading({ title: '生成海报中' });
    const query = wx.createSelectorQuery();
    query.select('#poster').fields({ node: true, size: true }).exec(res => {
      try {
        if (!res || !res[0] || !res[0].node) {
          wx.hideLoading();
          wx.showToast({ title: '海报画布还没准备好，请再试一次', icon: 'none' });
          return;
        }
        const canvas = res[0].node; const ctx = canvas.getContext('2d');
        const W = 600, H = 800; canvas.width = W; canvas.height = H;
        ctx.fillStyle = '#F4F8F6'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#D9A441'; ctx.lineWidth = 4; ctx.strokeRect(24, 24, W - 48, H - 48);
        ctx.fillStyle = '#D9A441'; ctx.textAlign = 'center';
        ctx.font = 'bold 44px sans-serif'; ctx.fillText('戒酒心路历程', W / 2, 130);
        ctx.font = '28px sans-serif'; ctx.fillStyle = '#6B7C77'; ctx.fillText('我已经坚持了', W / 2, 230);
        ctx.font = 'bold 200px sans-serif'; ctx.fillStyle = '#D9A441';
        ctx.fillText(String(this.data.dayNumber), W / 2, 460);
        ctx.font = '36px sans-serif'; ctx.fillStyle = '#1F2D2A'; ctx.fillText('天', W / 2, 530);
        ctx.font = '30px sans-serif'; ctx.fillStyle = '#6B7C77';
        ctx.fillText('省下 ¥' + this.data.money + ' · 清醒占比 ' + this.data.soberPct + '%', W / 2, 620);
        ctx.font = '26px sans-serif'; ctx.fillText('破戒不清零，一天一天来', W / 2, 700);
        wx.canvasToTempFilePath({ canvas, success: r => {
          wx.hideLoading();
          this._posterDay = this.data.dayNumber;
          this._posterMoney = this.data.money;
          this._posterPct = this.data.soberPct;
          this.setData({ posterPath: r.tempFilePath });
        },
          fail: () => { wx.hideLoading(); wx.showToast({ title: '生成失败', icon: 'none' }); } });
      } catch (e) {
        wx.hideLoading();
        wx.showToast({ title: '生成失败', icon: 'none' });
      }
    });
  },
  sharePoster() {
    if (!this.data.posterPath) return;
    if (typeof wx.showShareImageMenu !== 'function') {
      wx.showToast({ title: '当前微信版本不能直接发送海报', icon: 'none' });
      return;
    }
    // 发出去的是这张海报图片，不带小程序入口，也不改成转发首页。
    wx.showShareImageMenu({
      path: this.data.posterPath,
      needShowEntrance: false,
      fail: err => {
        const msg = (err && err.errMsg) || '';
        if (msg.indexOf('cancel') >= 0) return;
        wx.showToast({ title: '海报发送失败，请稍后重试', icon: 'none' });
      }
    });
  },
  savePoster() {
    if (!this.data.posterPath) return;
    privacy.ensureAlbum().then(ok => {
      if (!ok) return;
      wx.saveImageToPhotosAlbum({ filePath: this.data.posterPath,
        success: () => {
          wx.showToast({ title: '已保存到相册' });
          this.setData({ posterPath: '' });
        },
        fail: () => wx.showToast({ title: '保存失败，请允许相册权限', icon: 'none' }) });
    });
  },
  onShareAppMessage() { return { title: '戒酒第 ' + this.data.dayNumber + ' 天', path: '/pages/index/index' }; }
});
