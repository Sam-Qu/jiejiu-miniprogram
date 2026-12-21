const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
Page({
  behaviors: [themeBehavior],
  data: { messages: [], input: '', sending: false, recording: false, voiceMode: false, scrollTop: 0,
    quick: ['现在很想喝，怎么办？', '应酬时怎么推酒不伤面子？', '戒酒后睡不着正常吗？', '昨天喝了，是不是前功尽弃？'] },
  onShow() {
    this.syncTheme();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 4 });
    if (!this.data.messages.length) {
      const d = store.load(); const st = store.stats(d);
      this.setData({ messages: [{ role: 'assistant', text: '你好，我是你的戒酒伙伴。今天是第 ' + st.dayNumber + ' 天。想喝的时候、应酬前、睡不着的时候，都可以跟我说说。' }] });
    }
  },

  ensureRecorder() {
    if (this._rm) return this._rm;
    const rm = wx.getRecorderManager();
    this._rm = rm;
    rm.onStop(res => {
      this.setData({ recording: false });
      if (!res.tempFilePath) return;
      wx.getFileSystemManager().readFile({ filePath: res.tempFilePath, encoding: 'base64',
        success: f => {
          wx.showLoading({ title: '识别中…' });
          wx.cloud.callFunction({ name: 'voice', data: { action: 'asr', audio: f.data },
            success: r => { wx.hideLoading(); const out = r.result || {}; const t = out.text;
              if (t) { this.send(t, true); }
              else wx.showToast({ title: out.error || '没听清，再说一次', icon: 'none', duration: 3000 }); },
            fail: () => { wx.hideLoading(); wx.showToast({ title: '语音云函数调用失败', icon: 'none' }); } });
        },
        fail: () => wx.showToast({ title: '录音文件读取失败', icon: 'none' }) });
    });
    rm.onError(() => { this.setData({ recording: false }); wx.showToast({ title: '录音失败，请授权麦克风', icon: 'none' }); });
    return rm;
  },
  voiceStart() {
    if (this.data.recording || this.data.sending) return;
    const rm = this.ensureRecorder();
    this.setData({ recording: true });
    rm.start({ duration: 60000, sampleRate: 16000, numberOfChannels: 1, format: 'mp3', encodeBitRate: 48000 });
  },
  voiceEnd() { if (this._rm && this.data.recording) this._rm.stop(); },
  speak(text) {
    wx.cloud.callFunction({ name: 'voice', data: { action: 'tts', text },
      success: r => { const out = r.result || {};
        const audios = (out.audios && out.audios.length) ? out.audios : (out.audio ? [out.audio] : []);
        if (!audios.length) { if (out.error) wx.showToast({ title: '语音合成失败：' + out.error, icon: 'none', duration: 3000 }); return; }
        this.playQueue(audios, 0);
      },
      fail: () => wx.showToast({ title: '语音合成云函数调用失败', icon: 'none' }) });
  },
  playQueue(audios, i) {
    if (i >= audios.length) return;
    const path = wx.env.USER_DATA_PATH + '/reply-' + Date.now() + '-' + i + '.mp3';
    wx.getFileSystemManager().writeFile({ filePath: path, data: audios[i], encoding: 'base64',
      success: () => {
        if (this._audio) this._audio.destroy();
        const ctx = wx.createInnerAudioContext();
        this._audio = ctx;
        ctx.obeyMuteSwitch = false;
        ctx.onEnded(() => { ctx.destroy(); this.playQueue(audios, i + 1); });
        ctx.onError(() => { ctx.destroy(); this.playQueue(audios, i + 1); });
        ctx.src = path; ctx.play();
      },
      fail: () => this.playQueue(audios, i + 1) });
  },
  onInput(e) { this.setData({ input: e.detail.value }); },
  sendQuick(e) { this.send(e.currentTarget.dataset.q); },
  sendTap() { this.send(this.data.input); },
  send(text, viaVoice) {
    text = (text || '').trim();
    if (!text || this.data.sending) return;
    const messages = this.data.messages.concat([{ role: 'user', text }]);
    this.setData({ messages, input: '', sending: true, scrollTop: 999999 });
    const history = messages.slice(-10).map(m => ({ role: m.role, content: m.text }));
    const d = store.load(); const st = store.stats(d);
    const fail = (tip) => {
      this.setData({ sending: false, scrollTop: 999999,
        messages: this.data.messages.concat([{ role: 'assistant', text: tip }]) });
    };
    if (!wx.cloud || !wx.cloud.callFunction) {
      fail('AI 服务还没开通（云开发未初始化）。其余功能不受影响，想喝的时候先去 SOS 页呼吸十分钟。');
      return;
    }
    wx.cloud.callFunction({
      name: 'aiChat',
      data: { messages: history, dayNumber: st.dayNumber },
      success: res => {
        const r = res.result || {};
        if (r.ok && r.reply) {
          this.setData({ sending: false, scrollTop: 999999,
            messages: this.data.messages.concat([{ role: 'assistant', text: r.reply }]) });
          if (viaVoice) this.speak(r.reply);
        } else {
          fail('AI 伙伴暂时联系不上（' + (r.error || '云函数未返回') + '）。请确认云函数 aiChat 已部署、环境变量 SCNET_API_KEY 已配置。其余功能不受影响。');
        }
      },
      fail: () => fail('AI 伙伴暂时联系不上（云函数调用失败，多半是还没部署）。部署方法见工程 README。其余功能不受影响，想喝的时候先去 SOS 页。')
    });
  }
});
