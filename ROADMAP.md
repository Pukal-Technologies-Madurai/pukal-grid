# Product and release roadmap

Pukal Grid is an independent React data grid. Its strongest current position is a composable, typed React API with virtual rows and columns, a separate headless data engine, bounded remote loading, optional worker processing, and opt-in charts. It is not an AG Grid API replacement. AG Grid's public site describes a wider feature set, multiple framework integrations, theme tooling, and integrated charts; this repository should make narrower claims that can be demonstrated and measured.

The tracked [feature inventory](feature-coverage.json) currently records 45 implemented, six partial, and 13 missing contracts. The [documentation site](docs/) now publishes that status and links implemented features to live examples or the API reference. That inventory is a planning tool, not a market parity score.

## Next implementation priorities

1. **Release reliability:** finish keyboard and screen-reader review, establish frame-time and memory budgets on representative datasets, and run the React consumer matrix and three-browser checks in CI. Fix defects found before adding broad surface area.
2. **Complete the strongest workflows:** finish the custom editor lifecycle, state migrations, and the formula workflow. Asynchronous validation is complete. Add a live documentation example and focused behavioral tests with each completed contract.
3. **Expand grid layout:** add variable row heights and RTL behavior. Pinned data rows and grouped column headers are complete. Validate each against virtualization, keyboard navigation, and accessibility semantics.
4. **Expand spreadsheet and remote models:** add disjoint ranges, fill handle, row-level batch editing, server grouping/tree/pivot, and live viewport updates. Define stable protocols and cancellation behavior before UI work.
5. **Export and analytics:** add Excel and PDF/print support and multi-series chart authoring as separate optional entry points so basic grid consumers do not pay their bundle cost.

## Release acceptance

Publish a prerelease only after the code, docs site, packed consumer, and CI checks pass for the exact version being shipped. Keep unsupported features explicit in the docs and release notes. A stable release additionally requires completed manual accessibility acceptance, measured performance budgets, migration guidance, maintainer acceptance of the supported scope, and an npm account with publishing rights. Keep `release-readiness.json` and `prepublishOnly` blocking publication until those conditions are evidenced.

Documentation and comparisons: [AG Grid product overview](https://www.ag-grid.com/), [AG Grid React docs](https://www.ag-grid.com/react-data-grid/), [Pukal Grid research log](RESEARCH.md).
