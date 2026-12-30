// Snapshot of an aligned test impulse through both host conversions.
// No injected signal enters the player's processor or sample memory.
import {createCloudsTrimDesk} from './clouds-trim.js'
import {CloudsFilter} from './clouds-rate.js'

export function cloudsImpulse(fir){
 const source=new Float32Array(48),raw=new Float32Array(32),result=new Float32Array(6*48)
 const down=new CloudsFilter(48),up=new CloudsFilter(32)
 for(let b=0;b<6;b++){
  source[0]=+(b===2)
  if(fir){
   down.process(source,0,1,raw,0)
   up.process(raw,0,1,result,b*48)
  }else{
   for(let i=0;i<32;i++)raw[i]=source[Math.floor(i*1.5)]
   for(let i=0;i<48;i++){
    const x=i*2/3,k=x|0
    result[48*b+i]=raw[k]+(raw[Math.min(31,k+1)]-raw[k])*(x-k)
   }
  }
 }
 return result
}
const paths=[]
function impulsePath(index){
 if(paths[index])return paths[index]
 const y=cloudsImpulse(index)
 let d=''
 for(let i=80;i<=208;i++)d+=(i===80?'M':'L')+(3*(i-80))+' '+(62-56*y[i]).toFixed(3)
 return paths[index]=d
}

export function createRateDesk(root,get,change){
 root.classList.add('cloud-rate')
 root.hidden=true
 root.setAttribute('aria-label','Clouds host sample rate conversion')
 let mode=-1,held=false,measured=-1
 let trim
 let controls,read,description,head,lag,trace,marker,status
 function build(){
  root.innerHTML=`<div class="cr-grid">
    <div class="cr-pick">
      <b>Audio conversion</b>
      <div role="group" aria-label="Host rate conversion">
        <button type="button">Studio 18</button><button type="button">Linear phase</button>
      </div>
      <span class="cr-description"></span>
    </div>
    <div class="cr-figure">
      <div><b>Impulse test</b><span>48 / 32 / 48 kHz</span></div>
      <svg viewBox="0 0 384 82" preserveAspectRatio="none" role="img" aria-label="Converter impulse response with the Clouds processor excluded">
        <path stroke="#e1e1e1" stroke-width="1" fill="none" d="M0 62H384 M48 0V82 M192 53V70 M336 0V82"/>
        <path class="cr-curve" fill="none" stroke="#f5ed59" stroke-width="2"/>
        <rect class="cr-mark" width="8" height="8" fill="#fe021e"/>
      </svg>
      <div><span>0</span><span>1</span><span>2 ms</span></div>
    </div>
    <div class="cr-timing">
      <div><b>Added delay</b><span class="cr-status"></span></div>
      <strong></strong><span class="cr-lag"></span>
    </div>
   </div>`
  const find=s=>root.querySelector(s)
  controls=root.querySelectorAll('button')
  trim=createCloudsTrimDesk(root,get,change)
  description=find('.cr-description');read=find('strong');lag=find('.cr-lag')
  trace=find('.cr-curve');marker=find('.cr-mark');status=find('.cr-status')
  head=find('.cr-timing')
  controls.forEach((button,i)=>button.onclick=()=>{
   const p=get()
   if(p?.id!=='clouds'||p.extras[5]===1||+(p.cloudsRate===1)===i)return
   if(i)p.cloudsRate=1
   else delete p.cloudsRate
   sync();change()
  })
 }
 function feedback(){
  status.textContent=measured<0?'Host only':measured!==mode?'Pending':held?'Frozen':'Live'
  head.dataset.held=held&&measured===mode?'1':'0'
 }
 function sync(){
  const p=get()
  root.hidden=p?.id!=='clouds'
  if(root.hidden){trim?.sync();mode=measured=-1;held=false;return}
  if(!controls)build()
  trim?.sync()
  const legacy=p.extras[5]===1,i=legacy?0:+(p.cloudsRate===1)
  controls.forEach((b,j)=>{b.disabled=legacy;b.setAttribute('aria-pressed',String(i===j))})
  description.textContent=legacy?'Studio 12 uses its original converter. Choose a firmware response in Panel to compare.':
   i?'193-tap FIR on input and output. Freeze and CV follow the input delay.':
   'Original Studio timing. Direct file sampling and linear output interpolation.'
  if(i!==mode){
   mode=i
   trace.setAttribute('d',impulsePath(i))
   marker.setAttribute('x',44+288*i)
   marker.setAttribute('y',58-56*cloudsImpulse(i)[96+96*i])
   read.textContent=i?'2 ms':'0 ms'
   lag.textContent=i?'48 samples in + 48 out':'No extra buffering'
  }
  feedback()
 }
 function live(packet){
  if(root.hidden||!controls)return
  trim?.live(packet)
  const freeze=!!packet?.state?.[32*21+2],rate=packet?.rate??-1
  if(freeze===held&&rate===measured)return
  held=freeze;measured=rate;feedback()
 }
 sync()
 return {sync,live}
}
