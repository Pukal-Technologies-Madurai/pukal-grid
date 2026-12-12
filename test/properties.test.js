import {test} from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {buildTree, flattenTree} from '../src/models.js';
import {compileColumnGroups, headerGroupRows, resolveColumnGroups} from '../src/header-groups.js';

// Every row may only point at an earlier one, then the list is shuffled: any valid tree, in any order.
const trees = fc.array(fc.nat(), {maxLength: 40}).chain(seeds => {
  const rows = seeds.map((seed, id) => ({id, parent: id && seed % (id + 1) !== id ? seed % (id + 1) : null}));
  return fc.tuple(fc.shuffledSubarray(rows, {minLength: rows.length}), fc.uniqueArray(fc.nat({max: 40})).map(ids => new Set(ids)));
});
const tree = rows => buildTree(rows, {getRowId: row => row.id, getParentId: row => row.parent});

test('any tree keeps every row once, below its parent, with siblings in input order', () => {
  fc.assert(fc.property(trees, ([rows]) => {
    const flat = flattenTree(tree(rows), 'all'), position = new Map(flat.map((node, index) => [node.id, index]));
    assert.deepEqual([...position.keys()].sort((a, b) => a - b), rows.map(row => row.id).sort((a, b) => a - b));
    assert.equal(flat.length, rows.length);
    for (const node of flat) {
      const parent = flat[position.get(node.row.parent)];
      assert.equal(node.depth, parent ? parent.depth + 1 : 0);
      if (parent) assert.ok(position.get(node.id) > position.get(parent.id));
    }
    for (const row of rows) {
      const siblings = rows.filter(other => other.parent === row.parent).map(other => other.id);
      assert.deepEqual([...siblings].sort((a, b) => position.get(a) - position.get(b)), siblings);
    }
  }));
});

test('a row is visible exactly when all its ancestors are open', () => {
  fc.assert(fc.property(trees, ([rows, open]) => {
    const byId = new Map(rows.map(row => [row.id, row]));
    const shown = row => row.parent === null || (open.has(row.parent) && shown(byId.get(row.parent)));
    const visible = flattenTree(tree(rows), open).map(node => node.id).sort((a, b) => a - b);
    assert.deepEqual(visible, rows.filter(shown).map(row => row.id).sort((a, b) => a - b));
  }));
});

test('closing any loop or removing any parent is always rejected', () => {
  fc.assert(fc.property(trees, fc.nat(), ([rows], pick) => {
    const parents = rows.filter(row => rows.some(other => other.parent === row.id));
    fc.pre(parents.length > 0);
    const target = parents[pick % parents.length];
    const child = rows.find(row => row.parent === target.id);
    assert.throws(() => tree(rows.map(row => row === target ? {...row, parent: child.id} : row)), /cycle/);
    assert.throws(() => tree(rows.filter(row => row !== target)), /Unknown parent/);
  }));
});

const show = fc.constantFrom(undefined, 'open', 'closed');
const layouts = fc.record({
  columns: fc.array(fc.record({groupShow: show, hidden: fc.boolean(), pinned: fc.constantFrom(null, 'left', 'right'), width: fc.integer({min: 48, max: 400})}), {minLength: 2, maxLength: 14}),
  cuts: fc.array(fc.integer({min: 1, max: 4}), {minLength: 1, maxLength: 14}), nest: fc.boolean(), outerShow: show,
  open: fc.array(fc.constantFrom('g0', 'g1', 'g2', 'g3', 'outer')),
}).map(({columns, cuts, nest, outerShow, open}) => {
  const all = columns.map((column, index) => ({id: `c${index}`, ...column})), groups = [];
  let at = 0;
  for (const cut of cuts) {
    if (at >= all.length) break;
    groups.push({id: `g${groups.length}`, groupShow: outerShow, children: all.slice(at, at + cut).map(column => column.id)});
    at += cut;
  }
  return {columns: all, open: new Set(open), groups: nest && groups.length > 1 ? [{id: 'outer', children: groups.slice(0, 2)}, ...groups.slice(2)] : groups};
});

test('closing or opening a column group never hides the whole group', () => {
  fc.assert(fc.property(layouts, ({columns, groups, open}) => {
    const compiled = compileColumnGroups(groups, columns);
    const {hidden, expandable} = resolveColumnGroups(compiled, columns, open);
    const leaves = group => group.children.flatMap(child => typeof child === 'string' ? [child] : leaves(child));
    const present = id => !columns.find(column => column.id === id).hidden;
    for (const group of compiled.groups) {
      if (leaves(group).some(present)) assert.ok(leaves(group).some(id => present(id) && !hidden.has(id)), `${group.id} vanished`);
    }
    for (const id of expandable) assert.ok(compiled.byId.has(id));
  }), {numRuns: 500});
});

test('header groups cover exactly their visible columns, in unbroken runs of one pin state', () => {
  fc.assert(fc.property(layouts, ({columns, groups}) => {
    const compiled = compileColumnGroups(groups, columns);
    const items = columns.filter(column => !column.hidden).map((column, index) => ({column, index, width: column.width}));
    const levels = headerGroupRows(items, compiled);
    assert.equal(levels.length, compiled.depth);
    levels.forEach((runs, level) => {
      const covered = runs.flatMap(run => {
        const members = items.slice(run.first.index, run.first.index + run.span);
        assert.equal(run.width, members.reduce((sum, item) => sum + item.width, 0));
        for (const item of members) {
          assert.equal(compiled.paths.get(item.column.id)[level], run.group);
          assert.equal(item.column.pinned, run.pinned);
        }
        return members.map(item => item.column.id);
      });
      assert.deepEqual(covered, items.map(item => item.column.id).filter(id => compiled.paths.get(id)?.[level]));
      assert.equal(new Set(runs.map(run => run.key)).size, runs.length);
      runs.forEach((run, index) => {
        const next = runs[index + 1];
        if (next?.group === run.group && next.pinned === run.pinned) assert.ok(next.first.index > run.first.index + run.span, 'neighbours should have merged');
      });
    });
  }), {numRuns: 500});
});
