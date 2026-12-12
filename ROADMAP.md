# Product and release roadmap

React Tablio is an independent React data grid. Its strongest current position is a composable, typed React API with virtual rows and columns, a separate headless data engine, bounded remote loading, optional worker processing, and opt-in charts. It is not an AG Grid API replacement. AG Grid's public site describes a wider feature set, multiple framework integrations, theme tooling, and integrated charts; this repository should make narrower claims that can be demonstrated and measured.

The tracked [feature inventory](feature-coverage.json) currently records 47 implemented, four partial, and 13 missing contracts. The [documentation site](docs/) now publishes that status and links implemented features to live examples or the API reference. That inventory is a planning tool, not a market parity score.

## Next implementation priorities

1. **After the first beta:** test with NVDA and on a real phone, and fix what that finds. Set frame-time and memory limits on representative data.
2. **Excel export and print/PDF**, as separate optional entry points so basic grid consumers do not pay their bundle cost.
3. **Variable row heights**, validated against virtualization, keyboard navigation and accessibility semantics.
4. **Only when an application needs them:** RTL, spans, disjoint ranges, fill handle, row-level batch editing, row dragging, server grouping/tree/pivot, live viewport updates, remote master-detail and chart authoring. Define stable protocols and cancellation behavior before UI work.

## Release acceptance

Publish a prerelease only after the code, docs site, packed consumer, and hosted CI checks pass for the exact version being shipped. Keep unsupported features explicit in the docs and release notes. A stable release additionally requires completed manual accessibility acceptance, measured performance budgets, migration guidance, maintainer acceptance of the supported scope, and an npm account with publishing rights. Keep `release-readiness.json` and `prepublishOnly` blocking publication until those conditions are evidenced.

Documentation and comparisons: [AG Grid product overview](https://www.ag-grid.com/), [AG Grid React docs](https://www.ag-grid.com/react-data-grid/), [React Tablio research log](RESEARCH.md).
