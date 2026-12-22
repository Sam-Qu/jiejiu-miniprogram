// 云函数 sync：用微信自动带上的 OPENID 识别用户，读写自己的打卡、渴望和设置。
// 客户端不能直接访问数据库。部署：右键 cloudfunctions/sync → 创建并部署：云端安装依赖。
const cloud = require('wx-server-sdk');
const logic = require('./logic.js');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const COLLECTION = 'users';

async function ensureCollection() {
  try { await db.createCollection(COLLECTION); } catch (e) {}
}

function missingDoc(err) {
  const msg = String((err && (err.errMsg || err.message)) || err || '');
  return /not exist|不存在|DOCUMENT_NOT_FOUND|cannot find document/i.test(msg);
}

async function readUser(openid) {
  try {
    const res = await db.collection(COLLECTION).doc(openid).get();
    return { ok: true, data: res && res.data ? res.data : null };
  } catch (e) {
    if (missingDoc(e)) return { ok: true, data: null };
    return { ok: false };
  }
}

async function writeUser(openid, data) {
  await ensureCollection();
  const doc = logic.publicDoc(data);
  doc._openid = openid;
  doc.wiped = false;
  doc.wipedAt = 0;
  await db.collection(COLLECTION).doc(openid).set({ data: doc });
}

async function writeWipe(openid, wipedAt) {
  await ensureCollection();
  await db.collection(COLLECTION).doc(openid).set({
    data: {
      wiped: true,
      wipedAt: wipedAt,
      settings: logic.defaultSettings(),
      checkins: {},
      cravings: [],
      setupDone: false,
      updatedAt: wipedAt,
      settingsUpdatedAt: 0,
      deletedCravings: {},
      theme: '',
      _openid: openid
    }
  });
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext && wxContext.OPENID;
  if (!openid) return { ok: false, error: '未识别到微信用户' };

  const action = event && event.action;
  try {
    if (action === 'wipe') {
      const wipedAt = Date.now();
      await writeWipe(openid, wipedAt);
      const left = await readUser(openid);
      if (!left.ok) return { ok: false, error: '云端清空失败' };
      if (!left.data || !left.data.wiped) return { ok: false, error: '云端清空失败' };
      return { ok: true, wiped: true, wipedAt: left.data.wipedAt || wipedAt };
    }

    if (action === 'pull') {
      const cloudDoc = await readUser(openid);
      if (!cloudDoc.ok) return { ok: false, error: '云端读取失败' };
      if (cloudDoc.data && cloudDoc.data.wiped) return { ok: true, wiped: true, data: null };
      return { ok: true, data: cloudDoc.data ? logic.publicDoc(cloudDoc.data) : null };
    }

    if (action === 'sync' || action === 'push') {
      const local = logic.sanitizeDoc(event && event.payload);
      const cloudDoc = await readUser(openid);
      if (!cloudDoc.ok) return { ok: false, error: '云端读取失败' };
      const cloudRaw = cloudDoc.data;
      if (cloudRaw && cloudRaw.wiped && (local.updatedAt || 0) <= (cloudRaw.wipedAt || 0)) {
        return { ok: true, wiped: true, data: logic.emptyDoc() };
      }
      const remote = cloudRaw && !cloudRaw.wiped ? logic.sanitizeDoc(cloudRaw) : logic.emptyDoc();
      if (!logic.hasUserData(local) && !logic.hasUserData(remote)) {
        return { ok: true, data: local };
      }
      const merged = logic.mergeDocs(local, remote);
      await writeUser(openid, merged);
      return { ok: true, data: logic.publicDoc(merged) };
    }

    return { ok: false, error: '未知动作' };
  } catch (e) {
    return { ok: false, error: '云端同步失败' };
  }
};
