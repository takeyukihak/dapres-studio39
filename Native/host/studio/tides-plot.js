// The panel sweep reads only the words actually transmitted by the DAC.
// Index by program phase so a packet boundary never connects unrelated lines.
export class TidesPlotTrace{
 constructor(period){
  this.x=new Float32Array(period)
  this.y=new Float32Array(period)
  this.pen=new Int8Array(period)
  this.mode=this.phase=this.pc=0
 }
 record(s,k){
  const r=s.tidesPlotTrace,i=3*k
  if(!r||!r[i+2]){this.mode=0;return}
  if(!this.mode||!r[i])this.pen.fill(0)
  this.mode=r[i+2];this.phase=Math.abs(r[i]);this.pc=r[i+1]
  if(!this.phase)return
  const j=this.phase-1
  this.x[j]=s.tidesOutputs[96+k]
  this.y[j]=s.tidesOutputs[144+k]
  this.pen[j]=r[i]<0?-1:1
 }
}

// The first release of either panel switch leaves UI_MODE_PAQUES and
// consumes the event. Mode and Range retain their previous values.
export function exitPlotter(p,key){
 if(p.id!=='tides'||p.extras[10]===4||!p.extras[10]||!p.extras[16]||key!=='e0'&&key!=='mode')return false
 p.extras[16]=0
 return true
}
