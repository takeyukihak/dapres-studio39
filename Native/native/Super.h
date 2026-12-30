#pragma once
namespace dapres {
struct Super {
 alignas(32) unsigned char data[393216];
 void init();
 ~Super();
 Stereo next(Stereo,const Parameters&,double);
};
}
