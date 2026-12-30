#pragma once
#ifdef __cplusplus
extern "C" {
#endif
typedef struct Host Host;
Host* createHost(int index,float* io);
int renderHost(Host* h);
void destroyHost(Host* h);
const char* hostError(Host* h);
#ifdef __cplusplus
}
#endif
