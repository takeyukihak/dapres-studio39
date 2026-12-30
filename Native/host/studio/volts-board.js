// Volts v0.1 board by Émilie Gillet, 2013. Adaptation by Takeyuki Hakozaki.
// PCB geometry and adapted artwork CC BY-SA 3.0. See volts-board-notes.txt.
import {voltsBoard as b} from './volts-data.js'
export {voltsBoard} from './volts-data.js'

const names={in:'IN',ground:'GND',out:'OUT',open:'NC'}
const labels={in:'Regulator input',ground:'Ground contacts',out:'Regulator output',open:'Unconnected contacts'}
const path=([x,y,u,v])=>'M'+x+' '+y+'L'+u+' '+v
const box=([x,y,a,c])=>'M'+x+' '+y+'H'+a+'V'+c+'H'+x+'Z'
const legend=b.mark.map(box).join('')
const outline=b.edges.map(path).join('')
const silk=b.silk.reduce((a,w)=>{a[w[4]]=(a[w[4]]||'')+path(w);return a},{})
const tracks={}
for(const r of b.routes)tracks[r.net]=(tracks[r.net]||'')+path(r.line)
const silver='#e1e1e1',blue='#0048bd',yellow='#f5ed59',ink='#061939'
const number=x=>+x.toFixed(5)
function padRing(p){
 const r=number(p.diameter/2)
 if(!p.shape)return '<rect x="'+(-r)+'" y="'+(-r)+'" width="'+p.diameter+'" height="'+p.diameter+'"/>'
 const a=number(r*(Math.SQRT2-1))
 return '<path d="M'+[-a,r,a,r,r,a,r,-a,a,-r,-a,-r,-r,-a,-r,a].join(' ')+'Z"/>'
}
function type(x,y,text,size,anchor='middle',color=silver,bold=600){
 return '<text x="'+x+'" y="'+number(b.height-y)+'" text-anchor="'+anchor+'" fill="'+color+'" font-size="'+size+'" font-weight="'+bold+'">'+text+'</text>'
}
const inscription='<path d="'+legend+'" stroke="'+blue+'" stroke-width=".2" stroke-linejoin="round"/>'
const boardArt='<path d="'+legend+'" fill="'+silver+'"/>'
const cache=new Map()
// Coordinates in voltsBoard are millimetres with origin at bottom left.
// The transform keeps the original top view, including reflected packages.
export function voltsSVG(active=''){
 if(!Object.hasOwn(names,active)||typeof active!=='string')active=''
 if(cache.has(active))return cache.get(active)
 const net=names[active],chosen=k=>k===active
 const {width:w,height:h}=b
 const text=net||'IC1',caption=labels[active]||'OKI-78SR'
 const flip='translate(0 '+h+') scale(1 -1)'
 const layers=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Volts 0.1 board · '+caption+'">',
 '<title>Volts 0.1 · '+caption+'</title>',
 '<metadata>https://creativecommons.org/licenses/by-sa/3.0/ · https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86/volts/hardware_design/pcb</metadata>',
 '<desc>Original board by Émilie Gillet, 2013. Independent layout study by Takeyuki Hakozaki, CC BY-SA 3.0. Copper paths and legends are overlaid for inspection. Ground plane extents are schematic.</desc>',
 '<g transform="'+flip+'"><rect width="'+w+'" height="'+h+'" fill="'+blue+'"/>']
 // Layer 1 and 16 use a shared GND polygon boundary. Its right edge
 // extends 0.02 mm beyond Dimension. Only show the clipped extent.
 if(chosen('ground'))layers.push('<rect width="'+w+'" height="'+h+'" fill="'+yellow+'" opacity=".12"/>')
 layers.push('<g fill="none" stroke-linecap="round" stroke-linejoin="round">')
 for(const [key,d] of Object.entries(tracks)){
  const lit=chosen(key)
  layers.push('<path data-track="'+key+'" d="'+d+'" stroke="'+(lit?yellow:silver)+'" stroke-width="'+b.routes.find(r=>r.net===key).width+'" opacity="'+(lit?'.9':active?'.13':'.23')+'"/>')
 }
 for(const [width,d] of Object.entries(silk))layers.push('<path d="'+d+'" stroke="'+silver+'" stroke-width="'+width+'" opacity=".52"/>')
 layers.push('<path d="'+path(b.guide)+'" stroke="#fe021e" stroke-width="'+b.guide[4]+'"/>',
  '<path d="'+outline+'" stroke="'+(chosen('ground')?yellow:silver)+'" stroke-width=".14"/></g>')
 // A thin outline separates both functional legends from the routes.
 layers.push(inscription,boardArt,'</g><g font-family="Grotesk,Inter,Helvetica,Arial,sans-serif">')
 layers.push(type(6.985,10.64,text,3.28,'middle',active?yellow:silver,700),
  type(6.985,9.19,caption,.84),type(6.985,6.21,b.value,.68,'middle',silver,500),
  type(16.51,23.57,'JP1    2 × 8',.79))
 for(const p of b.pads){
  const lit=chosen(p.net)
  const label=p.part==='IC1'?type(p.x,17.59,p.label,.73,'middle',lit?yellow:silver):
   type(p.x+(p.number%2?1.99:-1.94),p.y-.31,p.label,.79,'middle',lit?yellow:silver)
  layers.push('<g stroke="'+blue+'" stroke-width=".16" stroke-linejoin="round">'+label+'</g>',label)
 }
 layers.push('</g><g transform="'+flip+'">')
 for(const p of b.pads){
  const lit=chosen(p.net),hint=p.id+' · '+labels[p.net]
  layers.push('<g data-pad="'+p.id+'" data-net="'+p.net+'" transform="translate('+p.x+' '+p.y+')" fill="'+(lit?yellow:active?'#9db7db':silver)+'" cursor="pointer" aria-label="'+hint+'"><title>'+hint+'</title>')
  if(lit&&p.shape)layers.push('<circle r="1.145" fill="none" stroke="'+yellow+'" stroke-width=".095"/>')
  layers.push(padRing(p),'<circle r="'+number(p.drill/2)+'" fill="'+ink+'"/>',
   '<circle r="1.255" fill="transparent" pointer-events="all"/></g>')
 }
 layers.push('</g></svg>')
 const svg=layers.join('')
 cache.set(active,svg)
 return svg
}

