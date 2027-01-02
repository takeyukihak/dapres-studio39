# Use the existing JUCE host. Keep this executable out of the plug-in package.
if(WIN32)
    if(NOT TARGET DapresProbe)
        include("${CMAKE_CURRENT_SOURCE_DIR}/mac/Probe.cmake")
    endif()
    if(NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
        message(FATAL_ERROR "The Windows x64 probe needs a 64-bit target")
    endif()
    # Host the uninstalled bundle and check the bus layout as well as channel totals.
    # The Mac/Linux source and its test protocol remain unchanged.
    set(_probe_source "${CMAKE_CURRENT_SOURCE_DIR}/mac/PluginProbe.cpp")
    set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${_probe_source}")
    file(READ "${_probe_source}" _probe_cpp)
    set(_prepare "instance.prepareToPlay (rate, block);")
    string(FIND "${_probe_cpp}" "${_prepare}" _prepare_position)
    if(_prepare_position EQUAL -1)
        message(FATAL_ERROR "Unexpected JUCE probe source. Review Windows bus checks.")
    endif()
    string(REPLACE "${_prepare}" [=[
    instance.prepareToPlay (rate, block);
    require (instance.getBusCount (true) == (instrument ? 0 : 1)
             && instance.getBusCount (false) == 1, "unexpected bus count");
    const auto layout = instance.getBusesLayout();
    require (layout.getMainOutputChannelSet() == AudioChannelSet::stereo()
             && (instrument || layout.getMainInputChannelSet() == AudioChannelSet::stereo()),
             "expected stereo bus");
    require (instance.getSampleRate() == static_cast<double> (rate)
             && instance.getBlockSize() == block, "unexpected render configuration");
    ]=] _probe_cpp "${_probe_cpp}")
    set(_probe_output "${CMAKE_CURRENT_BINARY_DIR}/WindowsPluginProbe.cpp")
    file(CONFIGURE OUTPUT "${_probe_output}" CONTENT "${_probe_cpp}" @ONLY)
    set_property(TARGET DapresProbe PROPERTY SOURCES "${_probe_output}")
    if(MSVC)
        target_compile_options(DapresProbe PRIVATE /utf-8 /bigobj)
        target_link_options(DapresProbe PRIVATE /STACK:16777216)
    elseif(MINGW)
        target_link_options(DapresProbe PRIVATE "LINKER:--stack,16777216")
    endif()
endif()
