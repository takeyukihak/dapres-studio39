@echo off
setlocal
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSROOT=%%i"
if not defined VSROOT exit /b 2
call "%VSROOT%\Common7\Tools\VsDevCmd.bat" -arch=x64 -host_arch=x64
if errorlevel 1 exit /b 3
if exist "%VSROOT%\VC\Tools\Llvm\x64\bin\clang-cl.exe" (
  set "PATH=%VSROOT%\VC\Tools\Llvm\x64\bin;%PATH%"
) else (
  set "PATH=C:\Program Files\LLVM\bin;%PATH%"
)
set "CMAKE_BUILD_PARALLEL_LEVEL=4"
clang-cl --version
if errorlevel 1 exit /b 4
python Native\windows\wincompat.py Native
if errorlevel 1 exit /b 5
cmake -S Native -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_COMPILER=clang-cl -DCMAKE_CXX_COMPILER=clang-cl -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded -DDAPRES_CLASSIC=OFF
if errorlevel 1 exit /b 6
cmake --build build --parallel 4 --target WindowsCollection -- -k 3
if errorlevel 1 exit /b 7
