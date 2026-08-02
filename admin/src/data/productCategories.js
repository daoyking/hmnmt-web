// 后台产品中心 — 分类路由与结构配置
// 与产品文档（树脂 / 催化剂与助剂 / 环氧稀释剂 / 胺类产品 / 固化剂）一一对应
// 每个“大项”对应一个路由，子项按文档结构（基本信息 + 技术指标 + 描述）展示

export const CATEGORIES = [
  {
    slug: 'resin',
    key: '功能性树脂',
    en: 'Functional Resin',
    desc: '环氧树脂（E44/E51/E20 等）、酚醛环氧、水性环氧及特种树脂',
    icon: 'Coin',
  },
  {
    slug: 'catalyst',
    key: '催化剂与助剂',
    en: 'Catalysts & Additives',
    desc: 'DMP-30、苄基二甲胺、十二烷基酚等促进剂与改性助剂',
    icon: 'MagicStick',
  },
  {
    slug: 'diluent',
    key: '环氧稀释剂',
    en: 'Epoxy Diluents',
    desc: '活性稀释剂与非活性稀释剂，调节粘度与工艺性能',
    icon: 'HotWater',
  },
  {
    slug: 'amine',
    key: '胺类产品',
    en: 'Amine Products',
    desc: '聚醚胺、脂环胺、脂肪胺等胺类及其衍生物',
    icon: 'Connection',
  },
  {
    slug: 'curing',
    key: '固化剂',
    en: 'Curing Agent',
    desc: '聚醚胺 / 酚醛胺 / 脂环胺 / 水性 / 脂肪胺等系列固化剂',
    icon: 'Finished',
  },
];

// 各分类下的“子系列”（对应文档中的二级分类）。
// 依据 5 份产品文档实际结构整理：
//  - 功能性树脂：通用型 / 双酚F型 / 丙烯酸(溶剂型/热固性/热塑性) / 水性环氧 / 水性醇酸
//  - 环氧稀释剂：通用型 / 高纯度 / 低卤素 活性稀释剂
//  - 胺类产品：聚醚胺 / 特种胺
//  - 固化剂：聚醚胺 / 酚醛胺 / 脂环胺 固化剂（文档中水性/脂肪胺/密封标题为空，故不列入）
//  - 催化剂与助剂：文档为平铺结构，无子系列
// 注意：子系列名称必须与数据库 products.sub_series 实际值完全一致（含全/半角括号）。
export const SUB_SERIES = {
  功能性树脂: [
    '通用型环氧树脂',
    '双酚F型环氧树脂',
    '丙烯酸树脂（溶剂型）',
    '丙烯酸树脂（热固性）',
    '丙烯酸树脂（热塑性）',
    '水性环氧树脂',
    '水性醇酸树脂',
  ],
  环氧稀释剂: ['通用型活性稀释剂', '高纯度活性稀释剂', '低卤素活性稀释剂'],
  胺类产品: ['聚醚胺', '特种胺'],
  固化剂: ['聚醚胺固化剂', '酚醛胺固化剂', '脂环胺固化剂'],
};

// 该分类是否存在子系列（决定后台是否展示子系列分组与表单字段）
export const hasSubSeries = (key) => Array.isArray(SUB_SERIES[key]) && SUB_SERIES[key].length > 0;

export const slugToKey = (slug) => (CATEGORIES.find((c) => c.slug === slug) || {}).key || '';
export const keyToSlug = (key) => (CATEGORIES.find((c) => c.key === key) || {}).slug || '';
export const getCategory = (slug) => CATEGORIES.find((c) => c.slug === slug) || null;
