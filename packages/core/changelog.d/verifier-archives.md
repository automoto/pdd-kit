### Breaking Changes

- Fresh verifier installations require read access to `githubnext/pdd-kit`. Sign in with GitHub CLI before you run `pdd-kit tool BACKEND install`. Replace `BACKEND` with the backend name. In CI, put PDD Kit on `PATH` and supply `GITHUB_TOKEN` only to the install step. PDD Kit checks each archive and reuses valid installations offline. ([#658](https://github.com/githubnext/pdd-kit/issues/658))
