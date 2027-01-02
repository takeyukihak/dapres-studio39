#!/usr/bin/env python3
"""Apply the Windows x64 portability changes to a Studio 39 build tree.

Usage: python wincompat.py [path-to-Native-or-repo-root]
Intended for clang-cl or a Clang/GCC MinGW build. No external packages.
Each edit matches the pinned source once, or accepts its own previous edit.
The script validates all input before writing and preserves existing line endings.
"""
from pathlib import Path
import argparse


def patch(root):
    root = Path(root)
    if (root / "Native" / "host").is_dir():
        root = root / "Native"
    pending = {}

    def edit(path, old, new):
        path = root / path
        if path not in pending:
            raw = path.read_bytes()
            newline = "\r\n" if b"\r\n" in raw else "\n"
            pending[path] = [raw.decode("utf-8").replace("\r\n", "\n"), newline, raw]
        content = pending[path][0]
        if content.count(new) == 1:
            return
        if content.count(old) != 1:
            raise ValueError(f"Unexpected source layout in {path}: {old[:62]!r}")
        pending[path][0] = content.replace(old, new, 1)

    qjs = "host/qjs/quickjs.c"
    # No POSIX sys/time or pthread library is required on the Microsoft CRT.
    edit(qjs, "#include <sys/time.h>", """#if !defined(_WIN32) || (defined(__MINGW32__) && !defined(_UCRT))
#include <sys/time.h>
#else
#define DAPRES_QJS_TIMESPEC 1
#endif""")
    edit("host/qjs/dtoa.c", "#include <sys/time.h>", """#ifndef _WIN32
#include <sys/time.h>
#endif""")
    edit("host/qjs/cutils.h", "#include <inttypes.h>", """#include <inttypes.h>
#ifdef _WIN32
#include <malloc.h>
#if defined(_MSC_VER) && !defined(alloca)
#define alloca _alloca
#endif
#endif""")
    # QuickJS's 32-bit limb implementation avoids unavailable 128-bit runtime
    # division helpers on x64 MSVC. The host and the interpreter use one ABI.
    edit("host/qjs/quickjs.h",
         "#if defined(__SIZEOF_INT128__) && (INTPTR_MAX >= INT64_MAX)",
         "#if !defined(_WIN32) && defined(__SIZEOF_INT128__) && (INTPTR_MAX >= INT64_MAX)")
    # Each instance runs a private script. SharedArrayBuffer/Atomics are not
    # used by the bridge. Keep the global class allocator serialized across
    # parallel plug-in instances. This lock is never used by the audio loop.
    edit(qjs, "#if !defined(EMSCRIPTEN)\n#define CONFIG_ATOMICS",
         "#if !defined(EMSCRIPTEN) && !defined(_WIN32)\n#define CONFIG_ATOMICS")
    edit(qjs,
         "static pthread_mutex_t js_class_id_mutex = PTHREAD_MUTEX_INITIALIZER;\n#endif",
         """static pthread_mutex_t js_class_id_mutex = PTHREAD_MUTEX_INITIALIZER;
#elif defined(_WIN32)
static unsigned char dapres_qjs_class_lock;
#endif""")
    edit(qjs, "    pthread_mutex_lock(&js_class_id_mutex);\n#endif",
         """    pthread_mutex_lock(&js_class_id_mutex);
#elif defined(_WIN32)
    while (__atomic_test_and_set(&dapres_qjs_class_lock, __ATOMIC_ACQUIRE)) {}
#endif""")
    edit(qjs, "    pthread_mutex_unlock(&js_class_id_mutex);\n#endif",
         """    pthread_mutex_unlock(&js_class_id_mutex);
#elif defined(_WIN32)
    __atomic_clear(&dapres_qjs_class_lock, __ATOMIC_RELEASE);
#endif""")
    edit(qjs, """    struct timeval tv;
    gettimeofday(&tv, NULL);
    ctx->random_state = ((int64_t)tv.tv_sec * 1000000) + tv.tv_usec;""",
         """#ifdef DAPRES_QJS_TIMESPEC
    struct timespec ts = {0};
    if (timespec_get(&ts, TIME_UTC) != TIME_UTC)
        ts.tv_sec = time(NULL);
    ctx->random_state = ((int64_t)ts.tv_sec * 1000000) + ts.tv_nsec / 1000;
#else
    struct timeval tv;
    gettimeofday(&tv, NULL);
    ctx->random_state = ((int64_t)tv.tv_sec * 1000000) + tv.tv_usec;
#endif""")
    edit(qjs, """    struct timeval tv;
    gettimeofday(&tv, NULL);
    return (int64_t)tv.tv_sec * 1000 + (tv.tv_usec / 1000);""",
         """#ifdef DAPRES_QJS_TIMESPEC
    struct timespec ts = {0};
    if (timespec_get(&ts, TIME_UTC) != TIME_UTC)
        ts.tv_sec = time(NULL);
    return (int64_t)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
#else
    struct timeval tv;
    gettimeofday(&tv, NULL);
    return (int64_t)tv.tv_sec * 1000 + (tv.tv_usec / 1000);
#endif""")
    # Direct accesses to C-defined, zero-initialized TLS need no C++ wrapper.
    edit("host/rt/wasm-rt.h",
         "#if defined(__cplusplus) && defined(__APPLE__) && defined(__clang__)",
         """#if defined(_WIN32) && defined(__cplusplus)
#if defined(_MSC_VER)
#define WASM_RT_THREAD_LOCAL __declspec(thread)
#else
#define WASM_RT_THREAD_LOCAL __thread
#endif
#elif defined(__cplusplus) && defined(__APPLE__) && defined(__clang__)""")
    # 'small' is an RPC header macro in some Windows SDK configurations.
    for path in ("native/Engine.cpp", "native/Super.cpp"):
        edit(path, "large[118784],small[65408]", "large[118784],smallBuffer[65408]")
        edit(path, "large,sizeof large,small,sizeof small",
             "large,sizeof large,smallBuffer,sizeof smallBuffer")
    changed = []
    for path, (content, newline, raw) in pending.items():
        encoded = content.replace("\n", newline).encode("utf-8")
        if encoded != raw:
            path.write_bytes(encoded)
            changed.append(str(path.relative_to(root)))
    return changed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", default=".")
    args = parser.parse_args()
    files = patch(args.root)
    print("Windows compatibility:", ", ".join(files) or "already applied")
