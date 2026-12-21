const themeBehavior = require('../../utils/theme.js');
const store = require('../../utils/store.js');
const privacy = require('../../utils/privacy.js');

Page({
  behaviors: [themeBehavior],
  data: {
    messages: [], input: '', sending: false, recording: false, recognizing: false, speaking: false, scrollTop: 0,
    quick: ['现在很想喝，怎么办？', '应酬时怎么推酒不伤面子？', '戒酒后睡不着正常吗？', '昨天喝了，是不是前功尽弃？']
  },
  onShow() {
    this.syncTheme();
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ selected: 4 });
    if (!this.data.messages.length) {
      const d = store.load(); const st = store.stats(d);
      this.setData({
        messages: [{
          role: 'assistant',
          ai: false,
          text: '你好，我是你的戒酒伙伴。今天是第 ' + st.dayNumber + ' 天。想喝的时候、应酬前、睡不着的时候，都可以跟我说说。'
        }]
      });
    }
  },
  onHide() { this.stopVoiceSession(); },
  onUnload() { this.stopVoiceSession(); this.cleanupAudioFiles(); },

  stopVoiceSession() {
    this._hold = false;
    if (this._rm && this.data.recording) {
      try { this._rm.stop(); } catch (e) {}
    }
    this.stopPlayback();
    this.setData({ recording: false });
  },
  stopPlayback() {
    this._playToken = (this._playToken || 0) + 1;
    if (this._audio) {
      try { this._audio.stop(); this._audio.destroy(); } catch (e) {}
      this._audio = null;
    }
    if (this.data.speaking) this.setData({ speaking: false });
  },
  cleanupAudioFiles() {
    const fs = wx.getFileSystemManager();
    (this._audioFiles || []).forEach(p => { try { fs.unlinkSync(p); } catch (e) {} });
    this._audioFiles = [];
  },

  cloudReady() {
    return !!(wx.cloud && wx.cloud.callFunction);
  },
  cloudFailTip(err, fallback) {
    const msg = (err && (err.errMsg || err.message)) || '';
    if (/FUNCTION_NOT_FOUND|not found|找不到/i.test(msg)) return fallback + '（云函数还没部署）';
    if (/timeout|超时/i.test(msg)) return fallback + '（请求超时，请稍后再试）';
    return fallback;
  },

  ensureRecorder() {
    if (this._rm) return this._rm;
    const rm = wx.getRecorderManager();
    this._rm = rm;
    rm.onStop(res => {
      this.setData({ recording: false });
      if (this._ignoreStop) { this._ignoreStop = false; return; }
      if (!res || !res.tempFilePath) {
        wx.showToast({ title: '没有录到声音，请按住后再说', icon: 'none' });
        return;
      }
      if (res.duration && res.duration < 400) {
        wx.showToast({ title: '说话时间太短，请按住再说一次', icon: 'none' });
        return;
      }
      this.recognize(res.tempFilePath);
    });
    rm.onError(err => {
      this.setData({ recording: false });
      const msg = (err && (err.errMsg || err.message)) || '';
      if (/auth|authorize|privacy|permission|deny|拒绝/i.test(msg)) {
        wx.showModal({
          title: '无法使用麦克风',
          content: '请允许麦克风和隐私授权后，再按住说话。也可以直接打字。',
          confirmText: '去设置',
          success: r => { if (r.confirm) wx.openSetting(); }
        });
      } else {
        wx.showToast({ title: '录音失败，请重试或改用打字', icon: 'none' });
      }
    });
    return rm;
  },

  recognize(filePath) {
    if (!this.cloudReady()) {
      wx.showToast({ title: '语音服务还没开通，请先打字，或部署 voice 云函数', icon: 'none', duration: 3000 });
      return;
    }
    this.setData({ recognizing: true });
    wx.showLoading({ title: '识别中…' });
    wx.getFileSystemManager().readFile({
      filePath: filePath,
      encoding: 'base64',
      success: f => {
        if (!f.data) {
          wx.hideLoading();
          this.setData({ recognizing: false });
          wx.showToast({ title: '录音文件是空的，请再说一次', icon: 'none' });
          return;
        }
        wx.cloud.callFunction({
          name: 'voice',
          data: { action: 'asr', audio: f.data },
          success: r => {
            wx.hideLoading();
            this.setData({ recognizing: false });
            const out = r.result || {};
            const t = (out.text || '').trim();
            if (t) { this.send(t, true); return; }
            wx.showToast({
              title: out.error ? ('没听清：' + out.error) : '没听清，请靠近再说一次',
              icon: 'none',
              duration: 3000
            });
          },
          fail: err => {
            wx.hideLoading();
            this.setData({ recognizing: false });
            wx.showToast({ title: this.cloudFailTip(err, '语音识别失败，请改用打字或稍后重试'), icon: 'none', duration: 3000 });
          }
        });
      },
      fail: () => {
        wx.hideLoading();
        this.setData({ recognizing: false });
        wx.showToast({ title: '录音文件读取失败', icon: 'none' });
      }
    });
  },

  voiceStart() {
    if (this.data.recording || this.data.sending || this.data.recognizing) return;
    this._hold = true;
    privacy.ensureRecord().then(ok => {
      if (!ok) { this._hold = false; return; }
      if (!this._hold) {
        wx.showToast({ title: '授权完成后，请再次按住说话', icon: 'none' });
        return;
      }
      const rm = this.ensureRecorder();
      this.setData({ recording: true });
      try {
        rm.start({ duration: 60000, sampleRate: 16000, numberOfChannels: 1, format: 'mp3', encodeBitRate: 48000 });
      } catch (e) {
        this.setData({ recording: false });
        wx.showToast({ title: '无法开始录音，请改用打字', icon: 'none' });
      }
    });
  },
  voiceEnd() {
    this._hold = false;
    if (this._rm && this.data.recording) this._rm.stop();
  },

  speak(text) {
    if (!text) return;
    if (!this.cloudReady()) {
      wx.showToast({ title: '文字已显示。语音播报需要部署 voice 云函数', icon: 'none' });
      return;
    }
    this.stopPlayback();
    const token = this._playToken;
    this.setData({ speaking: true });
    wx.cloud.callFunction({
      name: 'voice',
      data: { action: 'tts', text: text },
      success: r => {
        if (token !== this._playToken) return;
        const out = r.result || {};
        const audios = (out.audios && out.audios.length) ? out.audios : (out.audio ? [out.audio] : []);
        if (!audios.length) {
          this.setData({ speaking: false });
          wx.showToast({ title: out.error ? ('语音播报失败：' + out.error) : '语音播报失败，文字回复仍可阅读', icon: 'none', duration: 3000 });
          return;
        }
        this.playQueue(audios, 0, token);
      },
      fail: err => {
        if (token !== this._playToken) return;
        this.setData({ speaking: false });
        wx.showToast({ title: this.cloudFailTip(err, '语音播报失败，文字回复仍可阅读'), icon: 'none', duration: 3000 });
      }
    });
  },
  playQueue(audios, i, token) {
    if (token !== this._playToken) return;
    if (i >= audios.length) {
      this.setData({ speaking: false });
      this.cleanupAudioFiles();
      return;
    }
    const path = wx.env.USER_DATA_PATH + '/reply-' + Date.now() + '-' + i + '.mp3';
    this._audioFiles = (this._audioFiles || []).concat([path]);
    wx.getFileSystemManager().writeFile({
      filePath: path,
      data: audios[i],
      encoding: 'base64',
      success: () => {
        if (token !== this._playToken) return;
        if (this._audio) { try { this._audio.destroy(); } catch (e) {} }
        const ctx = wx.createInnerAudioContext();
        this._audio = ctx;
        ctx.obeyMuteSwitch = false;
        ctx.onEnded(() => { try { ctx.destroy(); } catch (e) {} if (this._audio === ctx) this._audio = null; this.playQueue(audios, i + 1, token); });
        ctx.onError(() => { try { ctx.destroy(); } catch (e) {} if (this._audio === ctx) this._audio = null; this.playQueue(audios, i + 1, token); });
        ctx.src = path;
        ctx.play();
      },
      fail: () => this.playQueue(audios, i + 1, token)
    });
  },

  onInput(e) { this.setData({ input: e.detail.value }); },
  sendQuick(e) { this.send(e.currentTarget.dataset.q); },
  sendTap() { this.send(this.data.input); },
  goPrivacy() { wx.navigateTo({ url: '/pages/privacy/privacy' }); },
  send(text, viaVoice) {
    text = (text || '').trim();
    if (!text) return;
    if (this.data.sending) {
      wx.showToast({ title: '上一条还在回复，请稍等', icon: 'none' });
      return;
    }
    const messages = this.data.messages.concat([{ role: 'user', text: text, ai: false }]);
    this.setData({ messages, input: '', sending: true, scrollTop: 999999 });
    const history = messages.slice(-10).map(m => ({ role: m.role, content: m.text }));
    const d = store.load(); const st = store.stats(d);
    const fail = (tip) => {
      this.setData({
        sending: false, scrollTop: 999999,
        messages: this.data.messages.concat([{ role: 'assistant', ai: false, text: tip }])
      });
    };
    if (!this.cloudReady()) {
      fail('AI 服务还没开通（云开发未初始化）。其余功能不受影响，想喝的时候先去 SOS 页呼吸十分钟。');
      return;
    }
    wx.cloud.callFunction({
      name: 'aiChat',
      data: { messages: history, dayNumber: st.dayNumber },
      success: res => {
        const r = res.result || {};
        if (r.ok && r.reply) {
          this.setData({
            sending: false, scrollTop: 999999,
            messages: this.data.messages.concat([{ role: 'assistant', ai: true, text: r.reply }])
          });
          if (viaVoice) this.speak(r.reply);
        } else {
          fail('AI 伙伴暂时联系不上。请确认已部署 aiChat 云函数并配置好服务。其余功能不受影响。');
        }
      },
      fail: err => fail(this.cloudFailTip(err, 'AI 伙伴暂时联系不上。部署方法见工程说明。其余功能不受影响，想喝的时候先去 SOS 页。'))
    });
  }
});
