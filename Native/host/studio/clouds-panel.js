// The ten input indices follow the panel, from FREEZE to TEXTURE.
export const cloudsNames=['Freeze','Trigger','Position','Size','V/oct','Blend','In L','In R','Density','Texture']
const source='Auto|Open|DC|Left|Right|Gate|Strike|LFO|Noise'
export const cloudsSpecs=[
 [5,'Control response',0,'Firmware · WSOLA restart|Studio 12|Firmware · unmodified|ADC scan · WSOLA restart|ADC scan · original'],
 [0,'Buffer',0,'16-bit stereo|16-bit mono|8-bit stereo|8-bit mono'],
 [6,'Input gain',.5],
 [7,'Blend destination',0,'Dry / wet|Stereo spread|Feedback|Reverb'],
 [1,'Dry / wet',1],[2,'Stereo spread',.8],[3,'Feedback',0],[4,'Reverb',0],
 ...cloudsNames.flatMap((name,j)=>[[8+j,name+' source',0,source],[18+j,name+' · DC',0,null,-10000,10000]])
]
export function cloudsVisible(p,i){
 if(p.extras[5]===1)return i<6
 return i<18||p.extras[i-10]===2
}
// Relative to a nominal unity level at noon, with a 10% midpoint audio taper.
export const cloudsGain=x=>(3.3+50*Math.pow(x,3.321928094887362))/8.3
export function cloudsDisplay(p,i){
 const v=p.extras[i]
 if(i===6){const d=20*Math.log10(cloudsGain(v));return (d>.05?'+':'')+d.toFixed(1)+' dB'}
 if(i>=18)return (v>0?'+':'')+(v*.001).toFixed(3)+' V'
 return ''
}
