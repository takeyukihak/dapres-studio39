#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "host.h"
#include "quickjs.h"
#include "wasm-rt-impl.h"
#include "wasm-rt-exceptions.h"
#include "program.inc"
struct Host {JSRuntime* rt;JSContext* ctx;JSValue step;void* mods[48];char error[256];};
static void noop(JSRuntime* rt,void* opaque,void* p){}
static void attach(JSContext*c,JSValue o,wasm_rt_memory_t*m){
 JSValue mem=JS_NewObject(c);
 JS_SetPropertyStr(c,mem,"buffer",JS_NewArrayBuffer(c,m->data,m->size,noop,NULL,0));
 JS_SetPropertyStr(c,o,"memory",mem);
}
#include "dispatch.inc"
static void problem(Host*h){
 JSValue e=JS_GetException(h->ctx);const char*msg=JS_ToCString(h->ctx,e);
 snprintf(h->error,sizeof h->error,"%s",msg?msg:"Engine failed");JS_FreeCString(h->ctx,msg);JS_FreeValue(h->ctx,e);
}
void destroyHost(Host*h){
 if(!h)return;
 if(h->ctx){JS_FreeValue(h->ctx,h->step);JS_FreeContext(h->ctx);}
 if(h->rt)JS_FreeRuntime(h->rt);
 releaseUnits(h);free(h);
}
Host* createHost(int index,float*io){
 Host*h=calloc(1,sizeof *h);
 if(!h)return NULL;
 wasm_rt_init();
 h->step=JS_UNDEFINED;
 if(!(h->rt=JS_NewRuntime())||!(h->ctx=JS_NewContext(h->rt))){destroyHost(h);return NULL;}
 JSContext*c=h->ctx;JS_SetContextOpaque(c,h);
 JSValue g=JS_GetGlobalObject(c);
 JS_SetPropertyStr(c,g,"productIndex",JS_NewInt32(c,index));
 JS_SetPropertyStr(c,g,"sharedIO",JS_NewArrayBuffer(c,(uint8_t*)io,sizeof(float)*256,noop,NULL,0));
 JS_SetPropertyStr(c,g,"makeUnit",JS_NewCFunction(c,unit,"makeUnit",1));
 JSValue result=JS_Eval(c,program,sizeof(program)-1,"Studio",JS_EVAL_TYPE_GLOBAL);
 if(JS_IsException(result))problem(h);
 JS_FreeValue(c,result);
 h->step=JS_GetPropertyStr(c,g,"step");JS_FreeValue(c,g);
 return h;
}
const char*hostError(Host*h){return h?h->error:"Allocation failed";}
int renderHost(Host*h){
 if(!h||h->error[0])return 0;
 JS_UpdateStackTop(h->rt);
 JSValue v=JS_Call(h->ctx,h->step,JS_UNDEFINED,0,NULL);
 if(JS_IsException(v))problem(h);
 JS_FreeValue(h->ctx,v);return !h->error[0];
}
