// Model control laws, expressed in jack volts, track ohms and linear gain.
// A zero entry in either table means there is no user reading for that point.
const triplet=(slot,label,stops,units,max)=>stops.map((n,i)=>[slot+i,label+' · '+n+units,0,null,0,max])
const view=[12,'Scope',0,'Spectra|Control curves']
export const foldSpec=[view,[13,'Fold law',0,'Studio|User ohms'],
 ...triplet(14,'R80 I',[25,50,75],'% · Ω',9999),...triplet(17,'R81 II',[25,50,75],'% · Ω',9999)]
export const gainSpec=[view,[13,'LP gain law',0,'Studio|PCB bias|User gain'],
 ...triplet(14,'v9',[5,7,10],' V · gain ×1000',3000),...triplet(17,'v4',[5,7,10],' V · gain ×1000',3000)]
export const curveVisible=(p,i)=>i<14||(p.id==='blades'?p.extras[13]===1:
 p.extras[13]===2&&((p.mode===2)===(i>=17)))
function state(e,k,fold){
 const a=e[k],b=e[k+1],c=e[k+2]
 if(!a||!b||!c)return a||b||c?'Incomplete':'Empty'
 return (fold?a<b&&b<c&&c<10000:a<=b&&b<=c&&c<=3000)&&a>0?'User':'Check order'
}
export function curveState(p,k){
 const fold=p.id==='blades',mode=p.extras[13]
 if(!mode)return 'Studio'
 if(p.original)return 'Bypassed'
 if(!fold&&mode===1)return 'PCB bias'
 const s=state(p.extras,k,fold)
 return s==='User'?s:s+' / Studio'
}
export function curveRead(i,v,p){
 if(i<14)return ''
 const fold=p.id==='blades'
 if(!v)return 'Unset'
 const status=state(p.extras,i<17?14:17,fold)
 return (fold?v+' Ω':'×'+(v/1000).toFixed(3))+(status==='User'?(p.original?' · bypassed':''):' · '+status)
}
export const bladesTaper=shape=>shape*(.18+.82*shape)
export const ripplesGain=u=>u<=0?0:u<=5?u/5:1+.4*Math.tanh((u-5)*.5)
// Grounded P$2. P$3-to-wiper resistance in ohms is the growing leg.
// Interpolate directly between the user's marks, with fixed 0 and 10k ends.
export function foldTrack(x,e,k){
 const a=e[k],b=e[k+1],c=e[k+2]
 if(!(a>0&&a<b&&b<c&&c<10000))return bladesTaper(x)
 return (x<.25?4*x*a:x<.5?a+(4*x-1)*(b-a):x<.75?b+(4*x-2)*(c-b):c+(4*x-3)*(10000-c))/10000
}
export const foldValue=(p,i)=>p.extras[13]===1&&!p.original?foldTrack(p.extras[2+i],p.extras,14+3*i):bladesTaper(p.extras[2+i])
// VCA_CV normal. R47/R23 on v4 or REF_+10 via R63/R34 on v9.
// R35 on v9 takes 1 µA from the summing node, equivalent to 39 mV.
export const lpBias=10*39/10000
export const lpNormal=(v4,law)=>v4?12*27/42:law?10*39/(16.2+39):7
export function gainLaw(e,v4){
 if(e[13]===1)return 1
 if(e[13]!==2)return 0
 const k=v4?17:14,a=e[k],b=e[k+1],c=e[k+2]
 return a>0&&a<=b&&b<=c&&c<=3000?k:0
}
export function lpTransfer(e,u,v4,law){
 if(!law)return ripplesGain(u)
 const onset=v4?0:lpBias
 if(law===1)return ripplesGain(u-onset)
 if(u<=onset)return 0
 const a=e[law],b=e[law+1],c=e[law+2]
 return (u<=5?a*(u-onset)/(5-onset):u<=7?a+(b-a)*(u-5)/2:u<10?b+(c-b)*(u-7)/3:c)/1000
}
