import { expect, test } from '@playwright/test';
import { panel, signIn } from './helpers';

test('the next ninety days: what we take, what waits, and what has no date', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  const part = (name: string) => page.getByRole('region', { name });
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['W toku', 'Czekają na decyzję', 'Nabór ciągły', 'Termin nieznany']);
  await expect(part('W toku').getByRole('button', { name: /^Prototyp MedTech, termin \d{1,2} \p{L}{3}/u })).toBeVisible();
  await expect(part('Czekają na decyzję').locator('strong').first()).toHaveText('Akcelerator HealthHub Zima');
  await expect(part('Nabór ciągły').getByRole('button', { name: 'Pożyczka Rozwój Cyfrowy' })).toBeVisible();
  await expect(part('Termin nieznany').getByRole('button', { name: 'Regionalny Bon na Cyfryzację' })).toBeVisible();
  // Passed, closed, filed and without a date, watched, or turned down: none of these waits for anybody here.
  for (const name of ['Fundusz Cichych Wynalazków', 'Zimowy Nabór Pomysłów', 'Sieć Aniołów Zdrowia', 'Profilaktyka 2028', 'Klimat dla Szpitali']) {
    await expect(page.locator('main').getByText(name)).toHaveCount(0);
  }
});

for (const [what, width] of [['a computer', 1440], ['a phone', 390]] as const) {
  test(`the day of the deadline is written out on ${what}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await signIn(page, 'member', '#/kih/terminy');
    const row = page.getByRole('button', { name: /^Pilotaż Miasto Zdrowia, termin/ }); // effort unknown, so no other day in sight
    const day = /termin (\d{1,2} \p{L}{3})/u.exec(await row.getAttribute('aria-label') ?? '')?.[1] as string;
    await expect(row.getByText(day, { exact: true })).toBeVisible();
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
    const names = page.locator('.ax > span');
    if (!await names.count()) continue; // nothing within ninety days of that date, so no axis either
    const boxes = await names.evaluateAll((all) => all.map((name) => { const box = name.getBoundingClientRect(); return [box.left, box.right]; }));
    boxes.slice(1).forEach(([left], i) => expect(left, `${day}, name ${i + 2}`).toBeGreaterThan(boxes[i]?.[1] ?? 0));
    expect(boxes.at(-1)?.[1]).toBeLessThanOrEqual(700);
  }
});

test('a row opens its card, and closing it leads back to the row', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  const row = page.getByRole('button', { name: /^Nagroda Cyfrowy Pacjent, termin/ });
  await row.click();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Nagroda Cyfrowy Pacjent');
  await page.getByRole('button', { name: 'Wróć' }).click();
  await expect(row).toBeFocused();
});

test('a call the operator has closed leaves nothing to prepare, and nobody loses sight of it', async ({ page }) => {
  await page.route('**/rest/v1/rpc/items*', async (route) => {
    const response = await route.fetch();
    const rows = await response.json() as { key: string; deadline_on: string | null; start_by: string | null; call_state: string }[];
    for (const row of rows) {
      if (row.key === 'OPP-8009-K') row.call_state = 'zakończony';
      if (row.key === 'OPP-8013-K') Object.assign(row, { call_state: 'zakończony', deadline_on: null, start_by: null });
    }
    await route.fulfill({ response, json: rows });
  });
  await signIn(page, 'owner', '#/kih/terminy');
  const berlin = page.getByRole('button', { name: /^Most Zdrowia Berlin, / });
  await expect(berlin).toContainText('nabór zamknięty');
  await expect(berlin.locator('.tk i')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Już zamknięte' }).getByRole('button')).toHaveText(['Prototyp MedTech']);
  await page.goto('/#/kih/decyzje/OPP-8009-K');
  await expect(page.getByRole('region', { name: 'Już zamknięte' })).toContainText('Most Zdrowia Berlin');
});
