// SPDX-License-Identifier: AGPL-3.0-only
// The fixture uses the actual per-program control labels, visibility,
// inherited values and limits in the generated native panel metadata.
import assert from 'node:assert/strict'
import {products} from '../ui/single-data.js'
import {describe,binding} from '../ui/single-layout.js'
import {layout} from '../web/studio/hw-map.js'
import {numbers} from '../ui/ids.js'
const param=(id,value=0,max=1,min=0)=>({id,value,max,min,name:id})
const menu=(id,count,value=0)=>({...param(id,value,count-1),choices:Array.from({length:count},(_,i)=>String(i))})
const base=()=>[param('bypass'),param('level',.8)]
const bank=(id,i,limit)=>param(id+i,limit?-1:-.01,limit||1,limit?-1:-.01)
const seen=new Set()
let programs=0,bindings=0
function check(m){
 assert.equal(numbers[m.id],m.kind)
 seen.add(m.kind)
 for(const id of ['bypass','level'])assert(m.controls.has(id))
 for(const {param:p,name,inherited} of m.controls.values()){
  assert(name&&name!=='-')
  if(inherited!=null)assert(Number.isFinite(inherited)&&inherited>=0&&inherited<=p.max)
 }
 for(const part of layout(m.face)){
  if(['in','out','led','screw','slot','pad','screen'].includes(part.kind))continue
  const ctl=m.controls.get(binding(m,part))
  if(!ctl)continue
  assert(ctl.param.max>ctl.param.min)
  assert.notEqual(ctl.param.id,'bypass')
  bindings++
 }
}
for(const [key,product] of Object.entries(products)){
 const kind=+key
 const params=[...base(),menu('mode',kind===1?137:product.controls.length),param('bpm',112,280,30),param('note',52,108,12),param('freeze'),param('sync')]
 for(let j=0;j<5;j++)params.push(param('main'+j,.5))
 const extras=Math.max(...product.lists.map(v=>v.length))
 for(let j=0;j<extras;j++)params.push(bank('alt',j,kind===1&&j>=7?product.routes.at(-2).limits[j]:0))
 if(kind===1){
  params.push(menu('padProgram',97),menu('dubProgram',9))
  product.routes.at(-1).limits.forEach((limit,i)=>params.push(bank('dub',i,limit)))
 }
 if(kind===14)for(const id of ['mpe','mpeBR','mpeMB','mpeHR','mpeNP','mpePO'])params.push(param(id))
 const p=Object.fromEntries(params.map(v=>[v.id,v]))
 for(const [ix,list] of product.controls.entries()){
  p.mode.value=kind===1&&ix>=137?0:ix
  if(kind===1){
   p.padProgram.value=ix>=137&&ix<233?ix-136:0
   p.dubProgram.value=ix>=233?ix-232:0
  }
  const m=describe({kind,params,freshDuet:true})
  check(m)
  assert.equal(m.ix,ix)
  const r=m.route
  for(let i=0;i<5;i++)assert.equal(m.controls.has('main'+i),!!r.main[i])
  assert.equal(m.controls.has('bpm'),r.tempo)
  assert.equal(m.controls.has('sync'),r.tempo)
  assert.equal(m.controls.has('freeze'),r.freeze)
  assert.equal(m.controls.has('mpe'),kind===14&&ix<6)
  product.lists[list].forEach((label,j)=>{
   const c=m.controls.get((kind===1&&ix>=233?'dub':'alt')+j)
   if(r.labels[j]==='-')assert.equal(c,undefined)
   else assert.equal(c.name,r.labels[j]||label)
  })
  programs++
 }
 if(kind===1){
  p.padProgram.value=41;p.dubProgram.value=2
  assert.equal(describe({kind,params}).ix,234)
 }
}
const controls=list=>list.split(' ').map(id=>param(id,.5))
check(describe({kind:4,params:[...base(),menu('mode',4),menu('study',36),...controls('freeze position size density texture pitch spread feedback reverb scan mix')]}))
check(describe({kind:17,params:[...base(),menu('model',19,12),menu('snap',4),...controls('structure brightness damping position repeat')]}))
check(describe({kind:29,params:[...base(),...controls('sync art tempo root span h0 h1 h2 h3 h4 h5 h6 h7 t0 t1 t2 t3 t4 t5 t6 t7')]}))
assert.equal(seen.size,29)
assert.equal(programs,674)
console.log(JSON.stringify({individualPlugins:seen.size,programs,bindings}))
