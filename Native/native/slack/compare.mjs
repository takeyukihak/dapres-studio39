// SPDX-License-Identifier: GPL-3.0-or-later
// Reference: unmodified Studio 30 Slack, direct impulse input (source=0),
// polyphony=4, floating point, direct controls and Studio 30 monitor.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import {endianness} from 'node:os'
const original=readFileSync(new URL('./reference/slack.js',import.meta.url))
assert.equal(createHash('sha256').update(original).digest('hex'),'fdc910297a6cc744dd9dbe995789e211cbf6edb40e406d9e54c19f594a45d32f')
const {Slack} = await import('data:text/javascript;base64,'+original.toString('base64'))
const host = {mem:new Float32Array(16),controlPtr:0,slackContact:0,slackCount:0,slackVelocity:1}
host.mem[0]=2 // 4 voices
const dsp = new Slack(host)
const normal = [.31,.66,.62,.3]
const tests = [
  ['No trigger',2000,()=>[52,-1,1]],
  ['Soft',2000,i=>[52,i?-1:0,.02]],
  ['Medium',2000,i=>[52,i?-1:0,.52]],
  ['Hard',2000,i=>[52,i?-1:0,.98]],
  ['Wide gap',2000,i=>[52,i?-1:0,.98,0,[1,.66,.62,.30]]],
  ['Offset 23',2000,i=>[52,i?-1:23,.98]],
  ['Pitch bend',2000,i=>[52,i?-1:0,.82,i<550?0:1.5]],
  ['Four voices',3000,i=>[52+Math.min(3,Math.floor(i/240))*3,i%240===0&&i<960?17:-1,.86]],
  ['Motion',2000,i=>[52,i===0?0:-1,.91,0,
    [.20+.35*Math.min(1,i/600),.6+.2*Math.min(1,i/1000),.67,.23+.4*Math.min(1,i/700)]]],
  ['Tight gap',2000,i=>[52,i?-1:0,1,0,[.08,.66,.62,.3]]]
]
const exe=resolve(process.argv[2] || './SlackTests')
let total=0,worst=0
for (const [name,blocks,input] of tests) {
  let dcL=0,dcR=0,requests='',j=0
  host.slackCount=0
  dsp.reset()
  const reference = new Float32Array(blocks*48),counts = new Uint32Array(blocks)
  for(let i=0;i<blocks;i++){
    const [note,offset,v,bend=0,knobs=normal]=input(i)
    const [s,b,d,p]=knobs.map(Math.fround)
    host.mem[6]=bend
    host.mem[13]=offset
    host.slackVelocity=Math.fround(v)
    requests+=[+(!i),note,offset,host.slackVelocity,host.mem[6],s,b,d,p].join(' ')+'\n'
    dsp.render(p,s,b,d,note,offset>=0)
    counts[i]=host.slackCount
    for (let k=0;k<24;k++) {
      // Studio 30 engine.js, Instrument.resonance + Instrument.monitor
      const l=dsp.odd[k]+.52*dsp.even[k],r=.83*dsp.odd[k]+.95*dsp.even[k]
      dcL+=.0013*(l-dcL);dcR+=.0013*(r-dcR)
      reference[j++]=.58*Math.tanh(.66*(l-dcL))
      reference[j++]=.58*Math.tanh(.66*(r-dcR))
    }
  }
  const run=spawnSync(exe,['--compare'],{input:requests,maxBuffer:16*1024*1024})
  if(run.error)throw run.error
  assert.equal(run.status,0,run.stderr.toString())
  assert.equal(run.stdout.byteLength,blocks*196)
  const data=new DataView(run.stdout.buffer,run.stdout.byteOffset,run.stdout.byteLength)
  const le=endianness()==='LE'
  let max=0,squared=0
  for(let i=0;i<blocks;i++) {
    assert.equal(data.getUint32(i*196+192,le),counts[i],name+' contact count at block '+i)
    for(let k=0;k<48;k++){
      const diff=data.getFloat32(i*196+4*k,le)-reference[i*48+k]
      max=Math.max(max,Math.abs(diff));squared+=diff*diff
    }
  }
  assert(max <= 1e-6, name+' signal difference '+max)
  console.log(name.padEnd(14),String(counts.at(-1)).padStart(6),'contacts, peak error',max.toExponential(3),'RMSE',Math.sqrt(squared/reference.length).toExponential(3))
  total+=blocks*24
  worst=Math.max(worst,max)
}
console.log('PASS Studio 30 Slack comparison,',total,'stereo frames,',total/24,'contact checks, peak error',worst)
