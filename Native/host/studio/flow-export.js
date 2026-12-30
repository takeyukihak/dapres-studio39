import {flowNames} from './flow-trace.js'
// Nominal electrical quantities use volts. Logic and processor states are
// separate columns, never converted to monitor or display coordinates.
const signals={
 peaks:['Trig 1 flags','Trig 2 flags','Aligned 1 flags','Aligned 2 flags'],
 streams:['Gain I','Gain II','Cutoff I (Hz)','Cutoff II (Hz)','Meter I','Meter II'],
 frames:['Gain I','Gain II','Gain III','Gain IV','Monitor gain I','Monitor gain II','Monitor gain III','Monitor gain IV','Frame word']
}
export function flowCSV(id,f){
 const d=f?.flow
 if(!d||!Object.hasOwn(signals,id))return ''
 if(d.jacks?.length!==1024*flowNames[id].length||d.trace?.length!==1024*signals[id].length)return ''
 const rows=[['sample','time (s)',...flowNames[id].map(s=>s+' (V)'),...signals[id]].join(',')]
 const start=Number.isSafeInteger(f.rendered)?f.rendered-1023:0
 for(let i=0;i<1024;i++){
  const row=[start+i,(start+i)/48000]
  for(const plane of [d.jacks,d.trace])for(let j=i;j<plane.length;j+=1024)row.push(plane[j])
  rows.push(row.join(','))
 }
 return rows.join('\n')+'\n'
}
export function saveFlow(id,f){
 const text=flowCSV(id,f)
 if(!text)return
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}))
 a.download='Dapres-'+id+'-48k-'+(f.rendered??'print')+'.csv'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
