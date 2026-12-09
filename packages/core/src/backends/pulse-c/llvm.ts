/** Clang 20 and the LLVM and libclang development packages PAL builds and links against, as apt names them. */
export const palLlvmPackages = "clang-20 llvm-20-dev libclang-20-dev libclang-cpp20-dev";

/**
 * A shell command that exits 0 when PAL's LLVM is here and works, as PAL's build uses it: clang++-20 compiles a C++
 * program against Clang's headers and links it with libclang-cpp and LLVM's libraries, all where llvm-config-20 says
 * they are, and it runs and names Clang 20. It asks no package database, which a sandbox may have none of: what it runs
 * is all under /usr. PAL's install stops at it when it passes.
 */
export const palLlvmReady = [
    "( w=$(mktemp -d) && trap 'rm -rf \"$w\"' EXIT",
    "printf '%s\\n' '#include <clang/Basic/Version.h>' '#include <cstdio>' 'int main() { std::puts(clang::getClangFullVersion().c_str()); }' > \"$w/p.cpp\"",
    'l=$(llvm-config-20 --libdir) && clang++-20 $(llvm-config-20 --cxxflags) "$w/p.cpp" -o "$w/p" $(llvm-config-20 --ldflags) -lclang-cpp $(llvm-config-20 --libs) -Wl,-rpath,"$l"',
    '"$w/p" | grep -q "clang version 20\\." )',
].join(" && ");
