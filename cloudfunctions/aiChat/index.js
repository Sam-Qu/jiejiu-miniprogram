// 云函数 aiChat：服务器端转发到 SCNet（超算互联网）DeepSeek
// Key 从云函数环境变量 SCNET_API_KEY 读取，绝不写进前端代码。
// 部署：微信开发者工具里右键 cloudfunctions/aiChat → 上传并部署：云端安装依赖；
// 然后在云开发控制台 → 云函数 → aiChat → 配置 → 环境变量，新增 SCNET_API_KEY = 你的 sk-t 计划 Key。
const https = require('https');

const API_URL = 'https://api.scnet.cn/api/llm/v1/chat/completions';
const MODEL = 'DeepSeek-V4.1-Flash-1214-Event';

const SYSTEM_PROMPT = [
  '你是一个戒酒陪伴伙伴，陪一个正在戒酒的人聊天。不要假设他喝的是哪种酒，他提到什么酒就按什么酒聊。',
  '语气：像朋友，平实、温暖，不说教，不羞辱，不用「你应该」压人。',
  '原则：破戒不清零——喝了是数据，不是失败，帮他看清触发原因、回到轨道。',
  '讲科学：渴望通常 15-30 分钟达峰后消退；用具体可执行的替代动作（喝水、散步、吃东西、刷牙、打电话）。',
  '应酬场景给实用的推酒话术，保面子。',
  '边界：你不是医生，不做诊断、不开药。若用户提到手抖、出汗、心慌、幻觉、抽搐等严重戒断症状，明确建议立即就医或拨打 120，不要硬扛。',
  '回复简短，3-6 句为主，中文。'
].join('\n');

function postJson(url, body, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = JSON.stringify(body);
    const req = https.request({
      hostname: u.hostname, path: u.pathname, method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }, headers),
      timeout: 55000
    }, res => {
      let buf = '';
      res.on('data', c => { buf += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: buf }));
    });
    req.on('timeout', () => { req.destroy(new Error('请求超时')); });
    req.on('error', reject);
    req.write(data); req.end();
  });
}

exports.main = async (event) => {
  const key = process.env.SCNET_API_KEY;
  if (!key) return { ok: false, error: 'AI 服务未配置' };
  const incoming = Array.isArray(event.messages) ? event.messages.slice(-10) : [];
  const dayNumber = parseInt(event.dayNumber, 10);
  const dayLine = (isFinite(dayNumber) && dayNumber > 0 && dayNumber < 20000)
    ? '\n用户今天是戒酒第 ' + dayNumber + ' 天。' : '';
  const messages = [{ role: 'system', content: SYSTEM_PROMPT + dayLine }]
    .concat(incoming.filter(m => m && (m.role === 'user' || m.role === 'assistant') && m.content)
      .map(m => ({ role: m.role, content: String(m.content).slice(0, 2000) })));
  try {
    const r = await postJson(API_URL, { model: MODEL, messages, max_tokens: 600, temperature: 0.7 },
      { Authorization: 'Bearer ' + key });
    if (r.status !== 200) return { ok: false, error: 'AI 接口返回 ' + r.status };
    const j = JSON.parse(r.body);
    const reply = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (!reply) return { ok: false, error: 'AI 接口无回复内容' };
    return { ok: true, reply: String(reply).trim() };
  } catch (e) {
    return { ok: false, error: '调用 AI 失败：' + e.message };
  }
};
