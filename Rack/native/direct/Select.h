// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Voice.h"
#include "expanded/Defaults.h"
#include <juce_core/juce_core.h>

namespace rack::direct {
// Compile control updates on the editor or restore thread only. Unrecognized
// ports, firmware, actions and extensions stay with the full patch engine.
class Select {
    using Value=juce::var;
    Value base;
    static bool number(const Value& a){
        return a.isDouble()||a.isInt()||a.isInt64();
    }
    static bool same(const Value& a,const Value& b){
        if(number(a))return number(b)&&double(a)==double(b);
        if(a.isArray()){
            if(!b.isArray()||a.size()!=b.size())return false;
            for(int i=0;i<a.size();++i)if(!same(a[i],b[i]))return false;
            return true;
        }
        if(auto* obj=a.getDynamicObject()){
            auto* rhs=b.getDynamicObject();
            if(!rhs||obj->getProperties().size()!=rhs->getProperties().size())return false;
            for(auto& item:obj->getProperties())
                if(!rhs->hasProperty(item.name)||!same(item.value,b[item.name]))return false;
            return true;
        }
        return a.equalsWithSameType(b);
    }
    static unsigned cableId(const Value& name){
        if(!name.isString())return 0;
        const auto id=name.toString();
        if(id.length()<2||id.length()>9||id[0]!='w')return 0;
        unsigned v=1;
        for(int i=1;i<id.length();++i){
            if(id[i]<'0'||id[i]>'9')return 0;
            v=v*10u+(id[i]-'0');
        }
        return v;
    }
    static bool wire(const Value& edges,Wiring& w){
        if(!edges.isArray()||edges.size()>32)return false;
        unsigned ids[32]{};
        w={};
        for(int k=0;k<edges.size();++k){
            const auto& e=edges[k];
            if(!e.isObject()||!number(e["amount"])||!e["out"].isString())return false;
            const auto id=cableId(e["id"]);
            if(!id||std::find(ids,ids+k,id)!=ids+k)return false;
            ids[k]=id;
            const auto out=e["out"].toString();
            if(out.length()!=1||out[0]<'0'||out[0]>'6')return false;
            unsigned lane=out[0]-'0';
            if(same(e["from"],"n2")){
                if(lane!=1&&lane!=2)return false;
                lane+=6;
            }else if(!same(e["from"],"n1"))return false;
            const auto& dest=e["input"];
            const double amount=double(e["amount"]);
            if(same(e["to"],"n2")&&lane<7){
                if(same(dest,"strum")){
                    if(!w.strum.add(lane,amount))return false;
                    w.triggers[lane]=id;
                }else if(!same(dest,"pitch")||!w.pitch.add(lane,amount))return false;
            }else if(same(e["to"],"n3")){
                if(same(dest,"clouds:6")){
                    if(!w.left.add(lane,amount))return false;
                }else if(!same(dest,"clouds:7")||!w.right.add(lane,amount))return false;
            }else return false;
        }
        return w.complete();
    }
    const Value defaults=juce::JSON::parse(juce::String::fromUTF8(networkDefaults));
    static unsigned nodeId(const Value& value){
        if(!value.isString())return 0;
        const auto text=value.toString();
        if(text.length()<2||text.length()>9||text[0]!='n')return 0;
        unsigned k=1;
        for(int j=1;j<text.length();++j){
            if(text[j]<'0'||text[j]>'9')return 0;
            k=k*10u+unsigned(text[j]-'0');
        }
        return k;
    }
    bool network(const Value& p,Profile& out) const {
        auto* root=p.getDynamicObject();
        const auto& nodes=p["nodes"];const auto& edges=p["edges"];
        if(!root||!same(p["version"],base["version"])||root->hasProperty("actions")||
           !nodes.isArray()||nodes.size()<1||nodes.size()>29||
           !edges.isArray()||edges.size()+1!=nodes.size()||
           defaults.size()!=29)return false;
        out=Profile{};
        auto& plan=out.network;
        for(auto key:{"running","sync","muted"})if(root->hasProperty(key)&&!p[key].isBool())return false;
        out.running=bool(p["running"]);
        out.sync=!root->hasProperty("sync")||bool(p["sync"]);
        if(root->hasProperty("volume")){
            if(!number(p["volume"]))return false;
            out.volume=double(p["volume"]);
            if(!(out.volume>=0&&out.volume<=1))return false;
        }
        if(bool(p["muted"]))out.volume=0.;
        const bool pair=nodes.size()==2&&
            (same(nodes[0]["p"]["id"],defaults[0]["id"])||same(nodes[1]["p"]["id"],defaults[0]["id"]));
        const bool panel=nodes.size()==1||pair;
        const bool enabled=!same(p["midi"],"off");
        if(panel&&enabled)return false;
        juce::String names[29];
        for(int i=0;i<nodes.size();++i){
            const auto& row=nodes[i];const auto& settings=row["p"];
            auto* obj=row.getDynamicObject();auto* params=settings.getDynamicObject();
            const auto k=nodeId(row["key"]);
            if(!obj||!params||!k||obj->hasProperty("rear")||obj->hasProperty("strumLag")||
               std::find(plan.keys.begin(),plan.keys.end(),k)!=plan.keys.end())return false;
            for(auto field:{"x","y"})if(obj->hasProperty(field)&&
                (!number(row[field])||!(std::abs(double(row[field]))<=100000.)))return false;
            int slot=0;
            while(slot<29&&!same(settings["id"],defaults[slot]["id"]))++slot;
            if(slot==29)return false;
            const bool target=pair&&slot==0&&nodeId(p["listen"])==k;
            const unsigned lane=target?NetworkPlan::secondLead:unsigned(slot);
            if(plan.keys[lane])return false;
            plan.keys[lane]=k;names[slot]=row["key"].toString();
            const auto& ref=defaults[slot];
            if(panel){
                const auto& note=settings["note"];
                if(!number(note)||!(double(note)>=12.&&double(note)<=105.)||
                   double(note)!=std::floor(double(note)))return false;
                if(slot==0&&pair&&!target)plan.driverNote=double(note);
                else{
                    if(nodeId(p["listen"])!=k)return false;
                    plan.panel=unsigned(slot);
                    plan.panelNote=double(note);
                }
            }else if(slot>=5){
                if(!same(settings,ref))return false;
                continue;
            }
            auto* wanted=ref.getDynamicObject();
            if(!wanted||params->getProperties().size()!=wanted->getProperties().size())return false;
            for(const auto& entry:wanted->getProperties()){
                if(entry.name==juce::Identifier("v")||(panel&&entry.name==juce::Identifier("note")))continue;
                if(!params->hasProperty(entry.name)||!same(settings[entry.name],entry.value))return false;
            }
            const auto& v=settings["v"];
            if(!v.isArray()||v.size()!=5)return false;
            for(int j=0;j<5;++j){
                if(!number(v[j])||!(double(v[j])>=0.&&double(v[j])<=1.))return false;
                plan.dial[panel?(slot==0&&pair&&!target?1:0):slot][j]=double(v[j]);
            }
        }
        if(panel){
            if(plan.panel>=NetworkPlan::noPanel)return false;
            if(!pair)return true;
            const auto to=plan.panel==NetworkPlan::plaits?NetworkPlan::secondLead:plan.panel;
            const auto& wire=edges[0];
            if(!plan.keys[0]||!wire.isObject()||!cableId(wire["id"])||!same(wire["out"],"0")||
               !same(wire["input"],"pitch")||!number(wire["amount"])||
               nodeId(wire["from"])!=plan.keys[0]||nodeId(wire["to"])!=plan.keys[to]||
               !(std::abs(double(wire["amount"]))<=1.))return false;
            plan.amount[0]=double(wire["amount"]);
            return true;
        }
        if(enabled){
            // The default active Multi precedes all other automatic targets.
            // Its unchanged preset and single path to Listen are required.
            const unsigned key=plan.keys[NetworkPlan::multiSlot];
            if(!key||(root->hasProperty("midi")&&!same(p["midi"],"auto")&&nodeId(p["midi"])!=key))
                return false;
            plan.multiMidi=true;
        }
        if(!plan.keys[5]||nodeId(p["listen"])!=plan.keys[5])return false;
        unsigned ids[28]{},used=0;
        for(int i=0;i<edges.size();++i){
            const auto& wire=edges[i];
            if(!wire.isObject()||!same(wire["out"],"0")||!same(wire["input"],"pitch")||
               nodeId(wire["to"])!=plan.keys[5]||!number(wire["amount"])||
               !(std::abs(double(wire["amount"]))<=1.))return false;
            const auto id=cableId(wire["id"]),k=nodeId(wire["from"]);
            if(!id||!k||std::find(ids,ids+i,id)!=ids+i)return false;
            ids[i]=id;
            unsigned slot=0;
            while(slot<29&&plan.keys[slot]!=k)++slot;
            if(slot==29||slot==5||(used&(1u<<slot)))return false;
            used|=1u<<slot;
            plan.amount[slot]=double(wire["amount"]);
            unsigned pos=plan.count++;
            while(pos&&names[slot]<names[plan.order[pos-1]]){
                plan.order[pos]=plan.order[pos-1];--pos;
            }
            plan.order[pos]=slot;
        }
        return true;
    }
public:
    explicit Select(const std::string& initial):base(juce::JSON::parse(juce::String::fromUTF8(initial.c_str()))){}
    bool compile(const Value& p,Profile& out) const {
        if(network(p,out))return true;
        auto* o=p.getDynamicObject();
        if(!o||!same(p["version"],base["version"])||
           !p["nodes"].isArray()||p["nodes"].size()!=3||
           base["nodes"].size()!=3||o->hasProperty("actions"))return false;
        out=Profile{};
        if(same(p["listen"],"n2"))out.listen=1;
        else if(!same(p["listen"],"n3"))return false;
        if(!wire(p["edges"],out.wiring))return false;
        out.receive=!same(p["midi"],"off");
        if(out.receive&&o->hasProperty("midi")&&!same(p["midi"],base["midi"])&&!same(p["midi"],base["nodes"][1]["key"]))return false;
        for(const char* key:{"muted","sync","running"})
            if(o->hasProperty(key)&&!p[key].isBool())return false;
        out.running=bool(p["running"]);
        if(o->hasProperty("volume")){
            if(!number(p["volume"]))return false;
            out.volume=double(p["volume"]);
            if(!(out.volume>=0&&out.volume<=1))return false;
        }
        if(bool(p["muted"]))out.volume=0;
        out.sync=!o->hasProperty("sync")||bool(p["sync"]);
        for(int k=0;k<3;++k){
            const auto& row=p["nodes"][k];
            const auto& ref=base["nodes"][k];
            const auto& params=row["p"];
            auto* obj=params.getDynamicObject();auto* want=ref["p"].getDynamicObject();
            if(!same(row["key"],ref["key"])||!obj||!want||
               row.getDynamicObject()->hasProperty("rear")||
               obj->getProperties().size()!=want->getProperties().size())return false;
            if(row.getDynamicObject()->hasProperty("strumLag")){
                const auto& lag=row["strumLag"];
                if(k!=1||!number(lag)||!(double(lag)>=0&&double(lag)<=48)||
                   double(lag)!=std::floor(double(lag)))return false;
                out.wiring.lag=unsigned(double(lag));
            }
            for(const char* key:{"x","y"})
                if(row.getDynamicObject()->hasProperty(key)&&(!number(row[key])||!(std::abs(double(row[key]))<=100000.)))return false;
            for(auto& entry:want->getProperties()){
                if(entry.name==juce::Identifier("v"))continue;
                if(!obj->hasProperty(entry.name)||!same(params[entry.name],entry.value))return false;
            }
            const auto& v=params["v"];
            if(!v.isArray()||v.size()!=5)return false;
            for(int j=0;j<5;++j){
                if(!number(v[j]))return false;
                auto value=double(v[j]);if(!(value>=0&&value<=1))return false;
                out.dial[k][j]=value;
            }
        }
        return true;
    }
};
}
