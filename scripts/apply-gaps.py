#!/usr/bin/env python3
"""Apply design/copy/{id,ms,ar}-gaps.json to lib/i18n.ts (exact key, same language dictionaries). Re-runnable."""
import json, re, sys
ROOT='/home/tito/buiildgood'
P=ROOT+'/waqt-sanctuary/artifacts/waqt/lib/i18n.ts'
s=open(P,encoding='utf-8').read()
lines=s.split('\n')
def blocks(lang):
    out=[]
    for name in (lang, lang+'X'):
        m=re.search(r'^const %s(:\s*\w+)?\s*=\s*\{'%name,s,re.M)
        if not m: continue
        # block ends at first line == '};' after start
        start=m.start(); end=s.index('\n};',start)
        out.append((start,end))
    return out
ph=lambda t:set(re.findall(r'\{[A-Za-z_]+\}',t))
def q(t): return "'"+t.replace('\\','\\\\').replace("'","\\'").replace('\n','\\n')+"'"
AI='٠١٢٣٤٥٦٧٨٩'
def west(t): 
    for i,c in enumerate(AI): t=t.replace(c,str(i))
    return t
applied={};skipped=[]
for lang in ('id','ms','ar'):
    gaps=json.load(open(f'{ROOT}/design/copy/{lang}-gaps.json',encoding='utf-8'))
    n=0
    for key,e in gaps.items():
        if key.startswith('_') or not isinstance(e,dict) or 'new' not in e: continue
        new=e['new']; 
        if lang=='ar': new=west(new)
        if new==e.get('old'): continue
        done=False
        for (a,b) in blocks(lang):
            seg=s[a:b]
            m=re.search(r"(^|[\s,{])(%s):\s*('(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`)"%re.escape(key),seg,re.M)
            if m:
                oldlit=m.group(3)
                oldv=oldlit[1:-1]
                if ph(oldv) and not ph(oldv)<=ph(new) and ph(oldv)!=ph(new):
                    skipped.append((lang,key,'placeholder mismatch'));done=True;break
                s=s[:a+m.start(3)]+q(new)+s[a+m.end(3):]
                n+=1;done=True;break
        if not done: skipped.append((lang,key,'key not found'))
    applied[lang]=n
open(P,'w',encoding='utf-8').write(s)
print('applied',applied);print('skipped',skipped)
