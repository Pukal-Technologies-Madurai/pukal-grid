# Publishing Pukal Grid

The package is currently an unpublished beta candidate. `prepublishOnly` runs `npm run release:check`, which intentionally fails while `release-readiness.json` records unresolved gates. Keep this guard in place until the exact release candidate has passed acceptance.

## Prepare a release candidate

1. Complete the acceptance work in [ROADMAP.md](ROADMAP.md) and update the feature inventory, docs examples, and changelog to match the shipped code. Record evidence in [RESEARCH.md](RESEARCH.md).
2. Run `npm ci` in the package and `npm ci` in `docs/` from a clean checkout. Run `npm run release:check`, `GRID_BROWSER_MATRIX=1 npm run test:browser`, `npm run test:compatibility`, and `npm run test:e2e` from `docs/`. On PowerShell set `$env:GRID_BROWSER_MATRIX = '1'` before the browser command.
3. Inspect `npm pack --dry-run --json` and install the tarball in a fresh React consumer. Confirm imports from `pukal-grid`, its subpaths, and `pukal-grid/style.css`.
4. After maintainer acceptance, update `release-readiness.json`, choose the intended semver version with `npm version`, and rerun all checks against that exact version. Tag and push only after review.

## Publish

Sign in to the npm account or organization that owns the chosen package name (`npm login`, then `npm whoami`). Verify the name and permissions before publishing. Run `npm publish --access public --tag beta` for a prerelease, or without `--tag beta` for a stable version, from the package root with scripts enabled so `prepublishOnly` can enforce the gate. Check the registry page and install the published version in a fresh project. Publish the `docs/dist/` static site separately after its built version matches the package release.

No npm credentials are stored in this repository. Do not bypass the release check merely to make a publish command succeed.
