import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('native filters, eligible selection, paging and saved view work together', async ({page}) => {
  await page.goto('/');
  await page.getByRole('combobox', {name: 'Filter Team'}).selectOption('Design');
  await expect(page.getByText('60 rows', {exact: true})).toBeVisible();
  await page.getByRole('checkbox', {name: 'Select all rows'}).check();
  await expect(page.getByText('60 selected', {exact: true})).toBeVisible();
  await page.getByRole('combobox', {name: 'Rows per page'}).selectOption('10');
  await expect(page.getByText('Page 1 of 6')).toBeVisible();
  await page.getByRole('searchbox', {name: 'Search rows'}).fill('Person 001');
  await page.getByRole('button', {name: 'Save view'}).click();
  await page.getByRole('searchbox', {name: 'Search rows'}).fill('no rows');
  await expect(page.getByText('No rows', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Restore view'}).click();
  await expect(page.getByRole('searchbox', {name: 'Search rows'})).toHaveValue('Person 001');
  await expect(page.getByRole('gridcell', {name: /Person 001/})).toBeVisible();
});

test('typed editors validate, undo, redo and keep a pasted batch atomic', async ({page}) => {
  await page.goto('/');
  await page.getByRole('gridcell', {name: '10', exact: true}).dblclick();
  await page.getByRole('spinbutton', {name: 'Edit Amount'}).fill('-2');
  await page.getByRole('spinbutton', {name: 'Edit Amount'}).press('Enter');
  await expect(page.getByRole('alert')).toContainText('nonnegative');
  await page.getByRole('spinbutton', {name: 'Edit Amount'}).fill('91');
  await page.getByRole('spinbutton', {name: 'Edit Amount'}).press('Enter');
  await expect(page.getByRole('gridcell', {name: '91', exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Undo', exact: true}).click();
  await expect(page.getByRole('gridcell', {name: '10', exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Redo', exact: true}).click();
  await expect(page.getByRole('gridcell', {name: '91', exact: true})).toBeVisible();
  await page.getByRole('gridcell', {name: 'Design', exact: true}).first().dblclick();
  await page.getByRole('combobox', {name: 'Edit Team'}).selectOption('Engineering');
  await page.getByRole('combobox', {name: 'Edit Team'}).press('Enter');
  await page.getByRole('gridcell', {name: '91', exact: true}).click();
  await page.getByRole('grid').evaluate(grid => {
    const data = new DataTransfer(); data.setData('text/plain', '70\n-1');
    grid.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, clipboardData: data}));
  });
  await expect(page.getByRole('gridcell', {name: '91', exact: true})).toBeVisible();
  await expect(page.getByRole('gridcell', {name: '20', exact: true})).toBeVisible();
});

test('pinning, keyboard resize, autosize and column state have measurable geometry', async ({page}) => {
  await page.goto('/');
  const handle = page.getByRole('separator', {name: 'Resize Name'});
  await handle.focus(); await handle.press('ArrowRight');
  await expect(handle).toHaveAttribute('aria-valuenow', '230');
  await page.getByRole('button', {name: 'Auto size', exact: true}).click();
  const measured = Number(await handle.getAttribute('aria-valuenow'));
  expect(measured).toBeGreaterThan(48); expect(measured).toBeLessThan(230);
  await page.getByText('Columns', {exact: true}).click();
  await page.getByRole('combobox', {name: 'Pin Amount'}).selectOption('left');
  const headers = page.getByRole('columnheader');
  await expect(headers.nth(1)).toContainText('Amount');
  const first = await headers.nth(0).boundingBox(), second = await headers.nth(1).boundingBox();
  expect(Math.abs(second.x - first.x - first.width)).toBeLessThan(2);
});

test('details preserve pagination and nested action buttons are independent', async ({page}) => {
  await page.goto('/');
  await page.getByRole('combobox', {name: 'Example'}).selectOption('details');
  await page.getByRole('button', {name: 'Expand details 1', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Profile 1'})).toBeVisible();
  await expect(page.getByText('Page 1 of 24')).toBeVisible();
  await page.getByRole('button', {name: 'Detail action'}).click();
  await expect(page.getByRole('button', {name: 'Action completed'})).toBeVisible();
  await page.getByRole('button', {name: 'Review 1', exact: true}).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Reviewed 1');
  await page.getByRole('button', {name: 'Collapse details 1', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Profile 1'})).not.toBeVisible();
});

test('100k rows stay bounded during deep scroll and sort', async ({page}, info) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const started = Date.now();
  await page.getByRole('combobox', {name: 'Example'}).selectOption('scale');
  await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '100001');
  await page.getByRole('button', {name: 'Last record'}).click();
  await expect(page.getByRole('gridcell', {name: /Record 100000/})).toBeVisible();
  expect(await page.locator('.sg-row').count()).toBeLessThan(40);
  await page.getByRole('button', {name: 'Amount', exact: true}).click();
  expect(await page.locator('.sg-row').count()).toBeLessThan(40);
  await info.attach('observation.json', {body: JSON.stringify({rows: 100000, mountedRows: await page.locator('.sg-row').count(), elapsedMs: Date.now() - started, errors}), contentType: 'application/json'});
  expect(errors).toEqual([]);
});

test('mobile controls wrap, remain usable, and fullscreen exits with Escape', async ({page}, info) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('combobox', {name: 'Density'}).selectOption('compact');
  await page.getByRole('button', {name: 'Full screen', exact: true}).click();
  await expect(page.locator('.sg-grid')).toHaveClass(/pg-fullscreen/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sg-grid')).not.toHaveClass(/pg-fullscreen/);
  await page.getByRole('button', {name: 'Toggle theme'}).click();
  await expect(page.locator('.sg-grid')).toHaveClass(/pg-theme-dark/);
  await page.screenshot({path: info.outputPath('mobile-dark.png'), fullPage: true});
});

test('built-in controls have no automated serious accessibility violations', async ({page}) => {
  await page.goto('/');
  const check = async () => {
    const scan = await new AxeBuilder({page}).include('.sg-grid').analyze();
    expect(scan.violations.filter(violation => ['serious', 'critical'].includes(violation.impact))).toEqual([]);
  };
  await check();
  await page.getByText('Columns', {exact: true}).click();
  await check();
  await page.getByText('Columns', {exact: true}).click();
  await page.getByRole('button', {name: 'Toggle theme'}).click();
  await check();
  await page.getByRole('combobox', {name: 'Example'}).selectOption('details');
  await page.getByRole('button', {name: 'Expand details 1', exact: true}).click();
  await check();
});

test('grouped headers and pinned rows stay aligned with the body while scrolling', async ({page}, info) => {
  await page.goto('/');
  await page.getByRole('combobox', {name: 'Example'}).selectOption('layout');
  const box = async locator => locator.boundingBox();
  const sales = page.getByRole('columnheader', {name: 'Sales'});
  const columnHeader = index => page.locator(`.sg-header:not(.pg-header-groups) [role=columnheader][aria-colindex="${index}"]`);
  // WebKit does not focus buttons on click, so use the keyboard to check focus retention.
  await page.getByRole('button', {name: 'Sales'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', {name: 'Sales'})).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', {name: 'Sales'})).toBeFocused();
  await expect(sales).toHaveAttribute('aria-colspan', '4');
  await expect(page.getByRole('columnheader', {name: 'Account', exact: true})).toHaveCount(1);
  const viewport = page.locator('.sg-viewport');
  for (const left of [0, 180, 10000]) {
    await viewport.evaluate((element, value) => {element.scrollLeft = value; element.scrollTop = value;}, left);
    // Each box is measured separately, so retry until the whole scroll has rendered.
    await expect(async () => {
      expect(Math.abs((await box(columnHeader(5))).x
        - (await box(page.locator('.pg-pinned-bottom .sg-cell').filter({hasText: /^30$/}))).x)).toBeLessThan(1);
      const header = await box(columnHeader(5));
      const body = await box(page.locator('.sg-viewport .sg-row').nth(3).locator('.sg-cell[aria-colindex="5"]'));
      const group = await box(sales), year = await box(columnHeader(6));
      expect(Math.abs(header.x - body.x)).toBeLessThan(1);
      expect(Math.abs(group.x + group.width - year.x - year.width)).toBeLessThan(1);
      const account = await box(columnHeader(1));
      expect(Math.abs(account.x - (await box(page.locator('.pg-pinned-top .sg-cell').first())).x)).toBeLessThan(1);
    }).toPass({timeout: 5000});
  }
  // The last body row must sit fully above the pinned section.
  // Wait for the scroll above to render, or it removes the cell being focused.
  await expect(page.locator('.sg-viewport .sg-cell').filter({hasText: /^Account 1$/})).toHaveCount(0);
  await page.locator('.sg-viewport .sg-cell').first().focus();
  await page.keyboard.press('Control+End');
  const last = await box(page.locator('.sg-viewport [role=gridcell]').filter({hasText: /^Account 200$/}));
  const bottom = await box(page.locator('.pg-pinned-bottom'));
  expect(last.y + last.height).toBeLessThanOrEqual(bottom.y + 1);
  const grid = await box(page.locator('.sg-grid'));
  expect(bottom.y + bottom.height).toBeLessThanOrEqual(grid.y + grid.height + 1);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.pg-pinned-bottom .sg-cell:focus')).toHaveCount(1);
  await page.screenshot({path: info.outputPath('layout.png')});
  const scan = await new AxeBuilder({page}).include('.sg-grid').analyze();
  expect(scan.violations.filter(violation => ['serious', 'critical'].includes(violation.impact))).toEqual([]);
});

test('async validation blocks, recovers and returns focus to the edited cell', async ({page}) => {
  await page.goto('/');
  await page.getByRole('combobox', {name: 'Example'}).selectOption('layout');
  await page.getByRole('gridcell', {name: 'Account 1', exact: true}).dblclick();
  const editor = page.getByRole('textbox', {name: 'Edit Account'});
  await editor.fill('taken'); await editor.press('Enter');
  await expect(page.getByText('Validating…')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Already taken');
  await editor.fill('Renamed'); await editor.press('Enter');
  const renamed = page.getByRole('gridcell', {name: 'Renamed', exact: true});
  await expect(renamed).toBeVisible();
  await expect(renamed).toBeFocused();
  await page.getByRole('gridcell', {name: 'Account 2', exact: true}).dblclick();
  await editor.fill('Blurred');
  await page.getByRole('searchbox', {name: 'Filter Region'}).click();
  await expect(page.getByRole('gridcell', {name: 'Blurred', exact: true})).toBeVisible();
  await expect(page.getByRole('searchbox', {name: 'Filter Region'})).toBeFocused();
});

test('a key pressed just after a scroll renders still moves focus', async ({page}) => {
  await page.goto('/');
  await page.getByRole('combobox', {name: 'Example'}).selectOption('layout');
  await page.getByRole('gridcell', {name: 'Account 8', exact: true}).focus();
  // The observer runs after the scroll render but before its effects, the moment a fast key can land in.
  await page.locator('.sg-viewport').evaluate(viewport => new Promise(resolve => {
    const observer = new MutationObserver(() => {
      observer.disconnect();
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: 'End', ctrlKey: true, bubbles: true, cancelable: true}));
      resolve();
    });
    observer.observe(viewport, {childList: true, subtree: true});
    viewport.scrollTop = 240;
  }));
  await expect.poll(() => page.evaluate(() => document.activeElement.textContent)).toBe('1194');
});
