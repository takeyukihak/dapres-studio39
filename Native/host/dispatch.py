from pathlib import Path
import re,subprocess,json
d=Path(__file__).resolve().parent
headers=sorted((d/'gen').glob('*.h'))
includes=[];make=[];release=[];calls=[];masks=[]
for j,p in enumerate(headers):
 k=p.stem
 includes.append('#include "gen/'+p.name+'"')
 make.append(f'if(!strcmp(key,"{k}")&&!h->mods[{j}]){{w2c_{k}* w=h->mods[{j}]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_{k}_instantiate(w);attach(c,o,w2c_{k}_memory(w));')
 release.append(f'if(h->mods[{j}]){{wasm2c_{k}_free(h->mods[{j}]);free(h->mods[{j}]);}}')
 for name,ret,func,args in re.findall(r"/\* export: '([^']+)' \*/\n(void|u32|f32) (w2c_\w+)\(w2c_\w+\*([^)]*)\);",p.read_text()):
  types=args.split(', ')[1:]
  assert len(types)<=32 and all(t in ('f32','u32') for t in types)
  masks.append(str(sum(1<<i for i,t in enumerate(types) if t=='u32'))+'u')
  f=func+f'(h->mods[{j}]'+''.join(f',words[{i}]' if t=='u32' else f',(f32)a[{i}]' for i,t in enumerate(types))+')' 
  make.append(f'JS_SetPropertyStr(c,o,"{name}",JS_NewCFunctionMagic(c,call,"{name}",{len(types)},JS_CFUNC_generic_magic,{len(calls)}));')
  calls.append(f'case {len(calls)}:'+ (f+';return JS_UNDEFINED;' if ret=='void' else 'return JS_NewFloat64(c,'+f+');'))
 make.append('JS_FreeCString(c,key);return o;}')
assert len(calls)>=329
(d/'dispatch.inc').write_text('\n'.join(includes)+'''
static JSValue call(JSContext*c,JSValueConst self,int argc,JSValueConst*argv,int magic){
 // Match JS-to-Wasm i32 conversion for negative sentinels such as
 // peaksConfig(channel,-1,...). Direct double-to-u32 casts are not defined for -1.
 static const uint32_t word_masks[]={'''+','.join(masks)+'''};
 if((unsigned)magic>=sizeof(word_masks)/sizeof(word_masks[0]))return JS_ThrowInternalError(c,"Invalid DSP export");
 const uint32_t mask=word_masks[magic];
 Host*h=JS_GetContextOpaque(c);double a[32]={0};uint32_t words[32]={0};
 for(int i=0;i<argc&&i<32;i++){
  if(mask&(UINT32_C(1)<<i)){
   if(JS_ToUint32(c,&words[i],argv[i]))return JS_EXCEPTION;
  }else if(JS_ToFloat64(c,&a[i],argv[i]))return JS_EXCEPTION;
 }
 if(wasm_rt_impl_try())return JS_ThrowInternalError(c,"DSP trap");
 switch(magic){
'''.replace('if(wasm_rt_impl_try())','wasm_rt_trap_t trapped=wasm_rt_impl_try();if(trapped)')+'\n'.join(calls)+'''
 }return JS_UNDEFINED;
}
static JSValue unit(JSContext*c,JSValueConst self,int argc,JSValueConst*argv){
 Host*h=JS_GetContextOpaque(c);const char*key=JS_ToCString(c,argv[0]);if(!key)return JS_EXCEPTION;
 JSValue o=JS_NewObject(c);
 wasm_rt_trap_t trapped=wasm_rt_impl_try();if(trapped)goto bad;
'''+'\n'.join(make)+'''
bad: JS_FreeCString(c,key);JS_FreeValue(c,o);return JS_ThrowInternalError(c,"Missing or invalid DSP");
}
static void releaseUnits(Host*h){
'''+'\n'.join(release)+'\n}\n')
