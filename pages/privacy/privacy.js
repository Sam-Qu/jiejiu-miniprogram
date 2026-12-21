const themeBehavior = require('../../utils/theme.js');
const privacy = require('../../utils/privacy.js');
Page({
  behaviors: [themeBehavior],
  onShow() { this.syncTheme(); },
  openWxPrivacy() { privacy.openPrivacyContract(); }
});
