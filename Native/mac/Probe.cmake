# Standalone host. Build this explicitly, never include it in the installer.
add_executable(DapresProbe EXCLUDE_FROM_ALL "${CMAKE_CURRENT_LIST_DIR}/PluginProbe.cpp")
target_compile_features(DapresProbe PRIVATE cxx_std_17)
target_link_libraries(DapresProbe PRIVATE juce::juce_audio_processors_headless)
target_compile_definitions(DapresProbe PRIVATE
    JUCE_PLUGINHOST_VST3=1 JUCE_PLUGINHOST_AU=$<BOOL:${APPLE}>
    JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_USE_FLAC=0 JUCE_USE_OGGVORBIS=0
    JUCE_REPORT_APP_USAGE=0)
if(APPLE)
    target_link_libraries(DapresProbe PRIVATE "-framework AudioToolbox" "-framework CoreFoundation" "-framework CoreAudio"
        "-framework CoreAudioKit" "-framework AudioUnit")
endif()
if(CMAKE_CXX_COMPILER_ID STREQUAL "GNU" AND NOT APPLE)
  target_compile_options(DapresProbe PRIVATE -O0 -g0 --param=ggc-min-expand=10 --param=ggc-min-heapsize=32768)
endif()
