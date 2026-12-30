// A Stages rear ribbon has one neighbour on each side. It never enters
// the voltage mixer. A rack may host several independent linear chains.
export const stageBoard=n=>n?.p.id==='stages'&&n.p.extras?.[0]===1
export function ribbons(nodes){
 const byKey=new Map(nodes.map(n=>[n.key,n])),right=new Map(),groups=[]
 for(const n of nodes){
  if(n.rear===undefined)continue
  const from=byKey.get(n.rear)
  if(!stageBoard(n)||!stageBoard(from)||right.has(n.rear))throw Error('Use one Firmware neighbour per Stages socket.')
  right.set(n.rear,n)
 }
 let count=0
 for(const n of nodes){
  if(n.rear!==undefined||!right.has(n.key))continue
  const line=[n]
  for(let w=right.get(n.key);w;w=right.get(w.key)){
   if(line.length===6)throw Error('Use up to six Stages per chain.')
   line.push(w);count++
  }
  groups.push(line)
 }
 if(count!==right.size)throw Error('Close the chain with Ouroboros on a single unit only.')
 return groups
}
export function detach(nodes,key){
 for(const n of nodes)if(n.rear===key||n.key===key)delete n.rear
}
export function canJoin(nodes,key,left){
 try{ribbons(nodes.map(n=>n.key===key?{...n,rear:left}:n));return true}
 catch{return false}
}
export function join(nodes,key,left){
 const n=nodes.find(n=>n.key===key)
 if(!n||!canJoin(nodes,key,left))throw Error('Unavailable Stages link.')
 if(left===undefined)delete n.rear
 else n.rear=left
}
// Put members into a single strongly connected component before ordering
// front-panel cables. Cables inside the component use the rack's 1 ms delay.
export function bindRibbons(groups,rows,render){
 const attached=new Set()
 for(const group of groups)for(const n of group){
  const v=rows.get(n.key).s.dsp
  if(!v.stageChain||!v.stageTx||!v.stageRx||!v.stageSent||!v.stageReceive||!v.stageSlice||!v.stageBus)
   throw Error('Load the Stages chain firmware first.')
 }
 for(const group of groups){
  const signature=group.map(n=>n.key).join('/')
  const reset=group.some(n=>rows.get(n.key).s.ribbon?.signature!==signature)
  const line=[]
  for(let j=0;j<group.length;j++){
   const n=group[j],row=rows.get(n.key),s=row.s,v=s.dsp
   if(reset&&!v.stageChain(j,group.length,1))throw Error('Stages configuration failed.')
   attached.add(n.key)
   const port=(pointer,side)=>new Uint8Array(v.memory.buffer,pointer(side),24)
   const member={signature,v,txL:port(v.stageTx,0),txR:port(v.stageTx,1),rxL:port(v.stageRx,0),rxR:port(v.stageRx,1),
    link:v.stageLinkState?new Uint16Array(v.memory.buffer,v.stageLinkState(),16):null,
    bus:new Float32Array(v.memory.buffer,v.stageBus(),24),sent:0,gate:0,hit:0,note:0,output:0,
    run(note,gate,hit){
     this.note=note;this.gate=gate;this.hit=hit
     // Enter the next member with its own prepared clock, CV and gate.
     // At most six frames deep. Unwind through the shared monitor path.
     if(j+1<line.length)render(line[j+1].row)
     else exchange(line)
     return this.output
    },row}
   s.ribbon=member
   if(j){
    row.follower=true
    const before=line[j-1].row
    row.next.push(before);before.next.push(row)
   }
   line.push(member)
  }
 }
 for(const {s,key} of rows.values())if(s.ribbon&&!attached.has(key)){
  s.dsp.stageChain(0,1,1)
  s.ribbon=null
 }
}
function exchange(line){
 for(let part=0;part<4;part++){
  for(let j=0;j<line.length;j++){
   const a=line[j]
   a.output=a.v.stageSlice(a.note,a.gate,a.hit,part)
   a.sent=a.v.stageSent()
  }
  // Double barrier. No board reads a neighbour still in the previous slice.
  for(let j=0;j<line.length;j++){
   const a=line[j],left=line[j-1],right=line[j+1]
   let flags=0
   if(left&&(left.sent&2)){a.rxL.set(left.txR);flags|=1}
   if(right&&(right.sent&1)){a.rxR.set(right.txL);flags|=2}
   if(flags)a.v.stageReceive(flags)
  }
 }
}

// Independent of the voltage history. All 28 words are read once at the
// end of each 48 ms meter packet. Older binaries leave field 3 invalid.
export const ribbonWidth=28
export const ribbonMeters=count=>new Uint16Array(count*ribbonWidth)
export function captureRibbon(s,target,i){
 const a=s.ribbon,at=i*ribbonWidth
 if(!a?.link){target[at+3]=0;return}
 a.v.stageLinkState()
 target.set(a.link,at)
 for(let j=0;j<6;j++){
  target[at+16+j]=a.bus[10+j]
  target[at+22+j]=s.stageGroups[j]
 }
}
