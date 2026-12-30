// SPDX-License-Identifier: GPL-3.0-or-later
// Compare every stage of the port to the source Curve, without a browser.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import {endianness} from 'node:os'
const data=readFileSync(new URL('./reference/inflection-core.js',import.meta.url))
assert.equal(createHash('sha256').update(data).digest('hex'),'e41d62e51dbbf5f84a37448180adb520b5b4dacf68a66f6d300be2559325ec3f')
const {Curve,preset,valid,scores}=await import('data:text/javascript;base64,'+data.toString('base64'))
const cases=[]
let requests=''
for(let i=0;i<4;i++){
  cases.push(preset(i))
  requests+=i+' -1\n'
  for(let a=0;a<=100;a++){
    cases.push({...preset(i),art:a})
    requests+=i+' '+(a*.01)+'\n'
  }
}
for(let j=0;j<32;j++){
  const p=preset(j%4)
  p.art=(37*j)%101;p.bpm=30+(j*43)%211;p.span=(7*j)%25;p.root=30+(3*j)%25
  p.h=p.h.map((_,k)=>((23*k+3*j)%101)/100)
  requests+=[-1,p.art*.01,p.bpm,p.root,p.span,...p.h,...p.t].join(' ')+'\n'
  cases.push(p)
}
const exe=resolve(process.argv[2]||'./CurveTests')
const r=spawnSync(exe,['--compare'],{input:requests,maxBuffer:32*1024*1024})
if (r.error) throw r.error
assert.equal(r.status,0,r.stderr.toString())
const view=new DataView(r.stdout.buffer,r.stdout.byteOffset,r.stdout.byteLength)
const le=endianness()==='LE'
let offset=0,mx=0,samples=0
function compare(want,exact=false){
  const got=view.getFloat64(offset,le)
  offset+=8
  const err=Math.abs(got-want)
  if (!(err<=(exact?0:1e-12))) throw Error('value '+offset/8+' differs: '+got+' versus '+want)
  mx=Math.max(mx,err)
}
for (const p of cases) {
  assert(valid(p))
  const c=new Curve(p)
  for(const v of [c.count,c.period,c.bpm,c.root,c.span])compare(v,true)
  compare(c.a)
  for(const field of ['h','t','b','notes','fired','accent','split','floor','gap']){
    const exact=['notes','fired','split'].includes(field)
    for(const v of c[field])compare(v,exact)
  }
  for(const entry of c.score())compare(entry)
  function one(x){
    compare(c.segment(x),true)
    compare(c.at(x))
    compare(+c.gate(x),true)
    samples++
  }
  for(let i=0;i<=1024;i++)one(i/1024)
  for(const x of c.b)one(x)
  for(const x of c.t)one(x)
  for(let i=0;i<8;i++)one(c.b[i+1]-c.gap[i+1]*(c.b[i+1]-c.t[i]))
}
assert.equal(offset,r.stdout.byteLength)
console.log('PASS comparison:',scores.map(row=>row[0]).join(', '),'/ 0..100% and 32 custom curves')
console.log(cases.length,'settings,',samples,'phase samples,',offset/8,'scalar checks, peak absolute error',mx)
