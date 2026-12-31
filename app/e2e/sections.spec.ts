import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { menu, panel, press, programmesIn, queueNames, queueRows, signIn, tab, title } from './helpers';

/** The parts of the queue, from the top. */
const parts = (page: Page): Locator => page.getByRole('region', { name: 'Kolejka' }).getByRole('region');
/** What a part is folded away with: its heading. */
const heading = (part: Locator): Locator => part.getByRole('heading').getByRole('button');
const folded = (part: Locator) => expect(heading(part)).toHaveAttribute('aria-expanded', 'false');
const unfolded = (part: Locator) => expect(heading(part)).toHaveAttribute('aria-expanded', 'true');

test.describe('the parts of the queue', () => {
  test('fold away under their headings and come back, with a mouse and from the keyboard', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje');
    const names = await queueNames(page), part = parts(page).nth(1);
    const says = await heading(part).innerText(), many = await part.locator('.row').count();
    expect(says).toMatch(new RegExp(`\\b${many}$`));
    await unfolded(part);
    await heading(part).click();
    expect(await parts(page).nth(2).locator('.row').first().evaluate((row) => row.getAnimations().length), 'nothing slides').toBe(0);
    await folded(part);
    await expect(part.locator('.row')).toHaveCount(0);
    expect(await heading(part).innerText(), 'what is in there stays in sight').toBe(says);
    await expect(queueRows(page)).toHaveCount(names.length - many);
    await expect(heading(part)).toBeFocused();
    await page.keyboard.press('Enter');
    await unfolded(part);
    expect(await queueNames(page)).toEqual(names);
    await page.keyboard.press('Space');
    await folded(part);
  });

  for (const width of [1280, 390]) {
    test(`folded away from the middle of them, leave their heading under the pointer: ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await signIn(page, 'member', '#/kih/decyzje');
      await queueNames(page);
      const part = parts(page).nth(1);
      await part.locator('.row').last().evaluate((row) => row.scrollIntoView({ block: 'start' }));
      const { x, y } = await heading(part).boundingBox() as { x: number; y: number };
      await page.mouse.click(x + 40, y + 16);
      await folded(part);
      await page.mouse.click(x + 40, y + 16);
      await unfolded(part);
      await expect(part.locator('.row').first()).toBeInViewport({ ratio: 1 });
    });
  }

  test('stay as they were left, each list on its own', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/decyzje');
    await queueNames(page);
    const none = async () => { await expect(parts(page).first()).toBeVisible(); await expect(parts(page).getByRole('button', { expanded: false })).toHaveCount(0); };
    await heading(parts(page).first()).click();
    await page.reload();
    await folded(parts(page).first());
    await unfolded(parts(page).nth(1));
    await tab(page, 'Twoja zgoda').click();
    await none();
    await page.getByLabel('Projekt').selectOption('senior');
    await none();
    await page.getByLabel('Projekt').selectOption('kih');
    await tab(page, 'Do oceny').click();
    await folded(parts(page).first());
    await expect(title(page), 'the first one in sight').toHaveText(await queueRows(page).first().locator('strong').innerText());
  });

  test('are passed over by whoever goes through it, and folding one closes no card', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje');
    await queueNames(page);
    const [first, second, third] = [0, 1, 2].map((n) => parts(page).nth(n)) as [Locator, Locator, Locator];
    const last = first.locator('.row').last();
    const here = await last.locator('strong').innerText(), beyond = await third.locator('strong').first().innerText();
    await last.click();
    await expect(title(page)).toHaveText(here);
    await heading(second).click();
    await folded(second);
    for (const [key, name] of [['j', beyond], ['k', here]] as const) {
      await page.keyboard.press(key);
      await expect(title(page), key).toHaveText(name);
    }
    for (const [from, key, name] of [[last, 'ArrowDown', beyond], [heading(second), 'ArrowUp', here], [heading(second), 'ArrowDown', beyond]] as const) {
      await from.focus();
      await page.keyboard.press(key);
      await expect(title(page), key).toHaveText(name);
    }
    await heading(third).click();
    await expect(title(page)).toHaveText(beyond);
    await expect(heading(third), 'the open one is in there').toHaveAttribute('aria-current', 'true');
    await page.reload();
    await expect(title(page)).toHaveText(beyond);
    await folded(third);
    await title(page).focus();
    await page.keyboard.press('Escape');
    await expect(heading(third), 'the way back from the card').toBeFocused();
    await page.keyboard.press('k');
    await expect(title(page)).toHaveText(here);
    await expect(heading(third)).not.toHaveAttribute('aria-current');
  });

  test('come back by themselves when nothing else is left to decide: the next one first, then from the top', async ({ page }) => {
    const waiting = ['OPP-8020-K', 'OPP-8022-K', 'OPP-8027-K', 'OPP-8033-K'], decided = new Set<string>(); // each in a part of its own
    await page.route('**/rest/v1/rpc/items*', async (route) => {
      const response = await route.fetch(), rows = await response.json() as { key: string }[];
      await route.fulfill({ response, json: rows.filter((row) => waiting.includes(row.key))
        .map((row) => ({ ...row, state: decided.has(row.key) ? 'obserwujemy' : 'ocena' })) });
    });
    await page.route('**/rest/v1/rpc/decide*', (route) => {
      for (const key of (route.request().postDataJSON() as { p_keys: string[] }).p_keys) decided.add(key);
      return route.fulfill({ json: 1 });
    });
    await signIn(page, 'member', '#/kih/decyzje');
    const [first, second, third, fourth] = await queueNames(page);
    for (const n of [0, 2, 3]) await heading(parts(page).nth(n)).click();
    await queueRows(page).click();
    await expect(title(page)).toHaveText(second as string);
    for (const [name, left] of [[third, 3], [fourth, 2], [first, 1]] as const) {
      await press(page, 'Tak');
      await press(page, 'Obserwujemy');
      await expect(title(page)).toHaveText(name as string);
      await expect(title(page)).toBeFocused();
      await expect(parts(page), 'the one decided on has left').toHaveCount(left);
      await expect(queueRows(page), 'the others stay folded').toHaveCount(1);
    }
  });
});

test('the parts of Terminy and W toku fold away too, and the way from card to card passes over them', async ({ page }) => {
  const opened = panel(page).getByRole('heading', { level: 2 });
  await signIn(page, 'member', '#/kih/terminy');
  const waiting = page.getByRole('region', { name: 'Czekają na decyzję' });
  await heading(waiting).click();
  await folded(waiting);
  await expect(heading(waiting)).toHaveText(/^Czekają na decyzję \d+$/);
  await expect(programmesIn(page, 'Czekają na decyzję')).toHaveCount(0);
  const last = programmesIn(page, 'W toku').last(), beyond = programmesIn(page, 'Nabór ciągły').first();
  const [here, there] = [await last.locator('strong').innerText(), await beyond.locator('strong').innerText()];
  await last.click();
  for (const [key, name] of [['j', there], ['k', here]] as const) {
    await page.keyboard.press(key);
    await expect(opened, key).toHaveText(name);
  }
  await page.keyboard.press('Escape');

  await menu(page).getByRole('link', { name: 'W toku' }).click();
  const [prepared, filed] = ['W przygotowaniu', 'Złożone'].map((name) => page.getByRole('rowgroup').filter({ hasText: new RegExp(`^${name}`) })) as [Locator, Locator];
  const its = filed.getByRole('rowheader').getByRole('button'), inside = await filed.locator('[data-key]').first().getAttribute('data-key');
  await its.click();
  await expect(filed.getByRole('row')).toHaveCount(1);
  await prepared.locator('[data-key]').last().click();
  await expect(opened).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Następny program' })).toBeDisabled();
  await page.goto(`/#/kih/w-toku/${inside}`);
  await page.reload();
  await expect(its, 'the open one is in there').toHaveAttribute('aria-current', 'true');
  await expect(filed.getByRole('row')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(its, 'the way back from the card').toBeFocused();
});
