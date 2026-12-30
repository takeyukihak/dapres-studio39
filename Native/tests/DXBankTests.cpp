// Standalone C++17. All test data is synthetic. No device or preset files used.
#include "../native/frost/DXBank.h"
#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <type_traits>

namespace {
using dapres::DXBank;
using Message = decltype(DXBank::data);
static_assert(DXBank::bytes == 4104 && sizeof(DXBank) == 4104);
static_assert(std::is_trivially_copyable_v<DXBank>);
static_assert(noexcept(DXBank{}.assign(nullptr, 0)));

void check(bool ok, const char* what) {
    if (!ok) {
        std::cerr << "FAIL  DXBank " << what << '\n';
        std::exit(1);
    }
}

void seal(Message& m) {
    unsigned sum = 0;
    for (std::size_t j = 6; j < 4102; ++j) sum += m[j];
    m[4102] = static_cast<std::uint8_t>((128 - (sum % 128)) % 128);
}

Message makeMessage() {
    Message m{0xf0, 0x43, 0x00, 0x09, 0x20, 0x00};
    m.back() = 0xf7;
    for (int i = 0; i < 32; ++i) {
        // Distinct non-space bytes around each name detect an off-by-one read.
        auto* record = m.data() + 6 + 128 * i;
        std::fill_n(record, 118, static_cast<std::uint8_t>('!'));
        auto name = "Voice " + std::to_string(i);
        std::copy(name.begin(), name.end(), record + 118);
    }
    seal(m);
    return m;
}

// Optional TSV stream for independent comparison with Studio 39 readDX/voiceDX.
// Accepted names are printable ASCII, so cannot contain the tab delimiter.
void emit(const Message& m, std::size_t len, const DXBank& actual, bool accepted) {
    static constexpr char hex[] = "0123456789abcdef";
    for (std::size_t i = 0; i < len; ++i)
        std::cout << hex[m[i] >> 4] << hex[m[i] & 15];
    std::cout << '\t' << (accepted ? "accept" : "reject");
    if (accepted) {
        for (int i = 0; i < 32; ++i) std::cout << '\t' << actual.voiceName(i);
    }
    std::cout << '\n';
}
} // namespace

int main(int argc, char** argv) {
    const bool vectors = argc == 2 && std::string(argv[1]) == "--vectors";
    if (argc != 1 && !vectors) return 2;
    DXBank bank;
    check(!bank.valid() && bank.voiceName(0).empty(), "empty slot");
    auto original = makeMessage();
    check(bank.assign(original.data(), original.size()), "initial import");
    check(bank.valid() && bank.data == original, "full message preserved");
    check(bank.assign(bank.data.data(), bank.data.size()) && bank.data == original, "self-assignment");
    for (int i : {-1, 32, std::numeric_limits<int>::min(), std::numeric_limits<int>::max()})
        check(bank.voiceName(i).empty(), "out-of-range index");
    for (int i = 0; i < 32; ++i) {
        auto expected = (i < 9 ? "0" : "") + std::to_string(i+1) + "  Voice " + std::to_string(i);
        check(bank.voiceName(i) == expected, "name or index prefix");
    }
    check(!bank.assign(nullptr, DXBank::bytes) && bank.data == original, "null source");
    check(!bank.assign(original.data(), DXBank::bytes + 1) && bank.data == original, "oversize length");

    unsigned passed = 0, rejected = 0;
    auto test = [&](const Message& m, bool expected, std::size_t size = DXBank::bytes, bool exportRow = true) {
        const auto saved = bank.data;
        const bool accepted = bank.assign(m.data(), size);
        check(accepted == expected, "validation result");
        check(bank.data == (accepted ? m : saved), "transactional import");
        if (size == DXBank::bytes) {
            const DXBank raw{m};
            check(raw.valid() == expected, "validation of restored bytes");
            if (!accepted) check(raw.voiceName(0).empty(), "invalid bank name");
        }
        if (accepted) ++passed; else ++rejected;
        if (vectors && exportRow) emit(m, size, bank, accepted);
    };
    for (std::size_t n : {0u, 1u, 6u, 4096u, 4103u}) test(original, false, n);
    for (int pos : {0,1,3,4,5,4103}) {
        auto m = original;
        m[pos] ^= 1;
        test(m, false);
    }
    for (int value = 0; value <= 255; ++value) {
        auto m = original;
        m[2] = static_cast<std::uint8_t>(value);
        test(m, value <= 15);
    }
    for (int pos = 6; pos <= 4102; ++pos) {
        auto m = original;
        m[pos] |= 0x80; // Would pass a sum-only test.
        test(m, false, m.size(), pos == 6 || pos == 4101 || pos == 4102);
        m = original;
        m[pos] ^= 1;
        test(m, false, m.size(), pos == 6 || pos == 4101 || pos == 4102);
    }
    for (int value = 0; value < 128; ++value) {
        auto m = original;
        std::fill(m.begin()+6, m.begin()+4102, 0);
        m[6] = static_cast<std::uint8_t>(value);
        seal(m);
        test(m, true);
        check(bank.voiceName(31) == "32  Untitled", "blank name");
        // Every 7-bit value in each of the ten name positions, at all 32 offsets.
        for (int voice = 0; voice < 32; ++voice)
            for (int k = 0; k < 10; ++k)
                m[124+voice*128+k] = static_cast<std::uint8_t>((value + voice + k) % 128);
        seal(m);
        test(m, true);
    }
    auto special = original;
    const std::uint8_t mixed[] = {0, ' ', 'a', 31, 127, '!', '~', ' ', 9, 0};
    std::copy_n(mixed, 10, special.begin()+124);
    std::copy_n("0123456789", 10, special.begin()+4092);
    seal(special);
    test(special, true);
    check(bank.voiceName(0) == "01  a  !~", "printable limits, interior spaces and trimming");
    check(bank.voiceName(31) == "32  0123456789", "last byte of final name");
    if (!vectors) {
        std::cout << "PASS  DXBank synthetic imports: " << passed << " accepted, " << rejected
                  << " rejected in the message matrix. Every rejected import preserved the previous bank.\n"
                  << "PASS  Empty, null and oversized inputs, self-assignment, invalid indices, all 32 names, "
                     "all 256 device bytes, and invalid high bits or checksum changes at every byte 6..4102.\n";
    }
}
