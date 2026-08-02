// admin/src/utils/placeholder.js
// 工业科技风 SVG 装饰图生成器（与 frontend 同源，供后台概览页使用）
// 用于产品/封面在缺失真实图片时填充；按 seed 稳定哈希分配配色与图形，
// 保证「同一目标」每次生成的图一致（同一产品图固定）。data URI 采用 base64，规避 # 引用问题。

const PALETTES = [
  ['#1e6fff', '#06b6d4'],
  ['#06b6d4', '#10b981'],
  ['#6366f1', '#1e6fff'],
  ['#1e6fff', '#7c3aed'],
  ['#0ea5e9', '#22d3ee'],
];

const VARIANTS = ['molecule', 'crystal', 'grid', 'wave', 'particles', 'hex'];

function hashStr(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pick(arr, seed) {
  return arr[seed % arr.length];
}

function shuffle(arr, seed) {
  const a = arr.slice();
  let s = (seed || 1) >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

function initials(name) {
  const s = String(name || '').trim();
  if (!s) return '';
  return s[0].toUpperCase();
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function rngFactory(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function defs(id) {
  return `<defs>
    <linearGradient id="bg${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1f3a"/>
      <stop offset="1" stop-color="#0a2a4a"/>
    </linearGradient>
    <linearGradient id="fg${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1e6fff"/>
      <stop offset="1" stop-color="#06b6d4"/>
    </linearGradient>
  </defs>`;
}

function drawVariant(variant, id, c1, c2, seed) {
  const fg = `url(#fg${id})`;
  const rnd = rngFactory(seed + 99);
  switch (variant) {
    case 'molecule': {
      const nodes = [
        [120, 150],
        [200, 90],
        [280, 160],
        [230, 235],
        [150, 240],
        [305, 95],
      ];
      let out = '';
      for (let i = 0; i < nodes.length; i++) {
        const j = (i + 1) % nodes.length;
        out += `<line x1="${nodes[i][0]}" y1="${nodes[i][1]}" x2="${nodes[j][0]}" y2="${nodes[j][1]}" stroke="${c1}" stroke-opacity="0.5" stroke-width="2"/>`;
      }
      out += `<line x1="${nodes[0][0]}" y1="${nodes[0][1]}" x2="${nodes[3][0]}" y2="${nodes[3][1]}" stroke="${c2}" stroke-opacity="0.45" stroke-width="2"/>`;
      out += `<line x1="${nodes[1][0]}" y1="${nodes[1][1]}" x2="${nodes[5][0]}" y2="${nodes[5][1]}" stroke="${c2}" stroke-opacity="0.4" stroke-width="2"/>`;
      nodes.forEach((n, i) => {
        const r = 9 + (i % 3) * 4;
        out += `<circle cx="${n[0]}" cy="${n[1]}" r="${r}" fill="${fg}"/>`;
        out += `<circle cx="${n[0]}" cy="${n[1]}" r="${r + 6}" fill="none" stroke="${c1}" stroke-opacity="0.3" stroke-width="1"/>`;
      });
      return out;
    }
    case 'crystal': {
      let s = '';
      const pts = [
        [200, 55],
        [285, 135],
        [242, 255],
        [158, 255],
        [115, 135],
      ];
      s += `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="${fg}" fill-opacity="0.16" stroke="${c1}" stroke-width="2"/>`;
      s += `<line x1="200" y1="55" x2="200" y2="255" stroke="${c2}" stroke-opacity="0.4" stroke-width="1.5"/>`;
      s += `<line x1="115" y1="135" x2="285" y2="135" stroke="${c2}" stroke-opacity="0.4" stroke-width="1.5"/>`;
      for (let i = 0; i < 4; i++) {
        const x = 70 + i * 70;
        const y = 285 - (rnd() * 30 + 8);
        s += `<rect x="${x}" y="${y}" width="13" height="34" rx="3" fill="${fg}" fill-opacity="0.55" transform="rotate(${(rnd() * 36 - 18).toFixed(1)} ${x + 6} ${y + 17})"/>`;
      }
      return s;
    }
    case 'grid': {
      let s = '';
      for (let x = 40; x <= 360; x += 40)
        s += `<line x1="${x}" y1="40" x2="${x}" y2="260" stroke="${c1}" stroke-opacity="0.14" stroke-width="1"/>`;
      for (let y = 40; y <= 260; y += 40)
        s += `<line x1="40" y1="${y}" x2="360" y2="${y}" stroke="${c1}" stroke-opacity="0.14" stroke-width="1"/>`;
      for (let i = 0; i < 7; i++) {
        const x = 55 + rnd() * 290;
        const y = 55 + rnd() * 185;
        const r = 3 + rnd() * 5;
        s += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="${fg}"/>`;
      }
      return s;
    }
    case 'wave': {
      let s = '';
      for (let k = 0; k < 3; k++) {
        const amp = 18 + k * 12;
        const y0 = 110 + k * 26;
        let d = `M 25 ${y0}`;
        for (let x = 25; x <= 375; x += 8) {
          const y = y0 + Math.sin(x / 38 + k * 1.2) * amp;
          d += ` L ${x} ${y.toFixed(1)}`;
        }
        s += `<path d="${d}" fill="none" stroke="${k % 2 ? c1 : c2}" stroke-opacity="0.75" stroke-width="2.4"/>`;
      }
      return s;
    }
    case 'particles': {
      let s = '';
      for (let i = 0; i < 42; i++) {
        const x = rnd() * 400;
        const y = rnd() * 300;
        const r = rnd() * 6 + 1;
        s += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="${fg}" fill-opacity="${(0.18 + rnd() * 0.6).toFixed(2)}"/>`;
      }
      return s;
    }
    case 'hex':
    default: {
      let s = '';
      const w = 46;
      const h = 40;
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 9; col++) {
          const x = col * w + (row % 2 ? w / 2 : 0) + 6;
          const y = row * h * 0.82 + 18;
          if (x > 385 || y > 290) continue;
          s += `<polygon points="${hexPoints(x, y, 17)}" fill="none" stroke="${(row + col) % 2 ? c1 : c2}" stroke-opacity="0.5" stroke-width="1.4"/>`;
        }
      }
      return s;
    }
  }
}

function buildSVG(seed, variant, c1, c2, label) {
  const id = seed % 99991;
  const [pc1, pc2] = pick(PALETTES, seed);
  const v = variant || pick(VARIANTS, seed);
  const body = drawVariant(v, id, pc1, pc2, seed);
  const g = `url(#fg${id})`;
  const defsSvg = defs(id).replace('#1e6fff', pc1).replace('#06b6d4', pc2);
  const watermark = label
    ? `<text x="200" y="284" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" fill="#ffffff" fill-opacity="0.32" font-weight="700" letter-spacing="1">${esc(label)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
  ${defsSvg}
  <rect width="400" height="300" fill="url(#bg${id})"/>
  <rect width="400" height="300" fill="${g}" fill-opacity="0.05"/>
  ${body}
  ${watermark}
</svg>`;
}

function svgToDataURI(svg) {
  const bytes = new TextEncoder().encode(svg);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return 'data:image/svg+xml;base64,' + btoa(bin);
}

// 产品图：有真实图优先用真实图，否则生成按 id 稳定的专属 SVG 装饰图
export function productImage(p) {
  if (p && p.image) return p.image;
  const name = (p && (p.name || p.name_en)) || 'Product';
  const seedKey = p && (p.id != null ? p.id : p.key);
  const seedStr = String(seedKey != null ? seedKey : name);
  const seed = hashStr(seedStr);
  const [c1, c2] = pick(PALETTES, seed);
  return svgToDataURI(buildSVG(seed, pick(VARIANTS, seed), c1, c2, initials(name)));
}

// 通用装饰图（不带水印），可用于 section 背景、卡片配图等
export function decorImage(seedStr, opts = {}) {
  const seed = hashStr(String(seedStr != null ? seedStr : Math.floor(Math.random() * 1e9)));
  const [c1, c2] = opts.palette || pick(PALETTES, seed);
  const variant = opts.variant || pick(VARIANTS, seed);
  return svgToDataURI(buildSVG(seed, variant, c1, c2, ''));
}

export { pick, shuffle, hashStr, VARIANTS, PALETTES };
