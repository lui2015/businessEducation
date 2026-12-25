#!/usr/bin/env node
'use strict';
/* 个人商学院后端：管理员登录（HttpOnly 会话）+ 上传文件到腾讯云 COS
   零外部依赖，仅用 Node 内置模块与服务器上已有的 COS 上传脚本 */

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = Number(process.env.PORT || 3312);
const ADMIN_USER = process.env.ADMIN_USER || 'luli';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'luli116574';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL = Number(process.env.SESSION_TTL_SECONDS || 8 * 3600);
const COOKIE_NAME = 'bizschool_session';
const COOKIE_PATH = '/businessEducation';

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'uploads.json');
const COS_PYTHON = process.env.COS_PYTHON || '/opt/experience/backend/.venv/bin/python';
const COS_HELPER = process.env.COS_UPLOAD_HELPER || '/root/HealthManagement/scripts/cos_upload.py';
const COS_ENV_FILE = process.env.COS_ENV_FILE || '/opt/experience/backend/.env';
const COS_BUCKET = process.env.COS_BUCKET || 'lyman-1258661753';
const COS_REGION = process.env.COS_REGION || 'ap-guangzhou';
const COS_PREFIX = process.env.COS_PREFIX || 'businessEducation/uploads';

const MAX_BODY = 12 * 1024 * 1024;   // JSON 请求体上限（base64 会膨胀）
const MAX_FILE = 6 * 1024 * 1024;    // 单文件上限
const ALLOWED = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.markdown': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif'
};

fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------- 基础工具 ---------- */
function send(res, status, obj, headers = {}) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }, headers));
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (e) { reject(new Error('请求体不是合法 JSON')); }
    });
    req.on('error', reject);
  });
}
function cookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function sign(payload) { return crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url'); }
function makeToken(username) {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + SESSION_TTL * 1000 })).toString('base64url');
  return payload + '.' + sign(payload);
}
function verifyToken(token) {
  if (!token || token.indexOf('.') < 0) return null;
  const [payload, sig] = token.split('.');
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.u !== ADMIN_USER || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch (e) { return null; }
}
function session(req) { return verifyToken(cookies(req)[COOKIE_NAME]); }
function requireAdmin(req, res) {
  if (session(req)) return true;
  send(res, 401, { ok: false, error: '需要管理员登录' });
  return false;
}
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;                    // 非浏览器请求由会话 Cookie 保护
  try {
    const u = new URL(origin);
    return u.host === req.headers.host;
  } catch (e) { return false; }
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/* ---------- 上传记录 ---------- */
function readDb() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { return { items: [] }; }
}
function writeDb(db) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

/* ---------- COS 上传（复用服务器通用脚本） ---------- */
function cosHelper(args, buf) {
  return new Promise((resolve, reject) => {
    const child = spawn(COS_PYTHON, [COS_HELPER, ...args], {
      env: Object.assign({}, process.env, { COS_ENV_FILE })
    });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', reject);
    child.on('close', code => {
      let data = {};
      try { data = JSON.parse(out.trim()); } catch (e) { /* 下面统一报错 */ }
      if (code === 0 && data.ok !== false) return resolve(data);
      reject(new Error(data.error || err.trim() || 'COS 上传脚本执行失败'));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(buf || Buffer.alloc(0));
  });
}
function safeName(name) {
  const base = path.basename(String(name || 'upload')).replace(/[^A-Za-z0-9._\-\u4e00-\u9fa5]/g, '_').slice(0, 80);
  return base || 'upload';
}
function cosKey(name) {
  const d = new Date();
  const month = d.toISOString().slice(0, 7).replace('-', '');
  const rand = crypto.randomBytes(6).toString('hex');
  return `${COS_PREFIX}/${month}/${rand}-${safeName(name)}`;
}

/* ---------- 登录限流 ---------- */
const attempts = new Map();
function tooMany(req) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const rec = attempts.get(ip);
  return rec && rec.count >= 8 && Date.now() < rec.until;
}
function noteFail(req) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const rec = attempts.get(ip);
  attempts.set(ip, rec && Date.now() < rec.until
    ? { count: rec.count + 1, until: rec.until }
    : { count: 1, until: Date.now() + 5 * 60 * 1000 });
}
function clearFail(req) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  attempts.delete(ip);
}

/* ---------- 路由 ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname.replace(/^\/api/, '') || '/';
  const method = req.method;

  if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(req)) {
    return send(res, 403, { ok: false, error: '来源不被允许' });
  }

  try {
    if (p === '/healthz' && method === 'GET') {
      return send(res, 200, { ok: true, service: 'businessEducation', cos: { bucket: COS_BUCKET, region: COS_REGION, prefix: COS_PREFIX } });
    }

    if (p === '/session' && method === 'GET') {
      const s = session(req);
      return send(res, 200, { ok: true, loggedIn: !!s, username: s ? s.u : null, role: s ? 'admin' : null });
    }

    if (p === '/login' && method === 'POST') {
      if (tooMany(req)) return send(res, 429, { ok: false, error: '尝试次数过多，请 5 分钟后再试' });
      const body = await readBody(req);
      const ok = safeEqual(body.username, ADMIN_USER) && safeEqual(body.password, ADMIN_PASSWORD);
      if (!ok) { noteFail(req); return send(res, 401, { ok: false, error: '账号或密码不正确' }); }
      clearFail(req);
      const cookie = `${COOKIE_NAME}=${encodeURIComponent(makeToken(ADMIN_USER))}; HttpOnly; Secure; SameSite=Lax; Path=${COOKIE_PATH}; Max-Age=${SESSION_TTL}`;
      return send(res, 200, { ok: true, username: ADMIN_USER, role: 'admin' }, { 'Set-Cookie': cookie });
    }

    if (p === '/logout' && method === 'POST') {
      const cookie = `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=${COOKIE_PATH}; Max-Age=0`;
      return send(res, 200, { ok: true }, { 'Set-Cookie': cookie });
    }

    if (p === '/upload' && method === 'POST') {
      if (!requireAdmin(req, res)) return;
      const body = await readBody(req);
      const name = safeName(body.name);
      const ext = path.extname(name).toLowerCase();
      if (!ALLOWED[ext]) return send(res, 400, { ok: false, error: '不支持的文件类型：' + (ext || '未知') });
      if (typeof body.data !== 'string') return send(res, 400, { ok: false, error: '缺少文件数据' });
      let buf;
      try { buf = Buffer.from(body.data, 'base64'); }
      catch (e) { return send(res, 400, { ok: false, error: '文件数据不是合法 base64' }); }
      if (!buf.length || buf.length > MAX_FILE) return send(res, 400, { ok: false, error: '文件大小需在 1 B ~ 6 MB 之间' });
      const key = cosKey(name);
      const result = await cosHelper([key], buf);
      const item = {
        id: crypto.randomUUID(), key, url: result.url || `https://${COS_BUCKET}.cos.${COS_REGION}.myqcloud.com/${key}`,
        name, ext, contentType: ALLOWED[ext], size: buf.length,
        uploader: session(req).u, at: new Date().toISOString(), deleted: false
      };
      const db = readDb();
      db.items.unshift(item);
      writeDb(db);
      return send(res, 200, { ok: true, item });
    }

    if (p === '/uploads' && method === 'GET') {
      if (!requireAdmin(req, res)) return;
      const db = readDb();
      const limit = Math.min(Number(url.searchParams.get('limit') || 100), 500);
      return send(res, 200, { ok: true, items: db.items.filter(x => !x.deleted).slice(0, limit), total: db.items.filter(x => !x.deleted).length });
    }

    const del = p.match(/^\/uploads\/([A-Za-z0-9-]+)$/);
    if (del && method === 'DELETE') {
      if (!requireAdmin(req, res)) return;
      const db = readDb();
      const item = db.items.find(x => x.id === del[1] && !x.deleted);
      if (!item) return send(res, 404, { ok: false, error: '记录不存在' });
      await cosHelper(['--delete', item.key], Buffer.alloc(0));
      item.deleted = true; item.deletedAt = new Date().toISOString();
      writeDb(db);
      return send(res, 200, { ok: true });
    }

    return send(res, 404, { ok: false, error: '接口不存在' });
  } catch (e) {
    console.error('[businessEducation-api]', e);
    return send(res, 500, { ok: false, error: e.message || '服务端错误' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`businessEducation api listening on 127.0.0.1:${PORT}, COS=${COS_BUCKET}/${COS_PREFIX}`);
});
