"""Compact dump of request/response schemas from Ideogram's OpenAPI document.
Usage: curl -sS -o v2.json https://developer.ideogram.ai/openapi/ideogram-api-v2.json
       python3 -I tools/spec-dump.py v2.json /v2/image/remix/ideogram-4-6 ...
Re-diff before each release: the spec drifted within two weeks twice (2026-11, 2026-12)."""
import json,sys
d=json.load(open(sys.argv[1]))
comps=d['components']['schemas']
def r(s):
    while '$ref' in s: s=comps[s['$ref'].split('/')[-1]]
    return s
def typ(s):
    s=r(s)
    if 'anyOf' in s or 'oneOf' in s:
        return ' | '.join(typ(x) for x in s.get('anyOf',s.get('oneOf')))
    t=s.get('type')
    bits=[]
    if isinstance(t,list): t='/'.join(t)
    if t=='array':
        bits.append('array<'+typ(s.get('items',{}))+'>')
        for k in('minItems','maxItems'):
            if k in s: bits.append(f'{k}={s[k]}')
    elif t=='object' and 'properties' in s:
        bits.append('object{'+', '.join(f"{k}:{typ(v)}" for k,v in s['properties'].items())+'}' + (' req='+','.join(s.get('required',[])) if s.get('required') else ''))
    else:
        bits.append(str(t)+('('+s['format']+')' if 'format' in s else ''))
    if 'enum' in s: bits.append('enum='+('|'.join(map(str,s['enum'])) if len(s['enum'])<25 else f'{len(s["enum"])} values'))
    for k in('minimum','maximum','minLength','maxLength','default','pattern','const'):
        if k in s: bits.append(f'{k}={s[k]}')
    return ' '.join(bits)
for p in sys.argv[2:]:
    op=d['paths'][p].get('post') or d['paths'][p].get('get')
    print('=====',p,'DEPRECATED' if op.get('deprecated') else '', '|', (op.get('summary') or ''))
    desc=(op.get('description') or '').replace('\n',' ')
    print('  desc:',desc[:900])
    for ct,c in op.get('requestBody',{}).get('content',{}).items():
        s=r(c['schema'])
        alts=s.get('oneOf') or s.get('anyOf')
        print('  --',ct,'required=',s.get('required'), 'ALTS' if alts else '')
        props=s.get('properties',{})
        for k,v in props.items():
            vd=(r(v).get('description') or v.get('description') or '').replace('\n',' ')
            print(f'    {k}: {typ(v)}  # {vd[:260]}')
        if alts:
            for a in alts: print('    alt:', typ(a))
        if 'allOf' in s: print('   allOf', [typ(x) for x in s['allOf']])
    for code,rr in op.get('responses',{}).items():
        if code.startswith('2'):
            for ct,c in rr.get('content',{}).items():
                s=r(c['schema'])
                print('  resp',code,ct,'req=',s.get('required'),'props=',list(s.get('properties',{}).keys()), 'alts' if ('oneOf' in s or 'anyOf' in s) else '')
