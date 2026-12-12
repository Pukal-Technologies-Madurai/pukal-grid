import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataGrid, buildRowModel, toCsv, useGridHistory, type GridApi, type GridColumn } from '@tablio/react';

type RecordRow = { id: number; name: string; team: string; amount: number; approved?: boolean };
const rows: RecordRow[] = [
  {id: 1, name: 'Alice', team: 'Design', amount: 10},
  {id: 2, name: 'Bob', team: 'Engineering', amount: 20},
  {id: 3, name: 'Cara', team: 'Design', amount: 30},
  {id: 4, name: 'Dan', team: 'Engineering', amount: 40},
];
const getRowId = (row: RecordRow) => row.id;
const columns: GridColumn<RecordRow>[] = [
  {id: 'name', header: 'Name', width: 180},
  {id: 'team', header: 'Team', width: 180, filterType: 'select', filterOptions: ['Design', 'Engineering'], editable: true, editor: 'select', editorOptions: ['Design', 'Engineering']},
  {id: 'amount', header: 'Amount', filterType: 'number', editable: true, editor: 'number', validate: value => Number(value) < 0 ? 'Must be nonnegative' : null},
];

describe('release candidate regression contracts', () => {
  it('resolves nested accessors, preserves literal dotted keys, and sorts Dates chronologically', () => {
    const data = [{id: 1, user: {name: 'Zed'}, created: new Date('2024-01-01')}, {id: 2, user: {name: 'Ada'}, created: new Date('2025-01-01')}];
    expect(buildRowModel(data, [{id: 'user.name'}], {query: 'ada'})).toEqual([data[1]]);
    expect(buildRowModel(data, [{id: 'created'}], {sort: [{id: 'created', direction: 'desc'}]})).toEqual([data[1], data[0]]);
    expect(toCsv([{'a.b': 'literal', a: {b: 'nested'}}], [{id: 'a.b'}])).toContain('literal');
  });

  it('combines built-in global, select, and numeric filters and resets the page', async () => {
    const user = userEvent.setup();
    render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} showQuickFilter showColumnFilters pagination pageSize={1} />);
    await user.click(screen.getByRole('button', {name: 'Next'}));
    await user.selectOptions(screen.getByRole('combobox', {name: 'Filter Team'}), 'Design');
    expect(screen.getByText('Page 1 of 2')).toBeVisible();
    await user.type(screen.getByRole('spinbutton', {name: 'Filter Amount'}), '30');
    expect(screen.getByText('Cara')).toBeVisible();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', {name: 'Search rows'}), 'nonexistent');
    expect(screen.getByText('No rows')).toBeVisible();
  });

  it('selects eligible filtered rows, exposes mixed state, and preserves other selections', async () => {
    const user = userEvent.setup();
    render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} enableRowSelection showQuickFilter isRowSelectable={row => row.id !== 3} />);
    await user.click(screen.getByRole('checkbox', {name: 'Select row 1'}));
    expect(screen.getByRole('checkbox', {name: 'Select all rows'})).toBePartiallyChecked();
    await user.type(screen.getByRole('searchbox', {name: 'Search rows'}), 'Engineering');
    await user.click(screen.getByRole('checkbox', {name: 'Select all rows'}));
    expect(screen.getByText('3 selected')).toBeVisible();
    await user.click(screen.getByRole('checkbox', {name: 'Select all rows'}));
    expect(screen.getByText('1 selected')).toBeVisible();
    await user.clear(screen.getByRole('searchbox', {name: 'Search rows'}));
    expect(screen.getByRole('checkbox', {name: 'Select row 1'})).toBeChecked();
    expect(screen.getByRole('checkbox', {name: 'Select row 3'})).toBeDisabled();
  });

  it('limits select-all to a page and single selection to one row', async () => {
    const user = userEvent.setup();
    const view = render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} enableRowSelection selectAllMode="page" pagination pageSize={2} />);
    await user.click(screen.getByRole('checkbox', {name: 'Select all rows'}));
    await user.click(screen.getByRole('button', {name: 'Next'}));
    expect(screen.getByRole('checkbox', {name: 'Select row 3'})).not.toBeChecked();
    view.unmount();
    render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} enableRowSelection selectionMode="single" />);
    expect(screen.queryByRole('checkbox', {name: 'Select all rows'})).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', {name: 'Select row 1'}));
    await user.click(screen.getByRole('checkbox', {name: 'Select row 2'}));
    expect(screen.getByRole('checkbox', {name: 'Select row 1'})).not.toBeChecked();
    expect(screen.getByRole('checkbox', {name: 'Select row 2'})).toBeChecked();
  });

  it('restores a JSON snapshot, including effective column defaults, and rejects invalid snapshots atomically', async () => {
    const user = userEvent.setup();
    const api = {current: null as GridApi | null};
    render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} apiRef={api} showQuickFilter enableRowSelection pagination pageSizeOptions={[1, 2, 4]} />);
    expect(api.current!.getColumnState()).toEqual(expect.arrayContaining([expect.objectContaining({id: 'name', width: 180, hidden: false, pinned: null, order: 0})]));
    await user.type(screen.getByRole('searchbox', {name: 'Search rows'}), 'Design');
    await user.click(screen.getByRole('checkbox', {name: 'Select row 1'}));
    const saved = JSON.parse(JSON.stringify(api.current!.getState()));
    await user.clear(screen.getByRole('searchbox', {name: 'Search rows'}));
    act(() => api.current!.restoreState(saved));
    expect(screen.getByRole('searchbox', {name: 'Search rows'})).toHaveValue('Design');
    expect(screen.getByRole('checkbox', {name: 'Select row 1'})).toBeChecked();
    const before = api.current!.getState();
    expect(() => api.current!.restoreState({...saved, query: 'bad', pageSize: -1})).toThrow('Invalid saved pagination');
    expect(api.current!.getState()).toEqual(before);
    expect(api.current!.exportCsv({selectedOnly: true})).toContain('Alice');
    expect(api.current!.exportCsv({selectedOnly: true})).not.toContain('Cara');
  });

  it('makes pinned column ordering contiguous and clamps focus when columns disappear', async () => {
    const user = userEvent.setup();
    const api = {current: null as GridApi | null};
    render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} apiRef={api} columnState={[{id: 'amount', pinned: 'left'}]} />);
    const headers = screen.getAllByRole('columnheader');
    expect(headers[0]).toHaveTextContent('Amount');
    expect(headers[1].style.left).toBe('160px');
    const grid = screen.getByRole('grid');
    await user.click(within(grid).getAllByRole('gridcell')[2]);
    // A separate uncontrolled instance verifies that hiding the focused final column leaves a tab stop.
    const other = render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} apiRef={api} ariaLabel="Focus regression" />);
    const target = within(screen.getByRole('grid', {name: 'Focus regression'})).getAllByRole('gridcell')[2];
    act(() => target.focus());
    act(() => api.current!.setColumnState([{id: 'amount', hidden: true}, {id: 'team', hidden: true}]));
    expect(other.container.querySelectorAll('[role=gridcell][tabindex="0"]').length).toBe(1);
  });

  it('keeps nested controls independent from grid edit/navigation handlers and emits cell events', async () => {
    const user = userEvent.setup();
    const click = vi.fn(), cellClick = vi.fn(), edit = vi.fn();
    render(<DataGrid rows={rows} columns={[{id: 'name', editable: true, render: ({row}) => <button onClick={click}>{row.name}</button>}, columns[2]]}
      getRowId={getRowId} onCellEdit={edit} onCellClick={cellClick} />);
    const button = screen.getByRole('button', {name: 'Alice'});
    await user.click(button); await user.keyboard('{Enter}');
    expect(click).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('textbox', {name: 'Edit name'})).not.toBeInTheDocument();
    await user.click(screen.getByRole('gridcell', {name: '10'}));
    expect(cellClick).toHaveBeenCalledWith(expect.objectContaining({rowId: 1, columnId: 'amount', value: 10}));
  });

  it('uses typed native editors and row-dependent editability', async () => {
    const user = userEvent.setup(); const edits = vi.fn();
    render(<DataGrid rows={rows} columns={columns.map(column => column.id === 'amount' ? {...column, editable: (row: RecordRow) => row.id === 1} : column)} getRowId={getRowId} onCellEdit={edits} />);
    await user.dblClick(screen.getByRole('gridcell', {name: '20'}));
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    await user.dblClick(screen.getByRole('gridcell', {name: '10'}));
    const input = screen.getByRole('spinbutton', {name: 'Edit Amount'});
    await user.clear(input); await user.type(input, '35{Enter}');
    expect(edits).toHaveBeenLastCalledWith(expect.objectContaining({value: 35}));
    await user.dblClick(screen.getAllByRole('gridcell', {name: 'Design'})[0]);
    await user.selectOptions(screen.getByRole('combobox', {name: 'Edit Team'}), 'Engineering');
    await user.keyboard('{Enter}');
    expect(edits).toHaveBeenLastCalledWith(expect.objectContaining({columnId: 'team', value: 'Engineering'}));
  });

  it('supports density, custom page sizes, theme, and locale strings', async () => {
    const user = userEvent.setup();
    render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} showDensitySelector theme="dark" pagination pageSizeOptions={[1, 2, 4]} initialState={{pageSize: 2}}
      localeText={{next: 'Suivant', previous: 'Précédent', rows: 'lignes', pageSize: 'Par page'}} />);
    expect(screen.getByRole('grid').parentElement).toHaveClass('pg-theme-dark');
    expect(screen.getByText('4 lignes')).toBeVisible();
    await user.selectOptions(screen.getByRole('combobox', {name: 'Density'}), 'compact');
    expect(screen.getByRole('columnheader', {name: /Name/ }).style.height).toBe('28px');
    await user.selectOptions(screen.getByRole('combobox', {name: 'Par page'}), '1');
    await user.click(screen.getByRole('button', {name: 'Suivant'}));
    expect(screen.getByText('Page 2 of 4')).toBeVisible();
  });

  it('expands virtualized details without changing the number of records per page', async () => {
    const user = userEvent.setup();
    render(<DataGrid rows={rows} columns={columns} getRowId={getRowId} pagination pageSize={2} showRowNumbers
      renderDetailPanel={({row}) => <p>Profile for {row.name}</p>} detailRowHeight={120} />);
    await user.click(screen.getByRole('button', {name: 'Expand details 1'}));
    expect(screen.getByText('Profile for Alice')).toBeVisible();
    expect(screen.getByText('Page 1 of 2')).toBeVisible();
    expect(screen.getByRole('gridcell', {name: 'Bob'})).toBeVisible();
    const dataRows = screen.getAllByRole('row');
    expect(dataRows.find(row => row.textContent?.includes('Bob'))?.style.top).toBe('156px');
    await user.click(screen.getByRole('button', {name: 'Next'}));
    expect(screen.queryByText('Profile for Alice')).not.toBeInTheDocument();
    expect(screen.getByText('Cara')).toBeVisible();
  });

  it('commits edits/pastes atomically with bounded undo/redo and transaction support', () => {
    const {result} = renderHook(() => useGridHistory(rows, {getRowId, columns, limit: 2}));
    act(() => result.current.onCellEdit({id: 1, row: rows[0], columnId: 'amount', value: 25}));
    expect(result.current.rows[0].amount).toBe(25);
    expect(rows[0].amount).toBe(10);
    act(() => result.current.undo()); expect(result.current.rows[0].amount).toBe(10);
    act(() => result.current.redo()); expect(result.current.rows[0].amount).toBe(25);
    expect(() => result.current.onPasteCells([
      {id: 1, row: rows[0], columnId: 'amount', value: 50},
      {id: 2, row: rows[1], columnId: 'amount', value: -1},
    ])).toThrow('Must be nonnegative');
    expect(result.current.rows[0].amount).toBe(25);
    act(() => result.current.transaction({remove: [2]}));
    expect(result.current.rows).toHaveLength(3);
    act(() => result.current.undo()); expect(result.current.rows).toHaveLength(4);
    act(() => result.current.reset(rows)); expect(result.current.canUndo).toBe(false);
  });

  it('honors field mappings and value setters in edit history', () => {
    const mapped: GridColumn<RecordRow>[] = [{id: 'total', field: 'amount', editable: true}, {id: 'team', editable: true, valueSetter: ({row, value}) => ({...row, team: String(value).toUpperCase()})}];
    const {result} = renderHook(() => useGridHistory(rows, {getRowId, columns: mapped}));
    act(() => result.current.onCellEdit({id: 1, row: rows[0], columnId: 'total', value: 91}));
    expect(result.current.rows[0].amount).toBe(91);
    act(() => result.current.onCellEdit({id: 1, row: rows[0], columnId: 'team', value: 'people'}));
    expect(result.current.rows[0].team).toBe('PEOPLE');
  });

  it('rejects duplicate IDs instead of silently conflating row state', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<DataGrid rows={[rows[0], rows[0]]} columns={columns} getRowId={getRowId} />)).toThrow('Duplicate row ID: 1');
    error.mockRestore();
  });
});
