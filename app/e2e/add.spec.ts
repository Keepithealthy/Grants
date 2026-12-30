import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { card, field, message, signIn, title } from './helpers';

const form = (page: Page) => page.getByRole('dialog', { name: 'Dodaj program' });
async function open(page: Page) {
  await page.getByRole('button', { name: 'Dodaj program' }).click();
  await expect(form(page).getByLabel('Nazwa')).toBeFocused();
}
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('a name, a link and a date are enough; it opens in the queue', async ({ page }) => {
  await signIn(page, 'member', '#/kih/programy');
  await open(page);
  await expect(form(page)).toContainText('Resztę danych Claude uzupełni do następnego dnia roboczego.');
  await form(page).getByLabel('Nazwa').fill('Grant z rozmowy na targach');
  await form(page).getByLabel('Link do naboru').fill('https://example.test/targi');
  await form(page).getByLabel('Termin, jeśli znany').fill(inDays(40));
  await form(page).getByRole('button', { name: 'Dodaj' }).dblclick();
  await expect(form(page)).toHaveCount(0);
  await expect(message(page)).toHaveText('Grant z rozmowy na targach: dodano do oceny');
  await expect(title(page)).toHaveText('Grant z rozmowy na targach');
  await expect(title(page)).toBeFocused();
  await expect(field(page, 'Kwota')).toHaveText('nie podano');
  await expect(card(page).getByRole('link', { name: 'Strona naboru' })).toHaveAttribute('href', 'https://example.test/targi');
  await expect(page.locator('.row', { hasText: 'Grant z rozmowy na targach' })).toHaveCount(1);
});

test('one we already know is named with its state, can be opened or added anyway', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Eksport usług medycznych');
  await form(page).getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(form(page).getByRole('alert')).toContainText('Ten program już jest na liście: Eksport Usług Medycznych, nie dla nas.');
  await form(page).getByRole('button', { name: 'Otwórz' }).click();
  await expect(title(page)).toHaveText('Eksport Usług Medycznych');
  await page.keyboard.press('Escape');
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Eksport usług medycznych');
  await form(page).getByRole('button', { name: 'Dodaj', exact: true }).click();
  await form(page).getByRole('button', { name: 'Dodaj mimo to' }).click();
  await expect(title(page)).toHaveText('Eksport usług medycznych');
});

test('a changed name is checked again instead of being added anyway', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Eksport usług medycznych');
  await form(page).getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(form(page).getByRole('button', { name: 'Dodaj mimo to' })).toBeVisible();
  await form(page).getByLabel('Nazwa').fill('Całkiem inny nabór');
  await expect(form(page).getByRole('alert')).toHaveCount(0);
  await expect(form(page).getByRole('button', { name: 'Dodaj mimo to' })).toHaveCount(0);
});

test('a link without https and a day that has passed are refused before sending', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  let sent = 0;
  await page.route('**/rest/v1/rpc/add_item*', (route) => { sent += 1; return route.continue(); });
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Coś nowego');
  for (const [name, wrong, right] of [['Link do naboru', 'example.test/targi', ''], ['Termin, jeśli znany', inDays(-3), '']] as const) {
    await form(page).getByLabel(name).fill(wrong);
    await form(page).getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(form(page).getByLabel(name)).toBeFocused();
    await form(page).getByLabel(name).fill(right);
  }
  expect(sent).toBe(0);
});

test('what was typed stays when it could not be saved', async ({ page, context }) => {
  await signIn(page, 'member', '#/kih/terminy');
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Nabór z pociągu');
  await context.setOffline(true);
  await form(page).getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(form(page).getByRole('alert')).toHaveText('Brak połączenia. Nic nie zostało zapisane.');
  await expect(form(page).getByLabel('Nazwa')).toHaveValue('Nabór z pociągu');
  await context.setOffline(false);
  await form(page).getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(title(page)).toHaveText('Nabór z pociągu');
});
