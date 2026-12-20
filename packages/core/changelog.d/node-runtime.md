### Fixed

- First-time verifier installs download public archives without a GitHub sign-in. PDD Kit checks every part against its pinned SHA-256 before unpacking it.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))
- The CLI checks for built-in TypeScript support and module hooks instead of requiring Node.js 24.20. Node.js 24.14.1 works without an upgrade. Your coding agent may have its own minimum.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))
