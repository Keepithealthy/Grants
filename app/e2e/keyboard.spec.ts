import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ACCOUNTS, answer, bar, card, line, message, panel, queueRows, signIn, title } from './helpers';

/** Tab until something with this name has the focus, the way a person would. */
async function tabTo(page: Page, name: string | RegExp, role: 'button' | 'link' | 'textbox' | 'combobox' = 'button', key = 'Tab') {
  for (let i = 0; i < 80; i += 1) {
    const focused = page.locator('*:focus');
    if (await focused.count() && await focused.and(page.getByRole(role, { name, exact: typeof name === 'string' })).count()) return;
    await page.keyboard.press(key);
  }
  throw new Error(`Tab never reached ${String(name)}`);
}

async function enter(page: Page, who: keyof typeof ACCOUNTS, address: string) {
  await page.goto(`/${address}`);
  await tabTo(page, 'Adres e-mail', 'textbox');
  await page.keyboard.type(ACCOUNTS[who].email);
  await page.keyboard.press('Tab');
  await page.keyboard.type('grants-local-dev');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Widoki' })).toBeVisible();
}

test('from sign-in to a saved decision without a mouse', async ({ page }) => {
  await enter(page, 'member', '#/kih/decyzje');
  await tabTo(page, /^MedStart Północ/);
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('MedStart Północ');
  await expect(title(page)).toBeFocused();
  await tabTo(page, 'Tak');
  await expect(page.locator('*:focus')).toHaveCSS('outline-style', 'solid');
  await answer(page, 'Tak');
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('button', { name: 'Zaproponuj' })).toBeFocused();
  await answer(page, 'Obserwujemy');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(message(page)).toContainText('MedStart Północ: obserwujemy');
  await expect(title(page)).not.toHaveText('MedStart Północ');
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.row[aria-current]')).toBeFocused();
});

test('a button that has just got the focus is not announced as unavailable', async ({ page }) => {
  await enter(page, 'member', '#/kih/decyzje/OPP-8024-K');
  await (await answer(page, 'Tak')).focus();
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    document.addEventListener('focusin', (event) => {
      const button = event.target as HTMLElement;
      seen.push(`${button.firstChild?.textContent}: ${button.getAttribute('aria-disabled')}`);
    });
  });
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('button', { name: 'Zaproponuj' })).toBeFocused();
  await (await answer(page, 'Nie')).focus();
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('button', { name: 'Nie nasz temat' })).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['Zaproponuj: null', 'Nie: null', 'Nie nasz temat: null']);
});

test('looking at a decision again starts with its first answer, and leaving it leads back to the card', async ({ page }) => {
  await enter(page, 'member', '#/kih/programy/OPP-8015-K');
  await (await answer(page, 'Zmień decyzję')).focus();
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toBeFocused();
  await tabTo(page, 'Bez zmian');
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();
});

test('the ring around what has the focus can be seen on every ground', async ({ page }) => {
  await enter(page, 'member', '#/kih/decyzje');
  const ring = () => page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineColor);
  await page.getByRole('button', { name: /^Konto: / }).focus();
  const onDark = await ring();
  await page.keyboard.press('Enter');
  await tabTo(page, 'Wyloguj');
  expect(await ring(), 'the account opens on white').not.toBe(onDark);
});

test('Nie moves to the reasons, Nie wiem to the question', async ({ page }) => {
  await enter(page, 'member', '#/kih/decyzje/OPP-8022-K');
  await (await answer(page, 'Nie')).focus();
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('button', { name: 'Nie nasz temat' })).toBeFocused();
  await answer(page, 'Nie wiem');
  await bar(page).getByRole('button', { name: 'Nie wiem' }).focus();
  await page.keyboard.press('Enter');
  await expect(bar(page).getByLabel('Co Claude ma sprawdzić?')).toBeFocused();
});

test('the first Tab offers a way past the menu', async ({ page }) => {
  await signIn(page, 'member', '#/kih/terminy');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminy');
  const skip = page.getByRole('button', { name: 'Przejdź do treści' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('clip-path', 'none');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('Escape closes the card and returns to the row it was opened from', async ({ page }) => {
  await enter(page, 'member', '#/kih/programy');
  await tabTo(page, 'Granty na Dane Medyczne');
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(line(page, 'Granty na Dane Medyczne').getByRole('button')).toBeFocused();
});

test('arrows in a stage do not save what they pass; Escape gives it back, Enter saves', async ({ page }) => {
  await enter(page, 'member', '#/kih/w-toku');
  const stage = page.getByLabel('Etap: Wizytówka Innowacji');
  await stage.focus();
  await page.keyboard.press('ArrowDown');
  await expect(stage).toHaveValue('przyznane');
  await page.keyboard.press('Escape');
  await expect(stage).toHaveValue('zlozone');
  await expect(message(page)).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(message(page)).toContainText('Wizytówka Innowacji: odrzucone');
  await expect(line(page, 'Wizytówka Innowacji')).toHaveCount(0);
  await tabTo(page, 'Cofnij');
  await page.keyboard.press('Enter');
  await expect(stage).toHaveValue('zlozone');
});

test.describe('letters', () => {
  test('decide without looking for a button, one programme after another, and take the last one back', async ({ page }) => {
    const sent: unknown[] = [];
    await page.route('**/rest/v1/rpc/decide*', (route) => {
      const { p_keys, p_to, p_reason } = route.request().postDataJSON() as Record<string, unknown>;
      sent.push([String(p_keys), p_to, p_reason ?? null]);
      return route.fulfill({ json: 1 });
    });
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
    const [one, two] = ['Granty na Dane Medyczne', 'Voucher na Prawo Medyczne'];
    await expect(title(page)).toHaveText(one as string);
    await page.keyboard.press('t');
    await page.keyboard.press('o');
    await expect(message(page)).toContainText(`${one}: obserwujemy`);
    await page.goto('/#/kih/decyzje/OPP-8024-K');
    await expect(title(page)).toHaveText(two as string);
    await page.keyboard.press('n');
    await page.keyboard.press('3');
    await expect(message(page)).toContainText(`${two}: nie dla nas, brak partnera`);
    await page.keyboard.press('Control+z');
    await expect(message(page)).toContainText(`${two}: cofnięto`);
    await expect(title(page)).toHaveText(two as string);
    expect(sent).toEqual([['OPP-8022-K', 'obserwuje', null], ['OPP-8024-K', 'nie', 'Brak partnera'], ['OPP-8024-K', 'cofnij', null]]);
  });

  test('lead from one programme to the next and back', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje');
    const names = await queueRows(page).locator('strong').allInnerTexts();
    await expect(title(page)).toHaveText(names[0] as string);
    await expect(card(page).getByRole('button', { name: 'Poprzedni program' })).toBeDisabled();
    await page.keyboard.press('j');
    await page.keyboard.press('j');
    await expect(title(page)).toHaveText(names[2] as string);
    await expect(card(page).getByText(`3 z ${names.length}`)).toBeVisible();
    await page.keyboard.press('k');
    await expect(title(page)).toHaveText(names[1] as string);
    await expect(title(page)).toBeFocused();
  });

  test('are letters while somebody writes', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
    await card(page).getByLabel('Twoja opinia').pressSequentially('tn/?j');
    await expect(card(page).getByLabel('Twoja opinia')).toHaveValue('tn/?j');
    await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(title(page)).toHaveText('Granty na Dane Medyczne');
  });

  test('stand on the buttons and in a list, and can be turned off', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
    const yes = bar(page).getByRole('button', { name: 'Tak', exact: true });
    await expect(yes.locator('kbd')).toBeVisible();
    await page.keyboard.press('?');
    const keys = page.getByRole('dialog', { name: 'Skróty klawiszowe' });
    await expect(keys).toContainText('Zaproponuj');
    await keys.getByLabel('Skróty włączone').uncheck();
    await keys.getByRole('button', { name: 'Zamknij' }).click();
    await expect(yes.locator('kbd')).toBeHidden();
    await page.keyboard.press('t');
    await expect(yes).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    await expect(yes).toBeVisible();
    await expect(yes.locator('kbd')).toBeHidden();
  });

  test('a stroke begins a search', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(page.getByLabel('Szukaj')).toBeVisible();
    await page.keyboard.press('/');
    await page.keyboard.type('zielonogorz');
    await expect(page.locator('tbody .name')).toHaveText(['Pilotaż Miasto Zdrowia']);
  });
});
