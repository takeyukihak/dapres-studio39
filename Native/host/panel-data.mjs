// Fixed host parameter ranges survive all program changes. These values
// describe the panel and must never be written back to host automation.
import {catalog,settings} from './studio/catalog.js'
import {banks,candidates,choose} from './studio/firmware.js'
import {options,initial} from './studio/variations.js'
import {streamsLabels} from './studio/streams.js'
import fs from 'node:fs'
let text='// node panel-data.mjs. UI only.\n'
let seen=0
for(const [ix,r] of catalog.entries()){
 const n=ix+1
 if([4,17].includes(n))continue
 const [id,title,desc,names,original,models]=r, p=settings(r)
 let patches=models.split('|').map((_,i)=>({k:'base',i})), late=[]
 for(const k of candidates[id]||[])banks[k].modes.forEach((_,i)=>(['bribe','superstage','restrung','renaissance','padbangers','dub'].includes(k)?late:patches).push({k,i}))
 for(const name of options[id]||[])patches.push({k:'study',i:p.mode})
 patches.push(...late)
 text+='case '+n+': {\n'
 for(const [j,{k,i}] of patches.entries()){
  const raw=k!=='base'&&k!=='study'
  const group=raw?banks[k].label:k==='base'?title:'Studies'
  let main=names.split(','),mask='11111',extra=[],defaults=[],limits=[]
  if(raw){
   mask=n===6?'00001':'00000'
   const bank=banks[k];defaults=bank.defaults.slice()
   limits=bank.labels.map((_,i)=>bank.limits[i]||0)
   if(k==='warps'&&i===0)extra=['X position','Y position','LFO rate','LFO depth','Room size']
   if(k==='warps'&&i===7)extra=['Rate','Time','Feedback','Dry / wet','Delay type']
   if(k==='peaks'){
    const adsr='Attack|Decay|Sustain|Release', steps='Step 1|Step 2|Step 3|Step 4',fm='Rate|Shape|FM rate|FM depth',mod='Rate|Shape|Shape rate|Shape depth'
    const controls=[adsr,'Rate|Shape|Parameter|Phase','Level|Shape|Parameter|Phase','Pitch|Punch|Tone|Decay','Pitch|Tone|Snappy|Decay','Pitch|Decay|Pitch random|Decay random','Pitch|FM depth|Decay|Noise','Initial delay|Duration|Delay|Repeats','Acceptance|Repeat chance|Delay|Delay random',steps,'Tone|Transition|Noise|Distortion','Rate|P0|P1|P2',adsr,adsr,adsr,'Attack|Decay|Level random|Decay random','Gravity|Loss|Amplitude|Velocity','Tone|Decay|Pitch random|Hit random','Pitch|Snappy|Pitch random|Hit random','Probability|Span|Length|Divider',steps,fm,fm,mod,mod,'Pitch ratio|Shape|Shape rate|Shape depth'][i].split('|')
    extra=['A','B'].flatMap(tag=>controls.map(c=>tag+'  '+c))
   }
   if(k==='bribe'&&i<2)extra[12]='-'
   if(k==='beads'&&i>0)extra=['Position','Damping','Strike','-','-','-','-','Amount']
  }else{
   if(k==='study')defaults=initial().values
   if(n===3&&k==='study')mask='01001'
   if(n===6&&i>=4)main[0]=i===4?'Phase':'Frequency'
   if(n===8&&k==='study')mask='00111'
   if(n===8&&i===1)main=['Length I','Length II','Density','Length III',main[4]]
   if(n===12){
    mask=['11101','10001','00001','11101','11111'][i]
    if(i===3)main=['LFO rate','Shape','Shape spread','',main[4]]
    if(i===4)main=['Gain I','Gain II','Gain III','Gain IV',main[4]]
   }
   if(n===13)main=[...streamsLabels(i),main[4]]
   if(n===20)mask=i===2?'11001':'11101'
   if(n===25)mask='10011'
   if(n===26)mask='01101'
   if(n===27)mask='10001'
  }
  const tempo=({1:j===136,2:j===91,5:j!==4,7:j<4||j>=30,8:j>=2,9:j===8,10:j===6,11:j>=5&&j<=14||j===33,12:[0,2,5,6,7,8].includes(j),13:j>=4&&j<=7||j>=14&&j<=17,14:j===48,15:[8,10].includes(j),16:j<4||j===15,18:j<=3||j>=9&&j<=16,22:true,25:true,28:true})[n]||false
  const note=({5:j<4||j>=5&&j<=13,6:[9,10,12,13,14,16,23].includes(j),12:j>=7})[n]||false
  const freeze=n===5&&(j<5||j>=13)
  const list=a=>'{'+a.map(v=>JSON.stringify(v)).join(',')+'}'
  const newDefaults=defaults.slice()
  if(k==='peaks'){choose(p,k,i);newDefaults.splice(0,8,...p.firmware.values);if(i===19)newDefaults[3]=newDefaults[7]=0}
  const str=[JSON.stringify(group),raw,tempo,note,freeze,list(main.map((a,i)=>mask[i]==='1'?a:'')),list(Array.from(extra,x=>x||'')),list(defaults),list(newDefaults),list(limits)].join(',')
  if(!text.endsWith('return {'+str+'};\n'))text+='if(index<='+j+')return {'+str+'};\n'
  else text=text.replace(/if\(index<=\d+\)(?=return [^\n]*\n$)/,'if(index<='+j+')')
  seen++
 }
 text+='break;}\n'
}
if(seen!==674)throw Error(seen)
fs.writeFileSync('PanelData.inc',text)
