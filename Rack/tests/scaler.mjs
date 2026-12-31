// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import {RingScaler,frequencyNormal} from '../web/studio/ring-scaler.js'
import {startRack} from '../web/studio/rack-state.js'

// Force the full digital update even after all filters reach rest.
class Full extends RingScaler{
 read(...args){this.settled=false;super.read(...args)}
}
const a=new Full(), b=new RingScaler(), p=startRack().nodes[1].p
assert.equal(p.extras[10],1)
const volts=Float64Array.of(0,frequencyNormal,0,0,0),samples=new Float64Array(240)
const keys=Object.keys(a).filter(k=>!k.startsWith("settled"))
let checks=0,filter=0,seed=1871
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
const orig=b.filter
b.filter=function(...args){++filter;orig.apply(this,args)}
function verify(){
 for(const name of keys){
  const x=a[name],y=b[name]
  if(ArrayBuffer.isView(x)){
   for(let i=0;i<x.length;i++)if(!Object.is(x[i],y[i]))throw Error([name,checks,i,x[i],y[i]].join(' '))
  }else if(!Object.is(x,y))throw Error([name,checks,x,y].join(' '))
 }
 ++checks
}
function scan(mask=0){
 const n=checks&1?24:0
 a.scan(p,volts,samples,mask,n);b.scan(p,volts,samples,mask,n);verify()
}
function group(name,n,run){
 const m=filter
 let first=0
 for(let i=0;i<n;i++){const k=filter;run(i);if(!first&&filter===k)first=i+1}
 const skip=n-filter+m
 console.log(name,{n,filter:filter-m,skip,first})
 return skip
}
assert.equal(group('starter',24000,()=>scan()),23998)
p.ring.amount[1]=1
group('full trim',3500,()=>scan())
p.ring.amount[1]=0
group('trim back to zero',24000,()=>scan())
assert.notEqual(a.lp[11],0)
p.v[2]=0
group('knob back to zero',12000,()=>scan())
group('patched controls, reattachment, ADC mux',4500,i=>{
 if(i%13===0)p.ring.amount[i%5]=random()*2-1
 if(i%15===0)p.v[i%4]=random()
 if(i%6===0)p.extras[1]=(i/6)%4
 if(i%29===0)p.extras[8]=20+48*random()
 if(i%407===0)a.active=b.active=false
 const mask=(i%100)<47?0:(random()*32)|0
 if(mask)for(let j=0;j<samples.length;j++)samples[j]=random()*30-15
 for(let k=0;k<5;k++)volts[k]=mask&(1<<k)?samples[k*48+(checks&1?24:0)]:random()-.5
 scan(mask)
})
group('all ADC channels, prime, reference, hysteresis',8000,i=>{
 if(i%17===0)for(let j=0;j<16;j++)a.adc[j]=b.adc[j]=(random()*4096)|0
 if(i%7===0)a.adc[i%16]=b.adc[i%16]=(random()*4096)|0
 const internal=!!(i&128),prime=i%113===0,zero=(i%113)>=74?Math.fround(.505):undefined
 a.read(internal,prime,zero);b.read(internal,prime,zero);verify()
})
group('stable ADC after modulation and changing internal note',10000,i=>{
 const internal=i>7000
 const prime=i===20||i===6000
 const zero=i>8500?Math.fround(.505):undefined
 a.read(internal,prime,zero);b.read(internal,prime,zero);verify()
})
console.log('Exact scalar and array state on every half block:',checks)
