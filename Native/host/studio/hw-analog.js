// Original panel coordinates are indexed in the unmodified CAD stencils.
// A jack number always indexes the corresponding circuit model's I/O bank.
const names=['I','II','III','IV']
const mount=(...ids)=>ids.map(i=>[i,'screw',null,'Panel screw'])
const inlet=(i,j,label,opts)=>[i,'in','in'+j,label,...(opts?[opts]:[])]
const outlet=(i,j,label)=>[i,'out','out'+j,label]
const lamp=(i,target,label)=>[i,'led',target,label]
const slots=(a,b)=>[[a,'slot',null,'Pot locating slot'],[b,'slot',null,'Pot locating slot']]
const response={reverse:true,detail:'Exponential at the left, linear at the right.'}
const blades=[
 ...mount(0,1,37,38),
 lamp(2,'in0','Input I'),lamp(3,'in1','Input II'),
 [4,'knob','v1','Resonance I'],[5,'knob','v3','Resonance II'],
 [6,'knob','e0','Drive I'],[7,'knob','e1','Drive II'],
 [8,'button','mode','Shift',{detail:'Couple both frequency controls. Frequency II then sets the interval.'}],
 [9,'trim','e2','Fold I'],[10,'trim','e3','Fold II'],
 [11,'big','v0','Frequency I'],[12,'big','v2','Frequency II'],
 [13,'knob','e4','Mode I',{detail:'Low-pass, band-pass, high-pass.'}],
 [14,'knob','e6','Routing',{detail:'Filter I, parallel, series. Patching Input II breaks the series link.'}],
 [15,'knob','e5','Mode II',{detail:'Low-pass, band-pass, high-pass.'}],
 [16,'trim','e7','Frequency CV depth I'],[17,'trim','e9','Resonance CV depth I'],
 [18,'trim','e11','Routing CV depth'],
 [19,'trim','e10','Resonance CV depth II'],[20,'trim','e8','Frequency CV depth II'],
 inlet(21,10,'Mode CV I'),inlet(22,11,'Mode CV II'),
 inlet(23,8,'Drive CV I'),inlet(24,4,'Frequency CV I'),inlet(25,6,'Resonance CV I'),
 inlet(26,12,'Routing CV'),
 inlet(27,7,'Resonance CV II'),inlet(28,5,'Frequency CV II'),inlet(29,9,'Drive CV II'),
 inlet(30,0,'Input I'),inlet(31,2,'V/oct I'),outlet(32,1,'Output I'),
 outlet(33,0,'Main output'),outlet(34,2,'Output II'),inlet(35,3,'V/oct II'),inlet(36,1,'Input II')
]
const blinds=[
 ...mount(0,1,38,39),
 ...names.flatMap((n,j)=>{
  const i=2+j*9
  return [
   inlet(i,j,'Input '+n,{detail:'Open gives +5 V.'}),outlet(i+1,j,'Output '+n),
   [i+2,'knob','v'+j,'Gain '+n],[i+3,'trim','e'+j,'CV depth '+n],
   ...slots(i+4,i+5),inlet(i+6,4+j,'Gain CV '+n),
   lamp(i+7,'out'+j,'Output level '+n),lamp(i+8,'v'+j,'Gain polarity '+n)
  ]
 })
]
const kinks=[
 ...mount(0,16),
 lamp(1,'out0','Inverted level'),inlet(2,0,'Sign input'),outlet(3,0,'Inverted'),
 outlet(4,1,'Half wave'),outlet(5,2,'Full wave'),
 lamp(6,'out3','Logic level'),inlet(7,1,'Logic A'),inlet(8,2,'Logic B'),
 outlet(9,3,'Maximum'),outlet(10,4,'Minimum'),
 lamp(11,'out6','Held level'),inlet(12,3,'Sample input',{detail:'Open takes the internal noise source.'}),
 inlet(13,4,'Trigger'),outlet(14,5,'Noise'),outlet(15,6,'Sample and hold')
]
const links=[
 ...mount(0,16),
 lamp(1,'out0','Multiple level'),inlet(2,0,'Multiple input'),
 outlet(3,0,'Multiple 1'),outlet(4,1,'Multiple 2'),outlet(5,2,'Multiple 3'),
 lamp(6,'out3','Sum level'),inlet(7,1,'Sum A'),inlet(8,2,'Sum B'),
 outlet(9,3,'Sum 1'),outlet(10,4,'Sum 2'),
 lamp(11,'out5','Mix level'),inlet(12,3,'Mix A'),inlet(13,4,'Mix B'),
 inlet(14,5,'Mix C'),outlet(15,5,'Mix output')
]
const ripples=[
 ...mount(0,13),
 [1,'knob','v1','Resonance'],[2,'big','v0','Frequency'],[3,'knob','v3','FM depth'],
 inlet(4,4,'Resonance CV'),inlet(5,2,'V/oct'),inlet(6,3,'Frequency CV'),
 inlet(7,0,'Input'),outlet(8,1,'Band-pass 2-pole'),outlet(9,2,'Low-pass 2-pole'),
 inlet(10,5,'Gain CV'),outlet(11,3,'Low-pass 4-pole'),outlet(12,0,'Low-pass VCA')
]
const ripples2=[
 ...mount(0,17),
 [1,'big','v0','Frequency'],
 [2,'switch','mode','Slope',{min:0,max:1,step:1,detail:'4-pole or 2-pole band-pass and low-pass.'}],
 [3,'knob','v1','Resonance'],[4,'trim','v2','Input I gain'],[5,'trim','v3','FM depth'],
 lamp(6,'in0','Input I level'),inlet(7,0,'Input I'),inlet(8,3,'Frequency CV'),inlet(9,4,'Resonance CV'),
 lamp(10,'in1','Input II level'),inlet(11,1,'Input II'),inlet(12,2,'V/oct'),inlet(13,5,'Level CV'),
 outlet(14,2,'High-pass'),outlet(15,1,'Band-pass'),outlet(16,0,'Low-pass VCA')
]
function shadesPanel(dual){
 return [
  ...mount(0,dual?19:16),
  ...names.slice(0,3).flatMap((n,j)=>{
   const a=1+2*j,b=7+(dual?4:3)*j
   return [
    [a,'switch','e'+j,'Polarity '+n,{min:1,max:2,step:1,detail:'Bipolar at the top, positive at the bottom.'}],
    [a+1,'knob','v'+j,'Gain '+n],
    inlet(dual?b+1:b,j,'Input '+n,{detail:'An open input uses its rear jumper setting.'}),
    outlet(b+2,j,'Output '+n),
    ...(dual?[lamp(b,'out'+j,'Positive '+n),lamp(b+3,'out'+j,'Negative '+n)]:
             [lamp(b+1,'out'+j,'Output level '+n)])
   ]
  })
 ]
}
const shelves=[
 ...mount(0,1,33,34),
 inlet(2,9,'High frequency CV'),inlet(3,10,'High gain CV'),outlet(4,1,'High-pass I'),
 [5,'knob','e3','High frequency'],[6,'knob','v3','High gain'],outlet(7,2,'Band-pass I'),
 inlet(8,5,'Frequency CV I'),inlet(9,6,'Gain CV I'),
 [10,'knob','e1','Frequency I'],[11,'knob','v1','Gain I'],
 inlet(12,11,'Q CV I'),[13,'trim','e4','Q I'],outlet(14,3,'Low-pass I'),
 inlet(15,12,'Q CV II'),[16,'trim','e5','Q II'],outlet(17,4,'High-pass II'),
 [18,'knob','e2','Frequency II'],[19,'knob','v2','Gain II'],
 inlet(20,7,'Frequency CV II'),inlet(21,8,'Gain CV II'),outlet(22,5,'Band-pass II'),
 [23,'knob','e0','Low frequency'],[24,'knob','v0','Low gain'],
 inlet(25,3,'Low frequency CV'),inlet(26,4,'Low gain CV'),outlet(27,6,'Low-pass II'),
 inlet(28,1,'All frequency CV'),inlet(29,2,'All gain CV'),
 inlet(30,0,'Signal input'),lamp(31,'out0','Overload'),outlet(32,0,'EQ output')
]
// In veils.ai four response controls are filled CAD paths instead of
// strokes. Their original bounds supply the centres absent from the index.
const veils=[
 ...mount(0,1,30,31),
 ...names.flatMap((n,j)=>{
  const i=2+j*7,y=[62.31,137.85,213.39,288.94][j]
  return [
   inlet(i,j,'Input '+n),outlet(i+1,j,'Output '+n),
   [i+2,'knob','v'+j,'Gain '+n],...slots(i+3,i+4),
   [[77.86,y,18.78,18.68],'trim','e'+j,'Response '+n,response],
   inlet(i+5,4+j,'Gain CV '+n),lamp(i+6,'out'+j,'Output level '+n)
  ]
 })
]
const veils2=[
 ...mount(0,1,6,7,32,33),
 ...names.flatMap((n,j)=>[
  [2+j,'trim','e'+j,'Response '+n,response],
  [8+j,'trim','e'+(4+j),'Offset '+n],
  [12+j,'slider','v'+j,'Gain '+n],
  inlet(16+j,4+j,'Gain CV '+n),inlet(20+j,j,'Input '+n),
  lamp(24+j,'out'+j,'Output level '+n),outlet(28+j,j,'Output '+n)
 ])
]
export const analog={blades,blinds,kinks,links,ripples,ripples2,
 shades:shadesPanel(false),shades2:shadesPanel(true),shelves,veils,veils2}
export function analogFace(p){
 if(p.id==='ripples')return p.mode===2?'ripples':'ripples2'
 if(p.id==='shades')return p.extras?.[6]===1?'shades':'shades2'
 if(p.id==='veils')return p.mode===1?'veils':'veils2'
 return p.id
}
