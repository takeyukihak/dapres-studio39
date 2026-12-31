// SPDX-License-Identifier: AGPL-3.0-only
// A feedback cable reads the preceding post-envelope signal. Rebuilding
// other routes must never substitute an unplayed oscillator for that block.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeNode,wire} from '../web/studio/rack-state.js'
globalThis.audioIO=new Float32Array(293)
globalThis.loadWasm=name=>new Uint8Array(readFileSync(new URL(
 (name==='core.wasm'?'../web/engine/':'../web/studio/')+name,import.meta.url)))
await import('../core/rack.js')
rackStart()
const set=p=>rackSet(JSON.stringify(p))
function take(id,out,edit,away){
 const p={version:1,nodes:[makeNode('n1',id),makeNode('n2','ears'),makeNode('n3','volts')],
  edges:[wire('w1','n1',out,'n2','jack:0'),wire('w2','n2',0,'n1','pitch',0)],
  listen:'n2',midi:'n1'}
 audioIO.fill(0);audioIO[97]=1;audioIO[291]=away?1:0
 set(p);rackReset()
 const result=new Float32Array(312*96)
 for(let t=0;t<312;t++){
  if(away&&(t===7||t===309)){p.listen='n3';set(p)}
  if(away&&(t===12||t===311)){p.listen='n2';set(p)}
  if(edit){
   if(t===3){p.nodes[0].x=119;set(p)}
   if(t===9||t===300)set({...p,nodes:[...p.nodes,makeNode('n4','volts')]})
   if(t===14||t===302)set(p)
   if(t===18||t===49||t===310){
    set({...p,edges:[]})
    set({...p,edges:[p.edges[0]]})
    set({...p,edges:p.edges.map((e,i)=>({...e,id:'w'+(i+3)}))})
    set(p)
   }
  }
  audioIO[98]=+(t===0||t===40)
  if(audioIO[98])audioIO.set(t?[128,60,0]:[144,60,90],99)
  rackRender()
  result.set(audioIO.subarray(0,96),t*96)
 }
 return result
}
let count=0
for(const [id,out] of [['plaits',1],['plaits',0],['braids',1],['edges',1],['tides2',0],['inflection',0]]){
 for(const away of [false,true]){
  const a=take(id,out,false,away),b=take(id,out,true,away)
  assert.ok(a.every(Number.isFinite)&&a.some(x=>Math.abs(x)>.001))
  if(!away)assert.ok(a.subarray(295*96).every(x=>Math.abs(x)<1e-7))
  const k=b.findIndex((x,i)=>!Object.is(a[i],x))
  assert.equal(k,-1,id+'/'+out+' away='+away+' at '+k+' '+a[k]+' '+b[k])
  count+=a.length/2
 }
}
console.log('Feedback continuity passed for',count,'stereo frames')
