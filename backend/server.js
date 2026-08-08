// backend/server.js
// 湖北鸿萌新材料网站 - 管理后台后端服务
// 启动：node --experimental-sqlite server.js
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const {
  db,
  init,
  list,
  create,
  update,
  remove,
  getOne,
  updateOne,
  hashPassword,
  verifyPassword,
} = require('./db');
const crypto = require('crypto');

init(); // 建表 + 种子

const app = express();
const PORT = process.env.PORT || 3001;

// ---------- 轻量 JWT（HMAC-SHA256，零依赖）----------
const JWT_SECRET = process.env.JWT_SECRET || 'hmnmt-admin-secret-change-me';
const TOKEN_TTL = 60 * 60 * 24; // 24 小时
function b64url(o) {
  return Buffer.from(JSON.stringify(o)).toString('base64url');
}
function signToken(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + TOKEN_TTL };
  const data = `${b64url(header)}.${b64url(body)}`;
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}
function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, b, s] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${b}`).digest('base64url');
  const a = Buffer.from(s);
  const c = Buffer.from(expected);
  if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return null;
  try {
    const payload = JSON.parse(Buffer.from(b, 'base64url').toString());
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}
function authMiddleware(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: '未登录或登录已过期' });
  req.user = payload;
  next();
}

// 安全响应头（纵深防御：点击劫持 / MIME 嗅探 /  referrer 泄露）
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
};
app.use((req, res, next) => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  next();
});

// CORS：仅放行指定来源（默认本地开发地址），生产请通过 CORS_ORIGIN 配置
const ALLOWED_ORIGINS = (
  process.env.CORS_ORIGIN || 'http://localhost:3001,http://localhost:5173,http://localhost:5174'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
// 非法来源前置拦截，直接 403（先于 cors 中间件）
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !ALLOWED_ORIGINS.includes(origin))
    return res.status(403).json({ error: 'CORS 不允许的来源' });
  next();
});
app.use(cors({ origin: ALLOWED_ORIGINS, methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json({ limit: '10mb' }));

// 上传目录静态服务
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR));

// 原站静态资源兜底（banner/logo 等本地拷贝），便于复刻站自包含
const SITE_ASSETS = path.join(__dirname, '../site/assets');
if (fs.existsSync(SITE_ASSETS)) app.use('/assets', express.static(SITE_ASSETS));

// ---------- 图片上传 ----------
// 仅允许图片类型；扩展名由 MIME 推导，杜绝伪造扩展名与 SVG 脚本注入
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp']);
const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/bmp': '.bmp',
};
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = MIME_EXT[file.mimetype] || '.png';
    const name = Date.now() + '_' + Math.round(Math.random() * 1e6) + ext;
    cb(null, name);
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });
app.post('/api/upload', authMiddleware, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '未收到文件' });
  if (!ALLOWED_MIME.has(req.file.mimetype)) {
    fs.unlink(req.file.path, () => {}); // 删掉非法文件
    return res.status(400).json({ error: '仅支持 JPG / PNG / GIF / WEBP / BMP 图片' });
  }
  res.json({ url: '/uploads/' + req.file.filename });
});

// ---------- 登录限流（内存滑动窗口，防爆破；生产可换 Redis）----------
const loginThrottle = new Map(); // key -> { count, first }
function loginCheck(key) {
  const now = Date.now();
  const WINDOW = 15 * 60 * 1000;
  const rec = loginThrottle.get(key);
  if (!rec || now - rec.first > WINDOW) {
    loginThrottle.set(key, { count: 1, first: now });
    return true;
  }
  rec.count++;
  return rec.count <= 6; // 15 分钟内最多 6 次尝试
}
function loginReset(key) {
  loginThrottle.delete(key);
}

// ---------- 认证接口 ----------
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const tk = clientIp + ':' + (username || '');
  if (!username || !password) return res.status(400).json({ error: '请输入用户名和密码' });
  if (!loginCheck(tk)) return res.status(429).json({ error: '尝试次数过多，请 15 分钟后再试' });
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if (!u || !verifyPassword(password, u.password_hash)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }
  loginReset(tk);
  const token = signToken({ uid: u.id, username: u.username, display_name: u.display_name });
  res.json({ token, user: { id: u.id, username: u.username, display_name: u.display_name } });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json({ id: req.user.uid, username: req.user.username, display_name: req.user.display_name });
});

app.post('/api/auth/change-password', authMiddleware, (req, res) => {
  const { old_password, new_password } = req.body || {};
  if (!old_password || !new_password)
    return res.status(400).json({ error: '请填写原密码和新密码' });
  if (String(new_password).length < 6) return res.status(400).json({ error: '新密码至少 6 位' });
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.uid);
  if (!u || !verifyPassword(old_password, u.password_hash)) {
    return res.status(401).json({ error: '原密码错误' });
  }
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(new_password), u.id);
  res.json({ ok: true });
});

// ---------- 路由映射 ----------
// 表名(url段) -> 实际表名
const SINGLE = {
  settings: 'site_settings',
  about: 'about',
  contact: 'contact',
  enterprise_info: 'enterprise_info',
};
const LIST = {
  banners: 'banners',
  products: 'products',
  milestones: 'milestones',
  news: 'news',
  footer_links: 'footer_links',
  pages: 'pages',
};

// 单行表：GET 取单行（公开）/ PUT 更新（鉴权）
Object.entries(SINGLE).forEach(([url, table]) => {
  app.get(`/api/${url}`, (req, res) => res.json(getOne(table) || {}));
  app.put(`/api/${url}`, authMiddleware, (req, res) => {
    updateOne(table, req.body);
    res.json({ ok: true });
  });
});

// 列表表：GET 列表（公开）/ POST 新增 / PUT 改 / DELETE 删（均鉴权）
Object.entries(LIST).forEach(([url, table]) => {
  app.get(`/api/${url}`, (req, res) => res.json(list(table)));
  app.post(`/api/${url}`, authMiddleware, (req, res) => {
    const id = create(table, req.body);
    res.json({ id, ...req.body });
  });
  app.put(`/api/${url}/:id`, authMiddleware, (req, res) => {
    update(table, req.params.id, req.body);
    res.json({ ok: true });
  });
  app.delete(`/api/${url}/:id`, authMiddleware, (req, res) => {
    remove(table, req.params.id);
    res.json({ ok: true });
  });
});

// ---------- 联系/留言表单提交（公开接口，存储到 messages 表）----------
// 轻量限流：同一 IP 60 秒内最多 10 次提交，防垃圾刷单（生产可换 Redis）
const msgThrottle = new Map();
function msgAllowed(ip) {
  const now = Date.now();
  const rec = msgThrottle.get(ip);
  if (!rec || now - rec.first > 60 * 1000) {
    msgThrottle.set(ip, { count: 1, first: now });
    return true;
  }
  rec.count++;
  return rec.count <= 10;
}
app.post('/api/contact/message', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!msgAllowed(clientIp)) return res.status(429).json({ error: '提交过于频繁，请稍后再试' });
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const content = String(b.content || b.note || '').trim();
  // 姓名必填；联系方式（电话/邮箱/公司）或正文至少其一，避免空提交
  if (!name) return res.status(400).json({ error: '请填写您的姓名' });
  if (!content && !b.phone && !b.email && !b.company) {
    return res.status(400).json({ error: '请填写留言内容或联系方式' });
  }
  const source = ['contact', 'sample'].includes(b.source) ? b.source : 'contact';
  const subject = String(b.subject || (source === 'sample' ? '样品申请' : '网站留言')).slice(
    0,
    100,
  );
  db.prepare(
    `INSERT INTO messages
      (name, phone, email, company, product, subject, content, note, source, status, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    name.slice(0, 50),
    String(b.phone || '').slice(0, 30),
    String(b.email || '').slice(0, 80),
    String(b.company || '').slice(0, 100),
    String(b.product || '').slice(0, 100),
    subject,
    content.slice(0, 2000),
    String(b.note || '').slice(0, 2000),
    source,
    'new',
    new Date().toISOString(),
  );
  res.json({ ok: true, message: '提交成功，我们会尽快与您联系' });
});

// ---------- 表单提交管理（后台读取，需鉴权）----------
app.get('/api/messages', authMiddleware, (req, res) => {
  const rows = db.prepare('SELECT * FROM messages ORDER BY created_at DESC, id DESC').all();
  res.json(rows);
});
app.put('/api/messages/:id', authMiddleware, (req, res) => {
  const status = req.body && req.body.status === 'done' ? 'done' : 'new';
  db.prepare('UPDATE messages SET status=? WHERE id=?').run(status, req.params.id);
  res.json({ ok: true });
});
app.delete('/api/messages/:id', authMiddleware, (req, res) => {
  db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- 原站权威节点数据（系列规格表 / 父节点文案，由导入脚本灌入）----------
/**
 * 安全读取表：表不存在（未跑过 import_authoritative.mjs）时返回空数组，
 * 避免整站聚合接口 500，前端据此自动回退到旧渲染路径。
 * @param {string} table 表名
 * @param {string} orderBy 排序表达式
 * @returns {Array<object>} 行数组
 */
function listSafe(table, orderBy) {
  try {
    return list(table, orderBy);
  } catch {
    return [];
  }
}

app.get('/api/series_tables', (req, res) =>
  res.json(listSafe('series_tables', 'slug ASC, seq ASC')),
);
app.get('/api/node_contents', (req, res) => res.json(listSafe('node_contents', 'slug ASC')));

// ---------- 整站聚合接口（供前台数据驱动渲染）----------
app.get('/api/site/full', (req, res) => {
  res.json({
    settings: getOne('site_settings'),
    banners: list('banners'),
    about: getOne('about'),
    products: list('products'),
    milestones: list('milestones'),
    enterprise: getOne('enterprise_info'),
    news: list('news'),
    contact: getOne('contact'),
    footer: list('footer_links'),
    pages: list('pages'),
    series_tables: listSafe('series_tables', 'slug ASC, seq ASC'),
    node_contents: listSafe('node_contents', 'slug ASC'),
  });
});

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// 未知 API 统一返回 JSON 404（避免 SPA fallback 把 API 误当页面）
app.use('/api', (req, res) => res.status(404).json({ error: '接口不存在' }));

// ---------- 托管构建产物（若存在）：/admin 为管理后台，/ 为官网 ----------
const FRONTEND = path.join(__dirname, '../frontend/dist');
const ADMIN = path.join(__dirname, '../admin/dist');
if (fs.existsSync(ADMIN)) app.use('/admin', express.static(ADMIN));
if (fs.existsSync(FRONTEND)) app.use(express.static(FRONTEND));

// SPA 历史路由 fallback（兼容 Express 5，不使用 '*' 通配路由）
app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  const target = req.path.startsWith('/admin') && fs.existsSync(ADMIN) ? ADMIN : FRONTEND;
  if (!fs.existsSync(target)) return next();
  res.sendFile(path.join(target, 'index.html'));
});

// ---------- 全局错误处理（Express 5 自动捕获 async 路由抛错）----------
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', (err && err.stack) || err);
  if (res.headersSent) return next(err);
  const isValidation =
    err && typeof err.message === 'string' && err.message.startsWith('无有效字段');
  const status = isValidation ? 400 : 500;
  const detail = process.env.NODE_ENV === 'production' ? undefined : err && err.message;
  res.status(status).json({ error: isValidation ? '请求字段无效' : '服务器内部错误', detail });
});

app.listen(PORT, () => {
  console.log(`[鸿萌管理后台后端] 运行中: http://localhost:${PORT}`);
  console.log(`  聚合接口: http://localhost:${PORT}/api/site/full`);
});
