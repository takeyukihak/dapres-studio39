// The sampling ranks and acquisition windows are from the 13-channel ADC1
// setup in elements/drivers/cv_adc.cc. The extra 5 cycles are the estimate
// printed there, not a measurement. Gate (2) and audio (4, 5) are separate.
export const cvJacks=[0,1,3,6,7,8,9,10,11,12,13,14,15]
export const acquisitionHz=168000000/2/8
export const cvTicks=new Uint16Array(16)
export const cvFrames=new Float64Array(16)
let tick=0
for(const [rank,jack] of cvJacks.entries()){
 tick+=rank<3?480:144
 cvTicks[jack]=tick
 cvFrames[jack]=tick*48000/acquisitionHz
 tick+=5
}
export function inputAge(jack){
 if(!cvTicks[jack])return jack===2?'GPIO':'Audio'
 return (500-cvTicks[jack]*1e6/acquisitionHz).toFixed(1)+' µs old'
}
