import { devices, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bar, line, menu, message, panel, press, queueRows, rowOf, signIn, tab, title } from './helpers';

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 14'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

test('the queue: decide, propose and take back with a thumb', async ({ page }) => {
  await signIn(page, 'member', '#/kih/decyzje');
  await expect(panel(page)).toHaveCount(0);
  await rowOf(page, 'Start Global: Czechy').tap();
  await expect(title(page)).toHaveText('Start Global: Czechy');
  await press(page, 'Nie');
  await press(page, 'Inny region');
  await expect(message(page)).toContainText('Start Global: Czechy: nie dla nas, inny region');
  await expect(title(page)).toHaveText('Digital Food Lab');
  await message(page).getByRole('button', { name: 'Cofnij' }).tap();
  await expect(title(page)).toHaveText('Start Global: Czechy');
  await press(page, 'Tak');
  await press(page, 'Zaproponuj');
  await expect(title(page)).toHaveText('Digital Food Lab');
  await page.getByRole('button', { name: 'Wróć' }).tap();
  await expect(panel(page)).toHaveCount(0);
  await expect(rowOf(page, 'Start Global: Czechy')).toHaveCount(0);
  await tab(page, 'Czeka na zgodę').tap();
  await expect(rowOf(page, 'Start Global: Czechy')).toBeVisible();
});

test('the back button of the phone closes the card and does not leave the app', async ({ page }) => {
  await signIn(page, 'member', '#/kih/decyzje');
  await queueRows(page).first().tap();
  await expect(panel(page)).toBeVisible();
  await press(page, 'Nie wiem');
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Kolejka' })).toBeVisible();
});

test('the buttons stay in reach while a long card scrolls', async ({ page }) => {
  await signIn(page, 'member', '#/kih/decyzje/OPP-8056-K');
  const yes = bar(page).getByRole('button', { name: 'Tak', exact: true });
  await expect(yes).toBeInViewport();
  await page.getByLabel('Twoja opinia').scrollIntoViewIfNeeded();
  await expect(yes).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('Twoja opinia')).toBeInViewport({ ratio: 1 });
});

test('what is under way fits in a few lines, without empty ones', async ({ page }) => {
  await signIn(page, 'member', '#/kih/w-toku');
  await expect(line(page, 'Laboratorium Zdrowych Miast')).toBeVisible();
  await expect(line(page, 'Laboratorium Zdrowych Miast').getByText('–')).toBeHidden();
});

/** Everything that can be pressed and is smaller than a thumb, and whatever sticks out sideways. */
const tooSmall = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('dialog[open]') ?? document.body;
  const small = [...root.querySelectorAll<HTMLElement>('a,button,input,select,textarea')].filter((e) => e.checkVisibility({ visibilityProperty: true }))
    .map((e) => (e.closest('label.ck') ?? e) as HTMLElement).filter((e) => e.getBoundingClientRect().height < 37.5)
    .map((e) => `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent} ${Math.round(e.getBoundingClientRect().height)}`);
  const wide = [...root.querySelectorAll<HTMLElement>('*')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > window.innerWidth + 1
    && !e.closest('.vh')).map((e) => `${e.tagName}.${e.className} sticks out to ${Math.round(e.getBoundingClientRect().right)}`);
  return [...new Set([...small, ...wide])].slice(0, 12);
});

test.describe('on the narrowest phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  for (const [name, address] of [
    ['queue', 'kih/decyzje'], ['deadlines', 'kih/terminy'], ['in progress', 'kih/w-toku'], ['programmes', 'kih/programy'],
    ['card', 'kih/decyzje/OPP-8001-K'], ['application', 'kih/w-toku/APP-8002'], ['bare card', 'kih/programy/OPP-8038-K'],
  ] as const) {
    test(`${name}: nothing sticks out and everything can be hit with a thumb`, async ({ page }) => {
      await signIn(page, 'owner', `#/${address}`);
      if (name === 'programmes') await page.getByLabel('Zaznacz: Szybka Ścieżka: Żywienie').check();
      if (name === 'card') await press(page, 'Nie');
      await expect(page.locator('main button').first()).toBeAttached();
      expect(await tooSmall(page)).toEqual([]);
    });
  }

  test('sign-in and adding a programme', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Zaloguj' })).toBeVisible();
    expect(await tooSmall(page)).toEqual([]);
    await signIn(page, 'owner', '#/kih/decyzje');
    await page.getByRole('button', { name: 'Dodaj program' }).tap();
    await expect(page.getByRole('dialog', { name: 'Dodaj program' })).toBeVisible();
    expect(await tooSmall(page)).toEqual([]);
    await expect(menu(page)).toBeAttached();
  });
});
