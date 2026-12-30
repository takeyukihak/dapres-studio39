"""Package the seven Imprint plates and native signal readers for QuickJS."""
from pathlib import Path
P=Path(__file__).resolve().parent
def src(name):
    return (P/'plates'/(name+'.js')).read_text(encoding='utf8')
def scope(name,s):
    return 'const {'+name+'}=(()=>{\n'+s.replace('export ','')+'\nreturn {'+name+'}})();\n'
def edit(s,old,new):
    assert s.count(old)==1,old
    return s.replace(old,new)
art='"use strict";\n'
for name,mod in [('voices','voice'),('circuit','circuit'),('rhythm','rhythm')]:
    s=src('print-'+name)
    if name=='rhythm':
        prefix=' const nx=small?128:192'
        s=edit(s,prefix,' if(c.contours){const paths=c.contours(w,h,f,small);maps.set(c,{w,h,wear:f.slice(0,96),paths});return paths}\n'+prefix)
        s=edit(s,'small?9:13,R,small?2.4:3.65','(small?9:13)*(f[85]?(.4+f[84]):1),R,small?2.4:3.65')
    art+=scope(name,s)+scope(mod+'Meter,'+mod+'Label',(P/(name+'.js')).read_text())
art+=scope('first',src('print-openings'))
v=src('imprint-view')
s=v[v.index('const yellow='):v.index('function start(')]+v[v.index('function page('):v.index('// The index')]
s=edit(s,'if(proof)return','if(proof)return\n  if(!opening)str=label(n,str,state)')
s+=v[v.index('function drawContacts'):v.index('function cursor(')].replace(' cursor(c,w,h,s,cx,cy)','').replace("'Imprint'","'Slack'")
s+=v[v.index('const sineTable='):v.index('// Two sums.')]
s=edit(s,"'At strike   /   '","(opening?'At strike   /   ':'Previous   /   ')")
art+=s
u=src('inflection-view')
art+=scope('atlas,Curve',src('inflection-core').split('export class Generator')[0]+u[u.index('const blue='):u.index('function pen(')]+u[u.index('const X='):u.index('export class Display')])
art+=(P/'readout.js').read_text()
assert ')S39"' not in art
(P/'Art.inc').write_text('static const char drawing[] = R"S39('+art+')S39";\n')
