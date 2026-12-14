### Added

- C# project discovery recognizes the `FStarLang.PalCSharp.Annotations` NuGet package.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))

### Fixed

- The C# trust gate now rejects proofs that rely on conditional calls or argument side effects that Release omits. It checks nested calls unless both `palcs` and Release omit runtime evaluation, and still checks bindings. Regenerate your CI gate with `pdd-kit tool pulse-csharp trust-gate`.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))
