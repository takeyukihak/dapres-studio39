# SPDX-License-Identifier: AGPL-3.0-only
set(RACK "${CMAKE_CURRENT_LIST_DIR}/../native")
target_include_directories(DapresFramework PUBLIC "${RACK}")
target_sources(DapresFramework PRIVATE "${RACK}/Single.cpp" "${RACK}/Screen.mm")
set_source_files_properties("${RACK}/Screen.mm" PROPERTIES COMPILE_OPTIONS "-fobjc-arc")
set_target_properties(DapresFramework PROPERTIES OBJCXX_STANDARD 17)
target_link_libraries(DapresFramework PUBLIC "-framework WebKit" "-framework JavaScriptCore" "-framework Cocoa")
juce_add_plugin(StudioRack
    BUILD_VERSION "80.1" COMPANY_NAME "D’APRÈS" COMPANY_WEBSITE "https://dapres-audio.com/"
    BUNDLE_ID "com.dapres-audio.studiorack" PLUGIN_MANUFACTURER_CODE Dapr PLUGIN_CODE Dr80
    PRODUCT_NAME "Studio Rack" IS_SYNTH TRUE NEEDS_MIDI_INPUT TRUE NEEDS_MIDI_OUTPUT FALSE
    AU_SANDBOX_SAFE TRUE COPY_PLUGIN_AFTER_BUILD FALSE VST3_CATEGORIES Instrument Synth
    FORMATS AU VST3)
target_sources(StudioRack PRIVATE "${RACK}/Plugin.cpp")
target_compile_definitions(StudioRack PUBLIC JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0 JUCE_USE_FLAC=0 JUCE_USE_OGGVORBIS=0 JUCE_REPORT_APP_USAGE=0)
target_link_libraries(StudioRack PRIVATE DapresFramework)
add_custom_target(RackFormats DEPENDS StudioRack_AU StudioRack_VST3)
