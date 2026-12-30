// An input stream is addressed by port, channel and pitch. Two controllers
// holding the same key share one note in the firmware until both release it.
export class MidiInput{
 constructor(send,record,firmwareClock){this.firmwareClock=firmwareClock;this.send=send;this.record=record;this.keys=new Map();this.pedals=new Set()}
 reset(){this.keys.clear();this.pedals.clear()}
 receive(port,bytes,time){
  let [status,n=0,v=0]=bytes,kind=status&240,ch=status&15
  if(![128,144,160,176,208,224,240].includes(kind))return
  if(kind===240&&![248,250,251,252,255].includes(status))return
  if(kind!==240&&bytes.length<(kind===208?2:3))return
  if(kind===144&&!v){status=128|ch;kind=128}
  const id=ch+':'+n
  if(kind===144){
   if(this.record?.(n,v,ch))return
   let owners=this.keys.get(id)
   if(!owners)this.keys.set(id,owners=new Set())
   else if(!owners.has(port)){owners.add(port);return}
   owners.add(port)
  }else if(kind===128){
   const owners=this.keys.get(id)
   if(!owners?.delete(port)||owners.size)return
   this.keys.delete(id)
  }else if(kind===176){
   if(n===64){
    const key=ch+':'+port
    if(v>=64)this.pedals.add(key)
    else{
     this.pedals.delete(key)
     if([...this.pedals].some(k=>k.startsWith(ch+':')))return
    }
   }
   if(n===120||n===123)for(const k of this.keys.keys())if(k.startsWith(ch+':'))this.keys.delete(k)
  }else if(status===255||status===252&&!this.firmwareClock?.())this.reset()
  // A Stop under internal clock is ignored by MidiHandler. Even under
  // external clock it can arrive with stopped transport and a held key.
  // Preserve key ownership so a later Note Off still reaches the voice.
  this.send(status,n,v,time)
 }
 disconnect(port){
  for(let ch=0;ch<16;ch++)if(this.pedals.has(ch+':'+port))this.receive(port,[176+ch,64,0])
  for(const [id,owners] of this.keys)if(owners.has(port)){
   const [ch,n]=id.split(':').map(Number)
   this.receive(port,[128+ch,n,0])
  }
 }
 release(){
  for(const id of this.pedals)this.send(176+Number(id.split(':')[0]),64,0)
  for(const id of this.keys.keys()){
   const [ch,n]=id.split(':').map(Number)
   this.send(128+ch,n,0)
  }
  this.reset()
 }
}
