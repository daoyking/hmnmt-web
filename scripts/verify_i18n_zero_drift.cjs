/**
 * verify_i18n_zero_drift.cjs
 *
 * 零漂移校验脚本：读取修复后的 frontend/src/i18n/index.js，
 * 提取 messages.zh / messages.en / categoryMap / specFieldMap / SUB_SERIES_EN，
 * 与旧站 i18n（old_i18n_zh.json / old_i18n_en.json）逐条对比。
 *
 * 对于有旧站对应的语义条目，验证新站值与旧站值一字不差。
 * 对于新站功能性新增（旧站无对应），跳过。
 *
 * 退出码：0 = 零漂移通过，1 = 仍有漂移。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const oldZh = require('./old_i18n_zh.json');
const oldEn = require('./old_i18n_en.json');

const I18N_FILE = path.resolve(__dirname, '../frontend/src/i18n/index.js');

/**
 * 从 i18n 源文件中提取指定 const 变量的对象字面量并求值。
 * @param {string} src - 源文件内容
 * @param {string} varName - 变量名（如 'messages'、'categoryMap'）
 * @returns {object} 解析后的对象
 */
function extractConst(src, varName) {
  // 匹配 "const varName = {" 或 "const varName={"
  const re = new RegExp('const\\s+' + varName + '\\s*=\\s*\\{');
  const m = re.exec(src);
  if (!m) throw new Error('Cannot find const ' + varName);

  const braceStart = m.index + m[0].length - 1; // 指向 '{'
  let depth = 0;
  let inStr = false;
  let strChar = '';
  let escaped = false;
  let inComment = false;

  for (let i = braceStart; i < src.length; i++) {
    const c = src[i];
    const prev = i > 0 ? src[i - 1] : '';

    // 处理行注释 //
    if (!inStr && !inComment && c === '/' && src[i + 1] === '/') {
      inComment = true;
      continue;
    }
    if (inComment) {
      if (c === '\n') inComment = false;
      continue;
    }

    if (inStr) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (c === '\\') {
        escaped = true;
        continue;
      }
      if (c === strChar) {
        inStr = false;
      }
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inStr = true;
      strChar = c;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}') {
      depth--;
      if (depth === 0) {
        const objStr = src.slice(braceStart, i + 1);
        // eslint-disable-next-line no-new-func
        const fn = new Function('return (' + objStr + ')');
        return fn();
      }
    }
  }
  throw new Error('Cannot find end of ' + varName + ' object');
}

function main() {
  const src = fs.readFileSync(I18N_FILE, 'utf8');

  // 提取新站 i18n 数据
  const messages = extractConst(src, 'messages');
  const newZh = messages.zh;
  const newEn = messages.en;
  const categoryMap = extractConst(src, 'categoryMap');
  const specFieldMap = extractConst(src, 'specFieldMap');
  const SUB_SERIES_EN = extractConst(src, 'SUB_SERIES_EN');

  // 语义映射（与 compare_i18n.cjs 一致）
  const semanticMap = {
    home: ['menu.home', 'menu.home'],
    about: ['menu.aboutUs', 'menu.aboutUs'],
    development: ['menu.CorporateDevelopment', 'menu.CorporateDevelopment'],
    products: ['menu.ProductCenter', 'menu.ProductCenter'],
    contact: ['menu.ContactUs', 'menu.ContactUs'],
    sample: ['menu.Sampleapplication', 'menu.Sampleapplication'],
    productsSub: ['ProductCenter.Weprovide', 'ProductCenter.Weprovide'],
    allProducts: ['ProductCenter.AllProducts', 'ProductCenter.AllProducts'],
    pageTitleProducts: ['menu.ProductCenter', 'menu.ProductCenter'],
    requestSample: ['menu.Sampleapplication', 'menu.Sampleapplication'],
    viewDetails: ['ProductCenter.ViewDetails', 'ProductCenter.ViewDetails'],
    aboutHeading: ['aboutUs.AboutHongmeng', 'aboutUs.AboutHongmeng'],
    devSub: ['CorporateDevelopment.Core', 'CorporateDevelopment.Core'],
    visionMission: ['CorporateDevelopment.VisionAndMission', 'CorporateDevelopment.VisionAndMission'],
    contactSub: ['ContactUs.ContactUsContent', 'ContactUs.ContactUsContent'],
    addressLabel: ['ContactUs.CompanyAddress', 'ContactUs.CompanyAddress'],
    phoneLabel: ['ContactUs.ContactNumber', 'ContactUs.ContactNumber'],
    emailLabel: ['ContactUs.Email', 'ContactUs.Email'],
    formName: ['common.Name', 'common.Name'],
    formPhone: ['common.Phone', 'common.Phone'],
    formEmail: ['common.Email', 'common.Email'],
    formContent: ['common.Message', 'common.Message'],
    submitBtn: ['common.Submit', 'common.Submit'],
    formOk: ['common.SubmitSuccess', 'common.SubmitSuccess'],
    formErr: ['common.SubmitError', 'common.SubmitError'],
    searchPlaceholder: ['common.SearchforProducts', 'common.SearchforProducts'],
    searchNoResult: ['common.Norelevantcontentfound', 'common.Norelevantcontentfound'],
    searchModalTitle: ['common.SearchforProducts', 'common.SearchforProducts'],
    themeReset: ['common.Reset', 'common.Reset'],
    filterReset: ['common.Reset', 'common.Reset'],
    footerDesc: ['Footer.CompanyDesc', 'Footer.CompanyDesc'],
    functionalResin: ['productCenter.functionalResin', 'productCenter.functionalResin'],
    crumbProducts: ['menu.ProductCenter', 'menu.ProductCenter'],
    tabSpecs: ['generalPurposeEpoxyResin.TechnicalSpecifications', 'generalPurposeEpoxyResin.TechnicalSpecifications'],
    tabPackaging: ['epoxyDiluents.PackagingandStorage', 'epoxyDiluents.PackagingandStorage'],
    tabInquiry: ['ProductCenter.ProductInquir', 'ProductCenter.ProductInquir'],
    openInquiry: ['ProductCenter.ProductInquir', 'ProductCenter.ProductInquir'],
    inquiryTitle: ['ProductCenter.ProductInquir', 'ProductCenter.ProductInquir'],
  };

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
    水解氯: 'generalPurposeEpoxyResin.HydrolyzableChlorine',
    水份: 'generalPurposeEpoxyResin.Moisture',
    英文名: 'generalPurposeEpoxyResin.EnglishName',
    化学名: 'generalPurposeEpoxyResin.ChemicalName',
    分子式: 'generalPurposeEpoxyResin.MolecularFormula',
    'CAS 号': 'generalPurposeEpoxyResin.CASNo',
    缩写: 'generalPurposeEpoxyResin.Abbreviation',
    包装与储存: 'epoxyDiluents.PackagingandStorage',
  };

  let driftCount = 0;
  const drifts = [];

  // 1. 验证 messages
  for (const newKey of Object.keys(semanticMap)) {
    const [zhOldKey, enOldKey] = semanticMap[newKey];
    const oldZhVal = oldZh[zhOldKey];
    const oldEnVal = oldEn[enOldKey];
    const newZhVal = newZh[newKey];
    const newEnVal = newEn[newKey];

    if (oldZhVal !== undefined && newZhVal !== undefined && oldZhVal !== newZhVal) {
      drifts.push({
        section: 'messages.zh',
        newKey,
        oldKey: zhOldKey,
        newVal: newZhVal,
        oldVal: oldZhVal,
      });
      driftCount++;
    }
    if (oldEnVal !== undefined && newEnVal !== undefined && oldEnVal !== newEnVal) {
      drifts.push({
        section: 'messages.en',
        newKey,
        oldKey: enOldKey,
        newVal: newEnVal,
        oldVal: oldEnVal,
      });
      driftCount++;
    }
  }

  // 2. 验证 categoryMap
  for (const zhKey of Object.keys(categoryMapMapping)) {
    const oldKey = categoryMapMapping[zhKey];
    const oldEnVal = oldEn[oldKey];
    const newEnVal = categoryMap[zhKey];
    if (oldEnVal !== undefined && newEnVal !== undefined && oldEnVal !== newEnVal) {
      drifts.push({ section: 'categoryMap', newKey: zhKey, oldKey, newVal: newEnVal, oldVal: oldEnVal });
      driftCount++;
    }
  }

  // 3. 验证 SUB_SERIES_EN
  for (const zhKey of Object.keys(subSeriesMapping)) {
    const oldKey = subSeriesMapping[zhKey];
    const oldEnVal = oldEn[oldKey];
    const newEnVal = SUB_SERIES_EN[zhKey];
    if (oldEnVal !== undefined && newEnVal !== undefined && oldEnVal !== newEnVal) {
      drifts.push({ section: 'SUB_SERIES_EN', newKey: zhKey, oldKey, newVal: newEnVal, oldVal: oldEnVal });
      driftCount++;
    }
  }

  // 4. 验证 specFieldMap
  for (const zhKey of Object.keys(specFieldMapping)) {
    const oldKey = specFieldMapping[zhKey];
    const oldEnVal = oldEn[oldKey];
    const newEnVal = specFieldMap[zhKey];
    if (oldEnVal !== undefined && newEnVal !== undefined && oldEnVal !== newEnVal) {
      drifts.push({ section: 'specFieldMap', newKey: zhKey, oldKey, newVal: newEnVal, oldVal: oldEnVal });
      driftCount++;
    }
  }

  // 输出结果
  console.log('=== i18n 零漂移校验 ===');
  console.log('校验条目数:', Object.keys(semanticMap).length + Object.keys(categoryMapMapping).length + Object.keys(subSeriesMapping).length + Object.keys(specFieldMapping).length);
  console.log('漂移数:', driftCount);

  if (driftCount > 0) {
    console.log('\n!!! 仍有漂移 !!!');
    drifts.forEach((d) => {
      console.log('  [' + d.section + '] ' + d.newKey + ' (旧站 ' + d.oldKey + ')');
      console.log('    新站:', JSON.stringify(d.newVal));
      console.log('    旧站:', JSON.stringify(d.oldVal));
    });
    process.exit(1);
  } else {
    console.log('\n✓ 零漂移通过：所有有旧站对应的语义条目均与旧站一字不差。');
    process.exit(0);
  }
}

main();
