// D’APRÈS / Tides II. Preview the isolated C1/C3 fixture without a
// running audio context. The WASM independently runs FactoryTest::Calibrate.
const f=Math.fround
export function tide2Scale(low,high){
 if(!Number.isInteger(low)||low<800||low>1200||!Number.isInteger(high)||high<2800||high>3200)return null
 let filtered=0
 function settle(mv){
  const adc=f(f(.428)-f(f(mv/1000)*f(.2)))
  const x=Math.trunc(adc*32768)/32768
  for(let i=0;i<256;i++)filtered=f(filtered+f(f(.2)*f(x-filtered)))
  return filtered
 }
 const a=settle(low),b=settle(high)
 const scale=f(24/f(b-a)),offset=f(36-f(b*scale))
 return {a,b,scale,offset,ok:scale> -65&&scale< -55}
}
export const validTide2Trim=t=>Array.isArray(t)&&t.length===2&&!!tide2Scale(t[0],t[1])?.ok
