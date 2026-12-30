file(GLOB_RECURSE dapres_matter_units CONFIGURE_DEPENDS "${CMAKE_CURRENT_LIST_DIR}/mi/*.cc")
target_sources(dapres_dsp PRIVATE "${CMAKE_CURRENT_LIST_DIR}/Matter.cpp" ${dapres_matter_units})
target_include_directories(dapres_dsp PRIVATE "${CMAKE_CURRENT_LIST_DIR}/mi")
