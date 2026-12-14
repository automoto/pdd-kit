/-
pdd-kit's Lean audit. Run it in a built Lake project with
`lake env lean --run PddKitAudit.lean [--build-root <dir>... | --all-packages] <modules...>`.
It loads the compiled modules as data with `importModules`, without elaborating any project command and without
running project initializers, so project macros and notation can't change what it reports. For every constant of
every loaded module whose .olean lies under the project's `.lake/build`, or under one of the `--build-root`
directories when any are given, or anywhere but Lean's own toolchain with `--all-packages` (every Lake package the
modules load, path and git dependencies at any depth included), it prints one JSON line: the name, its kind,
its type and (for everything but theorems) its value printed with `pp.all`, the project constants those use, whether
it carries `@[extern]` or `@[implemented_by]`, and the axioms Lean's `collectAxioms` finds, `sorryAx` included. After
a theorem `<f>.spec` whose type Lean's kernel finds definitionally equal to the value of the project's def
`<f>.spec_triple`, as `example : <f>.spec_triple := <f>.spec` would check it, one more line names the two. The last
line counts the constants printed.

A compiled .olean is whatever wrote it, so loading one proves nothing: a declaration added with `debug.skipKernelTC`
was never kernel-checked. So, as lean4checker does, every printed constant and every constant outside Lean's own
toolchain it reaches is then replayed through Lean's kernel with its default options, on top of the toolchain's own
modules alone. If the kernel rejects any of them, the audit says why on standard error and exits 3.
-/
import Lean
open Lean Meta

instance : MonadEnv (StateM Environment) where
  getEnv := get
  modifyEnv := modify

/--
Replays `names`, and every constant they reach that isn't in the `toolchain` modules, through Lean's kernel with its
default options on top of those modules alone. Returns why the kernel rejects one, or none when it accepts them all.
-/
def kernelRecheck (env : Environment) (toolchain : Array Name) (names : Array Name) : IO (Option String) := do
  let base := (← importModules (toolchain.map fun module => { module := module }) {}).toKernelEnv
  let mut pending := names
  let mut seen : NameSet := {}
  let mut constants : Std.HashMap Name ConstantInfo := {}
  while !pending.isEmpty do
    let next := pending.back!
    pending := pending.pop
    if seen.contains next then continue
    seen := seen.insert next
    if (base.find? next).isSome then continue
    let some info := env.find? next
      | return some s!"Lean's kernel can't check the project again: {next} isn't in the environment"
    constants := constants.insert next info
    let related : Array Name := match info with
      | .inductInfo family => family.all.toArray ++ family.ctors.toArray
      | .ctorInfo ctor => #[ctor.induct]
      | .recInfo recursor => recursor.all.toArray
      | _ => #[]
    for used in info.getUsedConstantsAsSet.toArray ++ related do
      if !seen.contains used then pending := pending.push used
  try
    discard <| base.replay constants
    return none
  catch error =>
    return some s!"Lean's kernel rejects a project declaration when it checks it again with its default options: {String.join ((toString error).toList.take 300 |>.map toString)}"

def kindOf : ConstantInfo → String
  | .thmInfo _ => "theorem"
  | .defnInfo _ => "def"
  | .axiomInfo _ => "axiom"
  | .opaqueInfo _ => "opaque"
  | .inductInfo _ => "inductive"
  | .ctorInfo _ => "constructor"
  | .recInfo _ => "recursor"
  | .quotInfo _ => "quot"

def printOptions : Options :=
  ({} : Options)
    |>.setBool `pp.all true
    |>.setBool `pp.fullNames true
    |>.setBool `pp.deepTerms true
    |>.setBool `pp.proofs true
    |>.set `pp.maxSteps (1000000000 : Nat)

def pretty (env : Environment) (expr : Expr) : IO String := do
  let context : Core.Context := { fileName := "<pdd-kit-audit>", fileMap := default, options := printOptions, maxHeartbeats := 0 }
  let (format, _) ← ((ppExpr expr).run' {} {}).toIO context { env }
  return format.pretty 1000000000

/--
The def `<f>.spec_triple` that the theorem `<f>.spec` states, when both are `project` constants, share their universe
parameters, and Lean's kernel finds the theorem's type definitionally equal to the def's value: the check
`example : <f>.spec_triple := <f>.spec` makes. Printed types can differ where the two are equal, as in the names of
the matchers each declaration generates for itself.
-/
def statedTriple (env : Environment) (project : NameSet) (name : Name) (info : ConstantInfo) : Option Name :=
  match info, name with
  | .thmInfo thm, .str parent "spec" =>
    let triple := Name.str parent "spec_triple"
    match env.find? triple with
    | some (.defnInfo defn) =>
      if project.contains triple && defn.levelParams == thm.levelParams
          && Kernel.isDefEqGuarded env {} thm.type defn.value then some triple else none
    | _ => none
  | _, _ => none

/-- The `--build-root` directories, whether `--all-packages` was given, then the modules, from the arguments. -/
def parseArgs : List String → Array String → Bool → Array String → Option (Array String × Bool × Array String)
  | [], roots, all, modules => some (roots, all, modules)
  | "--build-root" :: dir :: rest, roots, all, modules => parseArgs rest (roots.push dir) all modules
  | "--build-root" :: [], _, _, _ => none
  | "--all-packages" :: rest, roots, _, modules => parseArgs rest roots true modules
  | module :: rest, roots, all, modules => parseArgs rest roots all (modules.push module)

def main (args : List String) : IO UInt32 := do
  let usage := "usage: lake env lean --run PddKitAudit.lean [--build-root <dir>... | --all-packages] <modules...>"
  let some (rootArgs, allPackages, moduleArgs) := parseArgs args #[] false #[]
    | IO.eprintln usage; return 2
  if moduleArgs.isEmpty || (allPackages && !rootArgs.isEmpty) then
    IO.eprintln usage
    return 2
  initSearchPath (← findSysroot)
  let env ← importModules (moduleArgs.map fun module => { module := module.toName }) {}
  let defaultRoot := (← IO.currentDir) / ".lake" / "build"
  let rootDirs := if rootArgs.isEmpty then #[defaultRoot] else rootArgs.map System.FilePath.mk
  let separator := System.FilePath.pathSeparator.toString
  let buildRoots ← rootDirs.mapM fun dir => return (← IO.FS.realPath dir).normalize.toString ++ separator
  let toolchain := (← IO.FS.realPath ((← findSysroot) / "lib" / "lean")).normalize.toString ++ separator
  let audited (olean : System.FilePath) :=
    if allPackages then !olean.toString.startsWith toolchain else buildRoots.any (olean.toString.startsWith ·)
  let mut project : NameSet := {}
  let mut owned : Array (Name × Name) := #[]
  let mut toolchainModules : Array Name := #[]
  for h : index in [0:env.header.moduleNames.size] do
    let module := env.header.moduleNames[index]
    let olean := (← IO.FS.realPath (← findOLean module)).normalize
    if olean.toString.startsWith toolchain then toolchainModules := toolchainModules.push module
    if audited olean then
      IO.println (Json.compress (Json.mkObj [("module", toJson module)]))
      for name in env.header.moduleData[index]!.constNames do
        project := project.insert name
        owned := owned.push (name, module)
  let uses (expr : Expr) : Array Name := (expr.getUsedConstants.filter project.contains).qsort Name.lt
  let mut printed := 0
  for (name, module) in owned.qsort (fun a b => Name.lt a.1 b.1) do
    let some info := env.find? name | continue
    let (value, valueUses) ← match info with
      | .thmInfo _ => pure (Json.null, #[])
      | .inductInfo family =>
        pure (Json.str s!"inductive {family.numParams} {family.numIndices} {family.ctors}", family.ctors.toArray.qsort Name.lt)
      | _ => match info.value? (allowOpaque := true) with
        | some expr => pure (Json.str (← pretty env expr), uses expr)
        | none => pure (Json.null, #[])
    let axioms : Array Name := Id.run ((collectAxioms (m := StateM Environment) name).run' env)
    IO.println (Json.compress (Json.mkObj [
      ("name", toJson name),
      ("user_name", toJson ((privateToUserName? name).getD name)),
      ("module", toJson module),
      ("kind", kindOf info),
      ("declared", toJson (declRangeExt.find? (level := .server) env name).isSome),
      ("levels", toJson info.levelParams),
      ("type", ← pretty env info.type),
      ("value", value),
      ("type_uses", toJson (uses info.type)),
      ("value_uses", toJson valueUses),
      ("extern", toJson (isExtern env name)),
      ("implemented_by", toJson ((Compiler.getImplementedBy? env name).map toString)),
      ("axioms", toJson axioms)]))
    if let some triple := statedTriple env project name info then
      IO.println (Json.compress (Json.mkObj [("states", Json.mkObj [("theorem", toJson name), ("def", toJson triple)])]))
    printed := printed + 1
  IO.println (Json.compress (Json.mkObj [("constants", toJson printed)]))
  match ← kernelRecheck env toolchainModules (owned.map (·.1)) with
  | none => return 0
  | some problem =>
    IO.eprintln problem
    return 3
