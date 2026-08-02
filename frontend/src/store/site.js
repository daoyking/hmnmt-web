// frontend/src/store/site.js
// 整站数据单次加载 + 响应式共享（Header/Home/Products 共用），并提供产品全局搜索
import { reactive, ref } from 'vue';
import { getSiteFull } from '../api';

const state = reactive({
  settings: null,
  banners: [],
  about: {},
  products: [],
  milestones: [],
  enterprise: {},
  news: [],
  contact: {},
  footer: [],
  pages: [],
});

const loaded = ref(false);
let pending = null;

// 隐藏的分类（用户确认：化工中间体 / 化工试剂在源数据中无产品，直接隐藏不展示）
export const HIDDEN_CATEGORIES = ['化工中间体', '化工试剂'];

// 过滤掉隐藏分类后的产品列表（展示层统一入口，DB 数据保持忠实不变）
export function visibleProducts() {
  return state.products.filter((p) => !HIDDEN_CATEGORIES.includes(p.category));
}

function normalizeTags(p) {
  try {
    p.tags_arr = JSON.parse(p.tags_json || '[]');
  } catch {
    p.tags_arr = [];
  }
}

async function load(force = false) {
  if (loaded.value && !force) return state;
  if (pending && !force) return pending;
  pending = getSiteFull()
    .then((d) => {
      Object.assign(state, d);
      state.products.forEach(normalizeTags);
      state.footer.forEach(normalizeTags);
      loaded.value = true;
      return state;
    })
    .catch((e) => {
      console.error('加载站点数据失败', e);
      pending = null;
      return state;
    });
  return pending;
}

// 全局搜索：跨产品名(中/英)、分类、标签、描述 匹配
function searchProducts(q) {
  const s = (q || '').trim().toLowerCase();
  if (!s) return [];
  return state.products.filter((p) => {
    const hay = [
      p.name,
      p.name_en,
      p.category,
      p.description,
      p.description_en,
      (p.tags_arr || []).join(' '),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(s);
  });
}

export const site = { state, loaded, load, searchProducts, visibleProducts, HIDDEN_CATEGORIES };
export default site;
