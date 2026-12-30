export const warpsJacks=['Level 1 · V/oct','Level 2','Algorithm','Timbre','Input 1','Input 2']
const cv='Open|Left|Right|Gate|LFO|DC',audio='Open|Left|Right',output='Main|Aux'
export const warpsSpec=[
 [2,'Engine',0,'Firmware|Studio 12'],
 [16,'Control scan',1,'Studio 13 · 16-bit|Warps · 12-bit|12-bit · Jack probe'],
 [3,warpsJacks[0],0,cv],[4,'Level 2 CV',0,cv],[5,'Algorithm CV',0,cv],[6,'Timbre CV',0,cv],
 [7,'Input 1',1,audio],[8,'Input 2',2,audio],
 [9,'Level 1 DC',0,null,-80,80],[10,'Level 2 DC',0,null,-80,80],
 [11,'Algorithm DC',0,null,-80,80],[12,'Timbre DC',0,null,-80,80],
 [15,'Carrier pitch',0,'Level 1|Host note'],
 [13,'Monitor L',0,output],[14,'Monitor R',1,output],
 [0,'Shift CV',0,null,-1],[1,'Phase',0]
]
export function warpsVisible(p,i){
 if(i===2)return true
 if(p.extras[2])return i<2
 if(i<2)return false
 if(i>=9&&i<=12)return p.extras[i-6]===5
 if(i===15)return p.mode>0&&p.mode<4
 return true
}
export function warpsDisplay(p,i){
 return i>=9&&i<=12?(p.extras[i]/10).toFixed(1)+' V':null
}

// The four bits are the detector's decisions, independent of the cable mask.
// “Jack” means the DSP is taking that lane, including while it settles.
export const warpsProbing=p=>p?.id==='warps'&&!p.extras[2]&&p.extras[16]===2
export function warpsReadout(mask){
 if(!Number.isInteger(mask)||mask<0)return 'Probing contacts'
 return ['Level 1','Level 2','Audio 1','Audio 2'].map((name,i)=>name+' · '+(mask&(1<<i)?'Open':'Jack')).join('     /     ')
}

export function warpsJackHint(slot,trace,locked){
 const j=slot===9?0:slot===10?1:slot===13?2:slot===14?3:-1
 if(j<0)return 'Algorithm and Timbre use direct CV. The probe checks Level 1, Level 2 and the two audio lanes.'
 if(!trace)return 'Play to check the jack probe.'
 const normal=trace[0]&(1<<j)
 const mode=normal?(j<2?'Open':'Open · muted'):'Jack'
 const subject=j<2?'Level '+(j+1):'Codec input '+(j-1)
 return subject+' · '+mode+'   /   Probe '+trace[1+j].toFixed(2)+(locked?' · Cable has priority.':'')
}
