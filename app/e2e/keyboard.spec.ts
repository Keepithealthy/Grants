import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ACCOUNTS, answer, bar, line, message, panel, title } from './helpers';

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
    document.addEventListener('focusin', (event) => seen.push(`${(event.target as HTMLElement).textContent}: ${(event.target as HTMLElement).getAttribute('aria-disabled')}`));
  });
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('button', { name: 'Zaproponuj' })).toBeFocused();
  await (await answer(page, 'Nie')).focus();
  await page.keyboard.press('Enter');
  await expect(bar(page).getByRole('button', { name: 'Nie nasz temat' })).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['Zaproponuj: null', 'Nie: null', 'Nie nasz temat: null']);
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
