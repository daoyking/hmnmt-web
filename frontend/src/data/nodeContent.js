// 产品树父节点（分类 / 分组 / 系列）描述文案
// —— 全部逐字取自 hmnmt.com 原站 i18n 词典（zh-CN / en-US），未做任何改写或补写。
// 来源键（namespace.key）标注在每条记录的 `source` 字段，便于回溯核对。
// 原站没有描述文案的节点（如「环氧树脂」根、「多功能环氧树脂」、「水性树脂」、
// 「通用型环氧树脂」、「特种活性稀释剂」、「脂环胺固化剂」等）在此表中不存在，
// 前端渲染时只显示标题 + banner，绝不臆造正文。

export const NODE_CONTENT = {
  acrylicResin: {
    source: 'generalPurposeEpoxyResin.AcrylicResin',
    zh: '丙烯酸树脂是以丙烯酸酯、甲基丙烯酸酯及苯乙烯等乙烯类单体为主要原料合成的共聚物的总称，是一种重要的高分子材料。丙烯酸树脂透明柔韧，保光、保色性优良，耐候性、耐化学腐蚀、 耐温性优异。是目前涂料、油墨和胶粘剂行业中应用最广泛的树脂之一。',
    en: 'Acrylic resin is a general term for copolymers synthesized with vinyl monomers such as acrylates, methacrylates and styrene as the main raw materials, and it is an important polymer material. Acrylic resin features high transparency and good flexibility, along with excellent gloss and color retention properties, as well as outstanding weather resistance, chemical corrosion resistance and temperature resistance. It is one of the most widely used resins in the current coatings, inks and adhesives industries.',
  },
  solventborne: {
    source: 'generalPurposeEpoxyResin.SolventborneAcrylicResin',
    zh: '溶剂型多元醇丙烯酸树脂（Solvent-borne Polyol Acrylic Resin），通常也被称为羟基丙烯酸树脂，是一种在分子链上含有羟基（-OH）的丙烯酸树脂。它主要通过与含氨基（-NH2）的交联剂（如氨基树脂）或异氰酸酯基（-NCO）的交联剂（如聚氨酯固化剂）发生化学反应，形成高度交联的网状结构涂膜。',
    en: 'Solvent-borne Polyol Acrylic Resin, also commonly referred to as hydroxyl acrylic resin, is a type of acrylic resin containing hydroxyl groups (-OH) on its molecular chains. It forms a highly cross-linked network-structured coating film primarily through chemical reactions with amino group (-NH₂) containing crosslinking agents (e.g., amino resins) or isocyanate group (-NCO) containing crosslinking agents (e.g., polyurethane curing agents).',
  },
  thermosetting: {
    source: 'generalPurposeEpoxyResin.ThermosettingAcrylicResin',
    zh: '热固性丙烯酸树脂 (Thermosetting Acrylic Resin) 是指在分子链中含有反应性官能团（如羟基、羧基、环氧基、酰胺基等）的丙烯酸树脂。它必须与特定的交联剂（固化剂）混合，并在加热或催化剂作用下发生交联反应，形成不溶、不熔的网状立体结构。',
    en: 'Thermosetting Acrylic Resin refers to the acrylic resin containing reactive functional groups (such as hydroxyl, carboxyl, epoxy, and amide groups) in its molecular chains. It must be mixed with a specific crosslinking agent (curing agent) and undergo a crosslinking reaction under heating or the action of a catalyst to form an insoluble and infusible three-dimensional network structure.',
  },
  thermoplastic: {
    source: 'generalPurposeEpoxyResin.ThermoplasticAcrylicResin',
    zh: '热塑性丙烯酸树脂 (Thermoplastic Acrylic Resin) 是指在结构中不含有反应性官能团（如羟基、羧基等），因此在成膜过程中不发生化学反应。它主要依靠溶剂挥发，使高分子链相互缠绕而形成固态涂膜。这种树脂最大的特点是 “干得快”（单组分，无需固化剂）和“可重涂”（可以用溶剂再次溶解）。',
    en: 'Thermoplastic Acrylic Resin refers to the acrylic resin that contains no reactive functional groups (such as hydroxyl and carboxyl groups) in its structure, and thus no chemical reaction occurs during the film-forming process. It forms a solid coating film mainly by virtue of solvent evaporation that causes the polymer chains to entangle with each other. The most prominent features of this resin are fast drying (one-component, no curing agent required) and recoatability (re-dissolvable in solvents).',
  },
  waterborneEpoxyResin: {
    source: 'generalPurposeEpoxyResin.WaterborneEpoxyResin',
    zh: 'HM水性环氧树脂 (HM Waterborne Epoxy Resin) 将环氧树脂以微粒、液滴或胶体形式分散在水中而形成的稳定分散体系。与传统的溶剂型环氧树脂相比，它保留了环氧树脂“附着力强、耐化学品性优、机械强度高”的核心优点，同时解决了易燃易爆和环境污染的问题。',
    en: 'HM Waterborne Epoxy Resin is a stable dispersion system formed by dispersing epoxy resin in water in the form of microparticles, droplets or colloids. Compared with traditional solvent-borne epoxy resin, it retains the core advantages of epoxy resin including strong adhesion, excellent chemical resistance and high mechanical strength, while solving the problems of flammability, explosibility and environmental pollution.',
  },
  waterborneAlkydResin: {
    source: 'generalPurposeEpoxyResin.WaterborneAlkydResin',
    zh: 'HM 水性醇酸树脂是通过化学改性（引入羧基），使其能够分散或溶解在水中的醇酸树脂。它保留了传统溶剂型醇酸树脂 “丰满度高、光泽好、” 的优点，同时大大降低了 VOC（挥发性有机化合物）的排放，是涂料行业向环保转型的重要产品之一。',
    en: 'HM Waterborne Alkyd Resin is an alkyd resin that can be dispersed or dissolved in water through chemical modification (introduction of carboxyl groups). It retains the advantages of traditional solvent-borne alkyd resins such as high build and excellent gloss, and at the same time greatly reduces the emission of VOCs (Volatile Organic Compounds), making it one of the important products for the environmental transformation of the coating industry.',
  },
  novolacEpoxyResin: {
    source: 'generalPurposeEpoxyResin.NovolacEpoxyResin',
    zh: '酚醛环氧树脂 HM51 又称F型环氧树脂,其分子结构中含有2个以上环氧集团，活性大，其固化物的交联密度大，结构紧密，且耐热性、机械强度、耐化学品性均优于双酚A环氧树脂。使用环氧树脂通用的固化剂即可固化，操作极为方便。HM51即可与双酚A环氧树脂共混以改善制品的耐热性，又可单独应用于对耐热要求高的耐温涂料、F级绝缘漆、浇注料、电气绝缘料、层压板、塑封料、印刷电路配线板及胶粘剂等。',
    en: 'Novolac Epoxy Resin HM51, also known as Type F Epoxy Resin, contains more than two epoxy groups in its molecular structure and features high reactivity. Its cured product has a high cross-linking density and a compact structure, and its heat resistance, mechanical strength and chemical resistance are all superior to those of bisphenol A epoxy resin. It can be cured with general curing agents for epoxy resins, enabling extremely convenient operation. HM51 can be blended with bisphenol A epoxy resin to improve the heat resistance of products, and can also be used alone in heat-resistant coatings, Class F insulating varnishes, casting compounds, electrical insulating materials, laminates, molding compounds, printed circuit boards and adhesives that have high heat resistance requirements.',
  },
  chloroetherResin: {
    source: 'generalPurposeEpoxyResin.ChloroetherResin',
    zh: '氯醚树脂全称氯乙烯 - 乙烯基异丁基醚共聚物，通常为 75% 氯乙烯与 25% 乙烯基异丁基醚共聚的白色粉末，核心优势是内增塑、高附着力、耐候耐腐，无需外增塑剂即可兼顾柔韧与稳定，是高性能防腐涂料的优选基料。我公司氯醚树脂采用乳液聚合连续破乳的合成工艺，聚合转化率可达99%以上，聚合结束后体系内残留单体量少。在生产过程中，采用特殊技术进行破乳成粒，降低了树脂中粘附的助剂、杂质。保证成品树脂的纯净度、白度高；流动性、易溶性、耐候性、耐水性、耐碱性好。',
    en: 'Chloroether resin, whose full name is vinyl chloride-vinyl isobutyl ether copolymer, is typically a white powder copolymerized from 75% vinyl chloride and 25% vinyl isobutyl ether. Its core advantages include internal plasticization, high adhesion, weather resistance and corrosion resistance. It achieves a balance between flexibility and stability without the need for external plasticizers, making it an optimal base material for high-performance anti-corrosion coatings.\nThe chloroether resin produced by our company adopts a synthetic process of emulsion polymerization combined with continuous demulsification, with a polymerization conversion rate of over 99% and a low residual monomer content in the system after polymerization. During the production process, a special technology is applied for demulsification and granulation, which reduces the auxiliaries and impurities adhered to the resin. This ensures that the finished resin features high purity and whiteness, as well as excellent fluidity, solubility, weather resistance, water resistance and alkali resistance.',
  },
  epoxyDiluents: {
    source: 'epoxyDiluents.EP_1',
    zh: '环氧稀释剂又称反应性溶剂。既能溶解或分散成膜物质，又能在涂料成膜过程中参与成膜反应，形成不挥发组分而留在涂膜中的一类化合物。主要搭配环氧树脂使用，起到降低环氧树脂粘度的作用，分子内含有环氧基团，能参与固化反应，形成均一体系，还能起到增韧作用。核心分为活性稀释剂（含环氧基团、参与固化成膜）与非活性稀释剂（无环氧基团、仅物理降粘）两大类，选择需平衡降粘效率、固化物性能与环保安全。',
    en: 'Epoxy diluent, also known as reactive diluent, is a type of compound that can not only dissolve or disperse film-forming substances, but also participate in the film-forming reaction during coating curing, forming non-volatile components and remaining in the final coating film.\nIt is mainly used with epoxy resins to reduce viscosity. Containing epoxy groups in its molecular structure, it can participate in the curing reaction to form a homogeneous system and also imparts toughness to the cured product.\nEpoxy diluents are divided into two main categories:\nReactive diluents: Contain epoxy groups and participate in curing and film-forming.\nNon-reactive diluents: Do not contain epoxy groups and only reduce viscosity physically.\nSelection should balance viscosity reduction efficiency, cured product performance, environmental protection, and safety.',
  },
  polyetheramine: {
    source: 'crossLinkingAgents.PolyetheramineContent',
    zh: '改性聚醚胺环氧固化剂无色无味，符合绿色环保要求，具有优异的耐黄变性和防腐性。产品粘度低、具有良好的流平性，固化以后附着力强，韧性足，耐水和耐化学性能优异。',
    en: 'Modified Polyetheramine Epoxy Curing Agent is colorless and odorless, meeting green environmental protection requirements. It features excellent yellowing resistance and anti-corrosion properties. The product has low viscosity and good leveling performance. After curing, it exhibits strong adhesion, high toughness, and outstanding water resistance and chemical resistance.',
  },
  phenalkamine: {
    source: 'crossLinkingAgents.PhenalkamineContent',
    zh: '酚醛胺固化剂是酚类、醛类与多元胺经曼尼希缩合反应制得的改性胺类固化剂，核心用于环氧树脂固化，兼具快速、低温、潮湿固化、低毒低挥发、耐化学与疏水等特性，在防腐涂料、胶粘剂等领域应用广泛。',
    en: 'Phenalkamine curing agent is a modified amine curing agent prepared from phenols, aldehydes and polyamines via Mannich condensation reaction. It is mainly used for curing epoxy resins, featuring fast curing, low-temperature curing, moisture curing, low toxicity, low volatility, chemical resistance and hydrophobicity. It is widely used in anti-corrosion coatings, adhesives and other fields.',
  },
};

/**
 * 取节点描述文案。
 * @param {string} path 节点 path（原站 slug）
 * @param {string} lang 'zh' | 'en'
 * @returns {string} 命中返回原站文案，未命中返回空串（不臆造）
 */
export function nodeDescription(path = '', lang = 'zh') {
  const item = NODE_CONTENT[path];
  if (!item) return '';
  return (lang === 'en' ? item.en : item.zh) || '';
}
