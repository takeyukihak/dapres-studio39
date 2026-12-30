#include "host.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
typedef struct { int id,count,mode,note;float v[5]; } Spec;
static const Spec products[]={
#include "test.inc"
};
int main(void){
 int total=0,issues=0;
 for(unsigned t=0;t<sizeof products/sizeof *products;t++){
  Spec p=products[t];float io[256]={0},*c=io+192;
  for(int j=0;j<5;j++)c[j+1]=p.v[j];
  c[6]=p.note;c[7]=112;for(int j=12;j<64;j++)c[j]=-1;
  Host*h=createHost(p.id,io);if(!h||*hostError(h)){fprintf(stderr,"%d init %s\n",p.id,hostError(h));return 1;}
  for(int i=-1;i<p.count;i++){
   c[0]=i<0?p.mode:i;double peak=0;
   int frames=i<0?1800:(p.id==11?2300:520);
   for(int k=0;k<frames;k++){
    for(int j=0;j<96;j++)io[j]=.31*sin(.035*(k*48+j));
    c[11]=k%250==20;
    if(!renderHost(h)){fprintf(stderr,"%d/%d %s\n",p.id,i,hostError(h));return 1;}
    for(int j=96;j<192;j++){
     if(!isfinite(io[j]))return 2;
     if(fabs(io[j])>peak)peak=fabs(io[j]);
    }
   }
   if(peak==0){
    issues++;
    fprintf(stderr,"SILENT %02d %03d\n",p.id,i);
   }
   if(i>=0)total++;
   printf("%02d %03d %.8f\n",p.id,i,peak);fflush(stdout);
  }
  destroyHost(h);
 }
 printf("Modes %d. Silent cases %d.\n",total,issues);return issues?3:0;
}
