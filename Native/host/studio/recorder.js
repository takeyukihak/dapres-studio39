// Keep the last eight seconds of the rendered stereo stream in memory.
export class Recorder {
 constructor(){this.frames=[];this.limit=375}
 add(frame){this.frames.push(frame);if(this.frames.length>this.limit)this.frames.shift()}
 wav(){
 const n=this.frames.length*1024,size=8*n,buffer=new ArrayBuffer(size+56)
 const view=new DataView(buffer),uint=(at,value)=>view.setUint32(at,value,true)
 const text=(at,s)=>[...s].forEach((c,i)=>view.setUint8(at+i,c.charCodeAt(0)))
 text(0,'RIFF');uint(4,size+48);text(8,'WAVEfmt ');uint(16,16);uint(20,131075)
 uint(24,48000);uint(28,384000);uint(32,32*65536+8);text(36,'fact');uint(40,4);uint(44,n)
 text(48,'data');uint(52,size)
 let at=56
 for(const f of this.frames)for(let i=0;i<1024;i++){
 view.setFloat32(at,f.a[i],true);view.setFloat32(at+4,f.b[i],true);at+=8
 }
 return buffer
 }
}
