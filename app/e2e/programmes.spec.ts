import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bar, line, message, panel, press, signIn } from './helpers';

const names = (page: Page) => page.locator('tbody .n');
const tick = (page: Page, name: string) => page.getByLabel(`Zaznacz: ${name}`);
const search = (page: Page, text: string) => page.getByLabel('Szukaj').fill(text);

test.describe('searching', () => {
  test('finds without Polish letters, by name or operator, and keeps the search while a card is open', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await search(page, 'pilotaz zielonogorz');
    await expect(names(page)).toHaveText(['Pilotaż Miasto Zdrowia']);
    await names(page).first().click();
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Pilotaż Miasto Zdrowia');
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(names(page)).toHaveText(['Pilotaż Miasto Zdrowia']);
    await expect(names(page).first()).toBeFocused();
  });

  test('filters by each of the ten states and by kind', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(page.getByLabel('Stan').locator('option')).toHaveText(['Każdy stan', 'Do oceny', 'Czeka na zgodę', 'Pytanie do Claude',
      'Bierzemy', 'Zakończone', 'Obserwujemy', 'Odpuszczone', 'Nie dla nas', 'Odrzucone przez Claude', 'Minął']);
    await page.getByLabel('Stan').selectOption({ label: 'Obserwujemy' });
    await expect(line(page, 'Horyzont Prewencji')).toContainText('Obserwujemy, wstępnie Claude');
    await page.getByRole('button', { name: 'Pokaż wszystkie' }).click();
    await page.getByLabel('Rodzaj').selectOption({ label: 'Pożyczka' });
    await expect(names(page)).toHaveText(['Pożyczka Rozwój Cyfrowy']);
  });

  test('puts what can still be filed first and what has passed last', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(names(page).first()).toHaveText('Akcelerator HealthHub Zima');
    await expect(names(page).last()).toHaveText('Mikrogranty dla Dietetyki');
    await expect(line(page, 'Mikrogranty dla Dietetyki')).toContainText(/minął \d/);
  });

  test('says when nothing fits, but not when Claude has turned it down', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await search(page, 'podgorze');
    await expect(page.getByRole('heading', { name: 'Nic nie znaleźliśmy' })).toBeVisible();
    await page.getByRole('button', { name: 'Odrzucone przez Claude: 1' }).click();
    await expect(names(page)).toHaveText(['Inkubator Podgórze Start']);
  });
});

test.describe('deciding many at once', () => {
  test('one reason for three, one Cofnij for all of them', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    const three = ['Bon na bezpieczeństwo danych', 'Nagroda Cyfrowy Pacjent', 'Dostępne Aplikacje'];
    for (const name of three) await tick(page, name).check();
    await expect(page.getByText('Zaznaczone: 3')).toBeVisible();
    await page.getByLabel('Powód').selectOption('Inny region');
    await page.getByRole('button', { name: 'Nie dla nas', exact: true }).click();
    await expect(message(page)).toContainText('Zapisano, zaznaczonych: 3');
    for (const name of three) await expect(line(page, name)).toContainText('Nie dla nas');
    await expect(page.getByText('Zaznaczone:')).toHaveCount(0);
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    for (const name of three) await expect(line(page, name)).toContainText('Do oceny');
    await expect(page.getByText('Zaznaczone:')).toHaveCount(0);
  });

  test('what Claude turned down can be brought back together, or confirmed', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await page.getByRole('button', { name: /^Odrzucone przez Claude: \d+$/ }).click();
    await tick(page, 'Zielona Energia dla Wsi').check();
    await tick(page, 'Inkubator Podgórze Start').check();
    await expect(page.getByLabel('Powód')).toHaveCount(0);
    await page.getByRole('button', { name: 'Przywróć do oceny' }).click();
    await expect(message(page)).toContainText('Zapisano, zaznaczonych: 2, wraca do oceny: 2');
    await expect(tick(page, 'Zielona Energia dla Wsi')).toHaveCount(0);
    await tick(page, 'Dopłaty do szkoleń produkcyjnych').check();
    await page.getByRole('button', { name: 'Potwierdź' }).click();
    await expect(message(page)).toContainText('Dopłaty do szkoleń produkcyjnych: nie dla nas, zgodnie z oceną Claude');
    await page.goto('/#/kih/decyzje');
    await expect(page.locator('.row', { hasText: 'Zielona Energia dla Wsi' })).toBeVisible();
  });

  test('what we take and what is finished cannot be ticked, and a new search clears the ticks', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(tick(page, 'Akcelerator Klinika Jutra')).toBeDisabled();
    await expect(tick(page, 'Mikrogranty dla Dietetyki')).toBeDisabled();
    await page.getByLabel('Zaznacz wszystkie').check();
    await expect(tick(page, 'Akcelerator Klinika Jutra')).not.toBeChecked();
    await expect(tick(page, 'Naukowiec w Firmie')).toBeChecked();
    await search(page, 'naukowiec');
    await expect(tick(page, 'Naukowiec w Firmie')).not.toBeChecked();
    await expect(page.getByText('Zaznaczone:')).toHaveCount(0);
  });

  test('somebody else was faster: nothing is saved, the changed one is named, the rest stays ticked', async ({ page, browser }) => {
    await signIn(page, 'member', '#/kih/programy');
    await tick(page, 'Partnerstwa Szpitalne').check();
    await tick(page, 'Naukowiec w Firmie').check();
    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner', '#/kih/programy/OPP-8032-K');
    await press(owner, 'Tak');
    await press(owner, 'Odpuszczamy');
    await expect(bar(owner)).toContainText('Odpuszczone');
    await page.getByRole('button', { name: 'Obserwujemy', exact: true }).click();
    await expect(message(page)).toContainText('Nic nie zostało zapisane. Ktoś właśnie zmienił: Partnerstwa Szpitalne.');
    await expect(line(page, 'Partnerstwa Szpitalne')).toContainText('Odpuszczone');
    await expect(page.getByText('Zaznaczone: 1')).toBeVisible();
    await expect(tick(page, 'Naukowiec w Firmie')).toBeChecked();
    await page.getByRole('button', { name: 'Odznacz' }).click();
    await expect(tick(page, 'Naukowiec w Firmie')).not.toBeChecked();
  });
});
