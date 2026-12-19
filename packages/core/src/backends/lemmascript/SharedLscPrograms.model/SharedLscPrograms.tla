------------------------ MODULE SharedLscPrograms ------------------------
\* synth: mutations.ts, one compiler, two scopes, three fixed tsconfigs on an immutable tree.
\* synth: Each synchronous read requests one included file and optionally an excluded sibling.
\* synth: A program's identity is its first returned index. Unobserved project loads are omitted.
EXTENDS Naturals, Sequences, TLC                                            \* synth: finite maps and read order
VARIABLES cache, reads                                                     \* synth: key to first return, observed results
vars == <<cache, reads>>                                                   \* synth: all state
Projects == <<[strict |-> "on",  nulls |-> "inherit"],                    \* synth: strictNullChecks follows strict
              [strict |-> "off", nulls |-> "inherit"],                    \* synth: loose project
              [strict |-> "on",  nulls |-> "off"]>>                       \* synth: explicit exception to strict
Modes == {"inherit", "on", "off"}                                         \* synth: omitted or explicit boolean
Requests == [scope : 1..2, project : DOMAIN Projects,                      \* synth: AsyncLocalStorage and tsconfig path
             strict : Modes, nulls : Modes, outside : BOOLEAN]             \* synth: two options and membership of also
Default(value, fallback) == IF value = "inherit" THEN fallback ELSE value \* synth: use a default only when absent

Options(r) ==                                                             \* synth: sharedProject cache discriminator
    LET p == Projects[r.project]                                          \* src: const ownOptions = own.getCompilerOptions();
        nulls == Default(p.nulls, p.strict)                               \* synth: TypeScript's computed strictNullChecks
    IN IF r.strict \in {"inherit", p.strict} /\ r.nulls \in {"inherit", nulls} \* src: if (entries.every(([name, value]) => inEffect(name) === value)) return own;
       THEN <<>> ELSE <<r.strict, r.nulls>>                               \* src: return load(JSON.stringify([tsConfigFilePath, entries]), options);

Compile(r) ==                                                             \* synth: observe TS7006, TS2322 and the extra file
    LET p == Projects[r.project]                                          \* synth: overlay raw compiler options, then compute defaults
        strict == Default(r.strict, p.strict)                             \* synth: noImplicitAny follows strict
        nulls == Default(r.nulls, p.nulls)                                \* synth: explicit project option survives a strict override
    IN [implicitAny |-> strict = "on", nullRejected |-> Default(nulls, strict) = "on", outside |-> r.outside] \* synth: checker observations

Init == cache = [k \in {} |-> 0] /\ reads = <<>>                         \* src: return sharedProjects.run(new WeakMap(), work);
Read(r) ==                                                                \* synth: one synchronous lscProgram call
    /\ r \in Requests                                                     \* synth: arbitrary ordering between scopes
    /\ LET key == <<r.scope, r.project, Options(r)>>                       \* src: const loaded = sharedProject(morph, shared, tsConfigFilePath, options);
           hit == ~r.outside /\ key \in DOMAIN cache                      \* src: if ([path, ...also].every(file => loaded.getSourceFile(file) !== undefined)) return loaded.getProgram().compilerObject;
           first == IF hit THEN cache[key] ELSE Len(reads) + 1           \* synth: reuse or create a program
           result == IF hit THEN reads[first].result ELSE Compile(r)     \* synth: observations belong to the selected program
       IN /\ cache' = IF r.outside THEN cache ELSE (key :> first) @@ cache \* synth: never retain the expanded project
          /\ reads' = Append(reads, [call |-> r, first |-> first, result |-> result]) \* synth: record the response
=============================================================================
