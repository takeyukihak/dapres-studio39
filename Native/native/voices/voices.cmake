# Only the vendored firmware DSP and D’APRÈS adapter enter the plug-ins.
file(GLOB_RECURSE dapres_voice_units CONFIGURE_DEPENDS "${CMAKE_CURRENT_LIST_DIR}/mi/*.cc")
target_sources(dapres_dsp PRIVATE "${CMAKE_CURRENT_LIST_DIR}/Voices.cpp" ${dapres_voice_units})
target_include_directories(dapres_dsp PRIVATE "${CMAKE_CURRENT_LIST_DIR}/mi")
