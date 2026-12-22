// 打卡 / 渴望 / 设置的清洗与合并。客户端同步和云函数共用同一套规则。
function pad0(n) { return n < 10 ? '0' + n : '' + n; }
function todayDefault() {
  const d = new Date();
  return d.getFullYear() + '-' + pad0(d.getMonth() + 1) + '-' + pad0(d.getDate());
}
function dateStr(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + pad0(d.getMonth() + 1) + '-' + pad0(d.getDate());
}
function parseDate(s) {
  if (typeof s !== 'string') return new Date(NaN);
  const p = s.split('-');
  if (p.length !== 3) return new Date(NaN);
  return new Date(+p[0], +p[1] - 1, +p[2]);
}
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
function asTime(n) {
  n = typeof n === 'number' ? n : parseFloat(n);
  return isFinite(n) && n > 0 ? n : 0;
}

function defaultSettings() {
  return {
    startDate: todayDefault(),
    dailyMl: 100,
    degree: 52,
    bottleMl: 500,
    bottlePrice: 0,
    wineName: '',
    mode: 'quit',
    taperTargetMl: 50,
    reason: '为了身体，为了家人，也为了自己说了算。'
  };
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

function cravingKey(c) {
  if (!c) return '';
  return [c.ts, c.date, c.hour, c.intensity, c.scene, c.drank ? 1 : 0].join('|');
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

function sanitizeDeleted(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).slice(-500).forEach(k => {
    const key = String(k || '').slice(0, 80);
    const ts = asTime(raw[k]);
    if (key && ts) out[key] = ts;
  });
  return out;
}

function sanitizeTheme(theme) {
  return theme === 'dark' || theme === 'light' ? theme : '';
}

function emptyDoc() {
  return {
    settings: defaultSettings(),
    checkins: {},
    cravings: [],
    setupDone: false,
    updatedAt: 0,
    settingsUpdatedAt: 0,
    deletedCravings: {},
    theme: ''
  };
}

function sanitizeDoc(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    settings: sanitizeSettings(src.settings),
    checkins: sanitizeCheckins(src.checkins),
    cravings: sanitizeCravings(src.cravings),
    setupDone: !!src.setupDone,
    updatedAt: asTime(src.updatedAt),
    settingsUpdatedAt: asTime(src.settingsUpdatedAt),
    deletedCravings: sanitizeDeleted(src.deletedCravings),
    theme: sanitizeTheme(src.theme)
  };
}

function hasUserData(doc) {
  const d = doc && typeof doc === 'object' ? doc : {};
  if (d.setupDone) return true;
  if (d.checkins && Object.keys(d.checkins).length) return true;
  if (d.cravings && d.cravings.length) return true;
  if (d.deletedCravings && Object.keys(d.deletedCravings).length) return true;
  return false;
}

function mergeDeleted(a, b) {
  const out = {};
  [a, b].forEach(src => {
    const map = sanitizeDeleted(src);
    Object.keys(map).forEach(k => {
      if (!out[k] || map[k] > out[k]) out[k] = map[k];
    });
  });
  return out;
}

function mergeCheckins(a, b) {
  const left = sanitizeCheckins(a);
  const right = sanitizeCheckins(b);
  const out = {};
  Object.keys(left).concat(Object.keys(right)).forEach(day => {
    const x = left[day];
    const y = right[day];
    if (!x) out[day] = y;
    else if (!y) out[day] = x;
    else out[day] = (y.ts || 0) >= (x.ts || 0) ? y : x;
  });
  return out;
}

function mergeCravings(a, b, deleted) {
  const map = {};
  sanitizeCravings(a).concat(sanitizeCravings(b)).forEach(c => {
    const key = cravingKey(c);
    if (!key) return;
    if (deleted[key] && deleted[key] >= (c.ts || 0)) return;
    map[key] = c;
  });
  return Object.keys(map).map(k => map[k]).sort((x, y) => x.ts - y.ts).slice(-500);
}

function mergeDocs(localRaw, cloudRaw) {
  const local = sanitizeDoc(localRaw);
  const cloud = sanitizeDoc(cloudRaw);
  if (!hasUserData(cloud) && !cloud.updatedAt) return local;
  if (!hasUserData(local) && !local.updatedAt) return cloud;

  const deleted = mergeDeleted(local.deletedCravings, cloud.deletedCravings);
  const settingsFromCloud = (cloud.settingsUpdatedAt || cloud.updatedAt || 0) > (local.settingsUpdatedAt || local.updatedAt || 0);
  const themeFromCloud = (cloud.updatedAt || 0) > (local.updatedAt || 0);
  const settings = Object.assign({}, settingsFromCloud ? cloud.settings : local.settings);
  const otherSettings = settingsFromCloud ? local.settings : cloud.settings;
  if (settings.startDate === otherSettings.startDate && !settings.startAt && otherSettings.startAt) {
    settings.startAt = otherSettings.startAt;
  }
  return {
    settings,
    checkins: mergeCheckins(local.checkins, cloud.checkins),
    cravings: mergeCravings(local.cravings, cloud.cravings, deleted),
    setupDone: !!(local.setupDone || cloud.setupDone),
    updatedAt: Math.max(local.updatedAt || 0, cloud.updatedAt || 0, Date.now()),
    settingsUpdatedAt: Math.max(local.settingsUpdatedAt || 0, cloud.settingsUpdatedAt || 0),
    deletedCravings: deleted,
    theme: themeFromCloud ? (cloud.theme || local.theme) : (local.theme || cloud.theme)
  };
}

function publicDoc(raw) {
  return sanitizeDoc(raw);
}

module.exports = {
  defaultSettings, sanitizeSettings, sanitizeCheckins, sanitizeCravings,
  sanitizeDeleted, sanitizeDoc, emptyDoc, hasUserData, mergeDocs, publicDoc,
  cravingKey, isDateStr
};
