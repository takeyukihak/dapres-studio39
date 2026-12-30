// Streams. The MCP23S17 driver enables each die independently for eight
// phases. Keep the two commands intact until the final screen transfer.
// Adapted from Émilie Gillet, streams/ui.cc and drivers/leds.cc (MIT).
export const streamDuty=value=>value?1+(value>>5):0
const inks=Array.from({length:81},(_,i)=>{
 const r=Math.floor(i/9),g=i%9
 return Object.freeze({r,g,v:i?1/.7:0,color:i?'rgb('+Math.round(r*255/8)+','+Math.round(g*255/8)+',0)':'#363839'})
})
export function streamInk(word){
 return inks[9*streamDuty((word>>8)&255)+streamDuty(word&255)]
}
export function streamLorenz(gain,frequency,led){
 if(led!==Math.min(3,((gain>>4)*5)>>4))return 0
 const color=Math.min(127,Math.max(-127,2*(frequency-128)))
 return color<0?((255+2*color)<<8)|255:0xff00|(255-2*color)
}
export const streamsColourPacket=(a,n)=>(a?.[n+7]>>>16)===0x53
