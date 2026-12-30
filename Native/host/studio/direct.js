// A number entry is temporary. Normal keyboard and MIDI shortcuts resume on blur.
export function direct(l,index,id,reset){
 const slider=l.querySelector('input[type=range]'),out=l.querySelector('output')
 const offset=index===0&&['beads','clouds'].includes(id)?60:0
 const loop=index===5&&id==='marbles'
 const gain=id==='shelves'&&index>=2&&index<=5
 const read=v=>gain?Number((.3*v-15).toFixed(1)):v-offset
 const write=v=>gain?(v+15)/.3:v+offset
 const decimal=gain||index>=2&&!loop
 const unit=gain?'dB':loop?'steps':index===0?offset?'semitones':'MIDI note':index===1?'BPM':'percent'
 out.tabIndex=0
 out.setAttribute('role','button')
 out.title='Enter '+unit+' · Double-click the slider to reset'
 function change(value){
  if(slider.disabled||!Number.isFinite(value))return
  slider.value=value
  slider.dispatchEvent(new Event('input',{bubbles:true}))
 }
 slider.ondblclick=e=>{e.preventDefault();change(slider.dataset?.length?1+(Math.floor(reset*2.55)>>3):reset)}
 out.onclick=e=>{e.preventDefault();edit()}
 out.onkeydown=e=>{
  if(['Enter',' '].includes(e.key)){e.preventDefault();edit()}
 }
 function edit(){
  if(slider.disabled||l.querySelector('.number-entry'))return
  const input=document.createElement('input'),steps=slider.dataset?.length==='steps'
  input.className='number-entry'
  input.type='number';input.inputMode=gain||offset?'text':decimal?'decimal':'numeric'
  input.setAttribute('aria-label',unit==='BPM'?'Tempo in BPM':slider.getAttribute('aria-label')+' in '+(steps?'steps':unit))
  input.min=read(+slider.min);input.max=read(+slider.max);input.step=decimal&&!steps?.1:1
  input.value=read(+slider.value)
  l.append(input)
  input.style.top=out.offsetTop+'px'
  input.style.height=out.offsetHeight+'px'
  let cancel=false
  input.onkeydown=e=>{
   e.stopPropagation()
   if(e.key==='Escape'||e.key==='Enter'){
    e.preventDefault();cancel=e.key==='Escape';input.blur();out.focus({preventScroll:true})
   }
  }
  input.onblur=()=>{
   if(!cancel&&input.value!==''&&l.isConnected){
    const x=Math.min(+input.max,Math.max(+input.min,input.valueAsNumber)),n=decimal&&!steps?Math.round(x*10)/10:Math.round(x)
    change(write(n))
   }
   input.remove()
  }
  input.focus({preventScroll:true});input.select()
 }
}
