// SPDX-License-Identifier: AGPL-3.0-only
// Regenerate with node single-data.mjs /path/to/Native. The editor follows
// the JUCE parameter IDs and the same per-program visibility as Panel.h.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const root=process.argv[2]
if(!root)throw Error('Specify the Native source directory')
const lines=file=>readFileSync(resolve(root,'host',file),'utf8').trim().split(/\r?\n/)
const parse=s=>JSON.parse(s.replaceAll('{','[').replaceAll('}',']').replace(/([\d.])f(?=[,\]])/g,'$1'))
const products={}
for(const line of lines('catalogue.inc')){
 const [,id,raw]=line.match(/^case (\d+):return (.*);$/)
 const [title,desc,,,,,,,entries]=parse(raw)
 products[id]={title,desc,routes:[],controls:entries.map(([,extra])=>extra)}
}
let kind=0
for(const line of lines('PanelData.inc')){
 const match=line.match(/^case (\d+):/)
 if(match)kind=+match[1]
 const r=line.match(/^if\(index<=(\d+)\)return (.*);$/)
 if(!r)continue
 const [group,raw,tempo,note,freeze,main,labels,prior,current,limits]=parse(r[2])
 products[kind].routes.push({end:+r[1],group,raw,tempo,note,freeze,main,labels,prior,current,limits})
}
for(const p of Object.values(products)){
 if(p.routes.at(-1).end+1!==p.controls.length)throw Error(p.title)
 const indexed=p.controls.map(x=>JSON.stringify(x))
 p.lists=[...new Set(indexed)]
 p.controls=indexed.map(x=>p.lists.indexOf(x))
 p.lists=p.lists.map(x=>JSON.parse(x))
}
writeFileSync(new URL('./single-data.js',import.meta.url),'// SPDX-License-Identifier: AGPL-3.0-only\n// From host/PanelData.inc and host/catalogue.inc with single-data.mjs.\nexport const products='+JSON.stringify(products,null,0)+'\n')
