cmake_minimum_required(VERSION 3.22)
project(DapresNative VERSION 0.7.5 LANGUAGES C CXX)
if(WIN32)
    if(NOT CMAKE_CXX_COMPILER_ID STREQUAL "Clang" OR NOT MSVC OR NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
        message(FATAL_ERROR "Use x64 clang-cl for the Windows edition")
    endif()
    add_compile_options(/utf-8 /bigobj "/clang:-ffile-prefix-map=${CMAKE_SOURCE_DIR}=Native" "/clang:-ffile-prefix-map=${CMAKE_BINARY_DIR}=build" "/clang:-ffile-prefix-map=${CMAKE_SOURCE_DIR}/..=.")
    add_compile_definitions(_CRT_SECURE_NO_WARNINGS _USE_MATH_DEFINES WIN32_LEAN_AND_MEAN NOMINMAX)
endif()
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED YES)
set(CMAKE_POSITION_INDEPENDENT_CODE YES)
set(CMAKE_CXX_VISIBILITY_PRESET hidden)
set(CMAKE_VISIBILITY_INLINES_HIDDEN ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)
set(juce_file "${CMAKE_CURRENT_SOURCE_DIR}/third_party/JUCE-8.0.12.tar.gz")
file(SHA256 "${juce_file}" juce_actual)
if(NOT juce_actual STREQUAL "dec1a8baee5aaec4502b717a421b850e257ab7e9c2efd03766185ec1957cf102")
  message(FATAL_ERROR "JUCE source archive checksum mismatch")
endif()
if(NOT EXISTS "${CMAKE_BINARY_DIR}/deps/JUCE-8.0.12/CMakeLists.txt")
  file(ARCHIVE_EXTRACT INPUT "${juce_file}" DESTINATION "${CMAKE_BINARY_DIR}/deps")
endif()
# D’APRÈS patch, 2026-12-29. The stock wrapper expands UTF-8 bytes to
# separate wide chars in PClassInfoW. Use the actual wide vendor spelling
# for the component and controller. The archive on disk stays untouched.
set(module_info "${CMAKE_BINARY_DIR}/deps/JUCE-8.0.12/modules/juce_audio_plugin_client/VST3/juce_VST3ModuleInfo.h")
file(READ "${module_info}" source_info)
if(NOT source_info MATCHES "DapresWideVendor")
    if(NOT source_info MATCHES "infoW.fromAscii")
        message(FATAL_ERROR "JUCE VST3 metadata source does not match the pinned version")
    endif()
    string(REPLACE "infoW.fromAscii (info2);" [=[infoW.fromAscii (info2);
            // DapresWideVendor, 2026-12-29
            constexpr char16_t dapresVendor[] = u"D’APRÈS";
            static_assert(sizeof (dapresVendor) <= sizeof (infoW.vendor));
            std::memset (infoW.vendor, 0, sizeof (infoW.vendor));
            std::memcpy (infoW.vendor, dapresVendor, sizeof (dapresVendor));]=] source_info "${source_info}")
    file(WRITE "${module_info}" "${source_info}")
endif()
add_subdirectory("${CMAKE_BINARY_DIR}/deps/JUCE-8.0.12" "${CMAKE_BINARY_DIR}/juce" EXCLUDE_FROM_ALL)
set(MI "${CMAKE_CURRENT_SOURCE_DIR}/third_party/mi")
set(mi_units
    warps/dsp/filter_bank.cc warps/dsp/modulator.cc warps/dsp/oscillator.cc warps/dsp/vocoder.cc warps/resources.cc
    tides2/poly_slope_generator.cc tides2/resources.cc
    supercell/dsp/correlator.cc supercell/dsp/granular_processor.cc supercell/dsp/kammerl_player.cc supercell/dsp/mu_law.cc supercell/dsp/pvoc/frame_transformation.cc supercell/dsp/pvoc/phase_vocoder.cc supercell/dsp/pvoc/spectral_clouds_transformation.cc supercell/dsp/pvoc/stft.cc supercell/resources.cc spmlib/dsp/units.cc spmlib/dsp/atan.cc spmlib/utils/random.cc
    rings/dsp/fm_voice.cc rings/dsp/part.cc rings/dsp/string.cc rings/dsp/resonator.cc
    rings/dsp/string_synth_part.cc rings/resources.cc
    clouds/dsp/correlator.cc clouds/dsp/granular_processor.cc clouds/dsp/mu_law.cc
    clouds/dsp/pvoc/frame_transformation.cc clouds/dsp/pvoc/phase_vocoder.cc
    clouds/dsp/pvoc/stft.cc clouds/resources.cc
    stmlib/dsp/units.cc stmlib/dsp/atan.cc stmlib/utils/random.cc)
list(TRANSFORM mi_units PREPEND "${MI}/")
add_library(dapres_dsp STATIC ${mi_units} native/Engine.cpp native/Super.cpp)
target_include_directories(dapres_dsp PUBLIC native PRIVATE "${MI}")
target_compile_definitions(dapres_dsp PRIVATE TEST=1)
if(APPLE)
    # Include the same compatibility declarations in both Apple architecture
    # slices, without generating an architecture-specific precompiled header.
    target_compile_options(dapres_dsp PRIVATE -include "${CMAKE_CURRENT_SOURCE_DIR}/native/Compat.h")
else()
    target_precompile_headers(dapres_dsp PRIVATE native/Compat.h)
endif()
if(NOT MSVC OR CMAKE_CXX_COMPILER_ID STREQUAL "Clang")
   if(WIN32)
       target_compile_options(dapres_dsp PRIVATE /clang:-fno-strict-aliasing /clang:-fwrapv /clang:-Wno-multichar /clang:-Wno-narrowing)
   else()
       target_compile_options(dapres_dsp PRIVATE -fno-strict-aliasing -fwrapv -Wno-multichar)
   endif()
endif()
file(GLOB GENERATED CONFIGURE_DEPENDS host/gen/*.c)
add_library(studio_host STATIC host/host.c host/rt/wasm-rt-impl.c host/rt/wasm-rt-exceptions-impl.c host/rt/wasm-rt-mem-impl.c
    host/qjs/quickjs.c host/qjs/cutils.c host/qjs/libregexp.c host/qjs/libunicode.c host/qjs/dtoa.c ${GENERATED})
target_include_directories(studio_host PRIVATE host/rt host/qjs host/gen)
target_compile_definitions(studio_host PRIVATE CONFIG_VERSION="2025-09-13" WASM_RT_USE_MMAP=0 _GNU_SOURCE)
set_target_properties(studio_host PROPERTIES C_VISIBILITY_PRESET hidden C_STANDARD 11)
if(WIN32)
    target_compile_options(studio_host PRIVATE /clang:-std=gnu11 /clang:-Wno-trigraphs /clang:-fwrapv /clang:-fno-strict-aliasing /clang:-Wno-microsoft-enum-value /clang:-Wno-macro-redefined)
else()
    target_compile_options(studio_host PRIVATE -Wno-trigraphs -fwrapv -fno-strict-aliasing)
endif()
add_executable(InputTests EXCLUDE_FROM_ALL host/InputTest.c)
target_link_libraries(InputTests PRIVATE studio_host m)
add_executable(StudioTests EXCLUDE_FROM_ALL host/test.c)
target_link_libraries(StudioTests PRIVATE studio_host m)
include(native/voices/voices.cmake)
include(native/matter/matter.cmake)
option(DAPRES_CLASSIC "Use Native 0.5.1 panels for eight overlapping products" OFF)
# The shared JUCE implementation uses no plug-in ID or product-specific macro.
# Its private link leaves JUCE's independent host sources available to DapresProbe.
add_library(DapresFramework STATIC imprint/Field.cpp)
target_link_libraries(DapresFramework PRIVATE juce::juce_audio_processors studio_host)
target_compile_definitions(DapresFramework PUBLIC
    JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0
    JUCE_USE_FLAC=0 JUCE_USE_OGGVORBIS=0 JUCE_REPORT_APP_USAGE=0)
target_include_directories(DapresFramework INTERFACE "$<TARGET_PROPERTY:juce::juce_audio_processors,INTERFACE_INCLUDE_DIRECTORIES>")
target_compile_definitions(DapresFramework INTERFACE "$<TARGET_PROPERTY:juce::juce_audio_processors,INTERFACE_COMPILE_DEFINITIONS>")
# JUCE 8.0.12 otherwise compiles every module a second time for every
# plug-in. Only the client edge is redundant. Keep the separate host intact.
get_target_property(dapres_client_deps juce_audio_plugin_client INTERFACE_LINK_LIBRARIES)
list(REMOVE_ITEM dapres_client_deps juce_audio_processors juce::juce_audio_processors)
set_property(TARGET juce_audio_plugin_client PROPERTY INTERFACE_LINK_LIBRARIES "${dapres_client_deps}")
include(mac/Probe.cmake)
add_custom_target(DapresAll)
function(dapres_plugin product code kind synth midi category)
    string(TOLOWER "${product}" slug)
    set(formats VST3)
    set(mac_build_args "")
    if(APPLE)
        list(APPEND formats AU)
        # Distinguish the integrated Studio 39 build in both Info.plists.
        set(mac_build_args BUILD_VERSION "75.2")
    endif()
    juce_add_plugin(${product}
        ${mac_build_args}
        COMPANY_NAME "D’APRÈS"
        COMPANY_WEBSITE "https://dapres-audio.com/"
        BUNDLE_ID "com.dapres-audio.${slug}"
        PLUGIN_MANUFACTURER_CODE Dapr
        PLUGIN_CODE ${code}
        PRODUCT_NAME "${product}"
        IS_SYNTH ${synth}
        NEEDS_MIDI_INPUT ${midi}
        NEEDS_MIDI_OUTPUT FALSE
        IS_MIDI_EFFECT FALSE
        VST3_CATEGORIES ${category}
        AU_SANDBOX_SAFE TRUE
        COPY_PLUGIN_AFTER_BUILD FALSE
        FORMATS ${formats})
    if(kind EQUAL 4 OR kind EQUAL 17 OR kind EQUAL 29 OR (DAPRES_CLASSIC AND "${kind}" MATCHES "^(1|2|3|6|16|19|20|21)$"))
        target_sources(${product} PRIVATE native/Processor.cpp native/Editor.cpp)
        target_link_libraries(${product} PRIVATE dapres_dsp)
    else()
        target_sources(${product} PRIVATE host/Plugin.cpp)
        target_link_libraries(${product} PRIVATE studio_host)
    endif()
    target_compile_definitions(${product} PRIVATE DAPRES_KIND=${kind} PUBLIC
        JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0
        JUCE_USE_FLAC=0 JUCE_USE_OGGVORBIS=0 JUCE_REPORT_APP_USAGE=0)
    target_link_libraries(${product} PRIVATE DapresFramework)
    foreach(format IN LISTS formats)
        add_dependencies(DapresAll ${product}_${format})
    endforeach()
endfunction()
dapres_plugin(Resonance Rs17 17 TRUE TRUE "Instrument;Synth")
dapres_plugin(Frost     Fr04 4 FALSE FALSE "Fx;Delay")
dapres_plugin(Inflection If29 29 TRUE TRUE "Instrument;Synth")

add_executable(ClassicTests EXCLUDE_FROM_ALL tests/ClassicTests.cpp)
target_link_libraries(ClassicTests PRIVATE dapres_dsp)
add_executable(EngineTests EXCLUDE_FROM_ALL tests/EngineTests.cpp)
target_link_libraries(EngineTests PRIVATE dapres_dsp)

if(DAPRES_CLASSIC)
dapres_plugin(Facet     Fc01 1 TRUE TRUE "Instrument;Synth")
else()
dapres_plugin(Facet Da01 1 TRUE TRUE "Instrument;Synth")
endif()
if(DAPRES_CLASSIC)
dapres_plugin(Alloy     Al02 2 TRUE TRUE "Instrument;Synth")
else()
dapres_plugin(Alloy Da02 2 TRUE TRUE "Instrument;Synth")
endif()
if(DAPRES_CLASSIC)
dapres_plugin(Matter    Ma03 3 TRUE TRUE "Instrument;Synth")
else()
dapres_plugin(Matter Da03 3 TRUE TRUE "Instrument;Synth")
endif()
dapres_plugin(Scatter Da05 5 FALSE FALSE "Fx")
if(DAPRES_CLASSIC)
dapres_plugin(Contact   Ct06 6 FALSE FALSE "Fx;Modulation")
else()
dapres_plugin(Contact Da06 6 FALSE FALSE "Fx")
endif()
dapres_plugin(Duet Da07 7 TRUE TRUE "Instrument;Synth")
dapres_plugin(Relief Da08 8 TRUE TRUE "Instrument;Synth")
dapres_plugin(Fork Da09 9 TRUE TRUE "Instrument;Synth")
dapres_plugin(Pixel Da10 10 TRUE TRUE "Instrument;Synth")
dapres_plugin(Fold Da11 11 TRUE TRUE "Instrument;Synth")
dapres_plugin(Quartet Da12 12 FALSE FALSE "Fx")
dapres_plugin(Press Da13 13 FALSE FALSE "Fx")
dapres_plugin(Accord Da14 14 TRUE TRUE "Instrument;Synth")
dapres_plugin(Crest Da15 15 TRUE TRUE "Instrument;Synth")
if(DAPRES_CLASSIC)
dapres_plugin(Current   Cu16 16 TRUE TRUE "Instrument;Synth")
else()
dapres_plugin(Current Da16 16 TRUE TRUE "Instrument;Synth")
endif()
dapres_plugin(Map Da18 18 TRUE TRUE "Instrument;Synth")
if(DAPRES_CLASSIC)
dapres_plugin(Divide    Di19 19 FALSE FALSE "Fx;Filter")
else()
dapres_plugin(Divide Da19 19 FALSE FALSE "Fx")
endif()
if(DAPRES_CLASSIC)
dapres_plugin(Liquid    Li20 20 FALSE FALSE "Fx;Filter")
else()
dapres_plugin(Liquid Da20 20 FALSE FALSE "Fx")
endif()
if(DAPRES_CLASSIC)
dapres_plugin(Strata    St21 21 FALSE FALSE "Fx;EQ")
else()
dapres_plugin(Strata Da21 21 FALSE FALSE "Fx")
endif()
dapres_plugin(Polarity Da22 22 FALSE FALSE "Fx")
dapres_plugin(Balance Da23 23 FALSE FALSE "Fx")
dapres_plugin(Aperture Da24 24 FALSE FALSE "Fx")
dapres_plugin(Logic Da25 25 FALSE FALSE "Fx")
dapres_plugin(Junction Da26 26 FALSE FALSE "Fx")
dapres_plugin(Impact Da27 27 FALSE FALSE "Fx")
dapres_plugin(Reference Da28 28 TRUE TRUE "Instrument;Synth")

# Make credits and upstream licences available inside both signed formats.
if(APPLE)
    set(notices THIRD_PARTY.md licenses/PROVENANCE.md licenses/ComponentNotices.txt licenses/Mutable.txt licenses/stmlib.txt licenses/VST3.txt
        licenses/GPL-3.txt licenses/AGPL-3.0.txt licenses/JUCE.md licenses/QuickJS.txt licenses/Apache-2.0.txt licenses/Superparasites.txt licenses/Padbangers-CREDITS-LICENSES.txt licenses/Padbangers-LICENSE.txt licenses/Yarns-MPE.txt licenses/Studio.txt)
    set_source_files_properties(${notices} PROPERTIES MACOSX_PACKAGE_LOCATION "Resources/Notices")
    foreach(product Resonance Frost Inflection Facet Alloy Matter Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference)
        foreach(format AU VST3)
            target_sources(${product}_${format} PRIVATE ${notices})
        endforeach()
    endforeach()
endif()

# Optional development tests link to the identical shared code and editor.
option(DAPRES_UI_TESTS "Build JUCE off-screen UI checks" OFF)
if(DAPRES_UI_TESTS)
    foreach(product Resonance Frost Inflection)
        foreach(test Snapshot EditorTests)
            set(exe "${product}_${test}")
            add_executable(${exe} tests/${test}.cpp)
            target_include_directories(${exe} PRIVATE "$<TARGET_PROPERTY:${product},INCLUDE_DIRECTORIES>")
            target_compile_definitions(${exe} PRIVATE "$<TARGET_PROPERTY:${product},COMPILE_DEFINITIONS>")
            target_link_libraries(${exe} PRIVATE ${product})
        endforeach()
    endforeach()
endif()

add_executable(StudioWrapperTests EXCLUDE_FROM_ALL host/Verify.cpp)
target_include_directories(StudioWrapperTests PRIVATE "$<TARGET_PROPERTY:Facet,INCLUDE_DIRECTORIES>")
target_compile_definitions(StudioWrapperTests PRIVATE "$<TARGET_PROPERTY:Facet,COMPILE_DEFINITIONS>")
target_link_libraries(StudioWrapperTests PRIVATE Facet studio_host)

target_include_directories(dapres_dsp PRIVATE host/rt)
target_compile_definitions(dapres_dsp PRIVATE WASM_RT_USE_MMAP=0)
target_link_libraries(dapres_dsp PRIVATE studio_host)

add_dependencies(DapresAll DapresProbe ClassicTests InputTests EngineTests StudioTests StudioWrapperTests)
if(DAPRES_UI_TESTS)
    add_dependencies(DapresAll Frost_EditorTests Resonance_EditorTests Inflection_EditorTests)
endif()

if(DAPRES_UI_TESTS AND NOT DAPRES_CLASSIC)
    include(tests/ImprintTests.cmake)
    if(APPLE)
        add_custom_target(ImprintCheck
            COMMAND /bin/bash "${CMAKE_CURRENT_SOURCE_DIR}/tests/ImprintProof.sh" "${CMAKE_BINARY_DIR}"
            VERBATIM)
        add_dependencies(ImprintCheck ImprintTests)
        add_dependencies(DapresAll ImprintCheck)
    endif()
endif()

if(WIN32)
    include(verify/WindowsProbe.cmake)
    add_custom_target(WindowsCollection DEPENDS DapresProbe)
    foreach(product Resonance Frost Inflection Facet Alloy Matter Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference)
        add_dependencies(WindowsCollection ${product}_VST3)
    endforeach()
endif()
