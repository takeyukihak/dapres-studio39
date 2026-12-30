// Plaits calibration words use signed converter units. Only V/oct carries
// fractions, from Ui::Poll's smoothed 4 kHz scan.
const f=Math.fround
export function pitchFit(c1,c3){
 const delta=f(f(c3/32768)-f(c1/32768))
 if(!(delta>f(-.6)&&delta<f(-.2)))return null
 const scale=f(24/delta),offset=f(12-f(scale*f(c1/32768)))
 return {scale,offset}
}
export function validPlaitsTrim(value){
 const a=value?.words
 if(typeof value?.enabled!=='boolean'||!Array.isArray(a)||a.length!==9)return false
 for(let i=0;i<9;i++){
  const v=a[i]
  if(!Number.isFinite(v)||v< -32768||v>32767||f(v)!==v||
    (i!==1&&i!==8&&!Number.isInteger(v)))return false
 }
 return !!pitchFit(a[1],a[8])
}
export function applyPlaitsTrim(s,p){
 const t=p.plaitsTrim
 const on=t?.enabled&&!p.original&&p.extras[26]>=3
 if(!s.dsp.plaitsTrim||!on&&!s.plaitsActiveTrim)return
 if(on&&s.plaitsActiveTrim&&t.words?.length===9){
  let i=0
  while(i<9&&t.words[i]===s.plaitsActiveTrim[i])i++
  if(i===9)return
 }
 if(on&&validPlaitsTrim(t)&&s.dsp.plaitsTrim(1,...t.words))s.plaitsActiveTrim=t.words.slice()
 else{s.dsp.plaitsTrim(0,0,0,0,0,0,0,0,0,0);s.plaitsActiveTrim=null}
}
const dc=new WeakMap()
export function meterSource(p,n){
 if(n===1||n===3)dc.set(p,n)
 else dc.delete(p)
}
export function meterPatch(p,key=p){
 const n=dc.get(key)
 if(!n||p.extras[26]<3)return p
 // Existing DC and Open selectors. A real virtual cable still takes priority.
 const extras=p.extras.slice()
 extras.fill(1,7,15);extras[8]=2;extras[16]=n*1000
 return {...p,extras}
}
