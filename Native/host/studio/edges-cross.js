// D’APRÈS · Edges v20, SW2 and SW3. GPL-3.0-or-later.
// N$48 (timer I, before Level) or GND feeds both XOR switches.
// IC6 and IC8 are independent 74AHC1G86 gates, ahead of AC coupling.
// See edges-cross-notes.txt for the net list and Studio normalization.
const charge=-Math.expm1(-1/(48000*10000*10e-6))
const clamp=(x,end)=>Math.max(0,Math.min(x,end))

// Integrate two binary PWM streams before sampling. With the timer's
// highest rate below 0.27 turns/frame, a segment can only contain the
// end of the current positive pulse and the next one. The two spans are
// [0, a] and [b, c] in frames. A closed gate sets compare to zero.
function xorSpan(length,pa,ta,ha,pb,tb,hb){
 const a=clamp((ha-pa)*ta,length)
 const b=clamp((1-ha-pa)*ta,length)
 const c=clamp((1+ha-pa)*ta,length)
 const d=clamp((hb-pb)*tb,length)
 const e=clamp((1-hb-pb)*tb,length)
 const f=clamp((1+hb-pb)*tb,length)
 const overlap=Math.min(a,d)+Math.max(0,Math.min(a,f)-e)+
  Math.max(0,Math.min(c,d)-b)+Math.max(0,Math.min(c,f)-Math.max(b,e))
 return clamp(a+c-b+d+f-e-2*overlap,length)
}

// Call after run(), before sampling the four planes. q is in float words.
// Preserve each block's last phase even in bypass for a switch change on sync.
export function edgesCross(s,q){
 const tr=s.edgesTrace,e=s.p.extras,m=s.mem
 const st=s.edgesCrossState??=new Float64Array(6)
 const switches=(e[16]>=.5?1:0)|(e[17]>=.5?2:0)
 for(let ch=1;ch<=2;ch++){
  const bit=1<<(ch-1)
  if(!(switches&bit))continue
  let pa=st[0],pb=st[ch],dc=st[ch+2]
  const level=s.p.v[ch]
  for(let i=0;i<48;i++){
   const a=i*32,b=a+8*ch
   const ta=tr[a+5],tb=tr[b+5]
   const ha=tr[a+4]*tr[a+3]*.5,hb=tr[b+4]*tr[b+3]*.5
   if(i===0&&!(st[5]&bit)){
    // Prime the capacitor at expected DC. Locked pulses have exact overlap.
    dc=pa===pb&&ta===tb&&!(ch===1&&e[12])?2*Math.abs(ha-hb):2*(ha+hb-4*ha*hb)
   }
   let high
   if(ch===1&&tr[b+6]){
    // A timer-I top reset II inside this frame. Its end phase contains
    // only the duration since that edge. Split at the true fractional reset.
    const after=clamp(tr[b+2]*tb,1)
    high=xorSpan(1-after,pa,ta,ha,pb,tb,hb)+xorSpan(after,.5,ta,ha,0,tb,hb)
   }else high=xorSpan(1,pa,ta,ha,pb,tb,hb)
   const ac=high-dc
   dc+=charge*ac
   m[q+96*ch+i]=2*level*ac
   pa=tr[a+2]
   pb=tr[b+2]
  }
  st[ch+2]=dc
 }
 for(let ch=0;ch<3;ch++)st[ch]=tr[47*32+8*ch+2]
 st[5]=switches
}
