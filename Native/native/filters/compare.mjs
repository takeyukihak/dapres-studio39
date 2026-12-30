// SPDX-License-Identifier: GPL-3.0-or-later
// The original JS files in reference/ are unchanged Studio 30 sources.
// Signal routing reproduces circuits.js, with separate L and R instances.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { filterModels } from './reference/filter-models.js'
import { shelvesModel } from './reference/shelves-model.js'

const executable = resolve(process.argv[2] || './FiltersTests')
const frames = 8192
let total = 0, highest = 0
const models = [[19, filterModels.blades], [20, filterModels.ripples], [21, shelvesModel]]
function create(kind, model, mode) {
  const state = model.create()
  const extras = []
  for (const [slot, , value] of model.spec) extras[slot] = value
  const p = { mode, v: new Float32Array(5), extras }
  const io = {
    input: new Float64Array(model.inputs.length),
    connected: new Uint8Array(model.inputs.length),
    out: new Float64Array(model.outputs.length),
    info: new Float64Array(4), hold: false
  }
  io.connected[0] = 1
  if (kind === 20) io.connected[3] = 1
  return (samples, n, input) => {
    p.v.set(samples.subarray(n+1,n+6))
    io.extension = p.v[4]
    io.input[0] = Math.max(-12, Math.min(12, 5 * input))
    if (kind === 20) io.input[3] = io.input[0]
    state.tick(p,io)
    return Math.fround(io.out[0] * .2)
  }
}
function trial(kind,model,mode,test) {
  const left = create(kind,model,mode), right = create(kind,model,mode)
  const x = new Float32Array(frames * 8), reference = new Float32Array(frames * 2)
  let rng = 137
  const noise = () => {
    rng = (Math.imul(1664525,rng) + 1013904223) >>> 0
    return rng / 2147483648 - 1
  }
  for (let i = 0; i < frames; ++i) {
    const n = i * 8
    x[n] = mode
    let controls = model.values
    if (test === 'extension') controls = [.6,.34,.43,.33,.44]
    if (test === 'automation' && (i % 257) < 173) controls = [.46,.38,.52,.57,.07]
    x.set(controls,n+1)
    x[n+6] = i === 0 ? .5 : noise() * .08
    x[n+7] = i === 0 ? -.625 : noise() * .12
    reference[i*2] = left(x,n,x[n+6])
    reference[i*2+1] = right(x,n,x[n+7])
  }
  const result = spawnSync(executable,['--render',String(kind)],{input: Buffer.from(x.buffer)})
  if (result.error) throw result.error
  if (result.status !== 0 || result.stdout.length !== reference.byteLength)
    throw Error('C++ render failure: ' + result.stderr.toString())
  const actual = new Float32Array(result.stdout.buffer, result.stdout.byteOffset, reference.length)
  let worst = 0
  for (let i = 0; i < reference.length; ++i)
    worst = Math.max(worst,Math.abs(actual[i]-reference[i]))
  if (!(worst <= 2e-6)) throw Error([kind,mode,test,worst].join(' '))
  console.log('PASS',kind,mode,test,'max |Δ|',worst)
  highest = Math.max(highest,worst)
  total += frames
}
for (const [kind,model] of models)
  for (let i=0; i < model.modes.split('|').length; ++i)
    for (const test of ['default','extension','automation'])
      trial(kind,model,i,test)
console.log('PASS',total,'stereo frames, overall max |Δ|',highest)
