import { devices, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ACCOUNTS, access, answer, bar, card, inReach, line, menu, message, openAccess, panel, personRow, press, queueRows, rowOf, signIn, signOut, tab, title } from './helpers';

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
  await expect(title(page)).toBeInViewport({ ratio: 1 }); // the message has its own place and covers nothing of the next programme
  await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toBeInViewport({ ratio: 1 });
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

test('the buttons and the name stay in reach while a long card scrolls', async ({ page }) => {
  await signIn(page, 'member', '#/kih/decyzje/OPP-8056-K');
  const yes = bar(page).getByRole('button', { name: 'Tak', exact: true });
  await expect(yes).toBeInViewport();
  await page.getByLabel('Twoja opinia').scrollIntoViewIfNeeded();
  await expect(yes).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('Twoja opinia')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.named')).toHaveCSS('opacity', '1');
});

test('who sees what: a tick says which project it is, and nothing is out of reach', async ({ page }) => {
  await signIn(page, 'owner', '#/kih/programy');
  await openAccess(page);
  for (const project of ['KIH i Dr Kiwi', 'Projekt senioralny']) {
    const tick = personRow(page, ACCOUNTS.member.name).getByText(project, { exact: true });
    await expect(tick).toBeInViewport({ ratio: 1 });
    expect((await tick.locator('xpath=..').boundingBox())?.height).toBeGreaterThanOrEqual(38);
  }
  await inReach(access(page));
  expect(await access(page).evaluate((window) => window.scrollWidth <= window.clientWidth)).toBe(true);
});

test('a double tap opens the reasons and does not choose one', async ({ page }) => {
  for (const [who, choice] of [['owner', 'Nie'], ['member', 'Tak']] as const) {
    let sent = 0;
    await page.route('**/rest/v1/rpc/decide*', (route) => { sent += 1; return route.fulfill({ json: 1 }); });
    await signIn(page, who, '#/kih/decyzje/OPP-8040-K');
    const spot = await (await answer(page, choice)).boundingBox();
    if (!spot) throw new Error('no button');
    const tap = () => page.touchscreen.tap(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await tap();
    await page.waitForTimeout(250);
    await tap();
    await page.waitForTimeout(600);
    expect(sent, choice).toBe(0);
    await expect(title(page)).toHaveText('Zdrowe Miasta 2027');
    await expect(bar(page).getByRole('button', { name: choice === 'Nie' ? 'Nie nasz temat' : 'Zaproponuj' }), 'nor closes them').toBeVisible();
    await page.unroute('**/rest/v1/rpc/decide*');
    await page.getByRole('button', { name: 'Wróć' }).tap();
    await signOut(page);
    await expect(page.getByLabel('Hasło')).toBeVisible();
  }
});

test('what came of a decision stays above the card, which does not jump up when its time is over', async ({ page }) => {
  await page.route('**/rest/v1/rpc/decide*', (route) => route.fulfill({ json: 1 }));
  await page.clock.install();
  await signIn(page, 'member', '#/kih/programy/OPP-8022-K');
  await press(page, 'Tak');
  await press(page, 'Odpuszczamy');
  await expect(message(page)).toContainText('odpuszczamy');
  await expect(card(page).locator('.toast')).toHaveCount(0);
  await inReach(panel(page).locator('.panel-bar'));
  const place = async () => (await title(page).boundingBox())?.y;
  const before = await place();
  await page.clock.runFor('01:00');
  await expect(message(page).getByRole('button', { name: 'Cofnij' })).toBeVisible();
  expect(await place()).toBe(before);
});

test('the next programme stands in its place from the beginning, not only once the answer has come', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // it is measured before it would have come to rest
  await page.route('**/rest/v1/rpc/decide*', async (route) => { await page.waitForTimeout(700); await route.fulfill({ json: 1 }); });
  await signIn(page, 'member', '#/kih/decyzje');
  await queueRows(page).first().tap();
  const first = await title(page).innerText();
  await press(page, 'Nie');
  await press(page, 'Za dużo pracy za tę kwotę');
  await expect(title(page)).not.toHaveText(first);
  const place = async () => (await title(page).boundingBox())?.y;
  const before = await place();
  await expect(message(page)).toContainText(`${first}: nie dla nas, za dużo pracy`);
  expect(await place()).toBe(before);
});

test('what Claude thinks stands in one line on every phone, and nothing in it covers the rest', async ({ page }) => {
  await page.route('**/rest/v1/rpc/items*', async (route) => {
    const response = await route.fetch(), rows = await response.json() as { assessment: string }[];
    await route.fulfill({ response, json: rows.map((row) => ({ ...row, assessment: 'do sprawdzenia' })) });
  });
  await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
  await expect(card(page).getByText('do sprawdzenia')).toBeVisible();
  for (const width of [360, 375, 390, 393, 402, 412, 430]) {
    await page.setViewportSize({ width, height: 800 });
    const parts = await card(page).locator('.rating dd').evaluateAll((all) => all.map((part) => {
      const text = document.createRange();
      text.selectNodeContents(part);
      const { left, right, top } = text.getBoundingClientRect();
      return { left, right, top };
    }));
    expect(parts).toHaveLength(4);
    parts.slice(1).forEach((part, i) => {
      expect(part.left - (parts[i]?.right ?? 0), `${width} px, mark ${i + 1}`).toBeGreaterThan(5);
      expect(Math.abs(part.top - (parts[0]?.top ?? 0)), `${width} px, mark ${i + 1}`).toBeLessThan(8);
    });
    expect(parts.at(-1)?.right, `${width} px`).toBeLessThanOrEqual(width - 15);
  }
});

test('a button does not look chosen because it has been tapped', async ({ page }) => {
  await page.route('**/rest/v1/rpc/decide*', (route) => route.abort());
  await signIn(page, 'member', '#/kih/programy/OPP-8022-K');
  await press(page, 'Tak');
  await (await answer(page, 'Obserwujemy')).tap();
  await expect(message(page)).toContainText('brak połączenia');
  const looks = (name: string) => bar(page).getByRole('button', { name }).evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await looks('Obserwujemy')).toBe(await looks('Odpuszczamy'));
  expect(await looks('Tak')).not.toBe(await looks('Odpuszczamy'));
});

test('what could not be saved is said beside its buttons and covers none of them', async ({ page }) => {
  await page.route('**/rest/v1/rpc/decide*', (route) => route.abort());
  await signIn(page, 'member', '#/kih/programy');
  await page.getByLabel('Zaznacz: Granty na Dane Medyczne').check();
  const bulk = page.getByRole('region', { name: 'Zaznaczone programy' });
  await bulk.getByRole('button', { name: 'Obserwujemy' }).tap();
  await expect(message(page)).toContainText('brak połączenia');
  await inReach(bulk);
  await bulk.getByRole('button', { name: 'Odznacz' }).tap();
  await expect(message(page), 'it does not go away with them').toBeVisible();

  await page.getByRole('button', { name: 'Voucher na Prawo Medyczne' }).tap();
  await press(page, 'Nie');
  await press(page, 'Brak partnera');
  await expect(message(page)).toContainText('Voucher na Prawo Medyczne: brak połączenia');
  await inReach(bar(page));
});

test('the queue is where it was left, also after a look at another screen', async ({ page }) => {
  await signIn(page, 'member', '#/kih/decyzje');
  const row = queueRows(page).last();
  const name = await row.locator('strong').innerText();
  await row.tap();
  await expect(title(page)).toHaveText(name);
  await panel(page).getByRole('button', { name: 'Wróć' }).tap();
  await menu(page).getByRole('link', { name: 'Terminy' }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminy');
  await menu(page).getByRole('link', { name: 'Decyzje' }).tap();
  await expect(rowOf(page, name)).toBeInViewport({ ratio: 0.9 });
  await expect(panel(page)).toHaveCount(0);
});

test('what is under way fits in a few lines, without empty ones', async ({ page }) => {
  await signIn(page, 'member', '#/kih/w-toku');
  await expect(line(page, 'Laboratorium Zdrowych Miast')).toBeVisible();
  await expect(line(page, 'Laboratorium Zdrowych Miast').getByText('nie podano')).toBeHidden();
});

test('the states of programmes are one choice with their counts, in reach however far the list is scrolled', async ({ page }) => {
  await signIn(page, 'member', '#/kih/programy');
  await expect(page.getByRole('group', { name: 'Stan' })).toHaveCount(0);
  const state = page.getByLabel('Stan');
  await expect(state.locator('option:checked')).toHaveText(/^Wszystkie: \d+$/);
  await page.locator('tbody tr').last().scrollIntoViewIfNeeded();
  await expect(state).toBeInViewport({ ratio: 1 });
  const [value] = await state.selectOption({ label: await state.locator('option', { hasText: 'Zakończone' }).innerText() });
  await expect(state).toHaveValue(value as string);
  await expect(line(page, 'Mikrogranty dla Dietetyki')).toBeVisible();
  await expect(page.getByLabel('Zaznacz: Naukowiec w Firmie')).toHaveCount(0);
});

/** Everything that can be pressed and is smaller than a thumb, and whatever sticks out sideways, of the screen or of its own place. */
const tooSmall = (page: Page) => page.evaluate(async () => {
  // What is still growing is smaller than it will be. What moves with the scroll has no end to wait for.
  await Promise.allSettled(document.getAnimations().filter(({ timeline }) => timeline === document.timeline).map(({ finished }) => finished));
  const root = document.querySelector('dialog[open]') ?? document.body;
  const small = [...root.querySelectorAll<HTMLElement>('a,button,input,select,textarea')].filter((e) => e.checkVisibility({ visibilityProperty: true }))
    .map((e) => (e.closest('label.tick') ?? (e.matches('.name') ? e.closest('tr') : e)) as HTMLElement) // the whole line opens a programme
    .filter((e) => e.getBoundingClientRect().height < 37.5)
    .map((e) => `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent} ${Math.round(e.getBoundingClientRect().height)}`);
  const wide = [...root.querySelectorAll<HTMLElement>('*')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > window.innerWidth + 1
    && !e.closest('.vh, .tabs button')).map((e) => `${e.tagName}.${e.className} sticks out to ${Math.round(e.getBoundingClientRect().right)}`);
  const written = (e: Element) => !e.closest('.vh') && !e.querySelector('.vh') && [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue?.trim());
  const cramped = [...root.querySelectorAll<HTMLElement>('*')].filter((e) => e.checkVisibility() && written(e) && e.clientWidth && e.scrollWidth > e.clientWidth + 1
    && getComputedStyle(e).overflowX === 'visible').map((e) => `${e.tagName}.${e.className} ${e.textContent?.slice(0, 30)} needs ${e.scrollWidth}, has ${e.clientWidth}`);
  return [...new Set([...small, ...wide, ...cramped])].slice(0, 12);
});

test.describe('on the narrowest phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const [name, address] of [
    ['queue', 'kih/decyzje'], ['deadlines', 'kih/terminy'], ['in progress', 'kih/w-toku'], ['programmes', 'kih/programy'],
    ['card', 'kih/decyzje/OPP-8001-K'], ['worth it', 'kih/decyzje/OPP-8001-K'], ['application', 'kih/w-toku/APP-8002'], ['bare card', 'kih/programy/OPP-8038-K'],
  ] as const) {
    test(`${name}: nothing sticks out and everything can be hit with a thumb`, async ({ page }) => {
      await signIn(page, 'owner', `#/${address}`);
      if (name === 'programmes') await page.getByLabel('Zaznacz: Szybka Ścieżka: Żywienie').check();
      if (name === 'card') await press(page, 'Nie');
      if (name === 'worth it') {
        await press(page, 'Tak');
        for (const width of [390, 375, 360, 320]) {
          await page.setViewportSize({ width, height: 640 });
          for (const question of ['Dla nas?', 'Warto?']) await expect(bar(page).getByText(question), `${width} px`).toBeInViewport({ ratio: 1 });
          expect(await tooSmall(page), `${width} px`).toEqual([]);
        }
      }
      await expect(page.locator('main button').first()).toBeAttached();
      expect(await tooSmall(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), 'the page itself does not scroll').toBe(0);
    });
  }

  test('after a decision the next programme starts with its name', async ({ page }) => {
    await page.route('**/rest/v1/rpc/decide*', (route) => route.fulfill({ json: 1 }));
    await signIn(page, 'member', '#/kih/decyzje/OPP-8029-K');
    await page.getByLabel('Twoja opinia').scrollIntoViewIfNeeded();
    expect(await page.getByRole('article').evaluate((card) => card.scrollTop)).toBeGreaterThan(50);
    await press(page, 'Nie');
    await press(page, 'Brak partnera');
    await expect(title(page)).not.toHaveText('Badania Kliniczne dla MŚP');
    await expect(title(page)).toBeInViewport({ ratio: 1 });
  });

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
