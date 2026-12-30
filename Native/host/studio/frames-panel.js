// Original controls share the same four potentiometers in each mode.
const channels=['I','II','III','IV']
export const framesSpec=[
 ...channels.map((name,i)=>[i,'Curve '+name,1,'Step|Linear|Ease in|Ease out|Sine|Bounce']),
 ...channels.map((name,i)=>[4+i,'Response '+name,0]),
 [8,'Phase / rate spread',.84],[9,'Coupling',.5],
 [10,'Step source',0,'Gate|Frame CV'],[11,'Monitor interval',.43],
 [12,'All normal',0,'Studio +5 V|Ground|+10 V|+5 V jumper'],
 [13,'Frame CV depth',1,null,-1,1],
 [14,'Frame zero · mV',0,null,-500,500],
 [15,'Control timing',1,'Studio 15|Live|PCB scan']
]
export function framesVisible(p,i){
 if(i===12||i===15)return true
 if(i===13||i===14)return p.mode!==4&&!!p.extras[15]
 if(p.mode===3)return i===8||i===9
 if(p.mode===4)return i>=4&&i<8||i===11
 return i<8||(p.mode===2&&i===10)
}
export function framesLabels(p){
 switch(p.mode){
 case 1:return ['Frame','Unused','Unused','Interval']
 case 2:return [p.extras[10]?'Frame CV':'Unused','Unused','Unused','Interval']
 case 3:return ['LFO rate','Shape','Shape spread','Interval']
 case 4:return channels.map(n=>'Gain '+n)
 default:return ['Frame','Depth','Rate','Interval']
 }
}
