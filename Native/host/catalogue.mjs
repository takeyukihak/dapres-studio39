import {catalog,settings} from './studio/catalog.js'
import {options,labels} from './studio/variations.js'
import {banks,candidates,bribeLabels} from './studio/firmware.js'
import fs from 'node:fs'
let rows=[],list=[];let indices=[],text='',tests=''
for(const [ix,r] of catalog.entries()){
 const n=ix+1
 if(n===4||n===17) continue
 const [id,title,desc,names,initial,modes]=r,p=settings(r),fx=[5,6,12,13,19,20,21,22,23,24,25,26,27].includes(n)
 let choices=modes.split('|').map(a=>[a,[]])
 const added=[]
 for(const k of candidates[id]||[]){
  let b=banks[k]
  for(let name of b.modes)(["bribe","superstage","restrung","renaissance","padbangers","dub"].includes(k)?added:choices).push([b.label+' / '+name,k==='bribe'?bribeLabels(b.modes.indexOf(name)).map(x=>x||'Group breaks'):b.labels])
 }
 for(const name of options[id]||[])choices.push(['Study / '+name,labels[name].split(',')])
 choices.push(...added)
 list.push([n,title,fx,choices.length]);choices.forEach(([name,controls],i)=>rows.push([n,title,i,name,controls.join(' / ')].join('\t')))
 const q=JSON.stringify
 const max=Math.max(0,...choices.map(a=>a[1].length))
 indices.push({n,title,fx,max,count:choices.length})
 text+='case '+n+':return {'+[q(title),q(desc),fx,p.mode,p.note,'{'+names.split(',').map(x=>q(x)).join(',')+'}','{'+initial.map(x=>x+'f'.replace('f',Number.isInteger(x)?'.0f':'f')).join(',')+'}',max,'{'+choices.map(([label,extra])=>'{'+q(label)+',{'+extra.map(x=>q(x)).join(',')+'}}').join(',')+'}'].join(',')+'};\n'
 tests+='{'+[n,choices.length,p.mode,p.note,'{'+initial.join(',')+'}'].join(',')+'},\n'
}
fs.writeFileSync('catalogue.inc',text);fs.writeFileSync('test.inc',tests);fs.writeFileSync('products.json',JSON.stringify(indices,null,2))

fs.writeFileSync('../Programs.tsv','ID\tProduct\tProgram (zero based)\tName\tControls\n'+rows.join('\n')+'\n')
