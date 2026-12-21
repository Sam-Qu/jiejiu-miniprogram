// 隐私授权与系统权限：录音、相册、剪贴板都走这里，拒绝时给出可操作提示。
function toast(title) {
  wx.showToast({ title: title, icon: 'none', duration: 2800 });
}

function requirePrivacy() {
  return new Promise(resolve => {
    if (!wx.requirePrivacyAuthorize) return resolve(true);
    wx.requirePrivacyAuthorize({
      success: () => resolve(true),
      fail: () => {
        toast('需要同意隐私保护指引后才能继续');
        resolve(false);
      }
    });
  });
}

function ensureScope(scope, deniedTip) {
  return requirePrivacy().then(ok => {
    if (!ok) return false;
    return new Promise(resolve => {
      wx.getSetting({
        success: s => {
          const st = s.authSetting ? s.authSetting[scope] : undefined;
          if (st === true) return resolve(true);
          if (st === false) {
            wx.showModal({
              title: '需要授权',
              content: deniedTip,
              confirmText: '去设置',
              success: r => {
                if (r.confirm) wx.openSetting();
                resolve(false);
              },
              fail: () => resolve(false)
            });
            return;
          }
          wx.authorize({
            scope: scope,
            success: () => resolve(true),
            fail: () => {
              toast(deniedTip);
              resolve(false);
            }
          });
        },
        fail: () => {
          toast('无法读取授权状态，请稍后重试');
          resolve(false);
        }
      });
    });
  });
}

function ensureRecord() {
  return ensureScope('scope.record', '当前体验版不使用麦克风。');
}

function ensureAlbum() {
  return ensureScope('scope.writePhotosAlbum', '保存海报需要写入相册的权限，请在设置中打开。');
}

function clipboardFailTip(err, fallback) {
  const msg = ((err && err.errMsg) || '') + ' ' + ((err && err.errno) || '');
  if (/privacy agreement|not declared|112/.test(msg)) {
    return '复制失败：请在微信后台隐私指引中声明剪切板';
  }
  if (/privacy permission is not authorized|privacy/i.test(msg)) {
    return '需要同意隐私保护指引后才能复制';
  }
  return fallback;
}

function copyText(text, okTitle, failTitle) {
  wx.setClipboardData({
    data: text,
    success: () => wx.showToast({ title: okTitle, icon: 'none' }),
    fail: err => wx.showToast({ title: clipboardFailTip(err, failTitle), icon: 'none', duration: 3000 })
  });
}

function openPrivacyContract() {
  if (wx.openPrivacyContract) {
    wx.openPrivacyContract({
      fail: () => wx.navigateTo({ url: '/pages/privacy/privacy' })
    });
  } else {
    wx.navigateTo({ url: '/pages/privacy/privacy' });
  }
}

module.exports = { requirePrivacy, ensureRecord, ensureAlbum, openPrivacyContract, copyText, toast };
