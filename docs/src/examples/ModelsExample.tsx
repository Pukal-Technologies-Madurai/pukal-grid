import { useMemo, useState } from 'react';
import { DataGrid, PivotGrid, type GridColumn } from '@tablio/react';
import { createFormulaEvaluator } from '@tablio/react/formulas';
import '@tablio/react/style.css';

type Person = {id: number; name: string; parentId: number | null; team: string; hours: number; rate: number};
const people: Person[] = [
  {id: 1, name: 'Maya Chen', parentId: null, team: 'Design', hours: 40, rate: 90},
  {id: 2, name: 'Noah Singh', parentId: 1, team: 'Design', hours: 36, rate: 75},
  {id: 3, name: 'Ava Patel', parentId: 1, team: 'Design', hours: 32, rate: 78},
  {id: 4, name: 'Leo Martin', parentId: null, team: 'Engineering', hours: 40, rate: 105},
  {id: 5, name: 'Iris Walker', parentId: 4, team: 'Engineering', hours: 38, rate: 98},
];
const columns: GridColumn<Person>[] = [
  {id: 'name', header: 'Person', width: 190}, {id: 'team', header: 'Team', width: 140},
  {id: 'hours', header: 'Hours', width: 100}, {id: 'rate', header: 'Rate', width: 100},
];
type FormulaRow = Person & {cost: number; roundedCost: number};

export default function ModelsExample() {
  const [expanded, setExpanded] = useState<ReadonlySet<string | number> | 'all'>('all');
  const evaluator = useMemo(() => createFormulaEvaluator(columns, {formulas: {
    cost: '[hours] * [rate]',
    roundedCost: 'ROUND([cost], 0)',
  }}), []);
  const formulaRows = useMemo<FormulaRow[]>(() => people.map(row => ({...row, cost: evaluator.evaluateCell(row, 'cost'), roundedCost: evaluator.evaluateCell(row, 'roundedCost')})), [evaluator]);
  const formulaGridColumns: GridColumn<FormulaRow>[] = [...columns as unknown as GridColumn<FormulaRow>[], {id: 'cost', header: 'Formula cost', width: 150, format: value => `$${Number(value).toLocaleString()}`}];
  return <>
    <div className="demo-controls"><span>Tree hierarchy, client pivoting, and safe numeric formulas.</span>
      <button className="button subtle push-right" onClick={() => setExpanded('all')}>Expand tree</button>
      <button className="button subtle" onClick={() => setExpanded(new Set())}>Collapse tree</button>
    </div>
    <h3 className="demo-subheading">Tree data</h3>
    <DataGrid rows={people} columns={columns} getRowId={row => row.id} treeParentId={row => row.parentId}
      expandedGroupIds={expanded} onExpandedGroupIdsChange={setExpanded} height={300} showToolbar ariaLabel="Team hierarchy" />
    <h3 className="demo-subheading">Pivot by team</h3>
    <PivotGrid rows={people} columns={columns} rowGroupBy={['team']} pivotBy={['name']}
      values={[{columnId: 'hours', aggregation: 'sum'}]} height={300} showToolbar ariaLabel="Hours pivot" />
    <h3 className="demo-subheading">Formula evaluator</h3>
    <p className="demo-note">`cost` is compiled once as <code>[hours] * [rate]</code>; `roundedCost` depends on it with <code>ROUND</code>. The evaluator rejects unknown references, cycles and non-finite values.</p>
    <DataGrid rows={formulaRows} columns={formulaGridColumns} getRowId={row => row.id} height={300} showToolbar ariaLabel="Formula results" />
  </>;
}
