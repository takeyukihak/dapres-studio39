// Synchronous detector on an isolated instance of the signal model.
// Each measurement starts from rest. No audio destination is attached.
import {filterModels} from './filter-models.js'
import {shelvesModel} from './shelves-model.js'
const models={...filterModels,shelves:shelvesModel}
const N=24576,half=N/2,fs=48000
const tau=2*Math.PI
export const bins=Array.from({length:55},(_,j)=>Math.round(8*2**(j/6)))
export const frequencies=bins.map(k=>fs*k/half)
export const supportsResponse=id=>Object.hasOwn(models,id)
export function outputs(p){
 if(p.id==='ripples')return p.mode===2?['LP VCA','BP2','LP2','LP4']:['LP VCA','BP','HP']
 return models[p.id].outputs.slice()
}
export function inputCount(p){return +(p.id==='blades'||(p.id==='ripples'&&p.mode!==2))+1}
export function settingsKey(p){
 const e=Array.from(p.extras)
 if(p.id!=='shelves')e[12]=0 // a view selector
 return JSON.stringify([p.id,p.mode,Array.from(p.v),e,!!p.original])
}
export function spec(p,level=1,input=0){
 if(!supportsResponse(p.id)||![.05,.25,1,5].includes(level)||!Number.isInteger(input)||input<0||input>=inputCount(p))throw Error('Check probe level and input.')
 const {id,mode,v,extras,original}=p
 return {panel:{id,mode,v:Array.from(v),extras:Array.from(extras),original:!!original},level,input,key:settingsKey(p),outputs:outputs(p)}
}
const sine=new Float64Array(half)
const history=Array.from({length:7},()=>new Float64Array(N))
for(let i=0;i<half;i++)sine[i]=Math.sin(tau*i/half)
const dB=ratio=>ratio>0?20*Math.log10(ratio):null
export const wrap=x=>((x+180)%360+360)%360-180
export function measure(test,idx){
 const {panel:p,level,input}=test,m=models[p.id],n=test.outputs.length,k=bins[idx]
 if(!k||!m)throw Error('Unknown test point.')
 const core=m.create(),io={input:new Float64Array(m.inputs.length),connected:new Uint8Array(m.inputs.length),patched:new Uint8Array(m.outputs.length),out:new Float64Array(m.outputs.length),info:new Float32Array(4),extension:p.original?0:p.v[4],hold:false}
 io.connected[input]=1
 // For an In II test, In I is hard zero. For an In I test, leave
 // In II normalled so the first Blades stage can drive the second.
 if(input===1)io.connected[0]=1
 let phase=0
 const x=new Float64Array(n*2),y=new Float64Array(n*2),dc=new Float64Array(n)
 for(let i=-half;i<N;i++){
  const u=sine[phase]
  io.hold=i%48!==0
  io.input[input]=u*level
  core.tick(p,io)
  if(i>=0){
   const w=sine[(phase+half/4)%half],off=i>=half?n:0
   for(let j=0;j<n;j++){
    const v=io.out[j]
    x[off+j]+=u*v;y[off+j]+=w*v;dc[j]+=v;history[j][i]=v
   }
  }
  phase+=k;if(phase>=half)phase-=half
 }
 const lanes=Array.from({length:n},(_,j)=>{
  const a=(x[j]+x[j+n])*2/N,b=(y[j]+y[j+n])*2/N
  const peak=Math.hypot(a,b),gain=peak/level
  // Subtract in the time domain, not by subtracting large powers.
  // A quiet, linear channel may have almost no residual at all.
  let err=0,t=0
  const mean=dc[j]/N,trace=history[j]
  for(let i=0;i<N;i++){
   const d=trace[i]-mean-a*sine[t]-b*sine[(t+half/4)%half]
   err+=d*d
   t+=k;if(t>=half)t-=half
  }
  const rem=Math.sqrt(2*err/N)/level
  const drift=Math.hypot(x[j]-x[j+n],y[j]-y[j+n])*2/half/level
  if(!Number.isFinite(gain+rem+drift))throw Error('Nonfinite circuit response.')
  return {gain,db:dB(gain),phase:gain>1e-7?wrap(Math.atan2(b,a)*360/tau):null,residual:dB(rem),drift:dB(drift)}
 })
 return {hz:frequencies[idx],lanes}
}
export function compare(current,ref){
 if(!current||!ref)return {db:null,phase:null}
 return {db:current.db==null||ref.db==null?null:current.db-ref.db,phase:current.phase==null||ref.phase==null?null:wrap(current.phase-ref.phase)}
}
const field=n=>n==null?'':String(n)
export function csv(test,rows,lane){
 const data=['frequency_hz,gain_db,phase_deg,residual_db,drift_db,input_peak_v,input_jack,output_jack,module,mode,original,knobs,extras']
 for(const row of rows){
  const l=row.lanes[lane]
  data.push([row.hz,l.db,l.phase,l.residual,l.drift,test.level,test.input+1,lane+1,test.panel.id,test.panel.mode,+test.panel.original,'v '+test.panel.v.join('|'),'e '+test.panel.extras.join('|')].map(field).join(','))
 }
 return data.join('\n')+'\n'
}
// Measured data must match one discrete test. Never interpolate another
// unit's phase or silently substitute a different gain or revision.
export function reference(text,test,lane){
 const fail=message=>{throw Error(message)}
 if(typeof text!=='string'||text.length>65536)fail('Choose a response CSV under 64 KiB.')
 const lines=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/)
 const header=lines.shift().split(',').map(s=>s.trim())
 const cols=['frequency_hz','gain_db','phase_deg','input_peak_v','input_jack','output_jack','module','mode']
 if(new Set(header).size!==header.length||!cols.every(k=>header.includes(k)))fail('Use the headings in the exported CSV.')
 if(lines.length>frequencies.length||!lines.length)fail('Supply 1 to 55 measured points.')
 const values=new Array(frequencies.length).fill(null)
 for(const [j,l] of lines.entries()){
  const cells=l.split(',').map(v=>v.trim())
  if(cells.length!==header.length)fail('Check columns on line '+(j+2)+'.')
  const get=k=>cells[header.indexOf(k)]
  const num=k=>{
   const raw=get(k)
   if(!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(raw)||!Number.isFinite(Number(raw)))fail('Check '+k+' on line '+(j+2)+'.')
   return Number(raw)
  }
  if(get('module')!==test.panel.id||num('mode')!==test.panel.mode||num('input_peak_v')!==test.level||num('input_jack')!==test.input+1||num('output_jack')!==lane+1)fail('Module, mode, level or jack differs from this sweep.')
  const k=frequencies.indexOf(num('frequency_hz'))
  if(k<0||values[k])fail('Use each exported frequency at most once.')
  const db=get('gain_db')===''?null:num('gain_db')
  const phase=get('phase_deg')===''?null:num('phase_deg')
  if((db===null&&phase!==null)||db!==null&&Math.abs(db)>600||phase!==null&&Math.abs(phase)>360)fail('Check gain and phase on line '+(j+2)+'.')
  values[k]={db,phase:phase===null?null:wrap(phase)}
 }
 if(!values.some(v=>v&&v.db!==null))fail('Include at least one measured gain.')
 return values
}
