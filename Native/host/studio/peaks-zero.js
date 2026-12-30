// D’APRÈS · Duet. Live startup calibration. No settings or measurements
// are persisted here. The two accepted corrections use the old trim fields.
let next=0
const token=()=>next=next%0xffffff+1
export function zeroStart(dials){
 return {tag:token(),dials:dials.slice(),words:null,trace:null,paint:null}
}
export function zeroDial(z,k,w){
 if(z.dials[k]===w)return false
 z.dials[k]=w
 z.tag=token();z.words=null;z.paint?.()
 return true
}
export function zeroRead(z,trace,n,rack){
 if(!trace||z.trace===trace)return
 if(rack?trace[n+11]!==z.tag:trace[2]!==-z.tag||trace[10]!==-z.tag)return
 const words=rack?Array.from(trace.slice(n+12,n+16)):[trace[6],trace[7],trace[14],trace[15]]
 if(words.length!==4||words.some(w=>!Number.isInteger(w)||w<0||w>65520))return
 if(!rack&&(trace[4]!==32767+zeroOffset(words,0)||trace[12]!==32767+zeroOffset(words,1)))return
 z.trace=trace
 z.at=performance.now();z.words=words
 z.paint?.()
}
export const zeroFresh=z=>z?.words&&performance.now()-z.at<=250?z.words:null
export function zeroOffset(w,j){
 const coarse=(w[j*2]>>8)-128,fine=(w[j*2+1]>>8)-128
 return 0-(8*coarse+(fine>>1))
}
const names=['A · Coarse','A · Fine','B · Coarse','B · Fine']
export function zeroBinding(s,key){
 const z=s.zero
 if(key==='peakLayout'||key==='peakFn'){
  const reset=key==='peakLayout'
  return {selector:true,min:0,max:1,step:1,read:()=>0,write:()=>{},
   format:()=>reset?'Save + reset':'Calibration',
   detail:reset?'Release Split to save both trims, select Twin envelopes and turn Snap off.':'Power-on calibration in progress. Use Cancel to exit without writing.'}
 }
 if(!/^peakPot[0-3]$/.test(key))return
 const k=+key.at(-1)
 return {min:0,max:1,step:1/4095,read:()=>z.dials[k]/65535,
  write:x=>zeroDial(z,k,Math.max(0,Math.min(65535,Math.round(x*65535)))),
  format:x=>String(Math.round(x*65535)>>>8),
  detail:names[k]+' · Target byte. The blue display follows the accepted ADC scan.'}
}
const signed=n=>n>0?'+'+n:String(n)
export function zeroDesk(make,box,control){
 const open=control('zero','Power on · Function','Simulate holding Function at startup. Temporarily replace both jack signals with the DAC offsets.')
 const reset=control('flat','Clear trims','Return both DAC trim settings to zero. Restore can undo this change.')
 const board=make('div',box,'peaks-reference')
 Object.assign(board.style,{width:'100%',boxSizing:'border-box',minWidth:'0',backgroundColor:'#0048bd',color:'#e1e1e1',padding:'.8em',lineHeight:'1.35',fontVariantNumeric:'tabular-nums'})
 const h=make('b',board,'peaks-status')
 h.setAttribute('role','status')
 const pair=make('div',board,'peaks-zero-pair')
 Object.assign(pair.style,{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:'1em',margin:'.6em 0'})
 const bars=[0,1].map(j=>{
  const base=make('div',pair,'peaks-rail')
  const code=make('b',base,'peaks-code')
  const rail=make('div',base,'')
  Object.assign(rail.style,{height:'1px',backgroundColor:'#e1e1e1',margin:'1em 8px',position:'relative'})
  const pin=(width,height,color)=>{
   const line=make('span',rail,'')
   Object.assign(line.style,{position:'absolute',width:width+'px',height:height+'px',left:'50%',marginLeft:(-width/2)+'px',top:(-height/2)+'px',backgroundColor:color})
   return line
  }
  pin(1,18,'#e1e1e1')
  const old=pin(5,12,'#fe021e'),active=pin(7,7,'#f5ed59')
  const stats=make('div',base,'peaks-stats')
  return (p,words,z)=>{
   const trim=p.extras[j+1],value=words?zeroOffset(words,j):null
   const target=z.dials.slice(2*j,2*j+2).map(x=>x>>8).join(' / ')
   code.textContent=(j?'B':'A')+'    DAC '+(words?32767+value:'…')+'    Trim '+(words?signed(value):'…')
   old.style.left=(50+trim*50/1088)+'%'
   active.hidden=!words
   if(words)active.style.left=(50+value*50/1088)+'%'
   stats.textContent='Coarse / Fine   '+(words?(words[2*j]>>8)+' / '+(words[2*j+1]>>8):'…')+
    '    ·    Target   '+target+'    ·    Stored   '+signed(trim)
  }
 })
 const note=make('div',board,'')
 note.textContent='Yellow · current   /   Red · stored   /   White · zero. Turn knobs 1 and 2 for A, 3 and 4 for B. Press Split to save and reset both voices to Twin envelopes with Snap off. Use Save trims only to keep the current voices.'
 const keep=control('keep','Save trims only','Keep the two accepted offsets without resetting the processors.')
 const cancel=control('cancel','Cancel','Exit without changing settings.')
 let timer,previous
 return (p,s)=>{
  const z=s?.zero
  if(previous&&previous!==z){previous.paint=null;clearTimeout(timer)}
  previous=z
  open.hidden=!s||!!z
  reset.hidden=!s||!!z||!(p.extras[1]||p.extras[2])
  board.hidden=keep.hidden=cancel.hidden=!z
  if(!z)return
  const paint=z.paint=()=>{
   const words=zeroFresh(z)
   keep.disabled=!words
   h.textContent=words?'DAC zero · DSP muted · Jacks carry offset voltage':'DAC zero · Play and wait for a fresh reading.'
   for(const bar of bars)bar(p,words,z)
   clearTimeout(timer)
   if(words)timer=setTimeout(paint,Math.max(2,252+z.at-performance.now()))
  }
  paint()
 }
}

