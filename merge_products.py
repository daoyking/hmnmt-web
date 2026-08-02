#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""合并 products_clean.json(75, 干净) 与 products_full.json(含详细环氧树脂)，
去重并过滤噪音，输出最终种子文件 products_seed.json。"""
import json, re

base = json.load(open('products_clean.json', encoding='utf-8'))
full = json.load(open('products_full.json', encoding='utf-8'))

NOISE_KEYS = {'Solid', 'Liquid', 'State', 'Powder', 'Resin', 'Overview', 'Introduction'}
NOISE_NAMES = {'固态', '液态', '固形份', '粉末', '概述', '简介'}

def is_noise(p):
    k = p.get('key', '')
    n = p.get('name', '') or ''
    if k in NOISE_KEYS: return True
    if n in NOISE_NAMES: return True
    if len(n) < 2: return True
    return False

merged = {}
# 以原始 75 条为权威基准（胺类/稀释剂/交联剂等在 75 中更干净）
for p in base:
    merged[(p.get('category_zh'), p.get('key'))] = p

# 仅补充 products_full 中「功能性树脂」分类下新增的 key（详细环氧树脂 HM128/HM127/HM170）
# 其余四类以原始 75 条为准（更干净），避免引入噪音
for p in full:
    if is_noise(p):
        continue
    if p.get('category_zh') != '功能性树脂':
        continue
    uid = (p.get('category_zh'), p.get('key'))
    if uid not in merged:
        merged[uid] = p

# 名称被塞进描述的处理：name 过长且 description 为空 -> 纠正
fixed = []
for p in merged.values():
    name = (p.get('name') or '').strip()
    desc = (p.get('description') or '').strip()
    if len(name) > 40 and not desc:
        p['description'] = name
        p['name'] = p.get('key')
    # 清理 specs 中 label/value 明显退化的行
    specs = []
    for s in p.get('specs', []):
        lab = (s.get('label') or '').strip()
        val = (s.get('value') or '').strip()
        if not lab or not val: continue
        if lab == val: continue
        if len(lab) > 30 or len(val) > 200: continue
        if lab.endswith('：') or lab.endswith(':'): continue
        if re.match(r'^\s*\d+[.、]', lab): continue
        specs.append({'label': lab, 'value': val})
    # HM126/HM901 原提取的“规格”实为应用章节标题，清除
    if p.get('key') in ('HM126', 'HM901'):
        specs = []
    p['specs'] = specs
    fixed.append(p)

# 统计
cats = {}
for p in fixed:
    cats[p['category_zh']] = cats.get(p['category_zh'], 0) + 1
print('MERGED TOTAL', len(fixed))
print(json.dumps(cats, ensure_ascii=False))
json.dump(fixed, open('products_seed.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('written products_seed.json')
