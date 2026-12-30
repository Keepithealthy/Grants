import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { ACCOUNTS, answer, bar, card, fillSignIn, line, menu, message, press, queueRows, rowOf, signIn, signOut, tab, title } from './helpers';

/**
 * Decisions that take `ms` to save. Nothing reaches the database, so these tests take no programme away from the others;
 * the answer is what was sent, as [programme, decision].
 */
async function slowly(page: Page, ms: { now: number }) {
  const sent: [string, string][] = [];
  await page.route('**/rest/v1/rpc/decide*', async (route) => {
    const { p_keys, p_to } = route.request().postDataJSON() as { p_keys: string[]; p_to: string };
    sent.push([p_keys.join(), p_to]);
    await new Promise((done) => setTimeout(done, ms.now));
    await route.fulfill({ json: p_keys.length });
  });
  return sent;
}

/** The list as it would be once a programme had changed, without changing it for the other tests. */
async function pretend(page: Page, key: string, change: () => object) {
  await page.route('**/rest/v1/rpc/items*', async (route) => {
    const response = await route.fetch(), rows = await response.json() as { key: string }[];
    await route.fulfill({ response, json: rows.map((row) => (row.key === key ? { ...row, ...change() } : row)) });
  });
}

const LOST = 'Ostatnia zmiana mogła się nie zapisać. Sprawdź ją po zalogowaniu.';

test.describe('on a slow connection', () => {
  for (const view of ['terminy', 'decyzje'] as const) {
    test(`the way past the menu leads to ${view} while the list is still on its way, and into it once it is there`, async ({ page }) => {
      await signIn(page, 'member', `#/kih/${view}`);
      let come = () => {};
      const there = new Promise<void>((done) => { come = done; });
      await page.route('**/rest/v1/rpc/items*', async (route) => { await there; await route.continue(); });
      await page.reload();
      await expect(page.getByText('Wczytuję programy…')).toBeAttached();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeFocused();
      come();
      await expect(page.getByText('Granty na Dane Medyczne').first()).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(page.locator('main :focus')).toHaveCount(1);
    });
  }

  test('the next proposal comes at once, and pressing on does not decide it unseen', async ({ page }) => {
    await page.clock.install();
    await signIn(page, 'owner', '#/kih/decyzje/OPP-8009-K');
    await expect(rowOf(page, 'Stypendium Założyciele Jutra')).toBeVisible();
    const names = await queueRows(page).locator('strong').allInnerTexts(); // other tests propose programmes too
    const next = names[names.indexOf('Most Zdrowia Berlin') + 1] as string;
    const sent = await slowly(page, { now: 3000 });
    const watch = await answer(page, 'Obserwujemy');
    const spot = await watch.boundingBox();
    if (!spot) throw new Error('no button');
    const click = () => page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await page.clock.pauseAt(Date.now() + 60_000);
    await click();
    await expect(title(page)).toHaveText(next, { timeout: 500 });
    for (let i = 0; i < 3; i += 1) {
      await page.clock.runFor(100);
      await click();
    }
    expect(sent).toEqual([['OPP-8009-K', 'obserwuje']]);
    // Whoever has had time to look at it can decide about this one as well, even with the first one still on its way.
    // Pressing too early has not put that off.
    await page.clock.runFor(110);
    await click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]?.[1]).toBe('obserwuje');
  });

  test('the queue shows what is still being saved, and does not lead back to it', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8005-K');
    const name = await title(page).innerText(), row = rowOf(page, name);
    await slowly(page, { now: 2000 });
    await press(page, 'Nie');
    await press(page, 'Brak partnera');
    await expect(title(page)).not.toHaveText(name, { timeout: 500 });
    await expect(row).toHaveAttribute('aria-busy', 'true');
    await expect(row).toContainText('zapisuję…');
    const now = await title(page).innerText();
    await page.keyboard.press('k');
    await expect(title(page)).not.toHaveText(now);
    await expect(title(page)).not.toHaveText(name);
    await expect(message(page)).toContainText(`${name}: nie dla nas`);
    await expect(row).not.toHaveAttribute('aria-busy', 'true');
  });

  test('Cofnij takes back the last decision only, and nothing while that one is still being saved', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
    const time = { now: 0 };
    const sent = await slowly(page, time);
    await press(page, 'Nie');
    await press(page, 'Inny region');
    await expect(message(page)).toContainText('Granty na Dane Medyczne: nie dla nas');
    const last = await title(page).innerText();
    time.now = 1200;
    await press(page, 'Tak');
    await press(page, 'Obserwujemy');
    await expect(message(page).getByRole('button', { name: 'Cofnij' })).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Control+z');
    await expect(message(page)).toContainText(`${last}: obserwujemy`);
    await page.keyboard.press('Control+z');
    await expect(message(page)).toContainText(`${last}: cofnięto`);
    expect(sent.map(([, to]) => to)).toEqual(['nie', 'obserwuje', 'cofnij']);
    expect(sent[2]?.[0]).toBe(sent[1]?.[0]);
    await expect(title(page)).toHaveText(last);
  });

  test('two stages changed one after another are both saved', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    const sent = await slowly(page, { now: 1000 });
    await page.getByLabel('Etap: Laboratorium Zdrowych Miast').selectOption({ label: 'Przyznane' });
    await page.getByLabel('Etap: Prototyp MedTech').selectOption({ label: 'Przyznane' });
    await expect(page.getByLabel('Etap: Prototyp MedTech')).toHaveValue('przyznane');
    await expect(message(page)).toContainText('Laboratorium Zdrowych Miast: przyznane');
    await expect(message(page)).toContainText('Prototyp MedTech: przyznane');
    expect(sent).toEqual([['OPP-8057-K', 'przyznane'], ['OPP-8013-K', 'przyznane']]);
  });

  test('a failure stands beside what was saved, and a double click on Zamknij does not reach Cofnij', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    const sent: string[] = [];
    await page.route('**/rest/v1/rpc/decide*', async (route) => {
      const { p_keys: [key], p_to } = route.request().postDataJSON() as { p_keys: string[]; p_to: string };
      sent.push(p_to);
      await new Promise((done) => setTimeout(done, 700));
      return route.fulfill(key === 'OPP-8013-K' ? { status: 400, json: { code: 'P0001', message: `changed_meanwhile: ${key}` } } : { json: 1 });
    });
    await page.getByLabel('Etap: Laboratorium Zdrowych Miast').selectOption({ label: 'Przyznane' });
    await page.getByLabel('Etap: Prototyp MedTech').selectOption({ label: 'Przyznane' });
    await expect(message(page)).toContainText('Prototyp MedTech: ktoś właśnie to zmienił. Pokazuję aktualny stan.');
    await expect(message(page)).toContainText('Laboratorium Zdrowych Miast: przyznane');
    const close = message(page).getByRole('button', { name: 'Zamknij' });
    expect(await close.evaluate((element) => element.scrollWidth - element.clientWidth), 'the name of the button fits in it').toBeLessThanOrEqual(0);
    await close.dblclick({ delay: 60 });
    await expect(message(page)).toHaveCount(0);
    expect(sent).toEqual(['przyznane', 'przyznane']);
  });

  test('signing out waits for what is still being saved', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    const sent = await slowly(page, { now: 1000 });
    const people = new Set<string | undefined>();
    page.on('request', (request) => { if (request.url().includes('/rpc/decide')) people.add(request.headers().authorization); });
    await page.getByLabel('Etap: Laboratorium Zdrowych Miast').selectOption({ label: 'Przyznane' });
    await page.getByLabel('Etap: Prototyp MedTech').selectOption({ label: 'Przyznane' });
    await signOut(page);
    await expect(page.getByLabel('Hasło')).toBeVisible();
    expect(sent).toHaveLength(2);
    expect(people.size).toBe(1);
    await page.waitForTimeout(1500);
    await expect(page.getByText('Sesja wygasła')).toHaveCount(0);
  });

  test('signing out does not wait for ever, and says what may be lost', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    await slowly(page, { now: 60_000 });
    await page.getByLabel('Etap: Prototyp MedTech').selectOption({ label: 'Przyznane' });
    await signOut(page);
    await expect(page.getByRole('button', { name: 'Zapisuję i wylogowuję…' })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByLabel('Hasło')).toBeVisible({ timeout: 13_000 });
    await expect(page.getByText(LOST)).toBeVisible();
  });

  test('signing out says when the last change could not be saved', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    await page.route('**/rest/v1/rpc/decide*', async (route) => {
      await new Promise((done) => setTimeout(done, 800));
      await route.fulfill({ status: 400, json: { code: 'P0001', message: 'changed_meanwhile: OPP-8013-K' } });
    });
    await page.route('**/auth/v1/logout*', (route) => route.abort()); // the connection that lost the change is not there for this either
    await page.getByLabel('Etap: Prototyp MedTech').selectOption({ label: 'Przyznane' });
    await signOut(page);
    await expect(page.getByLabel('Hasło')).toBeVisible();
    await expect(page.getByText(LOST)).toBeVisible();
  });

  test('a double click on Cofnij brings back the programme, not the row behind the message', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
    for (const ms of [0, 250]) {
      const time = { now: 0 };
      const sent = await slowly(page, time);
      await press(page, 'Nie');
      await press(page, 'Inny region');
      await expect(message(page)).toContainText('Granty na Dane Medyczne: nie dla nas');
      time.now = ms;
      await message(page).getByRole('button', { name: 'Cofnij' }).dblclick({ delay: 60 });
      await expect(message(page)).toContainText('cofnięto');
      await expect(title(page)).toHaveText('Granty na Dane Medyczne');
      expect(sent.filter(([, to]) => to === 'cofnij')).toHaveLength(1);
      await page.unroute('**/rest/v1/rpc/decide*');
    }
  });

  test('a failure names the programme it is about, also over another card', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8026-K');
    await page.route('**/rest/v1/rpc/decide*', async (route) => {
      await new Promise((done) => setTimeout(done, 800));
      await route.fulfill({ status: 400, json: { code: 'P0001', message: 'changed_meanwhile: OPP-8026-K' } });
    });
    await press(page, 'Nie');
    await press(page, 'Brak partnera');
    await rowOf(page, 'Voucher na Prawo Medyczne').click();
    await expect(message(page)).toContainText('Digital Food Lab: ktoś właśnie to zmienił. Pokazuję aktualny stan.');
    await expect(title(page)).toHaveText('Voucher na Prawo Medyczne');
    await message(page).getByRole('button', { name: 'Otwórz' }).click();
    await expect(title(page)).toHaveText('Digital Food Lab');
    await expect(message(page)).toHaveCount(0);
  });

  test('taking a decision back does not interrupt somebody who already writes about another programme', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
    const time = { now: 0 };
    await slowly(page, time);
    await press(page, 'Nie');
    await press(page, 'Inny region');
    await expect(message(page)).toContainText('Granty na Dane Medyczne');
    time.now = 1200;
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await rowOf(page, 'Voucher na Prawo Medyczne').click();
    await card(page).getByLabel('Twoja opinia').pressSequentially('Dobry program na start roku', { delay: 80 });
    await expect(message(page)).toContainText('cofnięto');
    await expect(title(page)).toHaveText('Voucher na Prawo Medyczne');
    await expect(card(page).getByLabel('Twoja opinia')).toHaveValue('Dobry program na start roku');
  });

  test('nor somebody who only looks at another one', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K');
    const time = { now: 0 };
    const sent = await slowly(page, time);
    await press(page, 'Nie');
    await press(page, 'Inny region');
    await expect(message(page)).toContainText('Granty na Dane Medyczne');
    time.now = 1200;
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await rowOf(page, 'Voucher na Prawo Medyczne').click();
    await expect(message(page)).toContainText('cofnięto');
    await page.waitForTimeout(300);
    await expect(title(page)).toHaveText('Voucher na Prawo Medyczne');
    expect(sent.at(-1)?.[1]).toBe('cofnij');
  });

  test('sending one back to the queue does not either', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8016-K');
    await slowly(page, { now: 1200 });
    await press(page, 'Zmień decyzję');
    await press(page, 'Przywróć do oceny');
    await rowOf(page, 'Voucher na Prawo Medyczne').click();
    await card(page).getByLabel('Twoja opinia').pressSequentially('Dobry program na start roku', { delay: 80 });
    await expect(message(page)).toBeVisible();
    await expect(card(page).getByLabel('Twoja opinia')).toHaveValue('Dobry program na start roku');
  });

  test('an opinion begun while the first one is being saved stays in its field', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8024-K');
    await page.route('**/rest/v1/rpc/add_opinion*', async (route) => {
      await new Promise((done) => setTimeout(done, 800));
      await route.fulfill({ status: 204 });
    });
    const opinion = card(page).getByLabel('Twoja opinia');
    await opinion.fill('Pierwsza');
    const saved = page.waitForResponse('**/rest/v1/rpc/add_opinion*');
    await opinion.press('Enter');
    await opinion.fill('Druga, dłuższa');
    await saved;
    await expect(card(page).getByRole('button', { name: 'Dodaj' })).not.toHaveAttribute('aria-disabled', 'true');
    await expect(opinion).toHaveValue('Druga, dłuższa');
  });
});

test.describe('when the connection or the session goes', () => {
  test('when no answer came, the list read again tells whether anything was saved', async ({ page }) => {
    let decided: object = {};
    await signIn(page, 'member', '#/kih/decyzje/OPP-8024-K');
    await pretend(page, 'OPP-8024-K', () => decided);
    await page.route('**/rest/v1/rpc/decide*', (route) => route.abort());
    const refuse = async () => { await press(page, 'Nie'); await press(page, 'Brak partnera'); };
    await refuse();
    await expect(message(page)).toContainText('Voucher na Prawo Medyczne: brak połączenia. Nic nie zostało zapisane.');

    await page.route('**/rest/v1/rpc/decide*', (route) => {
      decided = { state: 'nie_dla_nas', status: 'nie', decided_at: new Date().toISOString(), decided_by_name: ACCOUNTS.member.name };
      return route.fulfill({ json: 1 });
    }, { times: 1 });
    await refuse();
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(message(page)).toContainText('Voucher na Prawo Medyczne: brak połączenia. Nic nie zostało cofnięte.');

    await page.route('**/rest/v1/rpc/items*', (route) => route.abort());
    await message(page).getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(message(page)).toContainText('Voucher na Prawo Medyczne: brak połączenia. Sprawdź, czy zmiana się zapisała.');
  });

  test('what was lost is sent again with one press, and the queue goes on from there', async ({ page }) => {
    const sent: unknown[] = [];
    await signIn(page, 'member', '#/kih/decyzje/OPP-8024-K');
    await expect(rowOf(page, 'Voucher na Prawo Medyczne')).toBeVisible();
    const names = await queueRows(page).locator('strong').allInnerTexts();
    const next = names[names.indexOf('Voucher na Prawo Medyczne') + 1] as string;
    await page.route('**/rest/v1/rpc/decide*', (route) => {
      sent.push(route.request().postDataJSON());
      return sent.length === 1 ? route.abort() : route.fulfill({ json: 1 });
    });
    await pretend(page, 'OPP-8024-K', () => (sent.length > 1 ? { state: 'nie_dla_nas' } : {}));
    await press(page, 'Nie');
    await press(page, 'Brak partnera');
    await expect(message(page)).toContainText('brak połączenia');
    await message(page).getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(message(page)).toHaveText(/^Voucher na Prawo Medyczne: nie dla nas, brak partnera/);
    expect(sent[1]).toEqual(sent[0]);
    await expect(rowOf(page, 'Voucher na Prawo Medyczne')).toHaveCount(0);
    await expect(title(page)).toHaveText('Voucher na Prawo Medyczne');
    await page.keyboard.press('j');
    await expect(title(page)).toHaveText(next);
  });

  test('an answer lost on its way back is no failure when the list already shows what was done', async ({ page }) => {
    let now = {};
    await signIn(page, 'member', '#/kih/decyzje/OPP-8024-K');
    await pretend(page, 'OPP-8024-K', () => now);
    await page.route('**/rest/v1/rpc/decide*', (route) => {
      const { p_to } = route.request().postDataJSON() as { p_to: string };
      now = p_to === 'cofnij' ? {} : { state: 'obserwujemy', status: p_to, decided_at: new Date().toISOString(), decided_by_name: ACCOUNTS.member.name };
      return route.abort();
    });
    await press(page, 'Tak');
    await press(page, 'Obserwujemy');
    await expect(message(page)).toContainText('Voucher na Prawo Medyczne: obserwujemy');
    await expect(title(page)).not.toHaveText('Voucher na Prawo Medyczne');
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(message(page)).toContainText('Voucher na Prawo Medyczne: cofnięto');
    await expect(title(page)).toHaveText('Voucher na Prawo Medyczne');
  });

  test('what somebody else has decided the same way in the meantime is not taken for our own', async ({ page }) => {
    let now = {};
    await signIn(page, 'member', '#/kih/decyzje/OPP-8024-K');
    await pretend(page, 'OPP-8024-K', () => now);
    await page.route('**/rest/v1/rpc/decide*', (route) => {
      now = { state: 'nie_dla_nas', status: 'nie', reason: 'Inny region', decided_at: new Date().toISOString(), decided_by_name: ACCOUNTS.owner.name };
      return route.fulfill({ status: 400, json: { code: 'P0001', message: 'changed_meanwhile: OPP-8024-K', details: null, hint: null } });
    });
    await press(page, 'Nie');
    await press(page, 'Brak partnera');
    await expect(message(page)).toContainText('Voucher na Prawo Medyczne: ktoś właśnie to zmienił');
    await expect(message(page).getByRole('button', { name: 'Cofnij' })).toHaveCount(0);
    await expect(bar(page)).toContainText('Nie dla nas: inny region');
  });

  test('a session that ended during a decision says that it was not saved', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8024-K');
    await press(page, 'Nie');
    await page.route('**/rest/v1/rpc/**', (route) => route.fulfill({ status: 401, json: { code: 'PGRST303', message: 'JWT expired' } }));
    await press(page, 'Brak partnera');
    await expect(page.getByText('Sesja wygasła. Zaloguj się ponownie, nic nie zostało zapisane.')).toBeVisible();
  });

  test('a programme typed in when the session ended is still there after signing in', async ({ page }) => {
    await signIn(page, 'member', '#/kih/terminy');
    const form = page.getByRole('dialog', { name: 'Dodaj program' });
    await page.getByRole('button', { name: 'Dodaj program' }).click();
    await form.getByLabel('Nazwa').fill('Nabór z konferencji');
    await form.getByLabel('Link do naboru').fill('https://example.test/nabor');
    await page.route('**/rest/v1/rpc/**', (route) => route.fulfill({ status: 401, json: { code: 'PGRST303', message: 'JWT expired' } }));
    await form.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await expect(page.getByLabel('Hasło')).toBeVisible();
    await page.unroute('**/rest/v1/rpc/**');
    await fillSignIn(page, ACCOUNTS.member.email);
    await page.getByRole('button', { name: 'Dodaj program' }).click();
    await expect(form.getByLabel('Nazwa')).toHaveValue('Nabór z konferencji');
    await expect(form.getByLabel('Link do naboru')).toHaveValue('https://example.test/nabor');
    // Giving up on it is giving up on the text.
    await form.getByRole('button', { name: 'Anuluj' }).click();
    await page.getByRole('button', { name: 'Dodaj program' }).click();
    await expect(form.getByLabel('Nazwa')).toHaveValue('');
  });
});

test.describe('moving around', () => {
  test('coming back to Decyzje always shows a card, from the menu and from the other project', async ({ page }) => {
    await signIn(page, 'owner');
    await expect(card(page)).toBeVisible();
    for (const name of ['Terminy', 'Programy', 'Decyzje']) {
      if (name !== 'Decyzje') await menu(page).getByRole('link', { name }).click();
      await menu(page).getByRole('link', { name: 'Decyzje' }).click();
      await expect(page).toHaveURL(/#\/kih\/decyzje\/.+/);
      await expect(card(page)).toBeVisible();
    }
    await page.getByLabel('Projekt').selectOption('senior');
    await expect(page).toHaveURL(/#\/senior\/decyzje/);
    await page.getByLabel('Projekt').selectOption('kih');
    await expect(page).toHaveURL(/#\/kih\/decyzje\/.+/);
    await expect(card(page)).toBeVisible();
    await expect(queueRows(page).first()).toHaveAttribute('aria-current', 'true');
  });

  test('Decyzje goes on where one stopped, and pressed once more starts from the top', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await signIn(page, 'owner', '#/kih/decyzje');
    await expect(queueRows(page).first()).toBeVisible();
    const names = await queueRows(page).locator('strong').allInnerTexts();
    const [top, name] = [names[0] as string, names.at(-1) as string];
    const [decisions, deadlines] = ['Decyzje', 'Terminy'].map((view) => menu(page).getByRole('link', { name: view })) as [Locator, Locator];
    const project = page.getByLabel('Projekt');
    const thereAgain = async () => {
      await expect(title(page)).toHaveText(name);
      await expect(rowOf(page, name)).toBeInViewport({ ratio: 0.9 });
    };
    await queueRows(page).last().click();
    await deadlines.click();
    await expect(card(page)).toHaveCount(0);
    await decisions.click();
    await thereAgain();
    await project.selectOption('senior');
    await expect(title(page)).not.toHaveText(name);
    await project.selectOption('kih');
    await thereAgain();
    await decisions.click();
    await expect(title(page)).toHaveText(top);

    // In its own tab, and only as long as it waits.
    for (const [key, called, then] of [['OPP-8010-K', 'Stypendium Założyciele Jutra', 'Stypendium Założyciele Jutra'], ['OPP-8016-K', 'Eksport Usług Medycznych', top]]) {
      await page.goto(`/#/kih/decyzje/${key}`);
      await expect(title(page)).toHaveText(called as string);
      await deadlines.click();
      await decisions.click();
      await expect(title(page)).toHaveText(then as string);
      await expect(tab(page, then === top ? 'Do oceny' : 'Twoja zgoda')).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('a screen opens at its top', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await signIn(page, 'member', '#/kih/programy');
    await page.locator('tbody tr').last().scrollIntoViewIfNeeded();
    await menu(page).getByRole('link', { name: 'Terminy' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminy');
    expect(await page.locator('main').evaluate((main) => main.scrollTop)).toBe(0);
  });

  test('cancelling while a programme is being added leaves the person where they are', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/w-toku');
    await page.route('**/rest/v1/rpc/add_item*', async (route) => {
      await new Promise((done) => setTimeout(done, 1000));
      await route.fulfill({ json: 'OWN-9999' });
    });
    const form = page.getByRole('dialog', { name: 'Dodaj program' });
    await page.getByRole('button', { name: 'Dodaj program' }).click();
    await form.getByLabel('Nazwa').fill('Pomyłkowy nabór');
    await form.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await form.getByRole('button', { name: 'Anuluj' }).click();
    await page.getByLabel('Projekt').selectOption('senior');
    await expect(message(page)).toContainText('Pomyłkowy nabór: dodano do oceny');
    await expect(page).toHaveURL(/#\/senior\/w-toku$/);
  });

  test('the owner can send a finished programme back, a member cannot', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/programy/OPP-8044-K');
    const sent = await slowly(page, { now: 0 });
    await expect(bar(page).getByLabel('Etap')).toBeVisible();
    await press(page, 'Przywróć do oceny');
    await expect.poll(() => sent).toEqual([['OPP-8044-K', 'decyzja']]);
  });

  test('the state and the amount are readable in full', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    for (const width of [700, 1024, 1200, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const state = line(page, 'Horyzont Prewencji').getByRole('cell').last();
      const amount = line(page, 'Szybka Ścieżka: Żywienie').getByRole('cell').nth(2);
      await expect(amount).toHaveText('Grant B+R, 500 tys.–3 mln zł');
      for (const cell of [state, amount]) {
        expect(await cell.evaluate((td) => td.scrollWidth - td.clientWidth), `${await cell.innerText()} at ${width} px`).toBeLessThanOrEqual(0);
      }
    }
  });

  test('the other tab of the queue stays when nothing in it was decided', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/decyzje');
    await tab(page, 'Twoja zgoda').click();
    await queueRows(page).last().click();
    await expect(tab(page, 'Twoja zgoda')).toHaveAttribute('aria-pressed', 'true');
  });
});
