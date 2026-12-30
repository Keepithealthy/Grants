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
  await expect(form(page)).toContainText('Resztę danych uzupełni Claude.');
  await form(page).getByLabel('Nazwa').fill('Grant z rozmowy na targach');
  await form(page).getByLabel('Link do naboru').fill('https://example.test/targi');
  await form(page).getByLabel('Termin, jeśli znany').fill(inDays(40));
  await form(page).getByRole('button', { name: 'Dodaj' }).dblclick();
  await expect(form(page)).toHaveCount(0);
  await expect(message(page)).toContainText('Grant z rozmowy na targach: dodano do oceny');
  await expect(title(page)).toHaveText('Grant z rozmowy na targach');
  await expect(title(page)).toBeFocused();
  await expect(field(page, 'Kwota')).toHaveText('nie podano');
  await expect(card(page).getByRole('link', { name: 'Strona naboru' })).toHaveAttribute('href', 'https://example.test/targi');
  await expect(page.locator('.row', { hasText: 'Grant z rozmowy na targach' })).toHaveCount(1);
});

test('what was added by mistake is taken back, and one is where one was before', async ({ page }) => {
  await signIn(page, 'member', '#/kih/programy');
  await page.getByLabel('Szukaj').fill('pomylony');
  for (const time of ['first', 'second']) {
    await open(page);
    await form(page).getByLabel('Nazwa').fill('Nabór pomylony');
    await form(page).getByRole('button', { name: 'Dodaj' }).click();
    await expect(form(page), `the ${time} time: it is on no list any more`).toHaveCount(0);
    await expect(title(page)).toHaveText('Nabór pomylony');
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(message(page)).toContainText('Nabór pomylony: cofnięto');
    await expect(page).toHaveURL(/#\/kih\/programy$/);
    await expect(page.getByText('Nic nie znaleźliśmy')).toBeVisible();
  }
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Nabór pomylony');
  await form(page).getByRole('button', { name: 'Dodaj' }).click();
  await expect(title(page)).toHaveText('Nabór pomylony');
  await page.keyboard.press('k'); // whoever has gone on to another one stays with it
  await expect(title(page)).not.toHaveText('Nabór pomylony');
  const other = await title(page).innerText();
  await page.keyboard.press('Control+z');
  await expect(message(page)).toContainText('Nabór pomylony: cofnięto');
  await expect(page.locator('.row', { hasText: 'Nabór pomylony' })).toHaveCount(0);
  await expect(title(page)).toHaveText(other);
});

test('the only one in the queue taken back leaves an empty queue, not a card of something that is gone', async ({ page }) => {
  let added = '';
  await page.route('**/rest/v1/rpc/add_item*', (route) => { added = route.request().postDataJSON().p_title; return route.fulfill({ json: 'OWN-9999' }); });
  await page.route('**/rest/v1/rpc/remove_item*', (route) => { added = ''; return route.fulfill({ json: 1 }); });
  await page.route('**/rest/v1/rpc/items*', async (route) => {
    const response = await route.fetch(), rows = await response.json() as { state: string }[];
    await route.fulfill({ response, json: added ? [{ ...rows.find((row) => row.state === 'ocena'), key: 'OWN-9999', title: added }] : [] });
  });
  await signIn(page, 'member', '#/kih/decyzje');
  const done = page.getByRole('heading', { name: 'Wszystko ocenione' });
  await expect(done).toBeVisible();
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Nabór pomylony');
  await form(page).getByRole('button', { name: 'Dodaj' }).click();
  await expect(title(page)).toHaveText('Nabór pomylony');
  await message(page).getByRole('button', { name: 'Cofnij' }).click();
  await expect(message(page)).toContainText('Nabór pomylony: cofnięto');
  await expect(done).toBeVisible();
  await expect(page).toHaveURL(/#\/kih\/decyzje$/);
});

test('a pasted name that is too long is not cut without a word', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  const sent: string[] = [];
  await page.route('**/rest/v1/rpc/add_item*', (route) => { sent.push(route.request().postDataJSON().p_title); return route.fulfill({ json: 'OWN-9999' }); });
  await open(page);
  const name = form(page).getByLabel('Nazwa'), add = form(page).getByRole('button', { name: 'Dodaj', exact: true });
  await name.fill('Nabór na badania '.repeat(10).trim());
  await expect(name).toHaveAccessibleDescription('Skróć nazwę do 120 znaków. Teraz ma 169.');
  await add.click();
  await expect(name).toBeFocused();
  expect(sent).toHaveLength(0);
  await name.fill('x'.repeat(120));
  await expect(name).toHaveAccessibleDescription('');
  await add.click();
  await expect.poll(() => sent).toEqual(['x'.repeat(120)]);
});

test('a programme whose answer was lost on the way back opens all the same', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  await page.route('**/rest/v1/rpc/add_item*', async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Nabór z tunelu');
  await form(page).getByRole('button', { name: 'Dodaj' }).click();
  await expect(title(page)).toHaveText('Nabór z tunelu');
  await expect(message(page)).toContainText('Nabór z tunelu: dodano do oceny');
});

test('what may be the same is named while somebody types, in its place under the field, and opens', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  await open(page);
  const name = form(page).getByLabel('Nazwa');
  await name.click(); // once the window stands still
  const before = await name.boundingBox();
  await name.pressSequentially('ek');
  await expect(form(page).getByRole('listitem')).toHaveCount(0);
  await name.pressSequentially('sport');
  await expect(form(page).getByRole('status')).toHaveText('Podobne na liście: 1');
  await expect(form(page).getByRole('listitem')).toHaveText(['Eksport Usług Medycznychnie dla nas']);
  expect(await name.boundingBox()).toEqual(before);
  await form(page).getByRole('button', { name: 'Eksport Usług Medycznych' }).click();
  await expect(title(page)).toHaveText('Eksport Usług Medycznych');
  await expect(title(page)).toBeFocused();
});

test('one we already know is named with its state, can be opened or added anyway', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  await open(page);
  await form(page).getByLabel('Nazwa').fill('Eksport usług medycznych');
  await form(page).getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(form(page).getByRole('alert')).toContainText('Ten program już jest na liście: Eksport Usług Medycznych, nie dla nas.');
  await expect(form(page).getByRole('button', { name: 'Dodaj', exact: true })).toHaveCount(0);
  await expect(form(page).getByRole('button', { name: 'Otwórz' })).toBeFocused();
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

test('what is wrong is said under its field, in Polish, and nothing is sent until it is right', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  const sent: { p_url: string }[] = [];
  await page.route('**/rest/v1/rpc/add_item*', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: 'OWN-9999' }); });
  await open(page);
  const add = form(page).getByRole('button', { name: 'Dodaj', exact: true });
  for (const [name, wrong, says, right] of [
    ['Nazwa', '  ', 'Wpisz nazwę programu.', 'Coś nowego'],
    ['Link do naboru', 'nie pamiętam', 'To nie jest adres strony. Najlepiej skopiować go z przeglądarki.', 'example.test/targi'],
    ['Termin, jeśli znany', inDays(-3), 'Ten dzień już minął.', ''],
  ] as const) {
    const field = form(page).getByLabel(name);
    await field.fill(wrong);
    await add.click();
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleDescription(says);
    await field.fill(right);
    await expect(form(page).getByText(says)).toHaveCount(0);
  }
  expect(sent).toHaveLength(0);
  await add.click();
  await expect(message(page)).toContainText('Coś nowego: dodano do oceny');
  expect(sent.map((s) => s.p_url)).toEqual(['https://example.test/targi']); // nobody types https by hand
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
