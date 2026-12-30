// The final pitch code is measured at C3. The first ten words, including
// pitch at index 5, are the unmodified 12-bit left-aligned ADC codes at C1.
export function validCloudsTrim(a){
 if(!Array.isArray(a)||a.length!==11)return false
 for(let j=0;j<11;j++)if(!Number.isInteger(a[j])||a[j]<0||a[j]>65520||a[j]%16)return false
 const delta=a[10]-a[5]
 return delta<0&&delta>-32768
}

export function readCloudsPanel(packet,out,offset){
 if(!packet)return -1
 const rack=offset!==undefined
 const i=rack?offset:Math.floor((1023+(packet.phase||0))/48)*10
 const src=rack?packet:packet.adc
 if(i<0||!src||src.length<i+10||(rack?!packet[i+10]:packet.state?.[i/10*32+31]))return -1
 for(let j=0;j<10;j++)out[j]=src[i+j]
 return +(!!(rack?packet[i+11]:packet.state?.[i/10*32+2]))
}

// The Studio desk and Hardware share the same saved ADC words. A half-pair
// lives in this editor only. No bank slot participates in pitch calibration.
export function createCloudsTrimDesk(root,get,change){
 const doc=root.ownerDocument
 if(!doc?.createElement)return
 function append(where,tag,text){
  const el=doc.createElement(tag)
  if(text)el.textContent=text
  if(tag==='button')el.type='button'
  where.append(el);return el
 }
 const desk=append(root,'details');desk.className='cr-trim'
 const title=append(desk,'summary'),read=append(desk,'div'),note=append(desk,'div')
 const row=append(desk,'div')
 const set=append(row,'button'),cancel=append(row,'button','Cancel'),reset=append(row,'button','Use nominal')
 note.setAttribute('role','status')
 let p,first,message='',time=-Infinity
 const raw=new Uint16Array(10)
 function sync(){
  if(p!==get()){p=get();first=null;time=-Infinity;message=''}
  const enabled=p?.id==='clouds'&&p.extras[5]!==1
  desk.hidden=!enabled
  if(!enabled){first=null;time=-Infinity;message='';return}
  title.textContent='Virtual calibration · '+(p.cloudsTrim?'Custom':'Nominal')
  set.textContent=first?'Capture C3':'Capture C1'
  cancel.hidden=!first;reset.hidden=!p.cloudsTrim||!!first
  note.textContent=message||(first?'Set V/oct to +3 V and let the reading settle.':'Run audio. Set V/oct to +1 V with Size, Blend and Texture CVs at zero.')
  update()
 }
 function update(){
  const code=time===-Infinity?'No live code':String(raw[5]>>4).padStart(4,'0')
  const s='V/oct ADC · '+code+(first?'    C1 · '+(first[5]>>4):'')
  if(read.textContent!==s)read.textContent=s
 }
 set.onclick=()=>{
  if(p!==get()||desk.hidden)return
  if(performance.now()-time>=500){message='Play the instrument for a fresh reading.';sync();return}
  if(!first){first=Array.from(raw);message='';sync();return}
  const words=[...first,raw[5]]
  first=null
  if(!validCloudsTrim(words)){message='Invalid pitch interval. Previous values kept.';sync();return}
  p.cloudsTrim=words;message='Calibration applied. Return V/oct to its playing source.'
  sync();change()
 }
 cancel.onclick=()=>{first=null;message='';sync()}
 reset.onclick=()=>{
  if(p!==get()||desk.hidden||!p.cloudsTrim)return
  first=null;delete p.cloudsTrim;message='Nominal calibration restored.'
  sync();change()
 }
 desk.ontoggle=()=>{if(!desk.open){first=null;message='';sync()}}
 return {sync,live(packet){
  if(desk.hidden||get()!==p||readCloudsPanel(packet,raw)<0)return
  time=performance.now();if(desk.open)update()
 }}
}
