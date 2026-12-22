// 数据层：打卡和设置先存本地 wx.setStorageSync，云同步成功后再备份到微信云开发。
const KEY = 'jiejiu_data_v1';
const logic = require('./recordLogic.js');
let afterSaveHook = null;
function pad0(n) { return n < 10 ? '0' + n : '' + n; }
function todayDefault() { const d = new Date(); return d.getFullYear() + '-' + pad0(d.getMonth() + 1) + '-' + pad0(d.getDate()); }

function defaultSettings() {
  return {
    startDate: todayDefault(),   // 戒酒起始日：新用户默认使用当天
    dailyMl: 100,              // 平时一天喝多少 ml（2两=100ml）
    degree: 52,                // 度数
    bottleMl: 500,             // 一瓶容量 ml
    bottlePrice: 0,            // 一瓶价格 元（用户自己填）
    wineName: '',              // 常喝的酒（用户自己填）
    mode: 'quit',              // quit=全戒 taper=减量
    taperTargetMl: 50,         // 减量目标 ml/天
    reason: '为了身体，为了家人，也为了自己说了算。'
  };
}

const DEFAULT_SETTINGS = defaultSettings();

function isDateStr(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseDate(s).getTime());
}

function clampNum(n, min, max, fallback) {
  n = typeof n === 'number' ? n : parseFloat(n);
  if (!isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function sanitizeSettings(raw) {
  const base = defaultSettings();
  const s = Object.assign({}, base, raw && typeof raw === 'object' ? raw : {});
  if (!isDateStr(s.startDate)) s.startDate = base.startDate;
  if (s.startDate > todayDefault()) s.startDate = todayDefault();
  s.dailyMl = clampNum(s.dailyMl, 0, 5000, base.dailyMl);
  s.degree = clampNum(s.degree, 0, 100, base.degree);
  s.bottleMl = clampNum(s.bottleMl, 0, 5000, base.bottleMl);
  s.bottlePrice = clampNum(s.bottlePrice, 0, 100000, base.bottlePrice);
  s.taperTargetMl = clampNum(s.taperTargetMl, 0, 5000, base.taperTargetMl);
  s.wineName = String(s.wineName || '').slice(0, 40);
  s.reason = String(s.reason || base.reason).slice(0, 200);
  s.mode = s.mode === 'taper' ? 'taper' : 'quit';
  const startAt = Number(s.startAt);
  if (isFinite(startAt) && startAt > 0) s.startAt = startAt;
  else delete s.startAt;
  return s;
}

function storedRecord() {
  try {
    const raw = wx.getStorageSync(KEY);
    return raw && typeof raw === 'object' ? raw : null;
  } catch (e) {
    return null;
  }
}

// 起始日是今天时，计时从这次开始的保存时刻算。已有记录如果没有开始时刻，继续按当天 0 点算。
function applyStartAt(settings) {
  const s = Object.assign({}, settings || {});
  const prev = storedRecord();
  const prevSettings = prev && prev.settings && typeof prev.settings === 'object' ? prev.settings : {};
  const prevDone = !!(prev && prev.setupDone);
  const prevStartAt = Number(prevSettings.startAt);
  const hasPrevStartAt = isFinite(prevStartAt) && prevStartAt > 0;
  if (s.startDate === todayStr()) {
    if (hasPrevStartAt && prevDone && prevSettings.startDate === s.startDate) s.startAt = prevStartAt;
    else if (!prevDone || prevSettings.startDate !== s.startDate) s.startAt = Date.now();
    else if (hasPrevStartAt) s.startAt = prevStartAt;
    else delete s.startAt;
  } else {
    delete s.startAt;
  }
  return s;
}

function sanitizeCheckins(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).forEach(k => {
    const c = raw[k];
    if (!isDateStr(k) || !c || typeof c !== 'object') return;
    out[k] = {
      mood: clampNum(c.mood, 0, 4, 2),
      craving: clampNum(c.craving, 0, 10, 0),
      drank: !!c.drank,
      note: c.note ? String(c.note).slice(0, 200) : '',
      ts: typeof c.ts === 'number' ? c.ts : Date.now()
    };
  });
  return out;
}

function sanitizeCravings(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(c => c && typeof c === 'object').map(c => {
    const ts = typeof c.ts === 'number' && isFinite(c.ts) ? c.ts : Date.now();
    const date = isDateStr(c.date) ? c.date : dateStr(ts);
    const hour = clampNum(c.hour, 0, 23, new Date(ts).getHours());
    return {
      ts,
      date,
      hour,
      intensity: clampNum(c.intensity, 0, 10, 0),
      scene: String(c.scene || '未填写').slice(0, 20),
      drank: !!c.drank
    };
  }).slice(-500);
}

function load() {
  let d = null;
  try { d = wx.getStorageSync(KEY); } catch (e) { d = null; }
  if (!d || typeof d !== 'object') {
    d = { settings: defaultSettings(), checkins: {}, cravings: [], setupDone: false };
  }
  d.settings = sanitizeSettings(d.settings);
  d.checkins = sanitizeCheckins(d.checkins);
  d.cravings = sanitizeCravings(d.cravings);
  d.setupDone = !!d.setupDone;
  d.updatedAt = typeof d.updatedAt === 'number' && isFinite(d.updatedAt) ? d.updatedAt : 0;
  d.settingsUpdatedAt = typeof d.settingsUpdatedAt === 'number' && isFinite(d.settingsUpdatedAt) ? d.settingsUpdatedAt : 0;
  d.deletedCravings = logic.sanitizeDeleted(d.deletedCravings);
  return d;
}

function save(d, opts) {
  opts = opts || {};
  try {
    const next = d && typeof d === 'object' ? d : load();
    if (!opts.silent) {
      const now = Date.now();
      next.updatedAt = now;
      if (opts.settings) next.settingsUpdatedAt = now;
    }
    next.deletedCravings = logic.sanitizeDeleted(next.deletedCravings);
    if (opts.settings) {
      try {
        const sync = require('./sync.js');
        if (sync && typeof sync.settingsAfterWipe === 'function') next.settings = sync.settingsAfterWipe(next.settings);
      } catch (e) {}
      next.settings = applyStartAt(next.settings);
    }
    wx.setStorageSync(KEY, next);
    if (!opts.silent && afterSaveHook) {
      try { afterSaveHook(); } catch (e) {}
    }
    return true;
  } catch (e) {
    return false;
  }
}

function setAfterSaveHook(fn) {
  afterSaveHook = typeof fn === 'function' ? fn : null;
}

function replaceFromCloud(doc) {
  const clean = logic.sanitizeDoc(doc);
  const next = {
    settings: clean.settings,
    checkins: clean.checkins,
    cravings: clean.cravings,
    setupDone: clean.setupDone,
    updatedAt: clean.updatedAt,
    settingsUpdatedAt: clean.settingsUpdatedAt,
    deletedCravings: clean.deletedCravings
  };
  return save(next, { silent: true });
}

function hasUserData(d) {
  return logic.hasUserData(d || load());
}

function pad(n) { return n < 10 ? '0' + n : '' + n; }
function dateStr(ts) { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function todayStr() { return dateStr(Date.now()); }
function parseDate(s) {
  if (typeof s !== 'string') return new Date(NaN);
  const p = s.split('-');
  if (p.length !== 3) return new Date(NaN);
  return new Date(+p[0], +p[1] - 1, +p[2]);
}

function validateSettings(s) {
  if (!s || typeof s !== 'object') return '设置数据无效';
  if (!isDateStr(s.startDate)) return '请选择有效的起始日';
  if (s.startDate > todayStr()) return '起始日不能晚于今天';
  const dailyMl = parseFloat(s.dailyMl);
  if (!isFinite(dailyMl) || dailyMl < 0 || dailyMl > 5000) return '请填写合理的每日酒量';
  const degree = parseFloat(s.degree);
  if (!isFinite(degree) || degree < 0 || degree > 100) return '度数应在 0 到 100 之间';
  const bottleMl = parseFloat(s.bottleMl);
  if (!isFinite(bottleMl) || bottleMl <= 0 || bottleMl > 5000) return '请填写合理的单瓶容量';
  const bottlePrice = parseFloat(s.bottlePrice);
  if (!isFinite(bottlePrice) || bottlePrice < 0 || bottlePrice > 100000) return '请填写合理的单瓶价格';
  if (s.mode === 'taper') {
    const t = parseFloat(s.taperTargetMl);
    if (!isFinite(t) || t < 0 || t > 5000) return '请填写合理的减量目标';
    if (t > dailyMl) return '减量目标不能高于平时一天的酒量';
  }
  return '';
}

// 全戒：按原来的每日酒量全额估算少喝量。
// 先减量：少喝量 = 平时一天酒量 - 减量目标；目标缺失时沿用默认 50ml。
function reducedMlPerDay(s) {
  const daily = s && isFinite(s.dailyMl) ? s.dailyMl : 0;
  if (!s || s.mode !== 'taper') return Math.max(0, daily);
  const target = isFinite(s.taperTargetMl) ? s.taperTargetMl : 50;
  return Math.max(0, daily - target);
}

function cravingKey(c) {
  if (!c) return '';
  return [c.ts, c.date, c.hour, c.intensity, c.scene, c.drank ? 1 : 0].join('|');
}

function removeCraving(d, key) {
  if (!d || !Array.isArray(d.cravings) || !key) return false;
  const idx = d.cravings.findIndex(c => cravingKey(c) === key);
  if (idx < 0) return false;
  d.cravings.splice(idx, 1);
  if (!d.deletedCravings || typeof d.deletedCravings !== 'object') d.deletedCravings = {};
  d.deletedCravings[key] = Date.now();
  return true;
}

// 里程碑（天）
const MILESTONES = [1, 3, 7, 14, 30, 60, 90, 180, 365, 730, 1095];

// 身体恢复时间线（科普口径，个体差异大）
const RECOVERY = [
  { hours: 24, title: '24 小时', text: '血液中的酒精基本代谢完毕，血糖开始趋于稳定。' },
  { hours: 72, title: '72 小时', text: '戒断反应高峰期通常过去，睡眠开始改善，味觉嗅觉变灵敏。' },
  { hours: 24 * 7, title: '1 周', text: '深度睡眠增加，晨起更清醒，皮肤水合改善。' },
  { hours: 24 * 14, title: '2 周', text: '血压开始下降，胃黏膜修复，食欲恢复正常。' },
  { hours: 24 * 30, title: '1 个月', text: '肝脏脂肪开始减少，体重可能下降，精力明显好转。' },
  { hours: 24 * 90, title: '3 个月', text: '肝功能指标多有改善，情绪更稳定，免疫力增强。' },
  { hours: 24 * 180, title: '6 个月', text: '心血管风险下降，睡眠质量接近不饮酒者水平。' },
  { hours: 24 * 365, title: '1 年', text: '肝脏、心血管、癌症风险全面下降，习惯基本重塑完成。' }
];

// 核心统计：破戒不清零——累计天数从起始日算，喝酒日单独标记，清醒占比另算
function stats(d, now) {
  now = now || Date.now();
  const s = d.settings;
  const startDate = parseDate(s.startDate);
  const midnight = isNaN(startDate.getTime()) ? now : startDate.getTime();
  const startAt = Number(s.startAt);
  // 有开始时刻时，首页计时、省钱、进度环和恢复阶段都从这一刻算。第几天仍按起始日的日历天数。
  const start = isFinite(startAt) && startAt > 0 ? startAt : midnight;
  const elapsedMs = Math.max(0, now - start);
  const calendarMs = Math.max(0, now - midnight);
  const totalDays = Math.floor(elapsedMs / 86400000);       // 完整天数
  const dayNumber = Math.floor(calendarMs / 86400000) + 1;    // 第几天（起始日=第1天）
  const hours = Math.floor(elapsedMs / 3600000);
  const mins = Math.floor((elapsedMs % 3600000) / 60000);
  const secs = Math.floor((elapsedMs % 60000) / 1000);

  // 每日折算：全戒按 dailyMl；先减量按 dailyMl - taperTargetMl
  const reducedMl = reducedMlPerDay(s);
  const pricePerMl = s.bottleMl > 0 ? s.bottlePrice / s.bottleMl : 0;
  const savedPerDay = reducedMl * pricePerMl;                 // 元/天
  const purePerDay = reducedMl * (s.degree / 100) * 0.789;    // 纯酒精 克/天
  const frac = elapsedMs / 86400000;
  const moneySaved = savedPerDay * frac;
  const pureSaved = purePerDay * frac;
  const bottlesSaved = s.bottleMl > 0 ? (reducedMl * frac) / s.bottleMl : 0;

  // 下一里程碑与进度环
  let next = null, prev = 0;
  for (const m of MILESTONES) { if (frac < m) { next = m; break; } prev = m; }
  const ringPct = next ? Math.min(100, Math.max(0, (frac - prev) / (next - prev) * 100)) : 100;

  // 清醒占比：起始日到今天（含）共 dayNumber 天，喝了酒的天数从打卡/渴望记录统计
  const drankDates = {};
  Object.keys(d.checkins || {}).forEach(k => { if (d.checkins[k] && d.checkins[k].drank) drankDates[k] = true; });
  (d.cravings || []).forEach(c => { if (c && c.drank) drankDates[c.date] = true; });
  const drankDays = Object.keys(drankDates).filter(k => k >= s.startDate && k <= dateStr(now)).length;
  const soberDays = Math.max(0, dayNumber - drankDays);
  const soberPct = dayNumber > 0 ? Math.round(soberDays / dayNumber * 100) : 100;

  // 恢复阶段
  const elapsedHours = elapsedMs / 3600000;
  let stage = null, nextStage = null;
  for (const r of RECOVERY) { if (elapsedHours >= r.hours) stage = r; else { nextStage = r; break; } }

  return {
    totalDays, dayNumber, hours, mins, secs, frac,
    savedPerDay, purePerDay, moneySaved, pureSaved, bottlesSaved,
    nextMilestone: next, prevMilestone: prev, ringPct,
    drankDays, soberDays, soberPct, stage, nextStage,
    checkedToday: !!(d.checkins && d.checkins[todayStr()]),
    todayCheckin: (d.checkins && d.checkins[todayStr()]) || null,
    reducedMlPerDay: reducedMl,
    mode: s.mode
  };
}

module.exports = {
  KEY, DEFAULT_SETTINGS, MILESTONES, RECOVERY,
  load, save, pad, dateStr, todayStr, parseDate, stats,
  defaultSettings, validateSettings, isDateStr,
  reducedMlPerDay, cravingKey, removeCraving,
  setAfterSaveHook, replaceFromCloud, hasUserData
};
