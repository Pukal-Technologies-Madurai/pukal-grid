import {readFile, access} from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const inventory = JSON.parse(await readFile(new URL('feature-coverage.json', root), 'utf8'));
const readiness = JSON.parse(await readFile(new URL('release-readiness.json', root), 'utf8'));
const ids = new Set();
for (const feature of inventory.features) {
  if (ids.has(feature.id)) throw new Error(`Duplicate feature: ${feature.id}`);
  ids.add(feature.id);
  if (!['implemented', 'partial', 'missing'].includes(feature.status)) throw new Error(`Invalid status: ${feature.id}`);
  if (feature.status === 'implemented') {
    if (!feature.evidence) throw new Error(`No evidence recorded for ${feature.id}`);
    await access(new URL(feature.evidence, root));
  }
}
const implemented = inventory.features.filter(feature => feature.status === 'implemented').length;
const coverage = implemented / inventory.features.length;
console.log(`Tracked contracts: ${implemented}/${inventory.features.length} (${(coverage * 100).toFixed(1)}%). Partial contracts receive zero credit.`);
console.log(inventory.scope);
for (const limitation of readiness.knownLimitations ?? []) console.log(`Known limitation: ${limitation}`);
const blockers = [...readiness.blockers];
if (coverage < readiness.minimumCoverage) blockers.push('Tracked feature coverage is below the configured minimum.');
if (!readiness.releaseApproved) blockers.push('Maintainer release approval is not recorded.');
if (blockers.length) {
  console.error('PUBLICATION BLOCKED:\n' + blockers.map(reason => `- ${reason}`).join('\n'));
  process.exitCode = 1;
} else console.log('Recorded release gates are satisfied. Run all validation commands for this exact source before publishing.');
