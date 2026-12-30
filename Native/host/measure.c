#include "host.h"
#include <stdio.h>
#include <time.h>
#include <math.h>
int main(){
 for(int i=1;i<=28;i++){
 if(i==4||i==17)continue;
 float a[256]={0};float*c=a+192;
 for(int j=1;j<6;j++)c[j]=.55;
 c[6]=52;c[7]=120;for(int j=12;j<64;j++)c[j]=-1;
 Host*h=createHost(i,a);double peak=0;clock_t t=clock();
 for(int k=0;k<300;k++){
 for(int j=0;j<96;j++)a[j]=.31*sin(.035*(k*48+j));
 c[11]=!(k%170);
 if(!renderHost(h))break;
 for(int j=96;j<192;j++){if(!isfinite(a[j]))return 2;if(fabs(a[j])>peak)peak=fabs(a[j]);}
 }
 printf("%02d %.5f %.3f %s\n",i,peak,(clock()-t)/(double)CLOCKS_PER_SEC/.3,hostError(h));fflush(stdout);
 destroyHost(h);
 }
}
