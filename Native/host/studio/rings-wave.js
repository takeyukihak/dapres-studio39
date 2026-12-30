// Six simultaneous voltage lanes. Frame positions and skews always refer
// to the source clock. A positive skew is a late observation, so read later.
// No inferred clock alignment, anti-alias processing, padding or gain fit.
const names=['T2','X2','Strum','V/oct','Odd','Even']
const pcmGuid=[1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113]
const check=(v,msg)=>{if(!v)throw Error(msg)}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const finite=Number.isFinite
const positive=x=>finite(x)&&x>0
const keys=(o,ks)=>object(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(o,k))
function calibration(config,frames){
 if(typeof config==='string')config=JSON.parse(config)
 check(object(config)&&keys(config.channels,names),'Map T2, X2, Strum, V/oct, Odd and Even exactly once.')
 const channels={},seen=new Set()
 for(const name of names){
  const c=config.channels[name]
  check(keys(c,['channel','volts_per_fs','zero_fs','skew_samples']),'Check calibration fields for '+name+'.')
  const {channel,volts_per_fs,zero_fs,skew_samples}=c
  check(Number.isInteger(channel)&&channel>=1&&channel<=6&&!seen.has(channel),'Use each input number from 1 to 6 once.')
  seen.add(channel)
  check(finite(volts_per_fs)&&volts_per_fs!==0&&finite(zero_fs)&&Math.abs(zero_fs)<1,'Check scale and zero for '+name+'.')
  check(finite(skew_samples)&&Math.abs(skew_samples)<frames,'Check sample skew for '+name+'.')
  channels[name]={channel,volts_per_fs,zero_fs,skew_samples}
 }
 // The Python timing and envelope windows are optional here. Validate
 // supplied values without allowing them to change the receiver model.
 if('label' in config)check(typeof config.label==='string','Invalid calibration label.')
 if('gates' in config){
  check(keys(config.gates,['T2','Strum']),'Missing gate calibration.')
  for(const k of ['T2','Strum']){
   const g=config.gates[k]
   check(keys(g,['low_v','high_v','min_high_ms'])&&finite(g.low_v)&&finite(g.high_v)&&g.low_v<g.high_v&&positive(g.min_high_ms),'Check gate thresholds for '+k+'.')
  }
 }
 if('onset_v' in config)check(keys(config.onset_v,['Odd','Even'])&&positive(config.onset_v.Odd)&&positive(config.onset_v.Even),'Invalid onset thresholds.')
 for(const k of ['pair_ms','cv_ms'])if(k in config){
  const w=config[k]
  check(Array.isArray(w)&&w.length===2&&w.every(finite)&&w[1]>w[0]&&(k!=='cv_ms'||w[0]>=0),'Invalid '+k+' interval.')
 }
 for(const k of ['pre_ms','onset_hold_ms','peak_ms','block_ms','tail_ms','max_cv_span_mv','hold_blocks'])if(k in config)check(positive(config[k]),'Invalid '+k+'.')
 if('hold_blocks' in config)check(Number.isSafeInteger(config.hold_blocks),'Invalid hold_blocks.')
 check(!(config.block_ms>config.peak_ms||config.onset_hold_ms>config.peak_ms||config.peak_ms>=config.tail_ms||config.peak_ms+config.block_ms*config.hold_blocks>config.tail_ms),'Invalid measurement windows.')
 return channels
}

function parse(buffer){
 const view=ArrayBuffer.isView(buffer)?new DataView(buffer.buffer,buffer.byteOffset,buffer.byteLength):new DataView(buffer)
 const bytes=view.byteLength,u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
 const tag=k=>String.fromCharCode(view.getUint8(k),view.getUint8(k+1),view.getUint8(k+2),view.getUint8(k+3))
 check(bytes>=12&&tag(0)==='RIFF'&&tag(8)==='WAVE'&&u32(4)+8===bytes,'Expected an intact little-endian RIFF WAVE file.')
 let fmt=0,fmtSize=0,data=0,size=0
 for(let i=12;i<bytes;){
  check(i+8<=bytes,'Truncated RIFF chunk header.')
  const id=tag(i),length=u32(i+4),pos=i+8
  i=pos+length+(length&1)
  check(i<=bytes,'Truncated RIFF chunk.')
  if(id==='fmt '){
   check(!fmt&&length>=16,'Missing or duplicate WAVE format.')
   fmt=pos;fmtSize=length
  }else if(id==='data'){
   check(fmt&&!data&&length>0,'Expected one nonempty data chunk after fmt.')
   data=pos;size=length
  }else check(id!=='LIST'||length<4||tag(pos)!=='wavl','Segmented WAVE is unsupported.')
 }
 check(fmt&&data,'Missing WAVE format or PCM data.')
 const type=u16(fmt),rate=u32(fmt+4),bits=u16(fmt+14),width=bits/8,stride=width*6
 check(u16(fmt+2)===6,'Choose a six-channel WAVE file.')
 check([48000,96000,192000].includes(rate),'Use a 48, 96 or 192 kHz source clock.')
 check([16,24,32].includes(bits)&&u16(fmt+12)===stride&&u32(fmt+8)===rate*stride&&size%stride===0,'Invalid PCM precision, byte rate or frame alignment.')
 const extensible=type===65534
 let validBits=bits
 if(extensible){
  check(fmtSize===40&&u16(fmt+16)===22&&pcmGuid.every((v,j)=>view.getUint8(fmt+24+j)===v),'Expected the extensible integer PCM format.')
  validBits=u16(fmt+18)
  check([16,24,32].includes(validBits)&&validBits<=bits,'Invalid PCM valid bit count.')
  const mask=u32(fmt+20)
  check(!mask||mask.toString(2).split('1').length===7,'WAVE channel mask does not describe six channels.')
 }else check(type===1&&(fmtSize===16||fmtSize===18&&u16(fmt+16)===0),'Expected integer PCM, not floating point or compressed audio.')
 return {view,data,rate,bits,width,stride,validBits,extensible,frames:size/stride}
}

export function decodeWave(buffer,config,phase=0,startMs=0){
 const {view,data,rate,bits,width,stride,validBits,extensible,frames}=parse(buffer)
 const channels=calibration(config,frames),step=rate/48000,perMs=rate/1000
 check(Number.isInteger(phase)&&phase>=0&&phase<step,'Select an integer clock phase in the source rate.')
 check(Number.isSafeInteger(startMs)&&startMs>=0&&startMs*perMs<frames,'Select a valid starting millisecond.')
 const start=startMs*perMs,span=Math.min(2*rate,frames-start)
 const shifts=names.map(k=>channels[k].skew_samples)
 // Keep phase modulo step. Drop only leading aligned samples needed for
 // skew support and cap the remaining result at whole 48-frame groups.
 const trimStart=Math.ceil(Math.max(0,-Math.min(...shifts)-start-phase)/step)*step
 const firstSample=start+phase+trimStart
 const available=Math.min(Math.floor((span-trimStart)/step),Math.floor((frames-1-firstSample-Math.max(...shifts))/step)+1)
 const n=Math.floor(available/48)*48
 check(n>=48,'No complete aligned millisecond fits the file and skew settings.')
 const lastSample=firstSample+(n-1)*step,trimEnd=span-trimStart-n*step
 const limit=2**(bits-1),padding=2**(bits-validBits)
 const rails={},support={},a=[]
 let railCount=0
 for(const key of names){
  const c=channels[key],offset=data+(c.channel-1)*width
  const shift=Math.floor(c.skew_samples),alpha=c.skew_samples-shift
  const first=firstSample+shift,last=lastSample+shift+Number(alpha!==0)
  check(first>=0&&last<frames,'Insufficient skew support for '+key+'.')
  const values=new Float64Array(n)
  let count=0,prior=0,at=first+Number(alpha!==0),j=0
  // Count all integer rails in the raw support interval, including
  // intervening samples skipped by clock-phase selection.
  for(let raw=first,pos=offset+first*stride;raw<=last;raw++,pos+=stride){
   const code=width===2?view.getInt16(pos,true):width===4?view.getInt32(pos,true):
    view.getUint16(pos,true)+view.getInt8(pos+2)*65536
   check(padding===1||code%padding===0,'Non-zero padding bits in extensible PCM.')
   if(code===-limit||code===limit-padding)count++
   const volts=(code/limit-c.zero_fs)*c.volts_per_fs
   check(finite(volts)&&Math.abs(volts)<=24,'Calibration exceeds ±24 V on '+key+'.')
   if(raw===at){
    values[j++]=alpha===0?volts:prior+(volts-prior)*alpha
    at+=step
   }
   prior=volts
  }
  check(j===n,'Incomplete channel.')
  a.push(values);rails[key]=count;railCount+=count;support[key]={first,last}
 }
 const durationMs=n/48
 const wave={firstSample,lastSample,startMs,durationMs,totalFrames:frames,step,bits,validBits,
  extensible,channels,rails,railCount,clipped:railCount>0,trimStart,trimEnd,
  window:{start,endExclusive:start+span,firstSample,lastSample,durationMs},support}
 return {n,a,rate,phase,wave}
}
