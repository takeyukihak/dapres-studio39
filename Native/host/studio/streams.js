// D’APRÈS · Streams. Legacy pairs stay in the same order as Studio 15.
export const streamsModes=[
 'Independent','Cross-key','Soft knee','Soft cross-key',
 'Envelope AD','Envelope AR','Vactrol','Plucked','Follower','Spectral follower',
 'Filter control','Lorenz','Dual compressor','Dual soft knee',
 'Linked AD','Linked AR','Linked vactrol','Linked plucked','Linked follower','Linked spectral'
].join('|')
export const streamsNames=[
 'Envelope AD','Vactrol','Follower','Compressor',
 'Envelope AR','Plucked','Spectral follower','Soft knee','Filter control','Lorenz'
]
const pairFunction=[3,3,7,7,0,4,1,5,2,6,8,9,3,7,0,4,1,5,2,6]
const functions=streamsNames.join('|'),excite='Auto|Open|Gate|Self|Other'
export const streamsSpec=[
 [0,'Channels',0,'Pair|Split|Link I|Link II'],
 [1,'Function I',0,functions],[2,'Function II',1,functions],
 [3,'Response I',0],[4,'Response II',0],
 [5,'Level I',0],[6,'Level II',0],
 [7,'Meter',3,'Excite|VCA CV|Audio in|Output / GR'],
 [8,'Excite I',0,excite],[9,'Excite II',0,excite],
 [10,'Converters',1,'Studio 16|Scanned'],
 [11,'Output path',0,'Studio 18|Timed board'],
 [12,'Display',0,'Signals|Output timing'],
 [13,'Function buttons',0,'Studio 22|Firmware']
]
export function streamsPair({mode,extras:e}){
 if(!e?.[0])return [pairFunction[mode],pairFunction[mode]]
 return [e[e[0]===3?2:1],e[e[0]===2?1:2]]
}
export function streamsLabels(mode,extras){
 if(extras?.[0]){
  const pair=streamsPair({mode,extras})
  if(extras[0]>=2&&pair[0]<8){
   if(pair[0]%4===3)return ['Attack','Threshold','Release','Amount']
   return ['Attack','Colour I','Release','Colour II']
  }
  return pair.flatMap((code,i)=>{
   const controls=code===8?['Cutoff','CV']:code===9?['Rate','Balance']:
    code%4===3?['Threshold','Amount']:['Shape','Colour']
   return controls.map(text=>text+(i?' II':' I'))
  })
 }
 if(mode<4)return ['Threshold','Amount','Attack','Release']
 if(mode>=14)return ['Attack','Colour L','Release','Colour R']
 const [a,b]=mode===10?['Cutoff','CV']:mode===11?['Rate','Balance']:mode>=12?['Threshold','Amount']:['Shape','Colour']
 return [a+' L',b+' L',a+' R',b+' R']
}
