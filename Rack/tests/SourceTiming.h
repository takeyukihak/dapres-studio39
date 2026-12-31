// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <algorithm>

// Diagnostic only. The last output position can be integral even when
// the preceding fractional sample needs a tap in a later source interval.
// Earlier fractional positions cannot reach farther than the last one.
inline long long lastRackSourceTick(int last,int count,int rate){
    const auto tick=[rate](int frame){
        const double pos=double(frame)*48000./rate;
        const auto n=static_cast<long long>(pos);
        return (n+(pos==n?0:2))/48;
    };
    auto latest=tick(last);
    if(last>0&&count>1)latest=std::max(latest,tick(last-1));
    return latest;
}
