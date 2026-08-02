// frontend/src/utils/sanitize.js
// HTML 净化工具 —— 用于任何必须走 v-html 的场景。
//
// 背景：站点设置里的「地图嵌入代码」等字段由后台管理员填写，虽然写入方受限，
// 但一旦管理员账号被盗或后台校验被绕过，v-html 就是一条存储型 XSS 通路。
// 因此前端按「不可信输入」处理：标签 + 属性双白名单，其余一律丢弃。

// 允许出现的标签（够用即可，不做通用富文本）
const ALLOWED_TAGS = new Set([
  'IFRAME',
  'DIV',
  'SPAN',
  'P',
  'BR',
  'IMG',
  'A',
  'SECTION',
  'FIGURE',
  'FIGCAPTION',
]);

// 每个标签允许保留的属性
const ALLOWED_ATTRS = {
  IFRAME: [
    'src',
    'width',
    'height',
    'frameborder',
    'allowfullscreen',
    'allow',
    'loading',
    'referrerpolicy',
    'style',
    'class',
    'title',
  ],
  IMG: ['src', 'alt', 'width', 'height', 'loading', 'style', 'class'],
  A: ['href', 'target', 'rel', 'style', 'class', 'title'],
  '*': ['style', 'class', 'id', 'title'],
};

// iframe 只允许嵌入这些来源（地图服务）；留空表示不限制来源
const ALLOWED_IFRAME_HOSTS = [
  'map.qq.com',
  'apis.map.qq.com',
  'map.baidu.com',
  'api.map.baidu.com',
  'amap.com',
  'www.amap.com',
  'restapi.amap.com',
  'google.com',
  'www.google.com',
  'maps.google.com',
];

const SAFE_URL = /^(https?:|\/\/|\/|#)/i;

// 控制字符正是这里要主动剥离的攻击载荷（如 `java\x00script:` 可绕过朴素前缀匹配），故意匹配
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

function isSafeUrl(value) {
  if (!value) return false;
  const v = String(value).trim().replace(CONTROL_CHARS, '');
  // 阻断 javascript: / data: / vbscript: 等协议
  if (/^(javascript|data|vbscript|file):/i.test(v)) return false;
  return SAFE_URL.test(v);
}

function isAllowedIframeSrc(value) {
  if (!isSafeUrl(value)) return false;
  if (!ALLOWED_IFRAME_HOSTS.length) return true;
  try {
    const url = new URL(String(value), window.location.origin);
    return ALLOWED_IFRAME_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h));
  } catch {
    return false;
  }
}

/**
 * 净化一段 HTML 片段，返回只含白名单标签/属性的安全 HTML。
 * 非浏览器环境（无 DOMParser）直接返回空串，避免把原始串透传出去。
 *
 * @param {string} html 原始 HTML
 * @returns {string} 净化后的 HTML；输入非法或不安全时返回 ''
 */
export function sanitizeEmbedHtml(html) {
  if (!html || typeof html !== 'string') return '';
  if (typeof window === 'undefined' || typeof window.DOMParser === 'undefined') return '';

  let doc;
  try {
    doc = new window.DOMParser().parseFromString(`<div id="__root__">${html}</div>`, 'text/html');
  } catch {
    return '';
  }
  const root = doc.getElementById('__root__');
  if (!root) return '';

  const walk = (node) => {
    // 倒序遍历，便于安全删除
    const children = Array.from(node.childNodes);
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];

      // 注释节点一律移除
      if (child.nodeType === 8) {
        child.remove();
        continue;
      }
      if (child.nodeType !== 1) continue; // 文本节点保留

      const tag = child.tagName.toUpperCase();
      if (!ALLOWED_TAGS.has(tag)) {
        child.remove();
        continue;
      }

      // 属性白名单过滤
      const allowed = new Set([...(ALLOWED_ATTRS[tag] || []), ...ALLOWED_ATTRS['*']]);
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        // 所有内联事件（onclick/onload/...）无条件移除
        if (name.startsWith('on') || !allowed.has(name)) {
          child.removeAttribute(attr.name);
          continue;
        }
        if ((name === 'src' || name === 'href') && !isSafeUrl(attr.value)) {
          child.removeAttribute(attr.name);
        }
      }

      // iframe 额外校验来源域名
      if (tag === 'IFRAME' && !isAllowedIframeSrc(child.getAttribute('src'))) {
        child.remove();
        continue;
      }

      // 外链统一补 rel，避免 tabnabbing
      if (tag === 'A' && child.getAttribute('target') === '_blank') {
        child.setAttribute('rel', 'noopener noreferrer');
      }

      walk(child);
    }
  };

  walk(root);
  return root.innerHTML;
}

export default sanitizeEmbedHtml;
