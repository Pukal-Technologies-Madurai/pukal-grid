import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import BasicExample from '../examples/BasicExample';
import FilteringExample from '../examples/FilteringExample';
import SelectionExample from '../examples/SelectionExample';
import EditingExample from '../examples/EditingExample';
import GroupingExample from '../examples/GroupingExample';
import ColumnsExample from '../examples/ColumnsExample';
import VirtualizationExample from '../examples/VirtualizationExample';
import RemoteExample from '../examples/RemoteExample';
import ExamplePreview from '../components/ExamplePreview';
import { examples } from '../examples/registry';

describe('real local @tablio/react integration', () => {
  it('renders, sorts, and paginates the employee directory', async () => {
    const user = userEvent.setup();
    render(<BasicExample />);
    const grid = screen.getByRole('grid', { name: 'Employee directory' });
    expect(grid).toHaveAttribute('aria-rowcount', '25');
    expect(within(grid).getByText('Olivia Rhye')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Employee' }));
    expect(screen.getByRole('columnheader', { name: /Employee/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(within(grid).getByText('Amara Okafor')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Page 2 of 4')).toBeVisible();
    expect(screen.queryByText('Amara Okafor')).not.toBeInTheDocument();
  });

  it('combines search, typed filters, empty state, and reset', async () => {
    const user = userEvent.setup();
    render(<FilteringExample />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Department' }), 'Engineering');
    await user.click(screen.getByLabelText('Active only'));
    expect(screen.getByText('6 rows')).toBeVisible();
    await user.type(screen.getByLabelText('Search employees'), 'Phoenix');
    expect(screen.getByText('1 rows')).toBeVisible();
    expect(screen.getByText('Phoenix Baker')).toBeVisible();
    await user.type(screen.getByLabelText('Search employees'), 'no-match');
    expect(screen.getByText('No rows')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('24 rows')).toBeVisible();
  });

  it('keeps selection across pages and exports only selected data', async () => {
    const user = userEvent.setup();
    const createURL = vi.fn((_blob: Blob) => 'blob:test');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<SelectionExample />);
    await user.click(screen.getByLabelText('Select row 1'));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('1 of 24 selected')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Export selected to CSV' }));
    expect(download).toHaveBeenCalledOnce();
    const blob = createURL.mock.calls[0][0] as Blob;
    const contents = await new Promise<string>(resolve => {
      const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(blob);
    });
    expect(contents).toContain('Olivia Rhye');
    expect(contents).not.toContain('Phoenix Baker');
    await user.click(screen.getByRole('button', { name: 'Select all' }));
    expect(screen.getByText('24 of 24 selected')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.getByText('0 of 24 selected')).toBeVisible();
  });

  it('validates salary edits, commits valid values, and resets data', async () => {
    const user = userEvent.setup();
    render(<EditingExample />);
    await user.dblClick(screen.getByRole('gridcell', { name: '$68,000' }));
    const editor = screen.getByRole('textbox', { name: 'Edit Salary' });
    await user.clear(editor); await user.type(editor, '-100{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Salary must be nonnegative');
    expect(editor).toHaveAttribute('aria-invalid', 'true');
    await user.clear(editor); await user.type(editor, '92000{Enter}');
    expect(screen.getByRole('gridcell', { name: '$92,000' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reset data' }));
    expect(screen.getByRole('gridcell', { name: '$68,000' })).toBeVisible();
  });

  it('expands and collapses grouped data', async () => {
    const user = userEvent.setup(); render(<GroupingExample />);
    expect(screen.getByRole('treegrid')).toBeVisible();
    expect(screen.queryByText('Olivia Rhye')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Design \(5\)/ }));
    expect(screen.getByText('Olivia Rhye')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.queryByText('Olivia Rhye')).not.toBeInTheDocument();
  });

  it('controls column visibility and restores the initial columns', async () => {
    const user = userEvent.setup(); render(<ColumnsExample />);
    await user.click(screen.getByText('Columns', { selector: 'summary' }));
    const options = screen.getAllByRole('checkbox');
    await user.click(options[1]);
    expect(screen.queryByRole('columnheader', { name: /Role/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Restore initial columns' }));
    expect(screen.getByRole('columnheader', { name: /Role/ })).toBeVisible();
  });

  it('bounds the DOM for a large dataset and scrolls to the last row', async () => {
    const user = userEvent.setup(); render(<VirtualizationExample />);
    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('aria-rowcount', '10001');
    expect(within(grid).getAllByRole('row').length).toBeLessThan(30);
    await user.click(screen.getByRole('button', { name: 'Last row' }));
    expect(screen.getByRole('gridcell', { name: '10000' })).toBeInTheDocument();
  });

  it('loads a simulated remote block and applies remote sorting', async () => {
    const user = userEvent.setup(); render(<RemoteExample />);
    expect(await screen.findByText('Olivia Rhye 1')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Employee' }));
    await waitFor(() => expect(screen.getByRole('columnheader', { name: /Employee/ })).toHaveAttribute('aria-sort', 'ascending'));
    expect(await screen.findByText('Amara Okafor 1003')).toBeVisible();
  });

  it('shows the actual example source and copies it', async () => {
    const example = examples.find(example => example.id === 'basic')!;
    const user = userEvent.setup(); render(<ExamplePreview example={example} />);
    await user.click(screen.getByRole('button', { name: 'View code' }));
    expect(screen.getByLabelText('BasicExample.tsx source code').textContent).toContain('export default function BasicExample()');
    await user.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(await navigator.clipboard.readText()).toBe(example.source);
    await user.click(screen.getByRole('button', { name: 'data.ts' }));
    expect(screen.getByLabelText('data.ts source code')).toHaveTextContent('Olivia Rhye');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByRole('grid')).toBeVisible();
  });
});
