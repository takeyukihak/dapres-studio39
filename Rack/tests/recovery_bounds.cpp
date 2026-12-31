// SPDX-License-Identifier: AGPL-3.0-only
#include <Stream.h>
#include <cstdio>

int main(){
    constexpr unsigned pressure=rack::Requests::capacity-rack::Requests::reserve;
    int failures=0;
    auto test=[&](const char* name,bool independent,int slope,unsigned queue,int expected){
        rack::Recovery r;
        int first=-1;
        for(int t=0;t<=768;t+=8){
            int growth=slope*(t/64);
            if(r.skip(t,t+63+growth,queue+growth,false,independent)){first=t;break;}
        }
        auto resume=!r.skip(769,768,0,false,independent)&&!r.skip(770,800,64,false,independent);
        auto offline=!r.skip(771,800,pressure,true,independent);
        printf("%s first=%d expected=%d resume=%d offline=%d\n",name,first,expected,resume,offline);
        failures+=(first!=expected||!resume||!offline);
    };
    test("flat",true,0,128,768);
    test("small",true,8,128,768);
    test("large",true,9,128,128);
    test("serial",false,0,128,128);
    test("near",true,0,pressure-64,128);
    test("pressure",true,0,pressure,0);
    // Three callbacks followed by a gap. Verify that both counters
    // must drain, that extra work is bounded and that resets retire it.
    auto bursts=[&](const char* name,int base,bool queueFalls,bool deadlineFalls,
                    bool grow,bool serial,int expected){
        rack::Recovery r;
        int first=-1;
        for(int t=0;t<=1408;t+=8){
            const int bump=(t/8%4)*8/3;
            const int extra=grow&&t>=768?2:0;
            const unsigned depth=base+(queueFalls?bump:0)+extra;
            const auto frontier=t+63+(deadlineFalls?bump:0)+extra;
            if(r.skip(t,frontier,depth,false,!serial)){first=t;break;}
        }
        bool resume=!r.skip(1410,1409,0,false,true)&&r.quietTicks==0;
        bool exact=!r.skip(1411,1480,pressure,true,true)&&r.quietTicks==0;
        printf("%s first=%d expected=%d resume=%d offline=%d\n",name,first,expected,resume,exact);
        failures+=(first!=expected||!resume||!exact);
    };
    bursts("bursts",128,true,true,false,false,1024);
    bursts("depth only",128,true,false,false,false,768);
    bursts("deadline only",128,false,true,false,false,768);
    bursts("headroom",380,true,true,false,false,832);
    bursts("new growth",128,true,true,true,false,768);
    bursts("serial bursts",128,true,true,false,true,128);
    return failures;
}
