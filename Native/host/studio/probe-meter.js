// Values belong to the sample at the display boundary. A physically inserted
// cable is deliberately distinct from the firmware's normalized clock choice.
export function clockText(t,base=0){
 if(!t)return 'X clock · Listening'
 const id=t[base],name=['Local','T1','T2','T3','External'][id]||'Local'
 return 'X clock · '+name+'     /     T1 '+t[base+1]+'     T2 '+t[base+2]+'     T3 '+t[base+3]
}
export function ringText(t,base=0){
 if(!t)return 'Probing contacts'
 return 'Strum · '+(t[base]?'Auto':'Jack')+'     /     Pitch · '+(t[base+1]?'Knob':'V/oct')+'     /     Exciter · '+(t[base+2]?'Internal':'Audio')
}
export function probeSample(s,a,n){
 const t=s.marblesClock?.trace,r=s.ringInput?.acquisition
 if(t){a[n+11]=t[376];a[n+12]=t[377];a[n+13]=t[378];a[n+15]=t[379]}
 if(r?.active)for(let j=0;j<3;j++)a[n+11+j]=r.status[1][j]
}
