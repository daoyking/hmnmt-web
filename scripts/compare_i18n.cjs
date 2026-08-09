/**
 * compare_i18n.cjs
 *
 * 对比旧站 i18n（old_i18n_zh.json / old_i18n_en.json）与新站 i18n
 * （frontend/src/i18n/index.js）的 zh/en 文案，以旧站为准。
 *
 * 对齐方式：按语义/用户可见文案对齐（非机械按 key 名）。
 * 输出：控制台 diff 报告 + JSON 格式的差异列表。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const oldZh = require('./old_i18n_zh.json');
const oldEn = require('./old_i18n_en.json');

// ---- 新站 i18n 数据（从 index.js 手工提取，保持与源文件一致）----
// messages.zh / messages.en
const newZh = {
  home: '首页',
  about: '关于我们',
  development: '企业发展',
  products: '产品中心',
  news: '新闻动态',
  contact: '联系我们',
  sample: '申请样品',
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
  aboutHeading: '关于鸿萌新材料',
  devSub: '企业发展核心',
  visionMission: '(一)愿景使命',
  corePositioning: '(二)核心定位',
  visionLabel: '愿景：',
  missionLabel: '使命：',
  newsSub: '关注鸿萌新材料的最新动态与行业资讯',
  contactSub: '欢迎与我们联系，获取更多产品信息和技术支持',
  addressLabel: '公司地址',
  phoneLabel: '联系电话',
  emailLabel: '电子邮箱',
  wechatLabel: '微信',
  formName: '姓名',
  formPhone: '电话',
  formEmail: '邮箱',
  formContent: '留言内容',
  submitBtn: '提交',
  formOk: '提交成功！',
  formErr: '请检查表单填写！',
  formNetErr: '网络错误，请稍后重试',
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
  themeTitle: '主题配色',
  themeCustom: '自定义',
  themeReset: '重置',
  themeMode: '显示模式',
  modeLight: '浅色',
  modeDark: '深色',
  modeSystem: '跟随系统',
  footerDesc:
    '致力于研发和生产高品质化工新材料，为客户提供专业的解决方案。',
  loading: '加载中…',
  productNotFound: '未找到该产品',
  noDescription: '暂无产品描述',
  heroBadge: '工业新材料 · 科技驱动',
  statProducts: '产品型号',
  statCategories: '产品系列',
  statYears: '行业积淀',
  statCert: '体系认证',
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
  tabPackaging: '包装储存',
  tabInquiry: '产品询盘',
  openInquiry: '产品询盘',
  inquiryTitle: '产品询盘',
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
};

const newEn = {
  home: 'Home',
  about: 'About Us',
  development: 'Corporate Development',
  products: 'Product Center',
  news: 'News',
  contact: 'Contact Us',
  sample: 'Sample Application',
  productsSub:
    'We provide a wide range of high-performance chemical new materials for diverse industries',
  allProducts: 'All Products',
  pageTitleProducts: 'Product Center',
  productOverviewSub:
    'Browse our full portfolio of functional resins, catalysts & additives, amines, epoxy diluents and curing agents by material system and application scenario.',
  enterCategory: 'Enter Category',
  requestSample: 'Sample Application',
  viewDetails: 'View Details',
  backToProducts: 'Back to Product Center',
  fullscreen: 'Fullscreen',
  aboutHeading: 'About Harmony',
  devSub: 'Core of Our Development',
  visionMission: '(I) Vision & Mission',
  corePositioning: '(II) Core Positioning',
  visionLabel: 'Vision: ',
  missionLabel: 'Mission: ',
  newsSub: 'Stay updated with the latest news and industry insights from Harmony',
  contactSub: 'Get in touch for product information and technical support',
  addressLabel: 'Address',
  phoneLabel: 'Phone',
  emailLabel: 'Email',
  wechatLabel: 'WeChat',
  formName: 'Name',
  formPhone: 'Phone',
  formEmail: 'Email',
  formContent: 'Message',
  submitBtn: 'Submit',
  formOk: 'Submission successful!',
  formErr: 'Please check your form entries!',
  formNetErr: 'Network error, please try again later',
  learnMore: 'Learn More',
  searchPlaceholder: 'Search for Products',
  searchAll: 'View all results',
  searchNoResult: 'No relevant content found.',
  searchResults: 'Search results: ',
  searchHint: 'Type to search all products',
  searchModalTitle: 'Search Products',
  searchModalPlaceholder: 'Search product name, keyword or category…',
  hotSearch: 'Hot Searches',
  searchShortcut: 'Ctrl+K',
  searchViewAll: 'View all results',
  themeTitle: 'Theme Color',
  themeCustom: 'Custom',
  themeReset: 'Reset',
  themeMode: 'Appearance',
  modeLight: 'Light',
  modeDark: 'Dark',
  modeSystem: 'System',
  footerDesc:
    'committed to R&D and production of high-quality chemical new materials, providing professional solutions to customers.',
  loading: 'Loading…',
  productNotFound: 'Product not found',
  noDescription: 'No product description',
  heroBadge: 'Industrial New Materials · Tech-Driven',
  statProducts: 'Product Grades',
  statCategories: 'Product Series',
  statYears: 'Years of Expertise',
  statCert: 'Certifications',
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
  tabSpecs: 'Specifications',
  tabFeatures: 'Key Features',
  tabApplication: 'Applications',
  tabPackaging: 'Packaging & Storage',
  tabInquiry: 'Inquiry',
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
};

// 新站 categoryMap / groupMap / specFieldMap / SUB_SERIES_EN
const categoryMap = {
  功能性树脂: 'Functional Resin',
  催化剂与助剂: 'Catalysts and Additives',
  胺类产品: 'Amine Products',
  环氧稀释剂: 'Epoxy Diluents',
  固化剂: 'Curing Agent',
};

const groupMap = {
  关于我们: 'About Us',
  产品中心: 'Product Center',
  联系我们: 'Contact Us',
};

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
  包装与储存: 'Packaging & Storage',
  特性: 'Characteristics',
  柔性链段: 'Flexible Chain Segment',
  低毒性: 'Low Toxicity',
  熔点: 'Melting Point',
  低挥发性: 'Low Volatility',
  无色至淡黄色液体: 'Colorless to pale yellow liquid',
  技术规格: 'Technical Specifications',
  主要应用领域: 'Main Application Fields',
  包装规格: 'Packaging Specifications',
  优势: 'Advantages',
};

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
  聚醚胺: 'Polyetheramine',
  特种胺: 'Specialty Amines',
  通用型活性稀释剂: 'General-Purpose Reactive Diluent',
  高纯度活性稀释剂: 'High-Purity Reactive Diluent',
  低卤素活性稀释剂: 'Low-halogen reactive diluent',
  单双以及多官能团特种稀释剂: 'Multi-functional special reactive diluents',
  聚醚胺固化剂: 'Polyetheramine curing agent',
  酚醛胺固化剂: 'Phenalkamine Curing Agent',
  脂环胺固化剂: 'Cycloaliphatic Amine Curing Agent',
};

// ---- 语义映射表：新站 key → [旧站 zh key, 旧站 en key] ----
// null = 新站新增功能性文案，旧站无对应
const semanticMap = {
  // 导航
  home: ['menu.home', 'menu.home'],
  about: ['menu.aboutUs', 'menu.aboutUs'],
  development: ['menu.CorporateDevelopment', 'menu.CorporateDevelopment'],
  products: ['menu.ProductCenter', 'menu.ProductCenter'],
  news: null, // 新站新增：新闻动态菜单
  contact: ['menu.ContactUs', 'menu.ContactUs'],
  sample: ['menu.Sampleapplication', 'menu.Sampleapplication'],

  // 产品中心 chrome
  productsSub: ['ProductCenter.Weprovide', 'ProductCenter.Weprovide'],
  allProducts: ['ProductCenter.AllProducts', 'ProductCenter.AllProducts'],
  pageTitleProducts: ['menu.ProductCenter', 'menu.ProductCenter'],
  productOverviewSub: null, // 新站新增
  enterCategory: null, // 新站新增
  requestSample: ['menu.Sampleapplication', 'menu.Sampleapplication'],
  viewDetails: ['ProductCenter.ViewDetails', 'ProductCenter.ViewDetails'],
  backToProducts: null, // 新站新增
  fullscreen: null, // 新站新增

  // 关于页
  aboutHeading: ['aboutUs.AboutHongmeng', 'aboutUs.AboutHongmeng'],
  devSub: ['CorporateDevelopment.Core', 'CorporateDevelopment.Core'],
  visionMission: ['CorporateDevelopment.VisionAndMission', 'CorporateDevelopment.VisionAndMission'],
  corePositioning: null, // 新站新增（但应遵循旧站括号风格）
  visionLabel: null, // 旧站无独立 label（嵌入在 Vision 值前缀中）
  missionLabel: null, // 同上

  // 新闻
  newsSub: null, // 新站新增

  // 联系 / 表单
  contactSub: ['ContactUs.ContactUsContent', 'ContactUs.ContactUsContent'],
  addressLabel: ['ContactUs.CompanyAddress', 'ContactUs.CompanyAddress'],
  phoneLabel: ['ContactUs.ContactNumber', 'ContactUs.ContactNumber'],
  emailLabel: ['ContactUs.Email', 'ContactUs.Email'],
  wechatLabel: null, // 旧站有 Footer.WeChatAccount / WeChatOfficialAccount，新站简化
  formName: ['common.Name', 'common.Name'],
  formPhone: ['common.Phone', 'common.Phone'],
  formEmail: ['common.Email', 'common.Email'],
  formContent: ['common.Message', 'common.Message'],
  submitBtn: ['common.Submit', 'common.Submit'],
  formOk: ['common.SubmitSuccess', 'common.SubmitSuccess'],
  formErr: ['common.SubmitError', 'common.SubmitError'],
  formNetErr: null, // 新站新增

  // 搜索
  learnMore: null,
  searchPlaceholder: ['common.SearchforProducts', 'common.SearchforProducts'],
  searchAll: null,
  searchNoResult: ['common.Norelevantcontentfound', 'common.Norelevantcontentfound'],
  searchResults: null,
  searchHint: null,
  searchModalTitle: ['common.SearchforProducts', 'common.SearchforProducts'],
  searchModalPlaceholder: null,
  hotSearch: null,
  searchShortcut: null,
  searchViewAll: null,

  // 主题
  themeTitle: null,
  themeCustom: null,
  themeReset: ['common.Reset', 'common.Reset'],
  themeMode: null,
  modeLight: null,
  modeDark: null,
  modeSystem: null,

  // 页脚
  footerDesc: ['Footer.CompanyDesc', 'Footer.CompanyDesc'],
  loading: null,
  productNotFound: null,
  noDescription: null,

  // 首页
  heroBadge: null,
  statProducts: null,
  statCategories: null,
  statYears: null,
  statCert: null,

  // 产品中心树
  functionalResin: ['productCenter.functionalResin', 'productCenter.functionalResin'],
  functionalResinSub: null,
  models: null,
  viewAll: null,
  productTreeHint: null,
  noProductsInNode: null,
  searchResultsFor: null,
  relatedProducts: null,
  comingSoon: null,
  selectNodeHint: null,
  seriesTableTip: null,

  // 产品中心 UI
  crumbProducts: ['menu.ProductCenter', 'menu.ProductCenter'],
  crumbAll: null,
  filterPlaceholder: null,
  filterSubSeries: null,
  filterAllSeries: null,
  filterReset: ['common.Reset', 'common.Reset'],
  resultCount: null,
  prevPage: null,
  nextPage: null,
  tabOverview: null,
  tabSpecs: ['generalPurposeEpoxyResin.TechnicalSpecifications', 'generalPurposeEpoxyResin.TechnicalSpecifications'],
  tabFeatures: null,
  tabApplication: null,
  tabPackaging: ['epoxyDiluents.PackagingandStorage', 'epoxyDiluents.PackagingandStorage'],
  tabInquiry: ['ProductCenter.ProductInquir', 'ProductCenter.ProductInquir'],
  openInquiry: ['ProductCenter.ProductInquir', 'ProductCenter.ProductInquir'],
  inquiryTitle: ['ProductCenter.ProductInquir', 'ProductCenter.ProductInquir'],
  inquiryHint: null,
  inquiryName: null,
  inquiryCompany: null,
  inquiryPhone: null,
  inquiryEmail: null,
  inquiryQty: null,
  inquiryProduct: null,
  inquiryMessage: null,
  inquirySubmit: null,
  inquiryOk: null,
  inquiryErr: null,
  treeToggle: null,
};

// ---- 附加映射：categoryMap / specFieldMap / SUB_SERIES_EN ----
const categoryMapMapping = {
  功能性树脂: 'productCenter.functionalResin',
  催化剂与助剂: 'productCenter.catalystsAndAdditives',
  胺类产品: 'productCenter.aminoAcids',
  环氧稀释剂: 'productCenter.epoxyDiluents',
  固化剂: 'productCenter.crossLinkingAgents',
};

const subSeriesMapping = {
  通用型环氧树脂: 'functionalResin.generalPurposeEpoxyResin',
  多功能环氧树脂: 'functionalResin.HMEpoxyResin',
  酚醛环氧树脂: 'functionalResin.NovolacEpoxyResin',
  氯醚树脂: 'functionalResin.ChloroetherResin',
  '丙烯酸树脂（溶剂型）': 'functionalResin.Solventborne',
  '丙烯酸树脂（热固性）': 'functionalResin.Thermosetting',
  '丙烯酸树脂（热塑性）': 'functionalResin.Thermoplastic',
  水性环氧树脂: 'functionalResin.WaterborneEpoxyResin',
  水性醇酸树脂: 'functionalResin.WaterborneAlkydResin',
  聚醚胺: 'aminoAcids.Polyetheramine',
  特种胺: 'aminoAcids.SpecialtyAmines',
  通用型活性稀释剂: 'epoxyDiluents.GeneralPurposeReactiveDiluent',
  高纯度活性稀释剂: 'epoxyDiluents.HighPurityReactiveDiluent',
  低卤素活性稀释剂: 'epoxyDiluents.Lowhalogenreactivediluent',
  单双以及多官能团特种稀释剂: 'epoxyDiluents.Monodiandmultifunctionalspecialreactivediluents',
  聚醚胺固化剂: 'crossLinkingAgents.Polyetheraminecuringagent',
  酚醛胺固化剂: 'crossLinkingAgents.PhenalkamineCuringAgent',
  脂环胺固化剂: 'crossLinkingAgents.CycloaliphaticAmineCuringAgent',
};

const specFieldMapping = {
  技术指标: 'generalPurposeEpoxyResin.TechnicalSpecifications',
  项目: 'generalPurposeEpoxyResin.Item',
  单位: 'generalPurposeEpoxyResin.Unit',
  规格: 'generalPurposeEpoxyResin.Specification',
  外观: 'generalPurposeEpoxyResin.Appearance',
  色度: 'generalPurposeEpoxyResin.Color',
  环氧当量: 'generalPurposeEpoxyResin.EpoxyEquivalent',
  粘度: 'generalPurposeEpoxyResin.Viscosity',
  总氯: 'generalPurposeEpoxyResin.TotalChlorine',
  无机氯: 'generalPurposeEpoxyResin.InorganicChlorine',
  可水解氯: 'generalPurposeEpoxyResin.HydrolyzableChlorine',
  水份: 'generalPurposeEpoxyResin.Moisture',
  英文名: 'generalPurposeEpoxyResin.EnglishName',
  化学名: 'generalPurposeEpoxyResin.ChemicalName',
  分子式: 'generalPurposeEpoxyResin.MolecularFormula',
  'CAS 号': 'generalPurposeEpoxyResin.CASNo',
  缩写: 'generalPurposeEpoxyResin.Abbreviation',
  包装与储存: 'epoxyDiluents.PackagingandStorage',
};

/**
 * 比较新旧值，返回差异列表。
 * @returns {Array} 差异数组
 */
function compare() {
  const diffs = [];

  // 1. 比较 messages.zh / messages.en
  for (const newKey of Object.keys(newZh)) {
    const mapping = semanticMap[newKey];
    if (mapping === null) {
      // 新站新增功能性文案，旧站无对应
      diffs.push({
        type: 'new_only',
        section: 'messages',
        newKey,
        newZh: newZh[newKey],
        newEn: newEn[newKey],
        oldKey: null,
        oldZh: null,
        oldEn: null,
        action: 'keep (新站功能性新增)',
      });
      continue;
    }
    const [zhOldKey, enOldKey] = mapping;
    const oldZhVal = oldZh[zhOldKey];
    const oldEnVal = oldEn[enOldKey];
    const newZhVal = newZh[newKey];
    const newEnVal = newEn[newKey];

    if (oldZhVal !== undefined && oldZhVal !== newZhVal) {
      diffs.push({
        type: 'zh_mismatch',
        section: 'messages',
        newKey,
        oldKey: zhOldKey,
        newZh: newZhVal,
        oldZh: oldZhVal,
        newEn: newEnVal,
        oldEn: oldEnVal,
        action: 'fix zh → 旧站原文',
      });
    }
    if (oldEnVal !== undefined && oldEnVal !== newEnVal) {
      diffs.push({
        type: 'en_mismatch',
        section: 'messages',
        newKey,
        oldKey: enOldKey,
        newZh: newZhVal,
        oldZh: oldZhVal,
        newEn: newEnVal,
        oldEn: oldEnVal,
        action: 'fix en → 旧站原文',
      });
    }
  }

  // 2. 比较 categoryMap
  for (const zhKey of Object.keys(categoryMap)) {
    const oldKey = categoryMapMapping[zhKey];
    if (!oldKey) continue;
    const oldEnVal = oldEn[oldKey];
    const newEnVal = categoryMap[zhKey];
    if (oldEnVal !== undefined && oldEnVal !== newEnVal) {
      diffs.push({
        type: 'categoryMap_en_mismatch',
        section: 'categoryMap',
        newKey: zhKey,
        oldKey,
        newZh: zhKey,
        oldZh: oldZh[oldKey],
        newEn: newEnVal,
        oldEn: oldEnVal,
        action: 'fix en → 旧站原文',
      });
    }
  }

  // 3. 比较 SUB_SERIES_EN
  for (const zhKey of Object.keys(SUB_SERIES_EN)) {
    const oldKey = subSeriesMapping[zhKey];
    if (!oldKey) continue;
    const oldEnVal = oldEn[oldKey];
    const newEnVal = SUB_SERIES_EN[zhKey];
    if (oldEnVal !== undefined && oldEnVal !== newEnVal) {
      diffs.push({
        type: 'subSeries_en_mismatch',
        section: 'SUB_SERIES_EN',
        newKey: zhKey,
        oldKey,
        newZh: zhKey,
        oldZh: oldZh[oldKey],
        newEn: newEnVal,
        oldEn: oldEnVal,
        action: 'fix en → 旧站原文',
      });
    }
  }

  // 4. 比较 specFieldMap（仅比较有旧站对应的 key）
  for (const zhKey of Object.keys(specFieldMap)) {
    const oldKey = specFieldMapping[zhKey];
    if (!oldKey) continue;
    const oldEnVal = oldEn[oldKey];
    const newEnVal = specFieldMap[zhKey];
    if (oldEnVal !== undefined && oldEnVal !== newEnVal) {
      diffs.push({
        type: 'specFieldMap_en_mismatch',
        section: 'specFieldMap',
        newKey: zhKey,
        oldKey,
        newZh: zhKey,
        oldZh: oldZh[oldKey],
        newEn: newEnVal,
        oldEn: oldEnVal,
        action: 'fix en → 旧站原文',
      });
    }
    // Also check zh key mismatch (the zh label itself)
    const oldZhVal = oldZh[oldKey];
    if (oldZhVal !== undefined && oldZhVal !== zhKey) {
      diffs.push({
        type: 'specFieldMap_zh_key_mismatch',
        section: 'specFieldMap',
        newKey: zhKey,
        oldKey,
        newZh: zhKey,
        oldZh: oldZhVal,
        newEn: newEnVal,
        oldEn: oldEnVal,
        action: 'note: zh key 与旧站不同（需确认数据源）',
      });
    }
  }

  return diffs;
}

const diffs = compare();

// 输出摘要
console.log('=== i18n 差异审计报告 ===');
console.log('总差异数:', diffs.length);
console.log('');

const byType = {};
diffs.forEach((d) => {
  byType[d.type] = (byType[d.type] || 0) + 1;
});
console.log('按类型分布:');
Object.keys(byType).forEach((t) => console.log('  ' + t + ': ' + byType[t]));
console.log('');

// 输出详细差异
diffs.forEach((d, i) => {
  console.log('--- #' + (i + 1) + ' [' + d.type + '] ' + d.section + '.' + d.newKey + ' ---');
  if (d.oldKey) console.log('  旧站 key:', d.oldKey);
  if (d.oldZh !== null && d.oldZh !== undefined) console.log('  旧站 zh:', JSON.stringify(d.oldZh));
  if (d.newZh !== null && d.newZh !== undefined) console.log('  新站 zh:', JSON.stringify(d.newZh));
  if (d.oldEn !== null && d.oldEn !== undefined) console.log('  旧站 en:', JSON.stringify(d.oldEn));
  if (d.newEn !== null && d.newEn !== undefined) console.log('  新站 en:', JSON.stringify(d.newEn));
  console.log('  动作:', d.action);
  console.log('');
});

// 输出 JSON 供后续使用
fs.writeFileSync(
  path.resolve(__dirname, 'i18n_diffs.json'),
  JSON.stringify(diffs, null, 2),
  'utf8',
);
console.log('JSON diff 已写入: scripts/i18n_diffs.json');
