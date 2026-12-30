// D’APRÈS · Edges browser controls. GPL-3.0-or-later.
const gate='Hold|Clock|Inverse clock|Mute|Factory arp|Edit arp'
const width='50%|66%|75%|87%|95%|Variable'
const factory=[[4,12],[4,7],[4,7,12],[4,7,12,24]]
export function edgesVisible(p,index){
 if(index<19)return true
 const j=Math.floor((index-19)/9),base=19+9*j
 if(index===base)return true
 if(p.extras[j===3?13:j*4+3]!==5)return false
 return index<=base+p.extras[base+1]
}
export const edgesSpec=[
 [12,'Hard sync I to II',0,'Off|On'],
 [16,'XOR I + II',0,'Off|On'],
 [17,'XOR I + III',0,'Off|On'],
 [18,'IV DAC clock',0,'Studio · 48 kHz|Board · 48.048 kHz'],
 ...['I','II','III','IV'].flatMap((voice,j)=>{
  const i=19+j*9
  return [
   [j===3?15:4*j,voice+' pitch · st',[0,7,-12,12][j],null,-48,36],
   [i,voice+' pitch input',0,'Studio|12-bit|Quantized'],
   ...(j===3?[]:[[4*j+1,voice+' pulse width',j,width]]),
   [4*j+2,voice+(j===3?' FM / sine crush':' FM / variable PW'),.5],
   [j===3?13:4*j+3,voice+' gate',0,gate],
   [i+1,voice+' arp length',factory[j].length+1,null,1,8],
   ...Array.from({length:7},(_,k)=>[i+2+k,voice+' step '+(k+2)+' · st',factory[j][k]??0,null,-120,120])
  ]
 })
]

// Arpeggio offsets are signed 1/128-semitone values, including captures.
export const edgeInterval=i=>Number.isInteger(i)&&i>=21&&i<55&&(i-19)%9>=2
