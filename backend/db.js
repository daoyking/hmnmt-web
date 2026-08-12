// backend/db.js
// Node 22 内置 SQLite 数据库：Schema 定义、真实文案种子数据、通用 CRUD 助手
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const crypto = require('crypto');
const PRODUCT_SEED = require('./products_seed.json');

const DB_PATH = path.join(__dirname, 'site.db');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');

// ---------- 表结构 ----------
function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      site_name TEXT, site_name_en TEXT, logo TEXT,
      icp TEXT, copyright TEXT,
      seo_title TEXT, seo_keywords TEXT, seo_description TEXT,
      phone TEXT, email TEXT, address TEXT,
      social_json TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT, subtitle TEXT, image TEXT, link TEXT, sort INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS about (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      hero_slogan TEXT, hero_sub TEXT,
      intro_title TEXT, intro_text TEXT, about_text TEXT,
      advantages_json TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT, name TEXT, name_en TEXT,
      description TEXT, description_en TEXT, tags_json TEXT, image TEXT, sort INTEGER DEFAULT 0,
      specs_json TEXT,
      sub_series TEXT, chemical_name TEXT, molecular_formula TEXT, cas TEXT
    );
    CREATE TABLE IF NOT EXISTS milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      year TEXT, title TEXT, description TEXT, sort INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS enterprise_info (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      vision TEXT, mission TEXT, positioning_json TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT, date TEXT, category TEXT, cover TEXT, content TEXT, sort INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS contact (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      address TEXT, phone TEXT, email TEXT, wechat TEXT, map_embed TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS footer_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_name TEXT, title TEXT, link TEXT, sort INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_key TEXT UNIQUE, title TEXT, blocks_json TEXT
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT, phone TEXT, email TEXT, company TEXT,
      product TEXT, subject TEXT, content TEXT, note TEXT,
      source TEXT, status TEXT DEFAULT 'new',
      created_at TEXT
    );
  `);
}

// ---------- 密码哈希（scrypt + 随机盐，无外部依赖）----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64);
  return 'scrypt$' + salt.toString('hex') + '$' + hash.toString('hex');
}
function verifyPassword(pw, stored) {
  if (!stored || typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false;
  const parts = stored.split('$');
  if (parts.length !== 3) return false;
  const salt = Buffer.from(parts[1], 'hex');
  const hash = Buffer.from(parts[2], 'hex');
  const candidate = crypto.scryptSync(String(pw), salt, 64);
  if (candidate.length !== hash.length) return false;
  return crypto.timingSafeEqual(candidate, hash);
}

// ---------- 默认管理员账号（仅在 users 表为空时写入）----------
function seedUsers() {
  const { c } = db.prepare('SELECT COUNT(*) c FROM users').get();
  if (c > 0) return;
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin123456';
  const displayName = process.env.ADMIN_DISPLAY_NAME || '管理员';
  db.prepare(
    'INSERT INTO users (username, password_hash, display_name, created_at) VALUES (?,?,?,?)',
  ).run(username, hashPassword(password), displayName, new Date().toISOString());
  console.log(`[seed] 已创建默认管理员账号: ${username} / ${password}（请尽快在后台修改密码）`);
}

// ---------- 原站权威联系方式 ----------
// 逐字取自 site/rendered_dom.html 的 <section class="contact-section" id="contactUs">
//   公司地址：湖北省武汉市武汉经济技术开发区武汉经开未来城1栋702
//   联系电话：027-81885188 / +8619064044464
//   电子邮箱：info@hmnmt.com / alan.chen@hmnmt.com
//   上班时间：周一至周五 8:30-17:30  ← 纯展示文案，前端 i18n 硬编码，不入库
// 分隔符 " / " 的空格、+86 手机号写法均照抄原站，不得规整。
// site_settings 与 contact 两张表都要落这两个值：前者供页脚/SEO，
// 后者是 /api/site/full 里 contact 段的来源（前端联系区块实际读的就是它）。
const ORIGINAL_CONTACT = {
  address: '湖北省武汉市武汉经济技术开发区武汉经开未来城1栋702',
  phone: '027-81885188 / +8619064044464',
  email: 'info@hmnmt.com / alan.chen@hmnmt.com',
};

// ---------- 种子数据（来自已复刻首页的真实文案）----------
function seed() {
  const { c: sc } = db.prepare('SELECT COUNT(*) c FROM site_settings').get();
  if (sc > 0) return; // 已初始化则跳过
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO site_settings
    (id, site_name, site_name_en, logo, icp, copyright, seo_title, seo_keywords,
     seo_description, phone, email, address, social_json, updated_at)
    VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    '湖北鸿萌新材料科技有限公司',
    'Harmony New Material',
    '/hongmeng-logo-3.svg',
    '',
    '© 2024 湖北鸿萌新材料科技有限公司 版权所有',
    '湖北鸿萌新材料科技有限公司',
    '化工新材料,功能性树脂,环氧树脂,催化剂,聚醚胺',
    '湖北鸿萌新材料科技有限公司专业从事化工新材料研发、生产和销售',
    ORIGINAL_CONTACT.phone,
    ORIGINAL_CONTACT.email,
    ORIGINAL_CONTACT.address,
    '[]',
    now,
  );

  const banners = [
    {
      title: '鸿萌化工 伴您成功',
      subtitle: '湖北鸿萌新材料科技有限公司致力于研发和生产高品质化工新材料',
      image: 'http://www.hmnmt.com/assets/banner2-DpbpVmIq.jpeg',
      link: '',
      sort: 1,
    },
    {
      title: '人与自然和谐发展',
      subtitle: '我们专注于环保型化工材料的研发与应用，助力可持续发展',
      image: 'http://www.hmnmt.com/assets/banner3-9jIOmYWh.jpeg',
      link: '',
      sort: 2,
    },
    {
      title: '鸿萌化工致力于绿色化工 环保化工',
      subtitle: '严格的质量控制体系，确保每一批产品都达到最高标准',
      image: 'http://www.hmnmt.com/assets/banner4-CcPkjlQY.jpeg',
      link: '',
      sort: 3,
    },
    {
      title: '技术领先 质量可靠',
      subtitle: '以创新为驱动，为客户提供优质化工新材料',
      image: 'http://www.hmnmt.com/assets/banner5-DDRc-Ztg.png',
      link: '',
      sort: 4,
    },
  ];
  const bi = db.prepare('INSERT INTO banners (title,subtitle,image,link,sort) VALUES (?,?,?,?,?)');
  banners.forEach((b) => bi.run(b.title, b.subtitle, b.image, b.link, b.sort));

  db.prepare(
    `INSERT INTO about
    (id, hero_slogan, hero_sub, intro_title, intro_text, about_text, advantages_json, updated_at)
    VALUES (1,?,?,?,?,?,?,?)`,
  ).run(
    '鸿萌化工 伴您成功',
    '湖北鸿萌新材料科技有限公司致力于研发和生产高品质化工新材料',
    '公司简介',
    '湖北鸿萌新材料科技有限公司是一家专业从事化工新材料研发、生产和销售的高新技术企业',
    '湖北鸿萌新材料科技有限公司成立于2010年，总部位于湖北省武汉市。公司专注于高性能化工新材料的研发、生产和销售，产品广泛应用于电子、汽车、建筑、包装等多个领域。我们拥有先进的生产设备和专业的技术团队，始终坚持“以质量求生存，以创新求发展”。公司已通过ISO9001质量管理体系认证和ISO14001环境管理体系认证，产品质量稳定可靠，深受国内外客户的信赖和好评。',
    JSON.stringify([
      { title: '技术领先', desc: '拥有多项自主知识产权和专利技术' },
      { title: '质量认证', desc: '通过ISO9001、ISO14001等国际认证' },
      { title: '专业团队', desc: '经验丰富的研发和技术服务团队' },
      { title: '稳定供应', desc: '完善的供应链体系，确保稳定供货' },
    ]),
    now,
  );

  const milestones = [
    {
      year: '2010',
      title: '公司成立',
      description: '湖北鸿萌新材料科技有限公司成立，总部位于武汉',
      sort: 1,
    },
    { year: '2015', title: '技术突破', description: '获得多项自主知识产权和专利技术', sort: 2 },
    {
      year: '2018',
      title: '体系认证',
      description: '通过ISO9001、ISO14001国际管理体系认证',
      sort: 3,
    },
    { year: '2020', title: '产能扩张', description: '完善供应链体系，实现稳定供货', sort: 4 },
    { year: '2023', title: '绿色发展', description: '聚焦绿色化工、环保化工新材料研发', sort: 5 },
  ];
  const mi = db.prepare('INSERT INTO milestones (year,title,description,sort) VALUES (?,?,?,?)');
  milestones.forEach((m) => mi.run(m.year, m.title, m.description, m.sort));

  db.prepare(
    `INSERT INTO enterprise_info (id, vision, mission, positioning_json, updated_at) VALUES (1,?,?,?,?)`,
  ).run(
    '成为国内领先、国际知名的化工新材料创新型企业，以技术突破引领产业升级，以绿色产品赋能高质量发展，打造“技术领先、产品优质、布局合理、可持续发展”的行业标杆。',
    '聚焦化工新材料核心领域，深耕高端化、绿色化、功能化产品研发与产业化，破解行业技术瓶颈，保障产业链供应链安全，为新一代信息技术、新能源、生物医药、高端装备等领域提供核心材料支撑，实现经济效益、社会效益与生态效益的协同统一。',
    JSON.stringify([
      {
        title: '技术定位',
        desc: '以原始创新为核心，聚焦电子化学品、生物基材料、高端聚烯烃、新能源材料等细分赛道，构建“产学研用金”一体化创新体系。',
      },
      {
        title: '产品定位',
        desc: '避开中低端产品内卷，重点布局“小众高值”精细化工新材料，形成“基础产品保稳定、高端产品创效益、前沿产品谋布局”的产品矩阵。',
      },
      {
        title: '市场定位',
        desc: '立足国内市场，深耕战略性新兴产业下游核心客户，逐步拓展国际市场，打造细分赛道龙头地位。',
      },
      {
        title: '发展定位',
        desc: '坚持“创新驱动、绿色低碳、协同发展”，走“技术研发—产业转化—规模运营”的可持续发展之路。',
      },
    ]),
    now,
  );

  const news = [
    {
      title: '湖北鸿萌新材料荣获高新技术企业认证',
      date: '2023-09-12',
      category: '公司新闻',
      cover: 'http://www.hmnmt.com/assets/banner3-9jIOmYWh.jpeg',
      content:
        '近日，湖北鸿萌新材料科技有限公司正式通过高新技术企业认证，标志着公司在化工新材料领域的研发实力获得权威认可。',
      sort: 1,
    },
    {
      title: '鸿萌新材料新品发布会圆满落幕',
      date: '2023-06-20',
      category: '产品动态',
      cover: 'http://www.hmnmt.com/assets/banner4-CcPkjlQY.jpeg',
      content:
        '公司成功举办新品发布会，推出多款高性能功能性树脂与环保型固化剂，受到行业客户广泛关注。',
      sort: 2,
    },
    {
      title: '鸿萌新材料亮相国际化工新材料展',
      date: '2023-04-08',
      category: '行业动态',
      cover: 'http://www.hmnmt.com/assets/banner5-DDRc-Ztg.png',
      content: '公司携核心产品参展国际化工新材料展，与多家上下游企业达成战略合作意向。',
      sort: 3,
    },
  ];
  const ni = db.prepare(
    'INSERT INTO news (title,date,category,cover,content,sort) VALUES (?,?,?,?,?,?)',
  );
  news.forEach((n) => ni.run(n.title, n.date, n.category, n.cover, n.content, n.sort));

  // wechat 留空：原站联系区块第 4 项是「上班时间」而非微信号，
  // 该列仅为后台可选字段保留，前端不再渲染。
  db.prepare(
    `INSERT INTO contact (id, address, phone, email, wechat, map_embed, updated_at) VALUES (1,?,?,?,?,?,?)`,
  ).run(ORIGINAL_CONTACT.address, ORIGINAL_CONTACT.phone, ORIGINAL_CONTACT.email, '', '', now);

  // 「产品中心」分组的 7 个条目与顺序 = 原站页脚「产品分类」列逐条一致
  // （site/rendered_dom.html 的 .footer-column > .footer-title「产品分类」，
  //  对应 i18n productCenter.* 的 7 个键：functionalResin / catalystsAndAdditives /
  //  aminoAcids / epoxyDiluents / crossLinkingAgents / chemicalIntermediates /
  //  chemicalReagents）。链接指向新站 /products/:slug 路由，slug 取自
  //  frontend/src/data/productTreeData.js 的 categoryKey，与原站 /product/:slug 同名。
  //  化工中间体 / 化工试剂 在源数据中无产品，数据层照原站忠实保留，
  //  由前端 HIDDEN_CATEGORIES 在展示层统一隐藏（见 frontend/src/store/site.js）。
  const footer = [
    { group_name: '关于我们', title: '公司简介', link: '/about', sort: 1 },
    { group_name: '关于我们', title: '企业发展', link: '/development', sort: 2 },
    { group_name: '产品中心', title: '功能性树脂', link: '/products/functionalResin', sort: 3 },
    {
      group_name: '产品中心',
      title: '催化剂与助剂',
      link: '/products/catalystsAndAdditives',
      sort: 4,
    },
    { group_name: '产品中心', title: '胺类产品', link: '/products/aminoAcids', sort: 5 },
    { group_name: '产品中心', title: '环氧稀释剂', link: '/products/epoxyDiluents', sort: 6 },
    { group_name: '产品中心', title: '固化剂', link: '/products/crossLinkingAgents', sort: 7 },
    {
      group_name: '产品中心',
      title: '化工中间体',
      link: '/products/chemicalIntermediates',
      sort: 8,
    },
    { group_name: '产品中心', title: '化工试剂', link: '/products/chemicalReagents', sort: 9 },
    { group_name: '联系我们', title: '联系方式', link: '/contact', sort: 10 },
    { group_name: '联系我们', title: '申请样品', link: '/sample', sort: 11 },
  ];
  const fi = db.prepare('INSERT INTO footer_links (group_name,title,link,sort) VALUES (?,?,?,?)');
  footer.forEach((f) => fi.run(f.group_name, f.title, f.link, f.sort));

  const pages = [
    { page_key: 'about', title: '关于我们', blocks_json: '[]' },
    { page_key: 'products', title: '产品中心', blocks_json: '[]' },
    { page_key: 'sample', title: '申请样品', blocks_json: '[]' },
    { page_key: 'contact', title: '联系我们', blocks_json: '[]' },
  ];
  const pgi = db.prepare('INSERT INTO pages (page_key,title,blocks_json) VALUES (?,?,?)');
  pages.forEach((p) => pgi.run(p.page_key, p.title, p.blocks_json));
}

// 表 -> 字段白名单（启动时构建一次，用于写接口防任意列注入 / 字段校验）
const TABLE_COLUMNS = {};
function loadColumns() {
  const tables = [
    'site_settings',
    'banners',
    'about',
    'products',
    'milestones',
    'enterprise_info',
    'news',
    'contact',
    'footer_links',
    'pages',
    'users',
    'messages',
  ];
  tables.forEach((t) => {
    try {
      TABLE_COLUMNS[t] = db
        .prepare(`PRAGMA table_info(${t})`)
        .all()
        .map((r) => r.name);
    } catch {
      TABLE_COLUMNS[t] = [];
    }
  });
}

// ---------- 把种子里的外链图片地址规范为本地 /assets 路径（幂等，每次启动执行）----------
function normalizeAssetUrls() {
  const map = {
    banners: ['image'],
    products: ['image'],
    news: ['cover'],
    site_settings: ['logo'],
  };
  for (const [table, cols] of Object.entries(map)) {
    for (const c of cols) {
      db.prepare(
        `UPDATE ${table} SET ${c}=REPLACE(${c},'http://www.hmnmt.com','') WHERE ${c} LIKE 'http://www.hmnmt.com%'`,
      ).run();
    }
  }
}

// ---------- 英文多语言字段迁移（幂等：仅新增列 + 空白时填充英文）----------
function migrateEn() {
  const hasCol = (table, col) => {
    const cols = db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((r) => r.name);
    return cols.includes(col);
  };
  const add = (table, col, type) => {
    if (!hasCol(table, col)) db.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run();
  };

  // 1) 新增英文列
  add('banners', 'title_en', 'TEXT');
  add('banners', 'subtitle_en', 'TEXT');
  add('products', 'description_en', 'TEXT');
  add('about', 'intro_title_en', 'TEXT');
  add('about', 'intro_text_en', 'TEXT');
  add('about', 'about_text_en', 'TEXT');
  add('about', 'advantages_en_json', 'TEXT');
  add('enterprise_info', 'vision_en', 'TEXT');
  add('enterprise_info', 'mission_en', 'TEXT');
  add('enterprise_info', 'positioning_en_json', 'TEXT');
  add('news', 'title_en', 'TEXT');
  add('news', 'content_en', 'TEXT');
  add('milestones', 'title_en', 'TEXT');
  add('milestones', 'description_en', 'TEXT');
  add('footer_links', 'title_en', 'TEXT');

  // 2) 填充英文文案（仅在为空时写入，保证幂等可重复执行）
  const enBanners = [
    {
      title: '鸿萌化工 伴您成功',
      title_en: 'Harmony Chemical — Your Success Partner',
      subtitle_en:
        'Hubei Hongmeng New Material specializes in R&D and production of high-quality chemical new materials',
    },
    {
      title: '人与自然和谐发展',
      title_en: 'Harmony Between Humanity and Nature',
      subtitle_en: 'We focus on eco-friendly chemical materials for sustainable development',
    },
    {
      title: '鸿萌化工致力于绿色化工 环保化工',
      title_en: 'Committed to Green & Eco-Friendly Chemistry',
      subtitle_en: 'Strict quality control ensures every batch meets the highest standards',
    },
    {
      title: '技术领先 质量可靠',
      title_en: 'Leading Technology, Reliable Quality',
      subtitle_en: 'Innovation-driven high-quality chemical new materials for our customers',
    },
  ];
  const upB = db.prepare(
    `UPDATE banners SET title_en=?, subtitle_en=? WHERE title=? AND (title_en IS NULL OR title_en='')`,
  );
  enBanners.forEach((b) => upB.run(b.title_en, b.subtitle_en, b.title));

  const enProducts = [
    {
      name: '环氧树脂',
      description_en:
        'Epoxy Resin is a polymer containing two or more epoxide groups per molecule. Its reactive epoxide groups cross-link with various curing agents to form a 3D network delivering excellent mechanical, thermal and chemical resistance.',
    },
    {
      name: 'DMP-30',
      description_en:
        'DMP-30 (2,4,6-tris(dimethylaminomethyl)phenol) is a key additive. Its phenolic activity combined with tertiary-amine basicity makes it a versatile epoxy curing catalyst and modifier, serving as a K54 alternative.',
    },
    {
      name: '聚醚胺HM230',
      description_en:
        'Polyetheramine HM230 is a primary-amine-terminated polypropylene oxide compound with a linear PPG backbone capped by amine groups (-NH2). It features low viscosity, low color and low vapor pressure.',
    },
    {
      name: '苯甲醇',
      description_en:
        'Benzyl Alcohol is the simplest aromatic alcohol, linking a benzene ring to a hydroxymethyl group. As a polar, low-toxicity, low-vapor-pressure solvent it reduces epoxy viscosity and improves workability.',
    },
    {
      name: '改性聚醚胺环氧固化剂',
      description_en:
        'The modified polyetheramine epoxy curing agent is colorless, odorless and eco-friendly, with excellent yellowing and corrosion resistance. It offers low viscosity, good flow, strong adhesion, flexibility and superior water/chemical resistance.',
    },
  ];
  const upP = db.prepare(
    `UPDATE products SET description_en=? WHERE name=? AND (description_en IS NULL OR description_en='')`,
  );
  enProducts.forEach((p) => upP.run(p.description_en, p.name));

  db.prepare(
    `UPDATE about SET intro_title_en=?, intro_text_en=?, about_text_en=?, advantages_en_json=?
    WHERE id=1 AND (intro_title_en IS NULL OR intro_title_en='')`,
  ).run(
    'Company Profile',
    'Hubei Hongmeng New Material Technology Co., Ltd. is a high-tech enterprise specializing in R&D, manufacturing and sales of advanced chemical materials.',
    'Founded in 2010 and headquartered in Wuhan, Hubei, Hubei Hongmeng New Material Technology Co., Ltd. focuses on the R&D, production and sales of high-performance chemical new materials, widely used in electronics, automotive, construction and packaging. With advanced equipment and a professional team, we uphold "quality for survival, innovation for development". Certified to ISO9001 and ISO14001, our products are stable, reliable and trusted by customers worldwide.',
    JSON.stringify([
      { title: 'Technology Leadership', desc: 'Multiple proprietary IP rights and patents' },
      {
        title: 'Quality Certified',
        desc: 'ISO9001, ISO14001 and other international certifications',
      },
      { title: 'Professional Team', desc: 'Experienced R&D and technical service team' },
      { title: 'Stable Supply', desc: 'Robust supply chain ensuring steady delivery' },
    ]),
  );

  db.prepare(
    `UPDATE enterprise_info SET vision_en=?, mission_en=?, positioning_en_json=?
    WHERE id=1 AND (vision_en IS NULL OR vision_en='')`,
  ).run(
    'To become a leading domestic and globally recognized innovator in chemical new materials — driving industrial upgrade through technological breakthroughs, empowering high-quality growth with green products, and setting an industry benchmark of "leading technology, premium products, sound layout and sustainable development".',
    'Focusing on core chemical new-material fields, we deepen the R&D and industrialization of high-end, green and functional products, break through industry bottlenecks, secure supply-chain safety, and provide core material support for next-gen IT, new energy, biomedicine and high-end equipment — unifying economic, social and ecological value.',
    JSON.stringify([
      {
        title: 'Technology',
        desc: 'Original innovation at the core, focusing on e-chemicals, bio-based materials, high-end polyolefins and new-energy materials, building an integrated "industry-academia-research-application-finance" innovation system.',
      },
      {
        title: 'Products',
        desc: 'Avoiding low-end competition, we prioritize high-value fine chemicals, forming a matrix of "basic products for stability, high-end products for profit, frontier products for layout".',
      },
      {
        title: 'Market',
        desc: 'Rooted in the domestic market, serving strategic emerging industries, gradually expanding globally to lead niche segments.',
      },
      {
        title: 'Development',
        desc: 'Adhering to "innovation-driven, green & low-carbon, coordinated development", following a sustainable path of "R&D — industrialization — scale operation".',
      },
    ]),
  );

  const enMilestones = [
    {
      year: '2010',
      title_en: 'Company Founded',
      description_en:
        'Hubei Hongmeng New Material Technology Co., Ltd. was established, headquartered in Wuhan',
    },
    {
      year: '2015',
      title_en: 'Technological Breakthrough',
      description_en: 'Secured multiple proprietary IP rights and patents',
    },
    {
      year: '2018',
      title_en: 'System Certification',
      description_en: 'Passed ISO9001 and ISO14001 international management certifications',
    },
    {
      year: '2020',
      title_en: 'Capacity Expansion',
      description_en: 'Completed supply-chain system for stable delivery',
    },
    {
      year: '2023',
      title_en: 'Green Development',
      description_en: 'Focused on green and eco-friendly chemical new-material R&D',
    },
  ];
  const upM = db.prepare(
    `UPDATE milestones SET title_en=?, description_en=? WHERE year=? AND (title_en IS NULL OR title_en='')`,
  );
  enMilestones.forEach((m) => upM.run(m.title_en, m.description_en, m.year));

  const enNews = [
    {
      title: '湖北鸿萌新材料荣获高新技术企业认证',
      title_en: 'Hongmeng New Material Certified as High-Tech Enterprise',
      content_en:
        'Hubei Hongmeng New Material Technology Co., Ltd. has officially been certified as a High-Tech Enterprise, marking authoritative recognition of its R&D strength in chemical new materials.',
    },
    {
      title: '鸿萌新材料新品发布会圆满落幕',
      title_en: 'Hongmeng Product Launch Concludes Successfully',
      content_en:
        'The company held a successful product launch, unveiling multiple high-performance functional resins and eco-friendly curing agents, drawing strong industry attention.',
    },
    {
      title: '鸿萌新材料亮相国际化工新材料展',
      title_en: 'Hongmeng Debuts at International Chemical New-Material Expo',
      content_en:
        'The company exhibited its core products at the International Chemical New-Material Expo and reached strategic cooperation intentions with multiple upstream and downstream partners.',
    },
  ];
  const upN = db.prepare(
    `UPDATE news SET title_en=?, content_en=? WHERE title=? AND (title_en IS NULL OR title_en='')`,
  );
  enNews.forEach((n) => upN.run(n.title_en, n.content_en, n.title));

  // 产品分类的英文名逐字取自原站 en-US 词典 productCenter.*（见 site/assets/index-BoXrfYAS.js）
  const enFooter = [
    { title: '公司简介', title_en: 'Company Profile' },
    { title: '企业发展', title_en: 'Company Development' },
    { title: '功能性树脂', title_en: 'Functional Resin' },
    { title: '催化剂与助剂', title_en: 'Catalysts and Additives' },
    { title: '胺类产品', title_en: 'Amine Products' },
    { title: '环氧稀释剂', title_en: 'Epoxy Diluents' },
    { title: '固化剂', title_en: 'Curing Agent' },
    { title: '化工中间体', title_en: 'Chemical Intermediates' },
    { title: '化工试剂', title_en: 'Chemical Reagents' },
    { title: '联系方式', title_en: 'Contact Info' },
    { title: '申请样品', title_en: 'Request Sample' },
  ];
  const upF = db.prepare(
    `UPDATE footer_links SET title_en=? WHERE title=? AND (title_en IS NULL OR title_en='')`,
  );
  enFooter.forEach((f) => upF.run(f.title_en, f.title));
}

// ---------- 产品种子（首次启动写入；之后以数据库为准，保护后台的人工编辑）----------
function seedProducts() {
  const { c } = db.prepare('SELECT COUNT(*) c FROM products').get();
  if (c > 0) {
    console.log('[seed] products 表已有数据，跳过种子（保留后台管理中的编辑）');
    return;
  }
  const stmt = db.prepare(
    `INSERT INTO products
      (category, name, name_en, description, description_en, tags_json, image, sort, specs_json)
     VALUES (?,?,?,?,?,?,?,?,?)`,
  );
  PRODUCT_SEED.forEach((p, i) => {
    const specs = Array.isArray(p.specs) ? p.specs : [];
    stmt.run(
      p.category_zh || p.category || 'Other',
      p.name || p.key || '',
      p.name_en || null,
      p.description || '',
      p.description_en || null,
      JSON.stringify([]),
      p.image || '',
      i + 1,
      JSON.stringify(specs),
    );
  });
  console.log(`[seed] 已写入产品目录：${PRODUCT_SEED.length} 条`);
}

function init() {
  migrate();
  migrateEn();
  // 确保新增列存在（老库兼容）—— 注意：prepare 后必须 .run() 才会真正执行
  const addProductCol = (col) => {
    try {
      db.prepare(`ALTER TABLE products ADD COLUMN ${col} TEXT`).run();
    } catch (e) {}
  };
  addProductCol('specs_json');
  // 结构化产品字段（与文档结构对齐：子系列 / 化学名 / 分子式 / CAS）
  ['sub_series', 'chemical_name', 'molecular_formula', 'cas'].forEach(addProductCol);
  // 文档扩展字段：应用领域 / 包装规格 / 主要特点（全量回填时补齐）
  ['application', 'packaging', 'features'].forEach(addProductCol);
  // 上述字段的英文版（英文多语言下展示，避免英文模式残留中文）
  ['application_en', 'packaging_en', 'features_en'].forEach(addProductCol);
  // messages 表扩展字段（兼容已有库；列已存在时 ALTER 会抛错，忽略即可）
  ['company', 'product', 'note', 'source', 'status'].forEach((col) => {
    try {
      db.prepare(`ALTER TABLE messages ADD COLUMN ${col} TEXT`).run();
    } catch (e) {}
  });
  loadColumns();
  seed();
  seedUsers();
  seedProducts();
  normalizeAssetUrls();
}

// ---------- 通用 CRUD 助手 ----------
// ⚠️ 表名/排序列均为内部常量，非外部输入，故直接拼接是安全的
function list(table, orderBy) {
  // 自动决定排序：优先 sort 列，否则按 id
  if (!orderBy) {
    const cols = db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((r) => r.name);
    orderBy = cols.includes('sort') ? 'sort ASC, id ASC' : 'id ASC';
  }
  return db.prepare(`SELECT * FROM ${table} ORDER BY ${orderBy}`).all();
}
function get(table, id) {
  return db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id);
}
function create(table, obj) {
  const allowed = TABLE_COLUMNS[table] || [];
  const keys = Object.keys(obj || {}).filter((k) => obj[k] !== undefined && allowed.includes(k));
  if (!keys.length) throw new Error(`无有效字段可写入: ${table}`);
  const cols = keys.join(',');
  const ph = keys.map(() => '?').join(',');
  const info = db
    .prepare(`INSERT INTO ${table} (${cols}) VALUES (${ph})`)
    .run(...keys.map((k) => obj[k]));
  return info.lastInsertRowid;
}
function update(table, id, obj) {
  const allowed = TABLE_COLUMNS[table] || [];
  const keys = Object.keys(obj || {}).filter((k) => obj[k] !== undefined && allowed.includes(k));
  if (!keys.length) return 0;
  const sets = keys.map((k) => `${k}=?`).join(',');
  return db.prepare(`UPDATE ${table} SET ${sets} WHERE id=?`).run(...keys.map((k) => obj[k]), id)
    .changes;
}
function remove(table, id) {
  return db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id).changes;
}
function getOne(table) {
  return db.prepare(`SELECT * FROM ${table} LIMIT 1`).get();
}
function updateOne(table, obj) {
  const allowed = TABLE_COLUMNS[table] || [];
  const keys = Object.keys(obj || {}).filter((k) => obj[k] !== undefined && allowed.includes(k));
  if (!keys.length) return 0;
  const sets = keys.map((k) => `${k}=?`).join(',');
  return db.prepare(`UPDATE ${table} SET ${sets} WHERE id=1`).run(...keys.map((k) => obj[k]))
    .changes;
}

module.exports = {
  db,
  init,
  list,
  get,
  create,
  update,
  remove,
  getOne,
  updateOne,
  hashPassword,
  verifyPassword,
};
