#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <string>

namespace dapres {

// One packed Yamaha DX7 VMEM message, including the framing and checksum.
// A zero-initialized bank represents an empty slot.
struct DXBank {
    static constexpr std::size_t bytes = 4104;
    std::array<std::uint8_t, bytes> data{};

    bool valid() const noexcept {
        if (data[0] != 0xf0 || data[1] != 0x43 || data[2] > 15 ||
            data[3] != 0x09 || data[4] != 0x20 || data[5] != 0 ||
            data.back() != 0xf7)
            return false;
        // Sum the 4,096 payload bytes and the following checksum byte.
        std::uint32_t total = 0;
        for (std::size_t i = 6; i < bytes - 1; ++i) {
            if (data[i] > 127) return false;
            total += data[i];
        }
        return (total & 127u) == 0;
    }

    bool assign(const void* src, std::size_t len) noexcept {
        if (src == nullptr || len != bytes) return false;
        DXBank candidate;
        std::memcpy(candidate.data.data(), src, bytes);
        if (!candidate.valid()) return false;
        data = candidate.data;
        return true;
    }

    std::string voiceName(int zeroBasedIndex) const {
        if (zeroBasedIndex < 0 || zeroBasedIndex >= 32 || !valid()) return {};
        // Studio 39 voiceDX reads the final ten bytes of each 128-byte record.
        const auto start = 6u + 128u * static_cast<unsigned>(zeroBasedIndex) + 118u;
        std::string name;
        for (std::size_t i = start; i < start + 10; ++i) {
            const auto c = data[i];
            name += (c >= 32 && c <= 126) ? static_cast<char>(c) : ' ';
        }
        const auto first = name.find_first_not_of(' ');
        if (first == std::string::npos)
            name = "Untitled";
        else
            name = name.substr(first, name.find_last_not_of(' ') - first + 1);
        const int number = zeroBasedIndex + 1;
        return (number < 10 ? "0" : "") + std::to_string(number) + "  " + name;
    }
};

} // namespace dapres
