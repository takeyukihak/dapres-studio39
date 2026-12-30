// Slots 0–15 keep the meanings and defaults of saved Studio 13 patches.
export const beadsSpec=[
 [16,'Signal path',1,'Studio 13 · Direct|Firmware · I/O'],
 [9,'Source',0,'Input · auto delay|Delay|Wavetable'],
 [0,'Media',0,'Bright digital|Cold digital|Sunny tape|Scorched cassette'],
 [22,'Audio jacks',0,'Studio pair|Left only|Right only|Open'],
 [1,'Mono input',0,'Off|On'],
 [17,'Gain · 0 auto',0,null,0,255],
 [10,'Seed',0,'Locked|Button off|Button held|Button on beat|Gate on beat|Clock divider'],
 [11,'Seed width · ms',15,null,1,500],
 [12,'Density CV',0,null,-1],
 [13,'Outputs',0,'Stereo|Mono + gate'],
 [2,'Dry / wet',1],[3,'Feedback / bank',0],[4,'Reverb',0],
 [18,'Assign CV',0,'Feedback|Dry / wet|Reverb|Multiple'],
 [19,'Assign · feedback',255,null,0,255],
 [20,'Assign · dry / wet',0,null,0,255],
 [21,'Assign · reverb',128,null,0,255],
 [5,'One grain',0,'Off|On'],
 [23,'Detune',.5],
 [14,'Time · depth offset',0,null,-1],
 [6,'Size · depth',0,null,-1],[7,'Shape · depth',0,null,-1],
 [8,'Pitch · depth',0,null,-1],
 [15,'Trim on rising edge',0,'Off|Trim']
]
export const beadsTargets=['Assign','Time','Size','Shape','Pitch','Density','In L','In R','Freeze','Seed']
 .map((name,i)=>['beads:'+i,'In · '+name])
export const beadsOutputs=['Out L','Out R / Gate']
function ready(s){
 if(s.beadsOutputs)return
 const view=(ptr,n)=>new Float32Array(s.mem.buffer,ptr,n)
 s.beadsInputs=view(s.dsp.beadsPorts(),480)
 s.beadsOutputs=view(s.dsp.beadsJacks(),96)
 s.beadsFrames=Array.from({length:4},(_,k)=>view(s.dsp.beadsFrames()+256*k,64))
 s.beadsMeta=s.dsp.beadsMeta?Array.from({length:4},(_,k)=>view(s.dsp.beadsMeta()+64*k,16)):null
 s.beadsTaps=s.dsp.beadsTaps?Array.from({length:4},(_,k)=>view(s.dsp.beadsTaps()+96*k,24)):null
 s.beadsLamps=new Float32Array(16)
 s.beadsMask=0
}
export function beadsLink(s,target,d,ch,depth,sourceVolts,buffer,offset=0){
 ready(s)
 const jack=Number(target.slice(6)),raw=d.circuit?.raw[ch]
 if(!Number.isInteger(jack)||jack<0||jack>9||d.circuit&&!raw)return 0
 if(!s.beadsMask)s.beadsInputs.fill(0)
 s.beadsMask|=1<<jack
 if(raw&&!buffer&&globalThis.nativeMix){
  const end=globalThis.nativeMix.addJack(s.mem,s.beadsInputs.byteOffset/4+jack*48,raw,depth)
  if(end!==false)return end
 }
 let value=0
 for(let i=0;i<48;i++){
  const v=raw?raw[i]:sourceVolts(d,ch,i)
  value=Number.isFinite(v)?depth*v:0
  s.beadsInputs[48*jack+i]+=value
  if(buffer)buffer[offset+i]=value
 }
 return value
}
export function beadsPrepare(s,p){
 ready(s)
 if(!s.beadsMask)s.beadsInputs.fill(0)
 s.beadsConnected=s.beadsMask
 // The engine has already copied the Studio signal into WASM. Its local
 // input arrays now feed the level display, which must follow the actual
 // jacks, including silence at open inputs, rather than the Studio source.
 if(s.inputs&&p.extras[16]){
  const pair=s.beadsMask&192,source=p.extras[22]
  const mixed=pair&&globalThis.nativeMix?.beadPair(s.mem,s.beadsInputs.byteOffset/4+288,s.inputs[0],s.inputs[1])
  if(!mixed)for(let c=0;c<2;c++){
   const x=s.inputs[c],j=c+6
   if(pair){
    for(let i=0;i<48;i++)x[i]=s.beadsInputs[j*48+i]*.2
   }else if(source&&source!==1+c)x.fill(0,0,48)
  }
 }
 // Transient Media gesture. Sends can be coalesced or cloned for both
 // hosts. A repeated settings packet must never retrigger the clock.
 if(p.extras[16]&&!p.extras[17]&&p.beadsMediaEvent&&p.beadsMediaEvent!==s.beadsMediaEvent){
  s.dsp.beadsGainRestart?.()
  s.beadsMediaEvent=p.beadsMediaEvent
 }
 s.dsp.beadsPatch(s.beadsMask)
 s.dsp.beadsFocus?.(p.original||!p.extras[16]?-1:p.tapSolo||0)
 s.beadsMask=0
}
export function beadsSnapshot(s,k){
 return s.beadsFrames[Math.max(0,Math.min(3,Math.floor(k/12)))]
}
export function beadsMeta(s,k){
 return s.beadsMeta?.[Math.max(0,Math.min(3,Math.floor(k/12)))]??null
}
