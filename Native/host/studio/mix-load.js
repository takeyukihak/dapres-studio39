// D’APRÈS measurement option. A destination resistance is applied only
// when that physical output has a plug. A scope is a high-impedance tap.
// The same load is used on each patched output, independently of fan-out.
export const loadSpec=[9,'Patched load',0,'High impedance|100 kΩ|25 kΩ|10 kΩ']
const load=[0,100000,25000,10000]
export function loaded(p,series){
 const ohms=p.original?0:load[p.extras?.[9]]
 return ohms?ohms/(ohms+series):1
}
// Zero was reserved in Studio 18 saves. It keeps the previous filter law.
export const timingSpec=[10,'RC timing',0,'Studio 18|Linear ramp']
