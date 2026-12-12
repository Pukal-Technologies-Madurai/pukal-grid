import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const open = async page => {
  await page.goto('/');
  await page.getByRole('combobox', {name: 'Example'}).selectOption('menu');
};
const tree = page => page.getByRole('treegrid', {name: 'Menu grid'});
const names = page => tree(page).locator('.pg-tree-content').allTextContents();
const headers = page => tree(page).locator('[data-pg-column]').allTextContents();
const nameCell = (page, name) => tree(page).getByRole('gridcell').filter({has: page.locator('.pg-tree-content').getByText(name, {exact: true})});

test('a tree opens, edits a parent and searches using only the keyboard', async ({page}) => {
  await open(page);
  await nameCell(page, 'Menu 1').click();
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
  await expect(nameCell(page, 'Menu 4')).toBeFocused();
  for (const key of ['ArrowLeft', 'ArrowLeft']) await page.keyboard.press(key);
  await expect(nameCell(page, 'Menu 3')).toBeFocused();
  expect((await names(page)).slice(0, 4)).toEqual(['Menu 1', 'Menu 2', 'Menu 3', 'Menu 5']);
  await page.keyboard.press('F2');
  await page.getByRole('textbox', {name: 'Edit Menu'}).fill('Renamed parent');
  await page.keyboard.press('Enter');
  await expect(nameCell(page, 'Renamed parent')).toBeFocused();
  await page.getByRole('searchbox', {name: 'Search rows'}).fill('menu 20');
  await expect(nameCell(page, 'Menu 20')).toBeVisible();
  const results = await new AxeBuilder({page}).include('.sg-grid').analyze();
  expect(results.violations.filter(item => ['serious', 'critical'].includes(item.impact))).toEqual([]);
});

test('a validation message never covers the editor or leaves the grid', async ({page}) => {
  await open(page);
  const check = async name => {
    await nameCell(page, name).dblclick();
    const editor = page.getByRole('textbox', {name: 'Edit Menu'});
    await editor.fill('ab'); await editor.press('Enter');
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    const [input, message, body] = await Promise.all([editor, alert, tree(page).locator('.sg-viewport')].map(item => item.boundingBox()));
    expect(message.y >= input.y + input.height - 1 || message.y + message.height <= input.y + 1).toBe(true);
    expect(message.y).toBeGreaterThanOrEqual(body.y - 1);
    expect(message.y + message.height).toBeLessThanOrEqual(body.y + body.height + 1);
    // Nothing may paint over it.
    expect(await alert.evaluate(element => {
      const box = element.getBoundingClientRect(); element.style.pointerEvents = 'auto';
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      element.style.pointerEvents = ''; return element.contains(top);
    })).toBe(true);
    await editor.press('Escape');
  };
  await check('Menu 1');
  await tree(page).locator('.sg-viewport').evaluate(element => {element.scrollTop = element.scrollHeight;});
  await check('Menu 21');
});

test('an editor with a popup outside the grid commits from the popup and on leaving', async ({page}) => {
  await open(page);
  const due = tree(page).getByRole('gridcell', {name: '2026-01-01', exact: true});
  await due.first().dblclick();
  await page.getByRole('button', {name: 'Pick 2 February'}).click();
  await expect(tree(page).getByRole('gridcell', {name: '2026-02-02', exact: true})).toBeVisible();
  await due.first().dblclick();
  await page.getByRole('textbox', {name: 'Due date'}).fill('2026-03-03');
  await page.getByRole('searchbox', {name: 'Search rows'}).click();
  await expect(tree(page).getByRole('gridcell', {name: '2026-03-03', exact: true})).toBeVisible();
  await expect(page.getByRole('searchbox', {name: 'Search rows'})).toBeFocused();
});

test('headers use one tab stop and resize from the keyboard', async ({page}) => {
  await open(page);
  const first = tree(page).getByRole('button', {name: 'Menu', exact: true});
  await first.focus();
  const before = (await first.boundingBox()).width;
  await page.keyboard.press('Shift+ArrowRight');
  expect((await first.boundingBox()).width).toBeCloseTo(before + 10, 0);
  await page.keyboard.press('ArrowRight');
  await expect(tree(page).getByRole('button', {name: 'Status', exact: true})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(tree(page).getByRole('gridcell', {name: 'Disabled', exact: true}).first()).toBeFocused();
});

test('dragging a header with a mouse moves the column without sorting it', async ({page}) => {
  await open(page);
  expect(await headers(page)).toEqual(['Menu', 'Status', 'Due']);
  const from = await tree(page).getByRole('button', {name: 'Menu', exact: true}).boundingBox();
  const to = await tree(page).getByRole('button', {name: 'Due', exact: true}).boundingBox();
  await page.mouse.move(from.x + 40, from.y + 10); await page.mouse.down();
  await page.mouse.move(to.x + 40, to.y + 10, {steps: 8});
  await expect(tree(page).locator('.pg-drop-target')).toHaveText('Due');
  await page.mouse.up();
  expect(await headers(page)).toEqual(['Status', 'Due', 'Menu']);
  await expect(tree(page).locator('[aria-sort=ascending], [aria-sort=descending]')).toHaveCount(0);
});

test.describe('emulated touch', () => {
  test.use({viewport: {width: 412, height: 800}, hasTouch: true});
  test('a finger can open rows, move a column and resize it', async ({page, browserName}) => {
    // Raw touch input is only available through the Chromium protocol.
    test.skip(!['chromium'].includes(browserName), 'needs Chromium touch input');
    await open(page);
    await nameCell(page, 'Menu 1').getByRole('button').tap();
    await expect(nameCell(page, 'Menu 2')).toBeVisible();
    const client = await page.context().newCDPSession(page);
    const swipe = async (from, to) => {
      const point = ({x, y}) => ({touchPoints: [{x, y}]});
      await client.send('Input.dispatchTouchEvent', {type: 'touchStart', ...point(from)});
      for (let step = 1; step <= 8; step++) {
        await client.send('Input.dispatchTouchEvent', {type: 'touchMove', ...point({x: from.x + (to.x - from.x) * step / 8, y: from.y + (to.y - from.y) * step / 8})});
      }
      await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    };
    const centre = async locator => {const box = await locator.boundingBox(); return {x: box.x + box.width / 2, y: box.y + box.height / 2};};
    const menu = tree(page).getByRole('button', {name: 'Menu', exact: true});
    const width = (await menu.boundingBox()).width;
    const handle = await centre(tree(page).getByRole('separator', {name: 'Resize Menu'}));
    await swipe(handle, {x: handle.x - 80, y: handle.y});
    expect((await menu.boundingBox()).width).toBeCloseTo(width - 80, -1);
    await swipe(await centre(menu), await centre(tree(page).getByRole('button', {name: 'Status', exact: true})));
    expect(await headers(page)).toEqual(['Status', 'Menu', 'Due']);
  });
});
