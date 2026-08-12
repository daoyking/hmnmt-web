// frontend/src/i18n/index.js
// 轻量国际化：默认英文，UI 文案中英双语；动态内容按 locale 取 *_en / 原字段
// 文案词典严格对齐官方词库（electro-engine-ui-vue3/src/i18n/locales/zh-CN.js & en-US.js）
import { ref, watch } from 'vue';

const STORAGE_KEY = 'hmnmt-locale';

// UI 文案词典（界面 chrome 文案，动态内容走 pick）
// zh/en 取值来源：参考文件 zh-CN.js / en-US.js 的 common、menu、productCenter 段
const messages = {
  zh: {
    // 导航 / 菜单（对齐 reference: menu）
    home: '首页',
    about: '关于我们',
    development: '企业发展',
    products: '产品中心',
    news: '新闻动态',
    contact: '联系我们',
    sample: '申请样品',

    // 产品中心 / 详情 chrome
    productsSub: '我们提供多种高性能化工新材料，满足不同行业的需求',
    allProducts: '全部产品',
    pageTitleProducts: '产品中心',
    productOverviewSub:
      '按材料体系与应用场景，浏览功能性树脂、催化剂与助剂、胺类、环氧稀释剂与固化剂全系列产品。',
    enterCategory: '进入分类',
    requestSample: '申请样品',
    viewDetails: '查看详情',
    backToProducts: '返回产品中心',
    fullscreen: '全屏查看',

    // 关于页
    aboutHeading: '关于鸿萌新材料',
    devSub: '企业发展核心',
    visionMission: '（一）愿景使命',
    corePositioning: '（二）核心定位',
    visionLabel: '愿景：',
    missionLabel: '使命：',

    // 新闻
    newsSub: '关注鸿萌新材料的最新动态与行业资讯',

    // 联系 / 表单（对齐 reference: common）
    contactSub: '欢迎与我们联系，获取更多产品信息和技术支持',
    addressLabel: '公司地址',
    phoneLabel: '联系电话',
    emailLabel: '电子邮箱',
    // 上班时间：原站联系区块第 4 项，标题与值都是写死在页面上的展示文案，
    // 不来自任何接口，故与原站一样硬编码在词典里（值逐字照抄，含半角冒号与连字符）。
    workingHoursLabel: '上班时间',
    workingHours: '周一至周五 8:30-17:30',
    // wechatLabel 保留：后台 contact 表仍有 wechat 字段可填，
    // 但原站联系区块第 4 项是「上班时间」不是微信号，前端已不再渲染该项。
    wechatLabel: '微信',
    formName: '姓名',
    formPhone: '电话',
    formEmail: '邮箱',
    formContent: '留言',
    submitBtn: '提交',
    resetBtn: '重置',
    formOk: '提交成功！',
    formErr: '请检查表单填写！',
    formNetErr: '网络错误，请稍后重试',

    // 全局搜索（原站 搜索 Ctrl+K 弹窗）
    learnMore: '了解更多',
    searchPlaceholder: '搜索产品',
    searchAll: '查看全部结果',
    searchNoResult: '未找到相关内容',
    searchResults: '搜索结果：',
    searchHint: '输入关键词搜索所有产品',
    searchModalTitle: '搜索产品',
    searchModalPlaceholder: '搜索产品名称、关键词或分类…',
    hotSearch: '热门搜索',
    searchShortcut: 'Ctrl+K',
    searchViewAll: '查看全部结果',

    // 主题
    themeTitle: '主题配色',
    themeCustom: '自定义',
    themeReset: '重置',
    themeMode: '显示模式',
    modeLight: '浅色',
    modeDark: '深色',
    modeSystem: '跟随系统',

    // 页脚 / 杂项
    footerDesc:
      '湖北鸿萌新材料科技有限公司致力于研发和生产高品质化工新材料，为客户提供专业的解决方案。',
    loading: '加载中…',
    productNotFound: '未找到该产品',
    noDescription: '暂无产品描述',

    // 工业科技风首页
    heroBadge: '工业新材料 · 科技驱动',
    statProducts: '产品型号',
    statCategories: '产品系列',
    statYears: '行业积淀',
    statCert: '体系认证',

    // 产品中心树形页
    functionalResin: '功能性树脂',
    functionalResinSub: '按材料体系与应用场景分类的高性能树脂产品',
    models: '款',
    viewAll: '查看全部',
    productTreeHint: '点击左侧分类或产品查看详情',
    noProductsInNode: '该分类暂无产品',
    searchResultsFor: '搜索关键词',
    relatedProducts: '相关产品',
    comingSoon: '敬请期待',
    selectNodeHint: '请从左侧选择分类或产品',
    seriesTableTip: '点击表格行可查看该型号的详细参数',

    // 产品中心：面包屑 / 筛选 / 分页 / 详情 tab / 产品询盘（复刻原站功能）
    crumbProducts: '产品中心',
    crumbAll: '全部',
    filterPlaceholder: '搜索产品名称、型号或关键词…',
    filterSubSeries: '子系列',
    filterAllSeries: '全部子系列',
    filterReset: '重置',
    resultCount: '共 {n} 款产品',
    prevPage: '上一页',
    nextPage: '下一页',
    tabOverview: '产品概述',
    tabSpecs: '技术指标',
    tabFeatures: '主要特点',
    tabApplication: '应用领域',
    tabPackaging: '包装与储存',
    tabInquiry: '产品咨询',
    openInquiry: '产品咨询',
    inquiryTitle: '产品咨询',
    inquiryHint: '填写下方信息，我们将尽快与您联系并提供技术支持',
    inquiryName: '联系人',
    inquiryCompany: '公司名称',
    inquiryPhone: '联系电话',
    inquiryEmail: '电子邮箱',
    inquiryQty: '预计需求量',
    inquiryProduct: '意向产品',
    inquiryMessage: '留言内容',
    inquirySubmit: '提交询盘',
    inquiryOk: '询盘已提交，我们会尽快与您联系',
    inquiryErr: '请填写联系人、电话与意向产品',
    treeToggle: '选择分类',
  },
  en: {
    // 导航 / 菜单（对齐 reference: menu）
    home: 'Home',
    about: 'About Us',
    development: 'Corporate Development',
    products: 'Product Center',
    news: 'News',
    contact: 'Contact Us',
    sample: 'Sample Application',

    // 产品中心 / 详情 chrome
    productsSub:
      'We provide a variety of high-performance new chemical materials to meet the needs of different industries.',
    allProducts: 'All Products',
    pageTitleProducts: 'Product Center',
    productOverviewSub:
      'Browse our full portfolio of functional resins, catalysts & additives, amines, epoxy diluents and curing agents by material system and application scenario.',
    enterCategory: 'Enter Category',
    requestSample: 'Sample Application',
    viewDetails: 'View Details',
    backToProducts: 'Back to Product Center',
    fullscreen: 'Fullscreen',

    // 关于页
    aboutHeading: 'About Harmony New Materials',
    devSub: 'Corporate Development Core',
    visionMission: '(I) Vision and Mission',
    corePositioning: '(II) Core Positioning',
    visionLabel: 'Vision: ',
    missionLabel: 'Mission: ',

    // 新闻
    newsSub: 'Stay updated with the latest news and industry insights from Harmony',

    // 联系 / 表单（对齐 reference: common）
    contactSub: 'Feel free to contact us for more product information and technical support.',
    addressLabel: 'Company Address',
    phoneLabel: 'Contact Number',
    emailLabel: 'E-mail',
    // 原站 en-US 词典本就有这两条（site/assets/index-BoXrfYAS.js:
    // ContactUs.WorkingHours / WorkingHoursContent），此处逐字照抄，
    // 注意是 "Monday to Friday, 8:30-17:30"（有 to、有逗号），不是 "Monday-Friday"。
    workingHoursLabel: 'Working Hours',
    workingHours: 'Monday to Friday, 8:30-17:30',
    wechatLabel: 'WeChat',
    formName: 'Name',
    formPhone: 'Phone',
    formEmail: 'Email',
    formContent: 'Message',
    submitBtn: 'Submit',
    resetBtn: 'Reset',
    formOk: 'Submission successful!',
    formErr: 'Please check your form entries!',
    formNetErr: 'Network error, please try again later',

    // 全局搜索（原站 搜索 Ctrl+K 弹窗）
    learnMore: 'Learn More',
    searchPlaceholder: 'Search for Products',
    searchAll: 'View all results',
    searchNoResult: 'No relevant content found.',
    searchResults: 'Search results: ',
    searchHint: 'Type to search all products',
    searchModalTitle: 'Search for Products',
    searchModalPlaceholder: 'Search product name, keyword or category…',
    hotSearch: 'Hot Searches',
    searchShortcut: 'Ctrl+K',
    searchViewAll: 'View all results',

    // 主题
    themeTitle: 'Theme Color',
    themeCustom: 'Custom',
    themeReset: 'Reset',
    themeMode: 'Appearance',
    modeLight: 'Light',
    modeDark: 'Dark',
    modeSystem: 'System',

    // 页脚 / 杂项
    footerDesc:
      // suspect: 旧站原文 "Co., Ltd.is" 缺少 Ltd. 与 is 之间的空格，照抄原站
      'Hubei Harmony New Material Technology Co., Ltd.is committed to R&D and production of high-quality chemical new materials, providing professional solutions for customers.',
    loading: 'Loading…',
    productNotFound: 'Product not found',
    noDescription: 'No product description',

    // 工业 tech homepage
    heroBadge: 'Industrial New Materials · Tech-Driven',
    statProducts: 'Product Grades',
    statCategories: 'Product Series',
    statYears: 'Years of Expertise',
    statCert: 'Certifications',

    // Product Center tree page
    functionalResin: 'Functional Resin',
    functionalResinSub:
      'High-performance resins categorized by material system and application scenario',
    models: 'Models',
    viewAll: 'View All',
    productTreeHint: 'Click a category or product on the left to view details',
    noProductsInNode: 'No products in this category yet',
    searchResultsFor: 'Search keyword',
    relatedProducts: 'Related Products',
    comingSoon: 'Coming Soon',
    selectNodeHint: 'Please select a category or product from the left',
    seriesTableTip: 'Click a row to view detailed parameters for that model.',

    // Product Center: breadcrumb / filter / pagination / detail tabs / inquiry (replicating original site)
    crumbProducts: 'Product Center',
    crumbAll: 'All',
    filterPlaceholder: 'Search by product name, model or keyword…',
    filterSubSeries: 'Sub-series',
    filterAllSeries: 'All sub-series',
    filterReset: 'Reset',
    resultCount: '{n} products in total',
    prevPage: 'Prev',
    nextPage: 'Next',
    tabOverview: 'Overview',
    tabSpecs: 'Technical Specifications',
    tabFeatures: 'Key Features',
    tabApplication: 'Applications',
    tabPackaging: 'Packaging and Storage',
    tabInquiry: 'Product Inquiry',
    openInquiry: 'Product Inquiry',
    inquiryTitle: 'Product Inquiry',
    inquiryHint: 'Fill in the form below and we will contact you shortly with technical support',
    inquiryName: 'Contact Name',
    inquiryCompany: 'Company',
    inquiryPhone: 'Phone',
    inquiryEmail: 'Email',
    inquiryQty: 'Estimated Quantity',
    inquiryProduct: 'Product of Interest',
    inquiryMessage: 'Message',
    inquirySubmit: 'Submit Inquiry',
    inquiryOk: 'Inquiry submitted. We will contact you shortly.',
    inquiryErr: 'Please provide contact name, phone and product of interest',
    treeToggle: 'Select Category',
  },
};

// 分类名中->英（严格对齐 reference: productCenter）
const categoryMap = {
  功能性树脂: 'Functional Resin',
  催化剂与助剂: 'Catalysts and Additives',
  胺类产品: 'Amine Products',
  环氧稀释剂: 'Epoxy Diluents',
  固化剂: 'Curing Agent',
};

// 页脚分组名中->英
const groupMap = {
  关于我们: 'About Us',
  产品中心: 'Product Center',
  联系我们: 'Contact Us',
};

// 规格表字段中->英（对齐 reference 规格词汇：TechnicalSpecifications/Item/Unit/Specification/
// Appearance/Color/EpoxyEquivalent/Viscosity/TotalChlorine/InorganicChlorine/
// HydrolyzableChlorine/Moisture/EnglishName/ChemicalName/MolecularFormula/CASNo/Abbreviation，
// 其余为我方数据实际出现的自由字段的合理英文）
const specFieldMap = {
  技术指标: 'Technical Specifications',
  项目: 'Item',
  单位: 'Unit',
  规格: 'Specification',
  外观: 'Appearance',
  色度: 'Color',
  环氧当量: 'Epoxy Equivalent',
  粘度: 'Viscosity',
  总氯: 'Total Chlorine',
  无机氯: 'Inorganic Chlorine',
  可水解氯: 'Hydrolyzable Chlorine',
  水解氯: 'Hydrolyzable Chlorine', // 旧站用 "水解氯"（非 "可水解氯"），保留别名兼容
  水份: 'Moisture',
  英文名: 'English Name',
  化学名: 'Chemical Name',
  分子式: 'Molecular Formula',
  'CAS 号': 'CAS No.',
  缩写: 'Abbreviation',
  主要特性: 'Key Features',
  应用: 'Application',
  备注: 'Remarks',
  活泼氢当量: 'Active Hydrogen Equivalent',
  溶解性: 'Solubility',
  主要用途: 'Main Uses',
  包装与储存: 'Packaging and Storage',
  特性: 'Characteristics',
  柔性链段: 'Flexible Chain Segment',
  低毒性: 'Low Toxicity',
  熔点: 'Melting Point',
  低挥发性: 'Low Volatility',
  无色至淡黄色液体: 'Colorless to pale yellow liquid',
  // hm126 详情模板用到的原站字段名（TechnicalSpecifications / MainApplicationFields /
  // PackagingSpecifications / Advantages）
  技术规格: 'Technical Specifications',
  主要应用领域: 'Main Application Fields',
  包装规格: 'Packaging Specifications',
  优势: 'Advantages',
};

const locale = ref(localStorage.getItem(STORAGE_KEY) || 'en'); // 默认英文

const SITE_TITLES = {
  zh: '湖北鸿萌新材料科技有限公司',
  en: 'Harmony New Material',
};

function updatePageMeta(v) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = v === 'en' ? 'en' : 'zh-CN';
  document.title = SITE_TITLES[v] || SITE_TITLES.en;
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, locale.value);
  } catch (e) {}
}
watch(locale, (v) => {
  persist();
  updatePageMeta(v);
});

export function t(key) {
  const dict = messages[locale.value] || messages.en;
  return dict[key] !== undefined
    ? dict[key]
    : messages.en[key] !== undefined
      ? messages.en[key]
      : key;
}

// 动态字段：根据当前语言在 obj[enKey] / obj[zhKey] 间选择
export function pick(obj, zhKey, enKey) {
  if (!obj) return '';
  if (locale.value === 'en') return obj[enKey] || obj[zhKey] || '';
  return obj[zhKey] || obj[enKey] || '';
}

export function tCat(cat) {
  if (locale.value === 'en') return categoryMap[cat] || cat;
  return cat;
}

export function tGroup(g) {
  if (locale.value === 'en') return groupMap[g] || g;
  return g;
}

// 规格字段标签：英文态下转为参考文件中的英文术语
export function tSpec(label) {
  if (!label) return '';
  if (locale.value === 'en') return specFieldMap[label] || label;
  return label;
}

// 子系列 中->英（DB 里 sub_series 存的是中文值，英文态需转译）
// 英文取值全部来自原站 i18n en-US 词典（functionalResin.* / epoxyDiluents.* /
// aminoAcids.* / crossLinkingAgents.*），未自行翻译。
const SUB_SERIES_EN = {
  通用型环氧树脂: 'General-Purpose Epoxy Resin',
  多功能环氧树脂: 'HM Epoxy Resin',
  酚醛环氧树脂: 'Novolac Epoxy Resin',
  氯醚树脂: 'Chloroether Resin',
  '丙烯酸树脂（溶剂型）': 'Solvent-borne Acrylic Resin',
  '丙烯酸树脂（热固性）': 'Thermosetting Acrylic Resin',
  '丙烯酸树脂（热塑性）': 'Thermoplastic Acrylic Resin',
  水性环氧树脂: 'Waterborne Epoxy Resin',
  水性醇酸树脂: 'Waterborne Alkyd Resin',
  聚醚胺: 'Polyetheramine ', // suspect: 旧站原文末尾有尾随空格，照抄
  特种胺: 'Specialty Amines',
  通用型活性稀释剂: 'General-Purpose Reactive Diluent',
  高纯度活性稀释剂: 'High-Purity Reactive Diluent',
  低卤素活性稀释剂: 'Low-halogen reactive diluent',
  单双以及多官能团特种稀释剂: 'Multi-functional special reactive diluents',
  聚醚胺固化剂: 'Polyetheramine curing agent',
  酚醛胺固化剂: 'Phenalkamine Curing Agent',
  脂环胺固化剂: 'Cycloaliphatic Amine Curing Agent',
};

function normalizeParen(s) {
  return (s || '').replace(/\(/g, '（').replace(/\)/g, '）');
}

export function tSubSeries(zh) {
  if (!zh) return '';
  if (locale.value !== 'en') return zh;
  return SUB_SERIES_EN[normalizeParen(zh)] || SUB_SERIES_EN[zh] || zh;
}

// 规格值 中->英（外观/状态/等级等常见中文取值）
const SPEC_VALUE_MAP = {
  无色至淡黄色液体: 'Colorless to pale yellow liquid',
  无色至黄色液体: 'Colorless to yellow liquid',
  淡黄色透明液体: 'Pale yellow transparent liquid',
  无色透明液体: 'Colorless transparent liquid',
  淡黄色液体: 'Pale yellow liquid',
  黄色液体: 'Yellow liquid',
  透明液体: 'Transparent liquid',
  无色液体: 'Colorless liquid',
  浅色液体: 'Light-colored liquid',
  液体: 'Liquid',
  固体: 'Solid',
  粉末: 'Powder',
  颗粒: 'Granular',
  片状: 'Flake',
  合格: 'Pass',
  优等品: 'Premium grade',
  一等品: 'First grade',
  合格品: 'Qualified grade',
  无: 'None',
  微量: 'Trace',
};
export function tSpecValue(v) {
  if (!v) return '';
  if (locale.value === 'en') return SPEC_VALUE_MAP[v] || v;
  return v;
}

export function setLocale(l) {
  locale.value = l === 'zh' ? 'zh' : 'en';
}
export function toggleLocale() {
  locale.value = locale.value === 'en' ? 'zh' : 'en';
}

// 初始化 html lang 与 tab 标题
if (typeof document !== 'undefined') updatePageMeta(locale.value);

export { locale };
export const i18n = {
  locale,
  t,
  pick,
  tCat,
  tGroup,
  tSpec,
  tSubSeries,
  tSpecValue,
  setLocale,
  toggleLocale,
};
export default i18n;
