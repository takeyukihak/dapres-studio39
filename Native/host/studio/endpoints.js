// GPL-3.0-or-later. The listening position belongs to a return, never to a cable.
const returns=new Set(['clouds','beads','warps','frames','streams','blinds','veils','links'])
const selectable=new Set(['blades','ripples','shelves','shades'])
export const hasReturn=id=>returns.has(id)||selectable.has(id)
export function stereoReturn(p){
 if(!p)return false
 switch(p.id){
  case 'beads':return p.extras[9]!==2 && p.extras[13]!==1
  // Both Original and Studio 12 force Main / Aux in WarpsRun.prepare().
  case 'warps':return (p.mode===0||p.mode===4) && (!!p.original||p.extras[2]===1||p.extras[13]!==p.extras[14])
  case 'frames':return p.mode!==3
  case 'blades':case 'ripples':case 'shelves':case 'shades':case 'veils':case 'blinds':case 'links':
   return !!p.wires&&p.wires.monitor[0]!==p.wires.monitor[1]
  default:return returns.has(p.id)
 }
}
export function eligible(s){
 return stereoReturn(s.p) && !(s.id==='beads'&&s.beadsFrames?.[0]?.[33]===2)
}
export const inImprint=id=>returns.has(id)
