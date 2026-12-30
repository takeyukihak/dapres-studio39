// Veils 11.0 only. Wiper current in mA, time in 48 kHz sample periods.
// Thevenin resistance is 50 kΩ · x(1−x). C = 100 nF, Rload = 120 kΩ.
// See veils-offset-notes.txt for the derivation and numerical bounds.
const alpha=1/240,beta=1/576
// 12-point Gauss–Legendre on [0,1], transformed by u = x^4/2.
// Reflect about the midpoint to resolve both ends of the pot track.
const u=[
 3.612716952651578e-9,.000002641264122505874,.00008759842686474345,
 .0009063841879627018,.004990929458943568,.018298638405477373,
 .05009801214997359,.10939070573389389,.19838358591763425,
 .3066532440928233,.41079464851554504,.4818140781233209
]
const w=[
 3.69711496134876e-8,.000011783350969920285,.00024376832205996236,
 .0017848873727717501,.007373633942254119,.020846940180349282,
 .04437042709139455,.07469315737862417,.10156776100499446,
 .11094065108211686,.09228444873919911,.045882504564116265
]
// Integrated decay over the final h of a linear sweep ending at b.
// Use log1p of the positive ratio in either direction. A vertical
// endpoint short to either source removes the previous voltage.
function decay(x,b,d,h){
 const den=x<b?x*(1-b):b*(1-x)
 if(!den)return 0
 return Math.exp(-beta*h-alpha*Math.log1p(d*h/den)/d)
}
function slope(x,b,d,h){
 const r=120+50*x*(1-x)
 return decay(x,b,d,h)*10*(120+50*x*x)/(r*r)
}
export function veilsSweep(current,a,b,start,end){
 if(b===0||b===1)return end
 const delta=b-a,d=Math.abs(delta)
 if(!d){
  const tau=100e-6*120*50*b*(1-b)/(120+50*b*(1-b))
  return end+Math.exp(-1/(48000*tau))*(current-end)
 }
 let integral=0
 for(let j=0;j<u.length;j++){
  const t=u[j]
  integral+=w[j]*(slope(a+delta*t,b,d,1-t)+slope(b-delta*t,b,d,t))
 }
 const value=end+decay(a,b,d,1)*(current-start)-delta*integral
 // A passive divider cannot exceed the supply rails.
 return Math.max(0,Math.min(10/120,value))
}
