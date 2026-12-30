#!/usr/bin/env node
/* Independent Studio 39 WebAssembly implementation of the host/test.c probes.
   Script arguments: /kit/host /extracted/Studio39 [--fresh].
   Use only the Studio 39 archive and corresponding checked-in kit.
   No PCM, user files or private credentials are accessed or saved. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const wasm = WebAssembly;
const [host,root,runMode='--duet'] = process.argv.slice(2);
assert(['--duet','--fresh'].includes(runMode));
const read = name => fs.readFileSync(path.join(host,name),'utf8');
const header = read('program.inc').trim();
assert(header.startsWith('static const char program[]=') && header.endsWith(';'));
const code = JSON.parse(header.slice(header.indexOf('=')+1,-1).replaceAll('\\?','?'));
const script = new Function(code);
const catalog = JSON.parse('['+read('test.inc').trim().slice(0,-1).replaceAll('{','[').replaceAll('}',']')+']');
const modules = new Map();
function start(spec,saturate){
  globalThis.productIndex=spec[0];
  globalThis.sharedIO=new ArrayBuffer(1024);
  globalThis.makeUnit = key => {
    assert(/^[0-9a-z_]+$/i.test(key));
    const stem = key==='core'?'engine/core':key.startsWith('alt')?'studio/alternate/'+key.slice(3):'studio/'+key;
    if(!modules.has(key)) modules.set(key, new wasm.Module(fs.readFileSync(path.join(root,stem+'.wasm'))));
    const dsp = new wasm.Instance(modules.get(key)).exports;
    if(!saturate || key!=='peaks') return dsp;
    // Model just one broken argument, leaving all other events, DSP and UI unchanged.
    return {...dsp,peaksConfig:(channel,fn,...args)=>dsp.peaksConfig(channel,Math.max(0,fn),...args)};
  };
  script();
  const io=new Float32Array(globalThis.sharedIO),c=io.subarray(192);
  c.set(spec[4],1);c[6]=spec[3];c[7]=112;c.fill(-1,12);
  return {io,c};
}
function measure(spec,saturate,fresh=false){
  const [id,count,initial] = spec;
  let instance;
  const peaks=[];
  for(let i=-1;i<count;i++){
    if(!instance||fresh) instance=start(spec,saturate);
    const {io,c}=instance;
    c[0]=i<0?initial:i;
    let n=i<0?1800:id===11?2300:520;
    if(fresh && id===18 && i>=0 && i<=3)n=2300;
    if(fresh && id===7 && (i===11||i===23))c.fill(0.2,12,20);
    let peak=0;
    for(let k=0;k<n;k++){
      for(let j=0;j<96;j++)io[j]=.31*Math.sin(.035*(k*48+j));
      c[11]=+(k%250===20);
      globalThis.step();
      for(let j=96;j<192;j++)peak=Math.max(peak,Math.abs(io[j]));
    }
    assert(Number.isFinite(peak));peaks.push(peak);
    if(!saturate)assert(peak>0,[id,i].join('/'));
  }
  return peaks;
}
if(runMode==='--duet'){
  const duet=catalog.find(spec=>spec[0]===7);
  const before=measure(duet,true),after=measure(duet,false);
  assert.deepEqual(before.flatMap((v,i)=>v?[]:[i-1]),[-1,0,1,2,3]);
  console.log('Duet index   saturated   WebAssembly');
  before.forEach((v,i)=>console.log(String(i-1).padStart(10),v.toFixed(8),after[i].toFixed(8)));
  console.log('PASS Five silent rows reproduced by changing only the negative function sentinel to zero. All 33 rows audible under WebAssembly integer conversion.');
} else {
  let count=0;
  for(const spec of catalog){
    const peaks=measure(spec,false,true);
    count+=peaks.length;
    console.log('product',spec[0],'fresh states',peaks.length,'minimum peak',Math.min(...peaks).toFixed(8));
  }
  assert.equal(count,700);
  console.log('PASS 700 fresh WebAssembly instances. 26 default and 674 indexed settings. Duet 11/23 A1..B4=0.2. Map 0..3 2300 ms. No state carry between cases.');
}
