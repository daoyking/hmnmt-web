import fs from 'node:fs';
const zh = JSON.parse(fs.readFileSync('/tmp/i18n_zh.json','utf8'));
const en = JSON.parse(fs.readFileSync('/tmp/i18n_en.json','utf8'));
const get = (o,k)=>k.split('.').reduce((a,c)=>(a==null?undefined:a[c]), o);

// ===== 逐字照搬 useBaseData-DYUTwRch.js 的树定义 =====
// n(i18nKey, path, children?) / L(literal, path, children?)
const n = (k,path,children)=>({ labelKey:k, path, ...(children!==undefined?{children}:{}) });
const L = (lit,path,children)=>({ labelLiteral:lit, path, ...(children!==undefined?{children}:{}) });

const functionalResinData = [
  n('functionalResin.epoxyResin','epoxyResin',[
    n('functionalResin.generalPurposeEpoxyResin','generalPurposeEpoxyResin',[
      L('HM128','hm128'), L('HM127','hm127'), L('HM170','hm170'),
      L('HM126 (E44)','hm126'), L('HM901','hm901'), L('HM901-75','hm90175'),
    ]),
    n('functionalResin.HMEpoxyResin','hmEpoxyResin',[
      n('functionalResin.AcrylicResin','acrylicResin',[
        n('functionalResin.Solventborne','solventborne'),
        n('functionalResin.Thermosetting','thermosetting'),
        n('functionalResin.Thermoplastic','thermoplastic'),
      ]),
      n('functionalResin.WaterborneResin','waterborneResin',[
        n('functionalResin.WaterborneEpoxyResin','waterborneEpoxyResin'),
        n('functionalResin.WaterborneAlkydResin','waterborneAlkydResin'),
      ]),
    ]),
    n('functionalResin.NovolacEpoxyResin','novolacEpoxyResin'),
    n('functionalResin.ChloroetherResin','chloroetherResin'),
  ])
];
const catalystsAndAdditivesData = [
  n('catalystsAndAdditives.DMP30','dmp30'),
  n('catalystsAndAdditives.Benzyldimethylamine','benzyldimethylamine'),
  n('catalystsAndAdditives.Dodecylphenol','dodecylphenol'),
];
const aminoAcidsData = [
  n('aminoAcids.Polyetheramine','Polyetheramine',[
    n('aminoAcids.HM230','hm230'), n('aminoAcids.HM400','hm400'), n('aminoAcids.HM403','hm403'),
    n('aminoAcids.HM2000','hm2000'), n('aminoAcids.HM5000','hm5000'), n('aminoAcids.HM600','hm600'),
  ]),
  n('aminoAcids.SpecialtyAmines','SpecialtyAmines',[
    n('aminoAcids.HMDA','hmda'), n('aminoAcids.IPDA','ipda'), n('aminoAcids.MXDA','mxda'),
    n('aminoAcids.Hexamethylenediamine','hexamethylenediamine'),
    n('aminoAcids.Pentamethylenediamine','pentamethylenediamine'),
  ]),
];
const epoxyDiluentsData = [
  n('productCenter.epoxyDiluents','epoxyDiluents',[
    n('epoxyDiluents.BenzylAlcohol','benzylAlcohol',[]),
    n('epoxyDiluents.GeneralPurposeReactiveDiluent','generalPurposeReactiveDiluent',[
      n('epoxyDiluents.HM207','hm207'), n('epoxyDiluents.HM215','hm215'), n('epoxyDiluents.HM216','hm216'),
      n('epoxyDiluents.HM669','hm669'), n('epoxyDiluents.HM692','hm692'), n('epoxyDiluents.HM622','hm622'),
      n('epoxyDiluents.HM632','hm632'), n('epoxyDiluents.HM678','hm678'), n('epoxyDiluents.HM691','hm691'),
      n('epoxyDiluents.HMAGE','hmAGE'),
    ]),
    n('epoxyDiluents.SpecialReactiveDiluent','specialReactiveDiluent',[
      n('epoxyDiluents.HighPurityReactiveDiluent','highPurity'),
      n('epoxyDiluents.Lowhalogenreactivediluent','lowhalogen'),
    ]),
    n('epoxyDiluents.Monodiandmultifunctionalspecialreactivediluents','monodiandmulti',[]),
  ])
];
const crossLinkingAgentsData = [
  n('crossLinkingAgents.CuringAgent','curingAgent',[
    n('crossLinkingAgents.Polyetheraminecuringagent','polyetheramine'),
    n('crossLinkingAgents.PhenalkamineCuringAgent','phenalkamine'),
    n('crossLinkingAgents.CycloaliphaticAmineCuringAgent','cycloaliphaticAmine'),
  ])
];
const menuData = [
  { labelKey:'menu.home', key:'home' },
  { labelKey:'menu.aboutUs', key:'aboutUs' },
  { labelKey:'menu.CorporateDevelopment', key:'corporateDevelopment' },
  { labelKey:'menu.ProductCenter', key:'productCenter', children:[
    { labelKey:'productCenter.functionalResin', key:'functionalResin' },
    { labelKey:'productCenter.catalystsAndAdditives', key:'catalystsAndAdditives' },
    { labelKey:'productCenter.aminoAcids', key:'aminoAcids' },
    { labelKey:'productCenter.epoxyDiluents', key:'epoxyDiluents' },
    { labelKey:'productCenter.crossLinkingAgents', key:'crossLinkingAgents' },
  ]},
  { labelKey:'menu.Sampleapplication', key:'sampleApplication' },
  { labelKey:'menu.ContactUs', key:'contactUs' },
];

// 解析 label（零加工：原样取 i18n 值，不 trim / 不改大小写）
const missing = [];
function resolve(node){
  const out = { path: node.path ?? node.key };
  if (node.labelLiteral !== undefined) {
    out.label = node.labelLiteral; out.labelEn = node.labelLiteral; out.labelSource = 'literal';
  } else {
    const z = get(zh, node.labelKey), e = get(en, node.labelKey);
    if (z === undefined) missing.push(['zh', node.labelKey]);
    if (e === undefined) missing.push(['en', node.labelKey]);
    out.label = z; out.labelEn = e; out.labelKey = node.labelKey; out.labelSource = 'i18n';
  }
  if (node.children !== undefined) out.children = node.children.map(resolve);
  return out;
}

const trees = {
  functionalResin: functionalResinData.map(resolve),
  catalystsAndAdditives: catalystsAndAdditivesData.map(resolve),
  aminoAcids: aminoAcidsData.map(resolve),
  epoxyDiluents: epoxyDiluentsData.map(resolve),
  crossLinkingAgents: crossLinkingAgentsData.map(resolve),
};
const menu = menuData.map(resolve);

let count=0, maxDepth=0;
const paths=[];
(function walk(ns,d){ for(const x of ns){ count++; paths.push(x.path); maxDepth=Math.max(maxDepth,d);
  if(x.children) walk(x.children,d+1);} })(Object.values(trees).flat(),1);

const out = { source:'useBaseData-DYUTwRch.js', extractedAt:new Date().toISOString(), menu, trees,
  stats:{ nodeCount:count, maxDepth, uniquePaths:new Set(paths).size } };
fs.writeFileSync('/tmp/orig_extract/tree_authoritative.json', JSON.stringify(out,null,2));
console.log('节点数:',count,'| 最大深度:',maxDepth,'| 去重path:',new Set(paths).size);
console.log('缺失 i18n:', missing.length ? JSON.stringify(missing) : '无');
// 展示带首尾空白的 label
const ws=[]; (function w(ns){for(const x of ns){ for(const f of ['label','labelEn']){ const v=x[f]; if(typeof v==='string'&&v!==v.trim()) ws.push([x.path,f,JSON.stringify(v)]); } if(x.children)w(x.children);}})(Object.values(trees).flat());
console.log('含首尾空白的 label:', ws.length?JSON.stringify(ws,null,1):'无');
