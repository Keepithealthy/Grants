import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { menu, message, panel, signIn } from './helpers';

type Row = { key: string; state: string; status: string; deadline_on: string | null; start_by: string | null; call_state: string };
/** The same programmes, with some of their dates changed on the way to the app. */
async function withDates(page: Page, changes: Record<string, Partial<Row>>) {
  await page.route('**/rest/v1/rpc/items*', async (route) => {
    const response = await route.fetch(), rows = await response.json() as Row[];
    await route.fulfill({ response, json: rows.map((row) => ({ ...row, ...changes[row.key] })) });
  });
}
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('the next ninety days: what we take, what waits, and what has no date', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  const part = (name: string) => page.getByRole('region', { name });
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    ['W toku', 'Czekają na decyzję', 'Nabór ciągły', 'Termin nieznany'].map((name) => new RegExp(`^${name} \\d+$`)));
  await expect(part('W toku').getByRole('button', { name: /^Prototyp MedTech termin \d{1,2} \p{L}{3}/u })).toBeVisible();
  await expect(part('Czekają na decyzję').locator('strong').first()).toHaveText('Akcelerator HealthHub Zima');
  await expect(part('Nabór ciągły').getByRole('button', { name: 'Pożyczka Rozwój Cyfrowy' })).toBeVisible();
  await expect(part('Termin nieznany').getByRole('button', { name: 'Regionalny Bon na Cyfryzację' })).toBeVisible();
  // Passed, closed, filed and without a date, watched, or turned down: none of these waits for anybody here.
  for (const name of ['Fundusz Cichych Wynalazków', 'Zimowy Nabór Pomysłów', 'Sieć Aniołów Zdrowia', 'Profilaktyka 2028', 'Klimat dla Szpitali']) {
    await expect(page.locator('main').getByText(name)).toHaveCount(0);
  }
  await expect(page.getByText(/^Bez terminu/)).toHaveCount(0);
});

test('what is being prepared without a known deadline is counted, and one press away', async ({ page }) => {
  await withDates(page, { 'APP-8002': { status: 'przygotowanie' }, 'APP-8003': { status: 'przygotowanie', state: 'w_toku' } });
  await signIn(page, 'member', '#/kih/terminy');
  await page.getByRole('region', { name: 'W toku' }).getByRole('link', { name: 'Bez terminu: 2' }).click();
  await expect(page).toHaveURL(/#\/kih\/w-toku$/);
  await expect(page.getByRole('row').filter({ hasText: 'Sieć Aniołów Zdrowia' }).getByRole('cell').nth(3)).toHaveText('nie podano');
});

test('an application with a deadline stands on the axis like any other', async ({ page }) => {
  await withDates(page, { 'APP-8002': { status: 'przygotowanie', state: 'w_toku' }, 'APP-8003': { status: 'przygotowanie', state: 'w_toku', deadline_on: inDays(20) } });
  await signIn(page, 'member', '#/kih/terminy');
  const taken = page.getByRole('region', { name: 'W toku' });
  await expect(taken.getByRole('link', { name: 'Bez terminu: 1' })).toBeVisible();
  await expect(taken.getByRole('button', { name: /^Nagroda Dobrej Praktyki termin/ })).toBeVisible();
});

for (const [what, width] of [['a computer', 1440], ['a phone', 390]] as const) {
  test(`the day of the deadline is written out on ${what}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await signIn(page, 'member', '#/kih/terminy');
    const row = page.getByRole('button', { name: /^Pilotaż Miasto Zdrowia termin/ }); // effort unknown, so no other day in sight
    await expect(row.locator('.day')).toBeVisible();
    await expect(row.locator('.day')).toHaveText(/^termin \d{1,2} \p{L}{3}$/u);
    await expect(row).toContainText('nakład nieznany');
  });
}

test('the names of the months never run into each other', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await signIn(page, 'member', '#/kih/programy');
  for (const day of ['2027-01-05', '2027-01-13', '2027-07-06']) {
    await page.clock.setFixedTime(new Date(`${day}T10:00:00Z`));
    await page.getByRole('link', { name: 'Programy' }).click();
    await page.getByRole('link', { name: 'Terminy' }).click();
    const names = page.locator('.ax > span:visible'); // "dziś" and the months
    if (!await names.count()) continue; // nothing within ninety days of that date, so no axis either
    const boxes = (await names.evaluateAll((all) => all.map((name) => { const box = name.getBoundingClientRect(); return [box.left, box.right]; })))
      .sort(([a = 0], [b = 0]) => a - b);
    boxes.slice(1).forEach(([left], i) => expect(left, `${day}, name ${i + 2}`).toBeGreaterThan(boxes[i]?.[1] ?? 0));
    expect(boxes.at(-1)?.[1]).toBeLessThanOrEqual(700);
  }
});

test('a row opens its card, and closing it leads back to the row', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  const row = page.getByRole('button', { name: /^Nagroda Cyfrowy Pacjent termin/ });
  await row.click();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Nagroda Cyfrowy Pacjent');
  await page.getByRole('button', { name: 'Wróć' }).click();
  await expect(row).toBeFocused();
});

test('a call the operator has closed leaves nothing to prepare, and nobody loses sight of it', async ({ page }) => {
  await withDates(page, {
    'OPP-8009-K': { call_state: 'zakończony' }, 'OPP-8012-K': { call_state: 'zakończony', deadline_on: null, start_by: null },
    'OPP-8010-K': { call_state: 'zakończony', deadline_on: null, start_by: null },
  });
  await signIn(page, 'owner', '#/kih/terminy');
  const berlin = page.getByRole('button', { name: /^Most Zdrowia Berlin termin/ });
  await expect(berlin).toContainText('nabór zamknięty');
  await expect(berlin.locator('.track i')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Po terminie' }).getByRole('button')).toHaveText([/^Akcelerator Klinika Jutra.*nabór zamknięty$/]);
  await expect(page.getByRole('region', { name: 'Już zamknięte' }).getByRole('button')).toHaveText([/^Stypendium Założyciele Jutra/]);
  await page.goto('/#/kih/decyzje/OPP-8009-K');
  await expect(page.getByRole('region', { name: 'Już zamknięte' })).toContainText('Most Zdrowia Berlin');
});

test('what we took and have not filed in time stands first, on every screen that shows it, until somebody says how it ended', async ({ page }) => {
  await withDates(page, { 'OPP-8013-K': { deadline_on: inDays(-2), start_by: inDays(-20) } });
  await signIn(page, 'member', '#/kih/terminy');
  await expect(menu(page).getByRole('link', { name: 'W toku' })).toHaveAccessibleName('W toku 1 po terminie');
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Po terminie 1');
  const late = page.getByRole('region', { name: 'Po terminie' }).getByRole('button');
  await expect(late).toHaveText([/^Prototyp MedTech.*2 dni po terminie$/]);
  await menu(page).getByRole('link', { name: 'W toku' }).click();
  await expect(page.getByRole('rowgroup').filter({ hasText: /^Po terminie/ }).getByRole('row')).toHaveCount(2); // its heading and the one programme
  await expect(page.getByRole('row').filter({ hasText: 'Prototyp MedTech' })).toContainText('2 dni po terminie');

  await page.route('**/rest/v1/rpc/decide*', (route) => route.fulfill({ json: 1 }));
  await withDates(page, { 'OPP-8013-K': { deadline_on: inDays(-2), start_by: inDays(-20), status: 'zlozone' } });
  await page.getByLabel('Etap: Prototyp MedTech').selectOption({ label: 'Złożone' });
  await expect(message(page)).toContainText('Prototyp MedTech: złożone');
  await expect(menu(page).getByRole('link', { name: 'W toku' })).toHaveAccessibleName('W toku');
  await expect(page.getByRole('rowgroup').filter({ hasText: /^Po terminie/ })).toHaveCount(0);
});

test('a deadline further than ninety days away is listed under the axis, and one card leads to the next', async ({ page }) => {
  await withDates(page, { 'OPP-8007-K': { deadline_on: inDays(140), start_by: inDays(84) } });
  await signIn(page, 'member', '#/kih/terminy');
  const far = page.getByRole('region', { name: 'Termin za ponad 90 dni' }).getByRole('button');
  await expect(far).toHaveCount(1);
  await expect(far).toContainText('EuroPrevent, konkurs 3');
  await far.click();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('EuroPrevent, konkurs 3');
  await page.keyboard.press('j');
  const next = page.getByRole('region', { name: 'Nabór ciągły' }).locator('strong').first();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText(await next.innerText());
});
