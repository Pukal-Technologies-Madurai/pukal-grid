/** Header groups reference flat column IDs, so sorting, filtering and state never depend on nesting. */
export function compileColumnGroups(groups, columns) {
  if (!Array.isArray(groups)) throw new TypeError('columnGroups must be an array');
  const known = new Set(columns.map(column => column.id)), byId = new Map(), paths = new Map();
  let depth = 0;
  const visit = (group, parents) => {
    if (typeof group?.id !== 'string' || !group.id) throw new TypeError('Column group IDs must be nonempty strings');
    if (byId.has(group.id)) throw new Error(`Duplicate column group ID: ${group.id}`);
    if (!Array.isArray(group.children) || !group.children.length) throw new TypeError(`Column group ${group.id} needs children`);
    byId.set(group.id, group);
    const path = [...parents, group];
    depth = Math.max(depth, path.length);
    for (const child of group.children) {
      if (typeof child !== 'string') {visit(child, path); continue;}
      if (!known.has(child)) throw new Error(`Column group ${group.id} refers to an unknown column: ${child}`);
      if (paths.has(child)) throw new Error(`Column ${child} belongs to more than one column group`);
      paths.set(child, path);
    }
  };
  for (const group of groups) visit(group, []);
  return {groups, byId, paths, depth};
}

/**
 * Applies each child's groupShow policy. A group is expandable only when both its
 * open and closed states leave a column visible; otherwise it could vanish with its toggle.
 */
export function resolveColumnGroups(compiled, columns, openIds) {
  const byId = new Map(columns.map(column => [column.id, column]));
  const hidden = new Set(), expandable = new Set();
  const hasLeaf = child => typeof child === 'string' ? !byId.get(child)?.hidden : child.children.some(hasLeaf);
  const policy = child => (typeof child === 'string' ? byId.get(child) : child)?.groupShow;
  const shownWhen = (child, state) => !policy(child) || policy(child) === state;
  const hide = child => {if (typeof child === 'string') hidden.add(child); else child.children.forEach(hide);};
  const visit = group => {
    const present = group.children.filter(hasLeaf);
    const canToggle = present.some(policy) && ['open', 'closed'].every(state => present.some(child => shownWhen(child, state)));
    if (canToggle) expandable.add(group.id);
    const state = openIds.has(group.id) ? 'open' : 'closed';
    for (const child of group.children) {
      if (canToggle && !shownWhen(child, state)) hide(child);
      else if (typeof child !== 'string') visit(child);
    }
  };
  compiled.groups.forEach(visit);
  return {hidden, expandable};
}

/** One row of contiguous runs per level. Pinning or moving a column away splits its group. */
export function headerGroupRows(items, {paths, depth}) {
  return Array.from({length: depth}, (_, level) => {
    const runs = [], seen = new Map();
    let previous = null;
    for (const item of items) {
      const group = paths.get(item.column.id)?.[level], pinned = item.column.pinned ?? null;
      if (!group) {previous = null; continue;}
      if (previous?.group === group && previous.pinned === pinned) {
        previous.span++; previous.width += item.width;
        continue;
      }
      const part = seen.get(group.id) ?? 0;
      seen.set(group.id, part + 1);
      previous = {key: `${group.id}:${part}`, group, pinned, first: item, span: 1, width: item.width};
      runs.push(previous);
    }
    return runs;
  });
}
