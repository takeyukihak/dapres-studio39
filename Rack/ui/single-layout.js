// SPDX-License-Identifier: AGPL-3.0-only
import {products} from './single-data.js'
import {numbers} from './ids.js'
const native={
 4:{title:'Frost',desc:'Texture processor'},17:{title:'Resonance',desc:'Resonator'},29:{title:'Inflection',desc:'Eight-point score'}
}
const mpe={mpe:['Off','On'],mpeHR:['Slide','None','Pressure','Both'],mpeNP:['Last','Low','High']}
const ids=Object.keys(numbers)
export function describe({kind,params,freshDuet}){
 const p=Object.fromEntries(params.map(t=>[t.id,t]))
 const read=id=>Math.round(p[id]?.value||0)
 const ix=kind===1&&read('dubProgram')?232+read('dubProgram'):kind===1&&read('padProgram')?136+read('padProgram'):read('mode')
 const product=products[kind]||native[kind],id=ids[kind-1],controls=new Map()
 const route=product.routes?.find(x=>ix<=x.end)
 const add=(key,name,opts={})=>{
  const param=p[key]
  if(param&&name!=='-')controls.set(key,{param,name:name||param.name,...opts})
 }
 const face=id==='shades'?'shades2':id==='veils'&&ix!==1?'veils2':id==='ripples'&&ix!==2?'ripples2':id
 const master=['bypass','level']
 if(route&&p.main0){
  for(const k of ['mode','padProgram','dubProgram'])if(p[k]?.choices?.length>1)add(k)
  route.main.forEach((name,j)=>{if(name)add('main'+j,name)})
  if(route.note&&(kind!==6||ix===23||p.alt4?.value>=1/6))add('note','Pitch (MIDI)')
  if(route.tempo){add('bpm','Tempo (BPM)');add('sync','Host tempo')}
  if(route.freeze)add('freeze')
  const dub=kind===1&&ix>=233,defaults=freshDuet?route.current:route.prior
  const extras=product.lists[product.controls[ix]]
  extras.forEach((label,j)=>{
   const key=(dub?'dub':'alt')+j,v=p[key],bins=route.limits[j]||0
   if(!v)return
   const inherited=(defaults[j]||0)*v.max/(bins||1)
   add(key,route.labels[j]||label,{inherited,bins:bins&&v.max===1?bins:0})
  })
  if(kind===14&&ix<6)for(const key of ['mpe','mpeBR','mpeMB','mpeHR','mpeNP','mpePO'])add(key,null,{choices:mpe[key]})
 }else{
  for(const t of params)if(!master.includes(t.id))add(t.id,kind===4&&t.id==='density'&&read('study')>=31?'Voice':undefined)
 }
 for(const k of master)add(k)
 return {p,ix,kind,product,id,face,route,controls}
}
// Only bind the physical parts driven by the plug-in. Unavailable jacks,
// CV attenuators and unused switches are not event targets.
export function binding({kind:n,p,ix,route:r,controls},part,blend=0){
 const key=part.key||'',k=Number(key.at(-1))
 const normalized=i=>p.main0?'main'+i:['control_a','control_b','control_c','control_d','extension'][i]
 const choice=p.model?'model':'mode'
 if(n===4)return ({freeze:'freeze',note:'pitch',v0:'position',v1:'size',v2:'density',v3:'texture',blend:['mix','spread','feedback','reverb'][blend]})[key]
 if(n===17)return ({mode:'model',v0:'structure',v1:'brightness',v2:'damping',v3:'position'})[key]
 if(key==='freeze'||key==='bpm'||key==='note')return key
 if(key==='mode'&&n===1&&ix>=24)return
 if(key==='mode'&&![10,19].includes(n))return choice
 if(n===14&&key==='e0')return choice
 if(r?.raw){
  const alt=i=>(n===1&&ix>=233?'dub':'alt')+i
  if(n===1&&/^v[012]$/.test(key))return alt(k)
  if(n===2&&/^v[01]$/.test(key))return alt(k)
  if(n===5&&ix>=14)return ({v3:'alt0',v1:'alt2',v2:'alt3',e2:'alt5'})[key]
  if(n===6&&/^v[0-3]$/.test(key))return alt(k)
  if(n===7&&/^peakPot[0-3]$/.test(key))return alt(k)
  if(n===8)return ({gridCoord0:'alt0',gridCoord1:'alt1',density0:'alt2',density1:'alt3',density2:'alt4'})[key]
  if(n===9&&/^v[01]$/.test(key))return alt(k)
  if(n===11&&/^stage[0-5]$/.test(key))return alt(k)
  if(n===11&&/^shape[0-5]$/.test(key)&&r.group==='Qiemem · Advanced')return alt(6+k)
  if(n===15&&ix<7&&/^v[0-2]$/.test(key))return alt(k)
  if(n===16)return ({e1:'alt0',v0:'alt1',e3:'alt2',v1:'alt3'})[key]
  if(n===18&&ix<9)return ({length:'alt0',v2:'alt2'})[key]
  return
 }
 if(n===3&&['e10','e8','e9'][ix]===key)return normalized(1)
 if(n===7&&/^peakPot[0-3]$/.test(key))return normalized(k)
 if(n===8)return ({gridCoord0:'main0',gridCoord1:'main1',gridCoord2:'main3',density0:'main2',density1:'main2',density2:'main2'})[key]
 if(n===11){
  if(ix===0)return ({stage0:'main0',stage1:'main1',stage3:'main2',stage4:'main3'})[key]
  if(ix>=5&&ix<15)return ({stage0:'main0',shape0:'main1'})[key]
 }
 if(n===12){
  if(ix===4&&/^frameGain[0-3]$/.test(key))return normalized(k)
  if(ix<=1||ix===5||ix===6)return ({framePosition:'main0',frameMod:'main1'})[key]
 }
 if(n===13&&/^stream[0-3]$/.test(key))return normalized(k)
 if(n===18&&key==='length')return 'main3'
 if(/^v[0-4]$/.test(key))return normalized(k)
}
