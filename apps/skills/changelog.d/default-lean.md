### Changed

- New projects and migrations from scratch default to Lean when neither you nor the destination specifies a language. New Lean libraries use a root module beside its module directory, not a copy of the upstream workspace. Existing targets keep their language and layout. ([#690](https://github.com/githubnext/pdd-kit/pull/690))
