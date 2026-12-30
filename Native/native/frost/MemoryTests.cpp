// D’APRÈS Frost / FRZ1 persistence tests, with the actual Clouds DSP.
// Run this executable separately. The synthetic signal never leaves RAM.
// Bash, from the directory containing CMakeLists.txt:
// mi=third_party/mi
// c++ -std=c++17 -O2 -pthread -DTEST=1 -fno-strict-aliasing -fwrapv -Wno-multichar -include native/Compat.h -I"$mi" native/frost/MemoryTests.cpp "$mi"/clouds/dsp/{correlator,granular_processor,mu_law}.cc "$mi"/clouds/dsp/pvoc/{frame_transformation,phase_vocoder,stft}.cc "$mi"/clouds/resources.cc "$mi"/stmlib/dsp/{units,atan}.cc "$mi"/stmlib/utils/random.cc -o MemoryTests
// ./MemoryTests
#include "Memory.h"
#include <cstdlib>
#include <memory>
#include <vector>

namespace {
using Memory = dapres::FrostMemory;
using Blob = std::vector<unsigned char>;
constexpr std::size_t channel = 65408;
void check(bool ok, const char* why) {
    if (!ok) { std::fprintf(stderr, "FAIL %s\n", why); std::exit(1); }
}
struct Device {
    clouds::GranularProcessor core;
    alignas(16) unsigned char large[118784], small[channel];
    clouds::ShortFrame input[32]{}, output[32]{};
    void init(std::size_t size = channel) {
        core.Init(large, sizeof(large), small, size);
        core.set_silence(false);
        core.set_quality(0);
        core.set_playback_mode(clouds::PLAYBACK_MODE_GRANULAR);
        core.Prepare();
    }
    void boundary(Memory& m, int mode, bool freeze) {
        core.set_playback_mode(static_cast<clouds::PlaybackMode>(mode));
        core.Prepare();
        m.before(core,freeze,mode);
    }
    int process(Memory& m, int mode, bool freeze, unsigned* rng = nullptr) {
        for (auto& s : input) {
            if (rng) {
                *rng = *rng * 1664525u + 1013904223u;
                s.l = short(int(*rng >> 18) - 8192);
                s.r = short(int(*rng >> 19) - 4096);
            } else s = {};
        }
        boundary(m,mode,freeze);
        auto& p = *core.mutable_parameters();
        p.position = .27f; p.size = .49f; p.density = .76f;
        p.texture = .49f; p.dry_wet = 1.f; p.freeze = freeze;
        p.pitch = 0.f; p.feedback = 0.f; p.reverb = 0.f; p.stereo_spread = .5f;
        core.Process(input,output,32);
        int peak = 0;
        for (auto& s : output) peak = std::max({peak,std::abs(int(s.l)),std::abs(int(s.r))});
        return peak;
    }
};
std::unique_ptr<Device> device(std::size_t size = channel) {
    auto result = std::make_unique<Device>();
    result->init(size);
    return result;
}
unsigned word(const Blob& b, std::size_t offset) {
    std::uint32_t x;
    std::memcpy(&x,b.data()+offset,4);
    return x;
}
void verify(Device& f, const Blob& src) {
    f.core.PreparePersistentData();
    clouds::PersistentBlock parts[4]{};
    std::size_t n = 0;
    f.core.GetPersistentData(parts,&n);
    check(n == 3 && parts[0].size == 12, "state layout");
    auto& s = *static_cast<const clouds::PersistentState*>(parts[0].data);
    check(!s.quality && !s.spectral, "quality or mode");
    for (int i=0; i<2; ++i) {
        check(unsigned(s.write_head[i]) == word(src,8 + 4*i), "cursor mismatch");
        check(parts[1+i].size == channel, "memory size");
        check(std::memcmp(parts[1+i].data, src.data()+20+i*channel, channel) == 0, "PCM mismatch");
    }
}
Blob record(int mode, unsigned rng) {
    Memory m;
    auto f = device();
    Blob data(Memory::bytes);
    check(!m.save(data.data()),"empty mailbox");
    for (int i=0; i<1171; ++i) f->process(m,mode,false,&rng);
    check(!m.save(data.data()),"saved while recording");
    f->process(m,mode,true);
    check(m.save(data.data()),"capture");
    check(word(data,8) == (1171*32) % 32696, "wrapped cursor");
    verify(*f,data);
    for (int i=0; i<20; ++i) f->process(m,mode,true);
    verify(*f,data);
    auto clean = device();
    m.reset();
    clean->process(m,mode,true);
    verify(*clean,data);
    f->process(m,mode,false,&rng);
    check(!m.save(data.data()),"unfreeze invalidation");
    return data;
}
void roundtrip(int mode, const Blob& data, bool early) {
    Memory m;
    auto f = device();
    Blob unaligned(data.size()+1), checkBlob(data.size());
    std::copy(data.begin(),data.end(),unaligned.begin()+1);
    if (!early) m.reset();
    check(m.restore(unaligned.data()+1,data.size()),"restore");
    if (early) {
        m.reset();
        f->process(m,3,true);
        f->process(m,mode,false);
        m.reset();
        f = device();
    }
    check(m.save(checkBlob.data()) && data == checkBlob,"pending save");
    f->process(m,mode,true);
    verify(*f,data);
    int peak = 0;
    for (int i=0; i<1500; ++i) peak = std::max(peak,f->process(m,mode,true));
    check(peak > 3,"silent after recall");
    verify(*f,data);
    check(m.save(checkBlob.data()) && data == checkBlob,"saved state changed");
    std::printf("PASS mode=%d restore=%s peak=%d cursor=%u full PCM exact\n", mode,
                early ? "before-prepare" : "after-prepare",peak,word(data,8));
    m.clear();
    check(!m.save(checkBlob.data()),"clear pending");
    f->process(m,mode,true);
    for (std::size_t i=0; i<channel; ++i) check(!f->large[i] && !f->small[i],"old PCM after clear");
}
void put(Blob& data, std::size_t offset, std::uint32_t value) {
    std::memcpy(data.data()+offset,&value,4);
}
// Independent table-based CRC32. Malformed packets with a *valid* checksum
// must still fail the structural tests.
void reseal(Blob& b) {
    std::uint32_t table[256]{};
    for (unsigned i=0; i<256; ++i) {
        unsigned v = i;
        for (int j=0; j<8; ++j) v = (v & 1) ? (v>>1)^0xedb88320u : v>>1;
        table[i] = v;
    }
    unsigned c = 0xffffffffu;
    for (std::size_t i=0; i<b.size()-4; ++i) c = (c>>8)^table[(c^b[i])&255];
    put(b,b.size()-4,~c);
}
void corrupt(const Blob& data) {
    Memory m;
    check(!m.restore(nullptr,data.size()) && !m.save(nullptr), "null argument");
    check(!m.restore(data.data(),data.size()-1) && !m.restore(data.data(),data.size()+1), "bad size");
    check(m.restore(data.data(),data.size()),"known good packet");
    for (int n=0; n<12; ++n) {
        Blob bad = data;
        switch (n) {
            case 0: bad[0] ^= 1; break;
            case 1: put(bad,4,channel+4); break;
            case 2: put(bad,8,0xffffffffu); break;
            case 3: put(bad,12,0xffffffffu); break;
            case 4: put(bad,8,32696); put(bad,12,32696); break;
            case 5: put(bad,8,3); put(bad,12,3); break;
            case 6: put(bad,12,0); break;
            case 7: put(bad,16,1); break;
            case 8: put(bad,16,256); break;
            case 9: bad[20] ^= 1; break;
            case 10: bad[20+2*channel-1] ^= 1; break;
            case 11: bad[12345] ^= 4; break;
        }
        if (n != 11) reseal(bad);
        check(!m.restore(bad.data(),bad.size()),"accepted malformed packet");
    }
    Blob out(data.size());
    check(m.save(out.data()) && out == data,"bad packet replaced good data");
    std::puts("PASS malformed magic, lengths, heads, quality, spectral, tails, CRC and null input");
}
void incompatible(const Blob& data) {
    Memory m;
    Blob scratch(data.size());
    auto f = device();
    f->process(m,3,true);
    check(!m.save(scratch.data()),"spectral memory captured");
    f->core.set_quality(2);
    f->boundary(m,0,true);
    check(!m.save(scratch.data()),"low-fidelity captured");
    f->core.set_quality(1);
    f->boundary(m,0,true);
    check(!m.save(scratch.data()),"mono captured");
    f = device(channel-8);
    f->boundary(m,0,true);
    check(!m.save(scratch.data()),"wrong PCM length captured");
    check(m.restore(data.data(),data.size()),"queue for valid device");
    f->boundary(m,0,true);
    f = device();
    f->boundary(m,0,true);
    verify(*f,data);
    std::puts("PASS spectral, low-fi, mono and wrong-size buffer excluded");
}
void concurrency(const Blob& a, const Blob& b) {
    Memory m;
    auto f = device();
    std::atomic<bool> done{false};
    check(m.restore(a.data(),a.size()),"initial restore");
    std::thread writer([&]{
        for (int i=0; i<100; ++i) {
            const Blob& in = i%2 ? a : b;
            check(m.restore(in.data(),in.size()),"threaded restore");
        }
        done.store(true);
    });
    std::thread reader([&]{
        Blob out(a.size());
        for (int i=0; i<100; ++i)
            check(m.save(out.data()) && (out == a || out == b),"torn image");
    });
    int count=0;
    do {
        f->process(m,0,true);
        if (!(++count%61)) m.reset();
    } while (!done.load());
    writer.join(); reader.join();
    f->process(m,0,true);
    verify(*f,a);
    std::printf("PASS 100 concurrent saves + 100 restores, %d audio blocks, last restore exact\n", count);
}
}
int main() {
    for (int mode=0; mode<3; ++mode) {
        auto data = record(mode,123);
        roundtrip(mode,data,false);
        roundtrip(mode,data,true);
    }
    auto data = record(0,135);
    corrupt(data);
    incompatible(data);
    concurrency(data,record(0,987));
}
