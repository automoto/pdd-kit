### Changed

- The C# verifier uses the prebuilt F* nightly and the matching Pulse library. Run `pdd-kit tool pulse-csharp install` to refresh cached archives. Regenerate the CI gate with `pdd-kit tool pulse-csharp trust-gate`. ([#663](https://github.com/githubnext/pdd-kit/pull/663))
