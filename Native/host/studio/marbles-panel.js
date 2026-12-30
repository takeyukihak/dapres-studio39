// Control laws for the alternate pots and T rate. See marbles/cv_reader.cc,
// marbles/ui.cc, marbles/marbles.cc and random/t_generator.cc.
export const dividers=[64,48,32,24,16,12,8,6,4,3,2,1]
const code=t=>Math.trunc(Math.fround(Math.fround(t)*255))
export const byteValue=t=>code(t)/256
export const divider=t=>dividers[code(t)*12>>8]
export const rateFor=p=>p.extras[24]===1?120*p.extras[25]-60:12*Math.log2(p.bpm/(p.extras[22]?120:60))
export const periodFor=p=>48000/([.5,2,8][p.extras[10]]*2**(rateFor(p)/12))
export function applyPanel(p,m,k){
 const e=p.extras
 if(e[24]!==1)return
 m[k+5]=byteValue(e[5]);m[k+6]=byteValue(e[6])
 m[k+11]=divider(e[26])
 for(let i=16;i<=18;i++)m[k+i]=byteValue(e[i])
}
export function panelLabel(i,v){
 if(i===25)return +(120*v-60).toFixed(2)+' st'
 if(i===26)return '÷ '+divider(v)
 if(i===5||i===6||i>=16&&i<=18)return code(v)+' / 256'
}
export function frontPanel(p,c){
 if(p.id!=='marbles'||p.extras[24]!==1)return null
 const i=c.key==='bpm'?25:c.key==='e11'?26:Number(c.key?.replace(/^e/,''))
 if(![5,6,16,17,18,25,26].includes(i))return null
 return {min:0,max:1,step:.0001,read:()=>p.extras[i],write:t=>p.extras[i]=t,format:t=>panelLabel(i,t),
  detail:i===25?'Normal range is 2 Hz at the centre. Turn one tenth of the dial to double the frequency.':i===26?'Twelve firmware ratios, from one in 64 to every cycle.':'The firmware stores an eight-bit pot code and divides by 256.'}
}
