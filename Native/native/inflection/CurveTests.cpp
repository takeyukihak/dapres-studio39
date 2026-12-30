// SPDX-License-Identifier: GPL-3.0-or-later
// Studio 30 / Inflection 29, standalone control-curve checks.
#include "Curve.h"
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <limits>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

using dapres::Curve;

static void check(bool ok, const char* test) {
    if (!ok) { std::cerr << "FAIL " << test << '\n'; std::exit(1); }
}

static void unitTests() {
    Curve c;
    check(c.count==4 && c.fired[0] && c.fired[3] && c.fired[5] && c.fired[6],"Folds onset locations");
    int previous=0, changes=0;
    const int expected[]={0,30,41,45,58,64,70,76};
    for (int i=0;i<=100;++i) {
        c.reshape(i*.01);
        if (c.count!=previous) {
            check(changes<8 && i==expected[changes] && c.count==previous+1,"Folds edge");
            ++changes; previous=c.count;
        }
    }
    check(changes==8,"all Folds edges");
    c.set(c.h,c.t,.5,120,43,12);
    check(c.period==2000,"120 BPM");
    c.set(c.h,c.t,.5,90,43,12);
    check(c.period==2667,"90 BPM");
    const double nan=std::numeric_limits<double>::quiet_NaN(),inf=std::numeric_limits<double>::infinity();
    for (int step=0;step<256;++step) {
        Curve::Row times{},levels{};
        for (int i=0;i<8;i++) {
            times[i]=(step>>i)&1 ? -5.0 : 5.0;
            levels[i]=(step+i)%2 ? .53 : .82;
        }
        if (step%3==0) {
            times[6]=nan; levels[4]=inf; levels[3]=nan; times[0]=-inf;
        }
        c.set(levels,times,step==1?nan:double(step)/128,step==2?inf:step,-100,255);
        check(c.root==30 && c.span==24 && c.bpm>=30 && c.bpm<=240,"domain repair");
        check(c.t[0]>=.024 && c.t[7]<=.976, "end constraints");
        for (int i=0;i<8;++i) {
            check(std::isfinite(c.h[i]) && c.h[i]>=0 && c.h[i]<=1,"level bounds");
            if(i>0)check(c.t[i]-c.t[i-1]>=.047-1e-15,"spacing");
            check(std::abs(c.at(c.t[i])-c.h[i])<1e-13,"knot height");
        }
        for (int i=0;i<=1024;++i) {
            const double x=i/1024.0, y=c.at(x);
            check(std::isfinite(y) && y>=-1e-15 && y<=1+1e-15,"curve boundedness");
        }
    }
    check(c.at(nan)==0 && !c.gate(nan) && !c.gate(inf) && !c.gate(-1) && c.at(2)==0,"invalid position");
    c.set({},c.t,.5,120,43,12);
    check(c.count==0 && !c.gate(.12) && c.at(.5)==0,"rests");
    std::cout << "PASS native: Folds transitions 0,30,41,45,58,64,70,76%, 120 BPM 2000 ms, 90 BPM 2667 ms\n"
                 "PASS native: 256 malformed layouts, aliasing, endpoints, 262400 bounded samples, zero-height rests\n";
}

static void writeValue(double x) {
    static_assert(sizeof(double)==8 && std::numeric_limits<double>::is_iec559,"Float64 required");
    std::cout.write(reinterpret_cast<const char*>(&x),sizeof(x));
}
template<typename T> static void writeRow(const T& row) {
    for (const auto value:row) writeValue(value);
}
static void send(const Curve& c) {
    writeValue(c.count);writeValue(c.period);writeValue(c.bpm);writeValue(c.root);writeValue(c.span);writeValue(c.art);
    writeRow(c.h);writeRow(c.t);writeRow(c.b);writeRow(c.notes);writeRow(c.fired);writeRow(c.accent);
    writeRow(c.split);writeRow(c.floor);writeRow(c.gap);writeRow(c.score());
    auto one=[&c](double x){writeValue(c.segment(x));writeValue(c.at(x));writeValue(c.gate(x));};
    for(int i=0; i<=1024; ++i) one(i/1024.0);
    for(double x:c.b) one(x);
    for(double x:c.t) one(x);
    for(int i=0;i<8;++i) one(c.b[i+1]-c.gap[i+1]*(c.b[i+1]-c.t[i]));
}
int main(int argc,char** argv) {
    if(argc!=2 || std::strcmp(argv[1],"--compare")!=0) { unitTests(); return 0; }
#ifdef _WIN32
    _setmode(_fileno(stdout),_O_BINARY);
#endif
    int index;
    double art;
    while(std::cin>>index>>art) {
        Curve c;
        if (index>=0) {
            c.preset(index);
            if (art>=0) c.reshape(art);
        } else {
            double bpm;
            int root,span;
            Curve::Row h{},t{};
            std::cin>>bpm>>root>>span;
            for (double& v:h) std::cin>>v;
            for (double& v:t) std::cin>>v;
            check(bool(std::cin),"input");
            c.set(h,t,art,bpm,root,span);
        }
        send(c);
    }
}
