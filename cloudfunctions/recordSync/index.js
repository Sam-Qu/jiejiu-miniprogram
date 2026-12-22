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

async function readUser(openid) {
  try {
    const res = await db.collection(COLLECTION).doc(openid).get();
    return res && res.data ? res.data : null;
  } catch (e) {
    return null;
  }
}

async function writeUser(openid, data) {
  await ensureCollection();
  const doc = logic.publicDoc(data);
  doc._openid = openid;
  await db.collection(COLLECTION).doc(openid).set({ data: doc });
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext && wxContext.OPENID;
  if (!openid) return { ok: false, error: '未识别到微信用户' };

  const action = event && event.action;
  try {
    if (action === 'wipe') {
      try { await db.collection(COLLECTION).doc(openid).remove(); } catch (e) {}
      const left = await readUser(openid);
      if (left) return { ok: false, error: '云端清空失败' };
      return { ok: true, wiped: true };
    }

    if (action === 'pull') {
      const cloudDoc = await readUser(openid);
      return { ok: true, data: cloudDoc ? logic.publicDoc(cloudDoc) : null };
    }

    if (action === 'sync' || action === 'push') {
      const local = logic.sanitizeDoc(event && event.payload);
      const cloudRaw = await readUser(openid);
      const remote = cloudRaw ? logic.sanitizeDoc(cloudRaw) : logic.emptyDoc();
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
