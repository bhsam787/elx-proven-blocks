"""Usage: python scripts/defs/extend-list.py app/widgets/defs/<type>.json 12 ["Noun"]
Extend a section's numbered item list (header "Noun N" + fields *_N) up to `upto` items.
New items copy the last item's fields: text-like defaults blank (hidden until filled), others keep the last default."""
import json, re, sys
def extend(path, upto, noun=None):
    raw = open(path, encoding='utf8').read()
    data = json.loads(raw)
    st = data['settings']
    # find last numbered group
    heads = [(i, s) for i, s in enumerate(st) if s.get('type') == 'header' and re.search(r'\s(\d+)$', s.get('content', ''))
             and (noun is None or re.sub(r'\s*\d+$', '', s['content']) == noun)]
    if not heads: return 0
    i, h = heads[-1]
    n = int(re.search(r'(\d+)$', h['content']).group(1))
    if n >= upto: return 0
    j = i + 1
    while j < len(st) and st[j].get('type') != 'header': j += 1
    fields = st[i + 1:j]
    if not fields or not all(re.search(r'_%d$' % n, f.get('id', '')) for f in fields if f.get('id')): return -1
    add = []
    for k in range(n + 1, upto + 1):
        add.append({**h, 'content': re.sub(r'\d+$', str(k), h['content'])})
        for f in fields:
            g = dict(f)
            if g.get('id'): g['id'] = re.sub(r'_%d$' % n, '_%d' % k, g['id'])
            if g.get('type') in ('text', 'textarea', 'richtext', 'inline_richtext', 'url', 'image_picker', 'video_url', 'product', 'collection'):
                g.pop('default', None)
            add.append(g)
    st[j:j] = add
    indent = 2 if '\n  "' in raw[:40] else None
    open(path, 'w', encoding='utf8', newline='\n').write(json.dumps(data, ensure_ascii=False, indent=indent) + ('\n' if raw.endswith('\n') else ''))
    return upto - n
if __name__ == '__main__':
    print(extend(sys.argv[1], int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else None))
