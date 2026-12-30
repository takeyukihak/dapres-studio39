// The switch selection is separate from the play trace. A hold must not
// also advance a waveform on release. Release cancellation never edits it.
export function waveHold(el,channel,get,desk,clock=globalThis){
 if(!desk||channel<0||channel>3)return
 const down=el.onpointerdown,up=el.onpointerup,cancel=el.onpointercancel,
  click=el.onclick,keydown=el.onkeydown,keyup=el.onkeyup,blur=el.onblur,lost=el.onlostpointercapture
 let timer=null,handled=false,key=false
 function stop(){
  if(timer!==null)clock.clearTimeout(timer)
  timer=null
 }
 function start(){
  stop()
  const p=get();handled=false
  timer=clock.setTimeout(()=>{
   timer=null
   if(get()===p&&el.isConnected!==false)handled=desk.hold(channel)
  },600)
 }
 el.onpointerdown=e=>{down?.(e);if(!e.button&&!key)start()}
 el.onpointerup=e=>{stop();up?.(e)}
 el.onpointercancel=e=>{stop();handled=true;cancel?.(e)}
 el.onlostpointercapture=e=>{stop();lost?.(e)}
 el.onclick=e=>{
  if(handled){handled=false;return}
  if(!desk.press(channel))click?.(e)
 }
 el.onkeydown=e=>{
  if(e.key!==' '&&e.key!=='Enter')return keydown?.(e)
  e.preventDefault();e.stopPropagation()
  if(!e.repeat&&!key){key=true;start()}
 }
 el.onkeyup=e=>{
  if(!key||e.key!==' '&&e.key!=='Enter')return keyup?.(e)
  e.preventDefault();key=false;stop();el.onclick(e)
 }
 el.onblur=e=>{stop();key=false;blur?.(e)}
}
