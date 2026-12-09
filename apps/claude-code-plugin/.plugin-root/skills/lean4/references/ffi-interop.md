# Lean and C interop

Use this reference when you bind Lean 4 to a C or C++ library, embed Lean in a C host, or debug a foreign
function interface (FFI) problem. It shows the declarations for each direction, how ownership crosses the
boundary, how Lake links the native code, and how to find the cause of a link or initialization failure.

> Lean's APIs, options, and messages change between releases: check anything here against the installed Lean with a small probe or its source (`pdd-kit tool lemmascript source`).

## When to use it

Load this reference for any of these tasks:

- Add a C or C++ dependency.
- Expose Lean functions to a C host.
- Debug a symbol, link, or initialization problem.
- Share a C-compatible struct layout through a pointer.
- Embed Lean in a C or C++ application (reverse FFI).

## Choose the direction

Each direction uses its own attribute:

- **Lean calling C:** use `@[extern]` with an `opaque` declaration.
- **C calling Lean:** use `@[export]` on a Lean `def`.
- **Both directions:** keep each boundary in a dedicated module so symbol maps stay obvious.

## Call C from Lean (`@[extern]`)

Declare the C function as an `opaque` constant with its symbol name:

```lean
@[extern "my_add"]
opaque myAdd : UInt32 -> UInt32 -> UInt32
```

Follow these guidelines:

- Match the Lean type and the native ABI exactly (`UInt32`, `USize`, `Float`, and so on).
- Prefer explicit symbol names (`@[extern "symbol"]`) over ad hoc defaults.
- Keep wrappers small and total on the Lean side.

For a C handle, declare an opaque type and the calls that return it:

```lean
opaque MyHandle : Type

@[extern "my_open"]
opaque myOpen (flags : UInt32) : IO MyHandle
```

## Call Lean from C (`@[export]`)

Export a Lean definition under a C name:

```lean
@[export my_length]
def myLength (s : String) : UInt64 :=
  s.length.toUInt64
```

The export name is an identifier, with no quotes. Declare it on the C side:

```c
extern uint64_t my_length(lean_obj_arg);
```

Follow these guidelines:

- Use export names that are valid C and C++ identifiers.
- Keep exported entry points free of implicit global state where you can.
- When you expose many functions, keep an exports module that holds only boundary symbols.

## Borrowed parameters (`@&`)

Prefix a parameter type with `@&` to mark it borrowed. For example, declare a C call that reads a byte
array without consuming the caller's reference:

```lean
@[extern "my_read"]
opaque myRead (buf : @& ByteArray) (len : USize) : IO Unit
```

Keep these points in mind:

- `@&` affects ABI and runtime behavior only, not Lean's logical type system.
- `@&` also applies to ordinary Lean definitions. To check ownership of an export, inspect the
  compiler intermediate representation with `set_option trace.compiler.ir.result true in` before the
  definition. A borrowed object parameter is marked `@& obj`. A C prototype using `lean_object*`
  doesn't distinguish borrowed and owned arguments. If the call consumes a reference and your C code
  also needs to keep one, increment its reference count before calling.
- Use `@&` for read-only object parameters that cross an FFI boundary.
- `@&` reduces unnecessary reference-count traffic in hot FFI paths.
- Keep the ownership conventions of the extern Lean signature and the foreign prototype aligned.
- Don't assume borrow inference fixes exported ABI boundaries: treat each exported function as an explicit
  ownership contract.

## Struct layout

Don't use a Lean `structure` as a C struct layout. Pass scalar fields, or keep the struct on the C
side and expose it as a Lean external object with `lean_register_external_class` and
`lean_alloc_external`. Declare the Lean handle with `opaque` and use `@[extern]` accessors.

## Byte array buffers

Prefer `ByteArray` for raw buffers and pass sizes explicitly. If the C call produces a modified
buffer, return that buffer to Lean:

```lean
@[extern "my_fill"]
opaque myFill (buf : ByteArray) (len : USize) : IO ByteArray
```

## Wire native code into Lake

Build and attach external C or C++ artifacts this way:

1. Build object targets with `buildO`.
2. Build library targets with `buildStaticLib` or `buildSharedLib`.
3. Attach them with `moreLinkObjs` or `moreLinkLibs` in the Lean library or executable configuration.

The following target builds a static library from object files:

```lean
extern_lib mylib pkg := do
  buildStaticLib (pkg.staticLibDir / nameToStaticLib "mylib") oFiles
```

For the interpreter or a metaprogram to call extern functions, set `precompileModules := true` in the
`lean_lib` or package configuration.

For ObjC on macOS, compile `.m` with system clang and `-framework` flags.

## Initialize Lean in a C host

When you embed Lean in a C host, initialize it in this order:

1. Initialize the Lean runtime with `lean_initialize_runtime_module()`.
2. Initialize your Lean modules with their generated initializers, such as `initialize_pkg_Module(...)`.
3. Check that initialization succeeded with `lean_io_result_is_ok()`.
4. Mark initialization complete with `lean_io_mark_end_initialization()`.
5. Call exported Lean functions. They're safe to call only after step 4.

Skipping or reordering these steps causes hard-to-debug runtime failures (missing global state, extension lookup failures, crashes).

Watch for these exceptions:

- Some embedders need `lean_initialize()` instead of `lean_initialize_runtime_module()`; see the FFI chapter of
  the Lean reference manual for your case.
- If you use process or libuv functionality, call `lean_setup_args(argc, argv)` before initialization.
- Code that uses `Task` or threads Lean doesn't manage might need more initialization hooks.

## Initialization mechanisms

Most FFI code needs only the reverse-FFI sequence above. Lean has three initialization mechanisms:

- **`initialize` command** — default path for registering refs/extensions and one-time setup. Prefer this.
- **`[init]` attribute** — explicit initialization for declarations run on import.
- **`builtin_initialize` / `[builtin_init]`** — compiler/runtime bootstrap path, not for general-purpose app setup.

### Debug initialization order

When behavior differs between interpreted and compiled execution, check in this order:

1. Confirm that the initializer is attached to the expected declaration.
2. Confirm whether the code path is interpreted or native.
3. Confirm that module initialization ran for every imported module.
4. Check whether duplicate-avoidance state skips a one-time global side effect.

These symptoms point to initialization rather than a logic error:

- An exported symbol is callable but behaves as if global state is unset.
- An extension lookup fails only in the host executable.
- Behavior differs between `lake env lean` and the compiled binary.

## Symbol linkage

Most FFI code needs only explicit `@[extern "name"]` or `@[export name]` and never meets these details. A
generated symbol name depends on these parts:

- Declaration name mangling, such as `Name.mangle`.
- Package-aware prefixing.
- Init symbol naming: the `initialize_` prefix plus the mangled module name.
- Boxed-name variants, such as the `___boxed` suffix.
- Explicit `@[export]` overrides, which bypass standard naming.

### Debug a linker problem

Check in this order:

1. Check the `@[extern]` or `@[export]` attribute on the declaration.
2. Check whether the export name bypasses standard stem naming.
3. Check the Lake linking targets (`moreLinkObjs` and `moreLinkLibs`).
4. Check the module initialization function names.
5. Inspect the generated C output for the expected symbols.

## Common failure modes

The following table maps each symptom to its likely cause:

| Symptom | Likely cause |
|---------|-------------|
| `unknown symbol` at runtime | Symbol name mismatch or library not linked |
| Works in `lake build`, fails in eval | Missing `precompileModules` for interpreter |
| Crash when calling exported Lean from C | Runtime/module initialization order wrong |
| Global state appears unset in host exe | Missing or misordered `initialize_` call |
| Behavior differs between modes | Init paths mismatched (native vs interpreter) |

## Pitfalls

These mistakes cause most FFI bugs:

- A missing `-fPIC` on platforms other than Windows.
- Mismatched integer sizes (`Int`, `Int32`, and `USize`).
- A buffer that isn't kept alive across FFI calls.
- A symbol not exported with `LEAN_EXPORT` where it needs to be.

## Checklist

Before you ship a binding, confirm each item:

- The extern name matches the C symbol.
- The ABI types are exact (`UInt32`, `USize`, `Float`, and so on).
- Shared data uses scalar arguments, a byte buffer, or a Lean external object.
- Lake builds the static library for every platform you support.
- The `@&` annotations match the foreign prototype's ownership.

## See also

- [Foreign function interface in the Lean reference manual](https://lean-lang.org/doc/reference/latest/Run-Time-Code/Foreign-Function-Interface/): it tracks the latest release, so check anything version-sensitive against the installed Lean.
- [Lean compiler attributes and passes](compiler-internals.md): compiler attributes, specialization, and the pipeline.
