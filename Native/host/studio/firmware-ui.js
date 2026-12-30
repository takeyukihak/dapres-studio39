import {readDX,voiceDX} from './dx-bank.js'
import {bribeLabels,banks,candidates,choose} from './firmware.js'
let owner,stamp
export function panel32(p,send){
 const box=document.getElementById('firmware')
 if(!box)return
 const keys=candidates[p.id],s=p.firmware
 box.hidden=!keys
 if(!keys)return
 const t=[s?.key,s?.mode,p.original].join('/')
 if(owner===p&&stamp===t)return
 owner=p;stamp=t;box.replaceChildren()
 function el(tag,parent,text=''){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e}
 const b=banks[s?.key]
 const title=el('summary',box,'Alternate DSP   ·   '+(s?(p.original?'Bypassed':b.label+' / '+b.modes[s.mode]):'Studio'))
 if(s){
 const lamp=el('span',title);lamp.id='altLamp';lamp.setAttribute('aria-hidden','true')
 }
 const grid=el('div',box);grid.className='variation-fields'
 function select(name,options,index,fn){
 const a=el('select',el('label',grid,name));options.forEach(v=>el('option',a,v));a.selectedIndex=index
 a.onchange=()=>{fn(a.selectedIndex);send()}
 }
 select('Engine',['Studio',...keys.map(k=>banks[k].label)],keys.indexOf(s?.key)+1,i=>choose(p,keys[i-1]))
 if(!s)return
 select('Mode',b.modes,s.mode,i=>choose(p,s.key,i))
 if(s.key==='dub')el('p',box,'Internal clock or incoming triggers. Pattern reseeds the sequence. Set density and length from 0 to 15 for 1 to 16 steps. The root follows notes in C minor. Both channels carry audio. AUX pitch CV is omitted.')
 if(s.key==='padbangers')el('p',box,'Mode 0 follows notes, 1 plays a 16-step pattern, 2 runs Turing (length 1–8). Scales 0–7: off, Phrygian, Dorian, minor, minor pentatonic, harmonic minor, minor seventh, chromatic. Filters 0–5: LPG, ladder, acid, high pass, LP/HP, comb. External trigger uses incoming note events.')
 if(s.key==='superstage')el('p',box,'Chord selects mono, major, minor, diminished, fifth or two clusters. Chorus selects off, slow, mid, fast or clear. Reverb selects off, room or hall.')
 if(s.key==='restrung')el('p',box,'Record first, then engage Freeze. Each clock step spans a sixteenth. Size below one third reverses slices. The bar selection sets the maximum loop length.')
 if(s.key==='bribe')el('p',box,['All lanes follow clock 1. Each slider sets one of 15 ratios. Phase runs from 0 to 270 degrees.','Odd lanes follow left audio, even lanes follow right. Use Freeze to hold all six. Gain settings 0–3 multiply sensitivity by 1, 2, 4 or 8.','Click any boundary to start a new group. The first output carries the envelope, the other outputs indicate active segments.'][s.mode])
 if(s.key==='bribe'&&s.mode===2){
 for(let i=0;i<5;i++){
 const a=el('button',grid)
 const update=()=>{const split=!!(s.values[12]&(1<<i));a.textContent=(i+1)+(split?'  |  ':'  —  ')+(i+2);a.setAttribute('aria-pressed',String(!split))}
 update();a.onclick=()=>{s.values[12]^=1<<i;update();send()}
 }}
 let syncVoice
 if(s.key==='overcast'&&s.mode>=4){
 const group=el('div',box);group.className='variation-fields dx-bank'
 const info=el('p',box);info.setAttribute('role','status')
 const file=el('input',el('label',group,'Import DX7 bank'))
 file.type='file';file.accept='.syx';file.setAttribute('aria-label','Import DX7 bank')
 const sl=el('select',el('label',group,'Import into'))
 const source=el('select',el('label',group,'Active bank'))
 const voices=el('select',el('label',group,'DX7 voice'))
 for(const field of [sl,source,voices])field.setAttribute('aria-label',field.parentElement.firstChild.textContent)
 for(let i=1;i<=3;i++)el('option',sl,'User '+i)
 sl.selectedIndex=s.dx? s.dx-1:Math.max(0,(p.dxBanks||[null]).indexOf(null))
 const save=el('button',group,'Export .syx')
 function refresh(){
 source.replaceChildren();el('option',source,'Factory')
 for(let i=0;i<3;i++)el('option',source,'User '+(i+1)+(p.dxBanks?.[i]?'':' · empty')).disabled=!p.dxBanks?.[i]
 source.selectedIndex=s.dx||0
 const data=p.dxBanks?.[s.dx-1]
 save.disabled=!data;voices.replaceChildren()
 for(let i=0;i<32;i++)el('option',voices,data?voiceDX(data,i):String(i+1).padStart(2,'0'))
 voices.selectedIndex=Math.min(31,Math.floor(s.values[3]*32))
 }
 refresh()
 source.onchange=()=>{s.dx=source.selectedIndex;refresh();send()}
 voices.onchange=()=>{s.values[3]=(voices.selectedIndex+.5)/32;stamp=null;send()}
 file.onchange=async()=>{
 const f=file.files[0],idx=sl.selectedIndex
 if(!f)return
 file.value=''
 try{
 if(f.size!==4104)throw Error('Expected a 4,104-byte DX7 bulk dump.')
 const data=readDX(new Uint8Array(await f.arrayBuffer()))
 if(!file.isConnected||p.firmware!==s)return
 if(p.dxBanks?.[idx]&&!confirm('Replace all 32 voices in User '+(idx+1)+'?'))return
 p.dxBanks??=[null,null,null];p.dxBanks[idx]=data;s.dx=idx+1
 refresh();info.textContent='User '+s.dx+' · 32 voices loaded. Save in Studio to keep this bank.';send()
 }catch(err){info.textContent=err.message}
 }
 save.onclick=()=>{
 const data=p.dxBanks?.[s.dx-1];if(!data)return
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([Uint8Array.from(data,c=>c.charCodeAt(0))]))
 link.download='Frost-User-'+s.dx+'.syx';link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),2000)
 }
 info.textContent='Load a local 32-voice .syx file into a user slot. Save keeps all three banks on this device.'
 syncVoice=refresh
 }
 const names=s.key==='bribe'?bribeLabels(s.mode):s.key==="beads"&&s.mode?["Position","Damping","Strike",null,null,null,null,"Amount"]:s.key==='supercell'&&s.mode===6?'Position|Size|Size modulation|Slice modulation|Probability|Clock division|Pitch mode|Distortion|Reverse|Quality|Slice'.split('|'):b.labels
 names.forEach((name,i)=>{
 if(!name||s.key==="bribe"&&i===12)return
 if(i===10&&s.key==='supercell'&&s.mode!==6)return
 const l=el('label',grid,name),v=el('output',l),a=el('input',l)
 const d=b.limits[i]?1:100
 a.type='range';a.min=0;a.max=b.limits[i]||100;a.value=v.value=Math.round(s.values[i]*d)
 if(s.key==='marbles'&&i===3){
 l.textContent='RAM slot'
 for(const [j,action] of ['Save','Load','Reset'].entries()){
 const button=el('button',l,action)
 button.onclick=()=>{s.values[3]=j+1;send();setTimeout(()=>{s.values[3]=0;send()},70)}
 }
 return
 }
 a.oninput=()=>{s.values[i]=a.value/d;v.value=a.value;if(i===3)syncVoice?.();send()}
 })
 el('p',box,'The alternate engine drives the monitor. Use its controls here. Main panel diagrams and memory remain tied to Studio. Changing mode resets these controls.'+(s.key!=='superstage'&&['frames','stages','peaks','marbles','grids','branches'].includes(p.id)?' Control signals are auditioned on sine carriers.':''))
}
