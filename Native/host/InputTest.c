#include "host.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
typedef struct { int id,count,mode,note;float v[5]; } Spec;
static const Spec products[]={
#include "test.inc"
};
int main(){ int errors=0;
 for(unsigned t=0;t<26;t++){
  Spec p=products[t];if(!(p.id==5||p.id==6||p.id==12||p.id==13||(p.id>=19&&p.id<=27)))continue;
  for(int mode=0;mode<p.count;mode++){
   float io[2][256]={0};Host*h[2];double silent=0,delta=0;
   for(int j=0;j<2;j++){
    float*c=io[j]+192; c[0]=mode;
    for(int z=0;z<5;z++)c[z+1]=p.v[z];
    c[6]=p.note;c[7]=112;for(int z=12;z<64;z++)c[z]=-1;
    h[j]=createHost(p.id,io[j]);if(!h[j]||*hostError(h[j]))return 1;
   }
   for(int k=0;k<700;k++){
    for(int j=0;j<96;j++)io[1][j]=.31*sin(.035*(k*48+j));
    for(int j=0;j<2;j++){io[j][203]=!k;if(!renderHost(h[j]))return 2;}
    for(int j=96;j<192;j++){
     silent=fmax(silent,fabs(io[0][j]));delta=fmax(delta,fabs(io[1][j]-io[0][j]));
    }
   }
   if(delta==0)errors++; printf("%02d %03d %.8f %.8f\n",p.id,mode,silent,delta);fflush(stdout);destroyHost(h[0]);destroyHost(h[1]);
  }
 }
 return errors?3:0;
}
