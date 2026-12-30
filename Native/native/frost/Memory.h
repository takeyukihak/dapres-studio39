// D’APRÈS / Frost. Stereo Clouds recording memory at 32 kHz, 16-bit.
// One audio consumer (before), host-only save/restore/clear. Keep this object
// outside the reinitialised Clouds processor. reset() only requests replay.
#pragma once
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <thread>
#include "clouds/dsp/granular_processor.h"

namespace dapres {
class FrostMemory final {
    using Word = std::uint32_t;
    using Byte = unsigned char;
    using Processor = clouds::GranularProcessor;
    static constexpr std::size_t channel = 65408;
    static constexpr std::size_t words = channel / sizeof(Word);
    static constexpr Word frames = channel / sizeof(std::int16_t) - kInterpolationTail;
    static constexpr Word magic = stmlib::FourCC<'F','R','Z','1'>::value;
    static constexpr Word stat  = stmlib::FourCC<'s','t','a','t'>::value;
    static constexpr Word buff  = stmlib::FourCC<'b','u','f','f'>::value;
    static constexpr std::size_t left = 7, right = left + words + 2;
    static_assert(sizeof(clouds::PersistentState) == 12 && kInterpolationTail == 8,
                  "Recheck Clouds state layout before changing the DSP");
    static_assert(offsetof(clouds::PersistentState, quality) == 8 &&
                  offsetof(clouds::PersistentState, spectral) == 9);
    static_assert(std::atomic<bool>::is_always_lock_free);
#if defined(__BYTE_ORDER__) && __BYTE_ORDER__ != __ORDER_LITTLE_ENDIAN__
#error Frost FRZ1 requires a little-endian target
#endif

public:
    // FRZ1: magic, bytes per channel, two sample cursors, flags (all zero),
    // two complete PCM rings, then CRC32 over everything except the checksum.
    static constexpr std::size_t bytes = 24 + 2 * channel;
    FrostMemory() noexcept = default;
    FrostMemory(const FrostMemory&) = delete;
    FrostMemory& operator=(const FrostMemory&) = delete;

    // Notify after a processor reset or prepare. An unapplied host restore
    // survives a reset. A captured Freeze also survives a sample-rate change.
    void reset() noexcept { replay.store(true, std::memory_order_release); }

    // Call on the DSP thread after Prepare(), before setting parameters.
    // A busy mailbox costs one atomic operation. Retry at the next 32-frame
    // boundary. Never wait, touch the host buffer, compute a CRC or allocate.
    void before(Processor& v, bool freeze, int mode) noexcept {
        const bool pcm = mode >= 0 && mode <= 2 &&
                         static_cast<int>(v.playback_mode()) == mode && v.quality() == 0;
        if (!freeze || !pcm) resumed = true;
        if (busy.test_and_set(std::memory_order_acquire)) return;
        if (resumed && state == State::captured) state = State::empty;
        resumed = false;
        if (pcm) {
            if (state == State::erase) {
                // Erase a previous preset's recording on the audio thread.
                // Do this even when the new preset has Freeze disabled.
                if (load(v)) state = State::empty;
            } else if (freeze) {
                if (state == State::pending ||
                    (state == State::captured && replay.load(std::memory_order_acquire))) {
                    if (load(v)) state = State::captured;
                } else if (state == State::empty) {
                    if (capture(v)) state = State::captured;
                }
            }
        }
        busy.clear(std::memory_order_release);
    }

    // Host calls only. No dereferencing a live DSP pointer on this thread.
    bool save(void* dst) const noexcept {
        if (!dst) return false;
        auto* output = static_cast<Byte*>(dst);
        {
            HostAccess access(busy);
            if (state != State::captured && state != State::pending) return false;
            const Word header[] = {magic, static_cast<Word>(channel), packet[2], packet[3], 0u};
            std::memcpy(output, header, sizeof(header));
            std::memcpy(output + 20, packet.data() + left, channel);
            std::memcpy(output + 20 + channel, packet.data() + right, channel);
        }
        const Word crc = checksum(output, bytes - 4);
        std::memcpy(output + bytes - 4, &crc, sizeof(crc));
        return true;
    }

    // src may be unaligned. Reject a malformed state before touching the
    // mailbox. No OS or host-provided pointers, sizes or tags enter Clouds.
    bool restore(const void* src, std::size_t n) noexcept {
        if (!src || n != bytes) return false;
        const auto* input = static_cast<const Byte*>(src);
        Word h[5], crc;
        std::memcpy(h, input, sizeof(h));
        std::memcpy(&crc, input + bytes - 4, 4);
        if (h[0] != magic || h[1] != channel || !heads(h[2],h[3]) || h[4] != 0 ||
            !mirrored(input + 20) || !mirrored(input + 20 + channel) ||
            checksum(input, bytes - 4) != crc) return false;
        HostAccess access(busy);
        describe(h[2], h[3]);
        std::memcpy(packet.data() + left, input + 20, channel);
        std::memcpy(packet.data() + right, input + 20 + channel, channel);
        state = State::pending;
        return true;
    }

    void clear() noexcept {
        HostAccess access(busy);
        packet.fill(0);
        describe(0,0);
        state = State::erase;
    }

private:
    enum class State { empty, pending, captured, erase };
    mutable std::atomic_flag busy = ATOMIC_FLAG_INIT;
    std::atomic<bool> replay{false};
    bool resumed = false; // audio thread only
    State state = State::empty;
    alignas(16) std::array<Word, right + words> packet{};

    struct HostAccess {
        std::atomic_flag& flag;
        explicit HostAccess(std::atomic_flag& f) noexcept : flag(f) {
            while (flag.test_and_set(std::memory_order_acquire)) std::this_thread::yield();
        }
        ~HostAccess() { flag.clear(std::memory_order_release); }
    };
    static Word checksum(const Byte* data, std::size_t length) noexcept {
        Word crc = 0xffffffffu;
        for (std::size_t i=0; i<length; ++i) {
            crc ^= data[i];
            for (int j=0; j<8; ++j)
                crc = (crc >> 1) ^ (0xedb88320u & (0u - (crc & 1u)));
        }
        return ~crc;
    }
    static bool heads(Word a, Word b) noexcept {
        // Both channels receive exactly 32 frames per call. The ring length
        // is 32696; gcd(32,32696) == 8. Both cursors are always in phase.
        return a < frames && b < frames && a == b && (a % 8u) == 0;
    }
    static bool mirrored(const void* p) noexcept {
        auto* data = static_cast<const Byte*>(p);
        constexpr std::size_t tail = kInterpolationTail * sizeof(std::int16_t);
        return std::memcmp(data, data + channel - tail, tail) == 0;
    }
    void describe(Word head0, Word head1) noexcept {
        packet[0] = stat; packet[1] = 12;
        packet[2] = head0; packet[3] = head1;
        packet[4] = 0; // stereo quality 0, non-spectral, zero padding
        packet[left-2] = packet[right-2] = buff;
        packet[left-1] = packet[right-1] = static_cast<Word>(channel);
    }
    static bool layout(Processor& v, clouds::PersistentBlock (&b)[4]) noexcept {
        std::size_t n = 0;
        v.GetPersistentData(b, &n);
        return n == 3 && b[0].tag == stat && b[0].size == 12 && b[0].data &&
               b[1].tag == buff && b[1].size == channel && b[1].data &&
               b[2].tag == buff && b[2].size == channel && b[2].data;
    }
    bool capture(Processor& v) noexcept {
        clouds::PersistentBlock b[4]{};
        v.PreparePersistentData();
        if (!layout(v,b)) return false;
        const auto& s = *static_cast<const clouds::PersistentState*>(b[0].data);
        const auto a = static_cast<Word>(s.write_head[0]), c = static_cast<Word>(s.write_head[1]);
        if (s.quality || s.spectral || !heads(a,c) || !mirrored(b[1].data) || !mirrored(b[2].data))
            return false;
        replay.exchange(false, std::memory_order_acq_rel);
        describe(a,c);
        std::memcpy(packet.data()+left, b[1].data, channel);
        std::memcpy(packet.data()+right, b[2].data, channel);
        return true;
    }
    bool load(Processor& v) noexcept {
        clouds::PersistentBlock b[4]{};
        if (!layout(v,b)) return false;
        replay.exchange(false, std::memory_order_acq_rel);
        if (v.LoadPersistentData(packet.data())) return true;
        replay.store(true, std::memory_order_release);
        return false;
    }
};
} // namespace dapres
