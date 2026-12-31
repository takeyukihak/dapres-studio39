// SPDX-License-Identifier: AGPL-3.0-only
#include "Machine.h"
#include "direct/Voice.h"
#include <array>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <locale>
#include <sstream>

namespace {
struct Event { unsigned char status=0,a=0,b=0; };
std::string number(double v) {
    std::ostringstream out;
    out.imbue(std::locale::classic());
    out<<std::setprecision(17)<<v;
    return out.str();
}
void replace(std::string& s,const std::string& name,const std::string& value,size_t offset=0){
    const auto key="\""+name+"\":";
    auto first=s.find(key,offset);
    if(first==std::string::npos)throw std::runtime_error("Missing "+name);
    first+=key.size();
    const auto last=s[first]=='['?s.find(']',first)+1:s.find_first_of(",}",first);
    s.replace(first,last-first,value);
}
}
int main(int argc,char**argv){
    if(argc<2||argc>3)return 2;
    rack::Machine reference(argv[1]);
    const auto original=reference.open();
    rack::direct::Starter native;
    rack::direct::Profile plan;
    constexpr double stock[3][5]={{.5,.61,.5,.32,.1},{.31,.8,.9,.3,.22},{.17,.45,.74,.68,.18}};
    constexpr int edits=160, span=31;
    unsigned errors=0,audible=0,gate=0,plates=0;
    for(int j=0;j<edits;++j){
        std::string json=original;
        const auto master=j==0?.5:double((j*29)%101)/100.;
        const bool muted=(j%13==4||j%13==5);
        plan.sync=(j/7)%2==0;
        plan.volume=muted?0.:master;
        replace(json,"view",j&1?"\"imprint\"":"\"hardware\"");
        replace(json,"muted",muted?"true":"false");
        replace(json,"sync",plan.sync?"true":"false");
        replace(json,"volume",number(master));
        // Include navigation and level changes that leave the three rows intact.
        for(int n=0;n<3;++n){
            std::string values="[";
            for(int k=0;k<5;++k){
                auto& v=plan.dial[n][k];
                if(j==0)v=stock[n][k];
                else if(j<=30){
                    if((j-1)%15==5*n+k)v=j<=15?0.:1.;
                }else if(j%11!=0)v=double((j*(17+5*n+3*k)+7*n+13*k)%997)/996.;
                if(k)values+=",";
                values+=number(v);
            }
            const auto key=json.find("\"key\":\"n"+std::to_string(n+1)+"\"");
            replace(json,"v",values+"]",key);
        }
        reference.patch(json);
        native.configure(plan);
        for(int k=0;k<span;++k){
            const int tick=j*span+k;
            const float bpm=91.25f+float((tick/73)%63);
            Event e{};
            if(tick%233==0)e={144,54,92};
            if(tick%233==16)e={224,0,70};
            if(tick%233==129)e={128,54,0};
            auto& io=reference.io;io.fill(0);
            io[96]=bpm;io[97]=1;io[98]=e.status!=0;io[291]=2;
            io[99]=e.status;io[100]=e.a;io[101]=e.b;
            reference.render();
            std::array<float,96> out;
            if(!native.render(out.data(),&e,e.status!=0,true,bpm))return 3;
            for(int i=0;i<48;++i){
                if(argc==3){
                    gate+=io[96+i]!=native.volt[i]||io[144+i]!=native.gate[i];
                    plates+=io[192+i]!=native.plate.left[i]||io[240+i]!=native.plate.right[i];
                }
                if(std::memcmp(io.data()+2*i,out.data()+2*i,2*sizeof(float))){
                    if(!errors)std::cerr<<"First difference at edit "<<j<<" block "<<k<<" frame "<<i
                        <<" reference "<<io[2*i]<<' '<<io[2*i+1]<<" actual "<<out[2*i]<<' '<<out[2*i+1]<<'\n';
                    ++errors;
                }
                audible+=io[2*i]!=0||io[2*i+1]!=0;
            }
        }
    }
    std::cout<<"configurations="<<edits<<" blocks="<<span*edits<<" stereo frames="<<span*edits*48
             <<" active="<<audible<<" differences="<<errors;
    if(argc==3)std::cout<<" voltage differences="<<gate<<" plate differences="<<plates;
    std::cout<<std::endl;
    return !audible||errors||gate||plates;
}
