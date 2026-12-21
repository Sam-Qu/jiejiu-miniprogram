// 数据层：全部存本地 wx.setStorageSync，不上传
const KEY = 'jiejiu_data_v1';
function pad0(n) { return n < 10 ? '0' + n : '' + n; }
function todayDefault() { const d = new Date(); return d.getFullYear() + '-' + pad0(d.getMonth() + 1) + '-' + pad0(d.getDate()); }

const DEFAULT_SETTINGS = {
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

function load() {
  let d = null;
  try { d = wx.getStorageSync(KEY); } catch (e) { d = null; }
  if (!d || typeof d !== 'object') {
    d = { settings: Object.assign({}, DEFAULT_SETTINGS), checkins: {}, cravings: [], setupDone: false };
  }
  d.settings = Object.assign({}, DEFAULT_SETTINGS, d.settings || {});
  d.checkins = d.checkins || {};   // { '2026-12-19': {mood, craving, drank, note, ts} }
  d.cravings = d.cravings || [];   // [{ts, date, hour, intensity, scene, drank}]
  return d;
}
function save(d) { try { wx.setStorageSync(KEY, d); } catch (e) {} }

function pad(n) { return n < 10 ? '0' + n : '' + n; }
function dateStr(ts) { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function todayStr() { return dateStr(Date.now()); }
function parseDate(s) { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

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
  const start = parseDate(s.startDate).getTime();
  const elapsedMs = Math.max(0, now - start);
  const totalDays = Math.floor(elapsedMs / 86400000);       // 完整天数
  const dayNumber = totalDays + 1;                            // 第几天（起始日=第1天）
  const hours = Math.floor(elapsedMs / 3600000);
  const mins = Math.floor((elapsedMs % 3600000) / 60000);
  const secs = Math.floor((elapsedMs % 60000) / 1000);

  // 每日折算
  const pricePerMl = s.bottleMl > 0 ? s.bottlePrice / s.bottleMl : 0;
  const savedPerDay = s.dailyMl * pricePerMl;                 // 元/天
  const purePerDay = s.dailyMl * (s.degree / 100) * 0.789;    // 纯酒精 克/天
  const frac = elapsedMs / 86400000;
  const moneySaved = savedPerDay * frac;
  const pureSaved = purePerDay * frac;
  const bottlesSaved = s.bottleMl > 0 ? (s.dailyMl * frac) / s.bottleMl : 0;

  // 下一里程碑与进度环
  let next = null, prev = 0;
  for (const m of MILESTONES) { if (frac < m) { next = m; break; } prev = m; }
  const ringPct = next ? Math.min(100, Math.max(0, (frac - prev) / (next - prev) * 100)) : 100;

  // 清醒占比：起始日到今天（含）共 dayNumber 天，喝了酒的天数从打卡/渴望记录统计
  const drankDates = {};
  Object.keys(d.checkins).forEach(k => { if (d.checkins[k].drank) drankDates[k] = true; });
  d.cravings.forEach(c => { if (c.drank) drankDates[c.date] = true; });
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
    checkedToday: !!d.checkins[todayStr()],
    todayCheckin: d.checkins[todayStr()] || null
  };
}

module.exports = { KEY, DEFAULT_SETTINGS, MILESTONES, RECOVERY, load, save, pad, dateStr, todayStr, parseDate, stats };
