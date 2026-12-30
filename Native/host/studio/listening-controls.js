// D’APRÈS · GPL-3.0-or-later. The blue normal and the headphone return
// observe different parts of the patch and can be switched independently.
import {complementMask} from './complement.js'
import {stereoReturn} from './endpoints.js'

export function showReturn(el,p,voice=false){
 const offered=stereoReturn(p)&&!voice
 el.hidden=!offered
 el.setAttribute('aria-pressed',String(offered&&!!p.binaural))
 el.title='Move the stereo output around you on headphones. WAV includes the listening position and its path.'
}

export function showComplement(el,p,edges=[],key=null){
 if(!el)return
 el.hidden=p?.id!=='veils'
 if(el.hidden)return
 const {inputs,patched}=p.wires
 const connected=inputs.map(Boolean), cuts=patched.slice()
 for(const e of edges){
  if(key===null||e.to===key){
   const target=key===null?e?.target:e.input
   if(target?.startsWith('jack:'))connected[Number(target.slice(5))]=true
  }
  if(key!==null&&e.from===key)cuts[+e.out]=1
 }
 const mask=complementMask(connected,cuts)
 const active=!!p.complement&&!p.original
 el.disabled=!!p.original
 el.title='A shared sum and one CV cable let two inputs trade gain. Patch the second CV or split the sum to release the pair.'
 el.setAttribute('aria-pressed',String(active))
 el.dataset.linked=String(active&&mask!==0)
 const state=el.lastElementChild
 const names=['I','II','III','IV']
 state.textContent=p.original?'Extension off':!active?'':!mask?'Waiting for one CV':
  'CV '+names.filter((v,i)=>mask&(1<<i)).join(' + ')
 el.setAttribute('aria-label','Complement'+(state.textContent?' · '+state.textContent:''))
}
