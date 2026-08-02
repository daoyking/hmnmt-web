#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从已抓取的原始站点 JS bundle 中提取完整产品中心数据（中英双语 + 规格表）。"""
import re, json

SRC = 'site/assets/index-BoXrfYAS.js'
OUT = 'products_full.json'

data = open(SRC, encoding='utf-8', errors='ignore').read()
start = data.index('productCenter:{')
end = data.index('aboutUs:', start)
region = data[start:end]

# ---------- 基础解析 ----------
def match_brace(text, i):
    depth = 0
    j = i
    while j < len(text):
        c = text[j]
        if c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return j
        j += 1
    return -1

def read_string(text, i):
    j = i + 1
    buf = []
    while j < len(text):
        c = text[j]
        if c == '\\':
            buf.append(text[j:j+2]); j += 2; continue
        if c == '"':
            return ''.join(buf), j + 1
        buf.append(c); j += 1
    return ''.join(buf), j

def parse_object(text, i):
    # 支持 JS 风格：未加引号的 key（标识符）以及未加引号的值
    assert text[i] == '{'
    pairs = []
    j = i + 1
    cur_key = None
    while j < len(text):
        while j < len(text) and text[j] in ' \t\r\n':
            j += 1
        if j >= len(text):
            break
        c = text[j]
        if c == '}':
            return ('obj', pairs, j)
        if c == '{':
            child, ej = parse_object(text, j)
            if cur_key is not None:
                pairs.append((cur_key, child)); cur_key = None
            j = ej + 1
            continue
        if c == '"':
            s, nj = read_string(text, j)
            if cur_key is None:
                cur_key = s
            else:
                pairs.append((cur_key, ('str', s))); cur_key = None
            j = nj
            continue
        if c == ':':
            j += 1; continue
        if c == ',':
            cur_key = None; j += 1; continue
        # 未加引号的 key（标识符）或 value
        if cur_key is None:
            m = re.match(r'[A-Za-z_$][A-Za-z0-9_$]*', text[j:])
            if m:
                cur_key = m.group(0); j += len(cur_key); continue
            j += 1; continue
        else:
            m = re.match(r'[^,}\]]*', text[j:])
            val = m.group(0).strip()
            pairs.append((cur_key, ('str', val))); cur_key = None
            j += len(m.group(0)); continue
    return ('obj', pairs, j)

def find_object_nth(text, key, n=0):
    pat = r'(?<![A-Za-z_])' + re.escape(key) + r':\{'
    matches = list(re.finditer(pat, text))
    if len(matches) <= n:
        return None
    m = matches[n]
    i = m.end() - 1
    ej = match_brace(text, i)
    return text[i:ej+1]

def parse_obj_text(text):
    node = parse_object(text, 0)
    return node[1]  # pairs

# ---------- 工具 ----------
CODE_RE = re.compile(r'^(HM|EP|CA|BD|AGE|DMP|IPDA|MXDA|HMDA|HMWA|HMW|Benzyldimethylamine|Polyetheramine|[A-Z]{1,4}\d)')
def is_code_like(k):
    return bool(CODE_RE.match(k))

def is_prose(v):
    return len(v) > 25 or ('。' in v) or ('，' in v and len(v) > 30)

FIELD_WORDS = ('外观','色度','环氧当量','粘度','总氯','无机氯','可水解氯','水份','英文名','化学名',
               '分子式','CAS','缩写','主要特性','主要用途','应用','特性','活泼氢当量','溶解性','熔点',
               '包装','储存','备注','含量','密度','pH','闪点','沸点','分子量','纯度','状态','颜色',
               '气味','比重','折射率','酰胺值','胺值','含水率','pH值','相对密度','凝固点','沸点','灰分')
SECTION_HEADERS = ('技术指标','项目','单位','规格','主要应用领域','主要特性','主要用途','应用','特性',
                  '基本信息','理化指标','质量指标','典型值','检测方法')
def is_field_label(v):
    if len(v) > 12: return False
    if v.endswith('：') or v.endswith(':'): return False
    if v in SECTION_HEADERS: return False
    if any(w in v for w in FIELD_WORDS): return True
    if re.fullmatch(r'[一-鿿]{1,8}', v): return True
    return False

def is_section(k, v):
    if k.endswith('Content') or k.endswith('Advantages'): return True
    if v.endswith('：') or v.endswith(':'): return True
    return False

SECTION_KEY_RE = re.compile(
    r'(Coatings|Materials|Field|Engineering|Adhesives|Encapsulation|Ornaments|Blades|'
    r'Equipment|Transportation|Insulation|Arts|Crystal|Simulated|Packaging|Specifications|'
    r'MainApplication|Electronic|Construction|Industrial|Current|LED|Highperformance|Carbon|'
    r'Vacuum|Hightemperature|Solventfree|InnerWalls|Composite|WindPower|Sports|Marine|'
    r'Powder|Tile|Resin|Anticorrosion|Pipeline|Tank|Offshore|Advantages|Application|'
    r'Introduction|Content|Fields|Information|Overview|Description|Properties|Usage|'
    r'Performance|Features|Advantage|Note|Notes|Pictures|Image|Images|Video)'
)
def is_section_key(k):
    return bool(SECTION_KEY_RE.search(k))

def is_header_value(v):
    if v.endswith('：') or v.endswith(':'):
        return True
    if ('：' in v or ':' in v) and len(v) < 30:
        return True
    if re.match(r'^[0-9]+[.、]', v):
        return True
    return False

def is_product_key(K, V, keyset):
    if K.endswith('Content') or K.endswith('Advantages') or K.endswith('ContentZh') or K.endswith('ContentEn'):
        return False
    if is_section_key(K):
        return False
    # 模式A：代码型 key + 直接描述
    if is_code_like(K) and is_prose(V) and V.startswith(K):
        return True
    # 模式B：KEY + KEYContent 且 value 非章节标题
    if ((K + 'Content') in keyset or (K + 'ContentZh') in keyset) and not is_header_value(V):
        return True
    return False

def catZh_key_for(catZh):
    for k, v in cat_map.items():
        if v == catZh: return k
    return None

# ---------- 提取产品中心分类 ----------
pc_pairs = parse_obj_text(region[region.index('{'):])
cat_map = {}
for (k, child) in pc_pairs:
    if child[0] == 'str':
        cat_map[k] = child[1]

products = []

def collect_specs(pairs, start_idx):
    """从 start_idx 开始，向前扫描收集 (label, value) 规格对，遇到正文/章节则停止。"""
    labels, values = [], []
    i = start_idx
    while i < len(pairs):
        K, child = pairs[i]
        if child[0] != 'str':
            break
        V = child[1]
        if is_section(K, V) or is_prose(V):
            break
        if V in SECTION_HEADERS:   # 表格表头（技术指标/项目/单位/规格）不是数据
            i += 1
            continue
        if is_field_label(V):
            labels.append(V)
        else:
            values.append(V)
        i += 1
    n = min(len(labels), len(values))
    return [{'label': labels[t], 'value': values[t]} for t in range(n)]

def process_container(catZh, pairs):
    keyset = {k: (v[1] if v[0]=='str' else '') for (k, v) in pairs}
    i = 0
    while i < len(pairs):
        K, child = pairs[i]
        if child[0] != 'str':
            i += 1
            continue
        V = child[1]
        if not is_product_key(K, V, keyset):
            i += 1
            continue
        is_product = True
        desc = ''
        if (K + 'Content') in keyset or (K + 'ContentZh') in keyset:
            desc = keyset.get(K + 'Content') or keyset.get(K + 'ContentZh') or ''
        elif is_prose(V) and (V.startswith(K) or is_code_like(K)):
            desc = V
        if is_product:
            name = V if not is_code_like(K) else (keyset.get(K) or K)
            specs = collect_specs(pairs, i + 1)
            products.append({
                'key': K,
                'name': name,
                'description': desc,
                'specs': specs,
                'category': catZh_key_for(catZh),
                'category_zh': catZh,
            })
        i += 1

# 遍历每个分类
for catKey, catZh in cat_map.items():
    cat_obj_text = find_object_nth(region, catKey, 0)
    if not cat_obj_text:
        continue
    cat_pairs = parse_obj_text(cat_obj_text)
    cat_keyset = {k: (v[1] if v[0]=='str' else '') for (k, v) in cat_pairs}
    for (subKey, subChild) in cat_pairs:
        if subChild[0] == 'obj':
            process_container(catZh, subChild[1])
            continue
        subVal = subChild[1]
        # 是否存在同名产品容器对象？
        cont_text = find_object_nth(region, subKey, 0)
        if cont_text:
            process_container(catZh, parse_obj_text(cont_text))
            continue
        # 直接产品（KEY + KEYContent）
        contentKey = subKey + 'Content'
        if contentKey in cat_keyset and not is_header_value(subVal):
            products.append({
                'key': subKey, 'name': subVal,
                'description': cat_keyset.get(contentKey, ''),
                'specs': collect_specs(cat_pairs, cat_pairs.index((subKey, subChild)) + 1),
                'category': catKey, 'category_zh': catZh,
            })
        elif is_prose(subVal) and is_code_like(subKey) and subVal.startswith(subKey):
            products.append({
                'key': subKey, 'name': subKey,
                'description': subVal, 'specs': [],
                'category': catKey, 'category_zh': catZh,
            })

# 去重
dedup = {}
for p in products:
    uid = p['category_zh'] + '|' + p['key']
    if uid not in dedup:
        dedup[uid] = p
products = list(dedup.values())

# ---------- 英文描述/名称（第二次出现）----------
def get_en(catKey, prod):
    cat_obj_text = find_object_nth(region, catKey, 1)
    if not cat_obj_text:
        return None, None
    cat_node = parse_object(cat_obj_text, 0)
    keyset = {}
    def walk(node):
        if node[0] == 'obj':
            for (k, c) in node[1]:
                if c[0] == 'str':
                    keyset[k] = c[1]
                else:
                    walk(c)
    walk(cat_node)
    name_en = keyset.get(prod['key'])
    desc_en = keyset.get(prod['key'] + 'Content') or keyset.get(prod['key'] + 'ContentEn')
    return name_en, desc_en

for p in products:
    ne, de = get_en(p['category'], p)
    p['name_en'] = ne
    p['description_en'] = de

# ---------- 清理 ----------
NOISE = ('主要应用领域','技术指标','项目','单位','规格','基本信息')
cleaned = []
for p in products:
    specs = []
    for s in p.get('specs', []):
        lab = (s.get('label') or '').strip()
        val = (s.get('value') or '').strip()
        if not lab or not val: continue
        if lab in NOISE: continue
        if lab == val: continue
        specs.append({'label': lab, 'value': val})
    p['specs'] = specs
    if not p['description'] and not specs and len(p['name']) > 30:
        continue
    cleaned.append(p)
products = cleaned

cats = {}
for p in products:
    cats[p['category_zh']] = cats.get(p['category_zh'], 0) + 1
print('TOTAL', len(products))
print(json.dumps(cats, ensure_ascii=False))
json.dump(products, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('written', OUT)
