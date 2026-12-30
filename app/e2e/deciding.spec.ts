import { expect, test } from '@playwright/test';
import { ACCOUNTS, answer, bar, card, countOf, field, menu, message, press, queueRows, rowOf, signIn, tab, title } from './helpers';

test.describe('deciding', () => {
  test('Nie asks why, takes the programme out of the queue and opens the next one', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8033-K');
    const rows = await queueRows(page).locator('strong').allInnerTexts();
    const next = rows[rows.indexOf('Kapitał na Rozwój') + 1] as string;
    await press(page, 'Nie');
    await expect(bar(page).getByText('Dlaczego?')).toBeVisible();
    await press(page, 'Nie nasz temat');
    await expect(message(page)).toContainText('Kapitał na Rozwój: nie dla nas, nie nasz temat');
    await expect(rowOf(page, 'Kapitał na Rozwój')).toHaveCount(0);
    await expect(title(page)).toHaveText(next);
    await expect(title(page)).toBeFocused();
  });

  test('Nie wiem offers what nobody knows as words for the question, and hands it to Claude', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8007-K');
    await press(page, 'Nie wiem');
    const question = bar(page).getByLabel('Co Claude ma sprawdzić?');
    await expect(question).toBeFocused();
    await expect(question).toHaveValue('');
    await press(page, 'Przekaż Claude'); // an empty question is not sent
    await expect(question).toBeFocused();
    await question.fill('Jaki jest limit na partnera');
    await bar(page).getByRole('button', { name: 'Kto prowadzi konsorcja w tym temacie' }).click();
    await expect(question).toHaveValue('Jaki jest limit na partnera, kto prowadzi konsorcja w tym temacie');
    await question.fill('Kto prowadzi konsorcja i czy szukają partnera od żywienia?');
    await question.press('Control+Enter');
    await expect(message(page)).toContainText('EuroPrevent, konkurs 3: pytanie do Claude');
    await tab(page, 'Pytania').click();
    await rowOf(page, 'EuroPrevent, konkurs 3').click();
    await expect(bar(page)).toContainText('Pytanie do Claude: Kto prowadzi konsorcja i czy szukają partnera od żywienia?');
    await press(page, 'Oceń bez czekania');
    await expect(bar(page).getByText('Dla nas?')).toBeVisible();
    await expect(rowOf(page, 'EuroPrevent, konkurs 3')).toBeVisible(); // it waits for Claude until somebody answers
    await press(page, 'Przywróć do oceny');
    await expect(title(page)).toHaveText('EuroPrevent, konkurs 3');
    await expect(tab(page, 'Do oceny')).toHaveAttribute('aria-pressed', 'true');
    await expect(bar(page).getByRole('button', { name: 'Przywróć do oceny' })).toHaveCount(0);
  });

  test('Tak only opens the second question; a member proposes, the owner takes and says who leads', async ({ page, browser }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8025-K');
    for (const said of ['Może być.', 'Mamy partnera.']) {
      await card(page).getByLabel('Twoja opinia').fill(said);
      await card(page).getByLabel('Twoja opinia').press('Enter');
      await expect(card(page).locator('.talk')).toContainText(said);
    }
    await expect(bar(page).getByRole('button', { name: 'Zaproponuj' })).toBeDisabled();
    await press(page, 'Tak');
    await expect(rowOf(page, 'Konkurs Innowator Mazur')).toBeVisible();
    await expect(bar(page).getByRole('button', { name: 'Bierzemy' })).toHaveCount(0);
    await press(page, 'Zaproponuj');
    await expect(message(page)).toContainText('Konkurs Innowator Mazur: proponuję wziąć');
    await page.goto('/#/kih/decyzje/OPP-8025-K');
    await expect(bar(page)).toContainText('Czeka na zgodę Jana');

    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner', '#/kih/decyzje');
    await tab(owner, 'Twoja zgoda').click();
    await rowOf(owner, 'Konkurs Innowator Mazur').click();
    await expect(bar(owner)).toContainText(`${ACCOUNTS.member.name} proponuje wziąć. „Mamy partnera.”`);
    await press(owner, 'Bierzemy');
    const lead = bar(owner).getByLabel('Kto prowadzi?');
    await expect(lead.locator('option:checked')).toHaveText(ACCOUNTS.member.name); // who proposed it
    await expect(lead).toBeFocused();
    await owner.keyboard.press('Enter');
    await expect(message(owner)).toContainText(`Konkurs Innowator Mazur: bierzemy, prowadzi ${ACCOUNTS.member.name}`);
    await owner.goto('/#/kih/w-toku/OPP-8025-K');
    await expect(bar(owner)).toContainText(`Bierzemy. Prowadzi ${ACCOUNTS.member.name}`);
    await expect(card(owner).locator('.talk')).toContainText('Proponuję wziąć');
    await expect(bar(owner).getByRole('button', { name: 'Przywróć do oceny' })).toBeVisible();

    await page.goto('/#/kih/w-toku/OPP-8025-K');
    await page.reload();
    await expect(bar(page)).toContainText('Bierzemy. Prowadzi');
    await expect(bar(page).getByRole('button')).toHaveCount(0);
  });

  test('Cofnij brings the programme back and opens it', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8030-K');
    await press(page, 'Tak');
    await press(page, 'Odpuszczamy');
    await expect(rowOf(page, 'Tydzień Innowacji Wiedeń')).toHaveCount(0);
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(title(page)).toHaveText('Tydzień Innowacji Wiedeń');
    await expect(title(page)).toBeFocused();
    await expect(rowOf(page, 'Tydzień Innowacji Wiedeń')).toHaveAttribute('aria-current', 'true');
  });

  test('Zmień decyzję keeps the old answer until there is another one', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8031-K');
    await press(page, 'Tak');
    await press(page, 'Obserwujemy');
    await expect(rowOf(page, 'Etykieta Dobra Aplikacja')).toHaveCount(0);
    let sent = 0;
    page.on('request', (request) => { if (request.url().includes('/rpc/decide')) sent += 1; });
    await page.goto('/#/kih/programy/OPP-8031-K');
    const now = bar(page).getByRole('button', { name: 'Obserwujemy' });
    for (const back of ['Bez zmian', 'Obserwujemy']) {
      await press(page, 'Zmień decyzję');
      await expect(now).toHaveAttribute('aria-pressed', 'true');
      await press(page, back); // the same answer again changes nothing either
      await expect(now).toHaveCount(0);
      await expect(bar(page)).toContainText('Obserwujemy');
    }
    expect(sent).toBe(0);

    await press(page, 'Zmień decyzję');
    await press(page, 'Odpuszczamy');
    await expect(message(page)).toContainText('Etykieta Dobra Aplikacja: odpuszczamy');
    await expect(bar(page)).toContainText('Odpuszczone');
    await press(page, 'Zmień decyzję');
    await press(page, 'Przywróć do oceny');
    await expect(message(page)).toContainText('Etykieta Dobra Aplikacja: wraca do oceny');
    await expect(title(page)).toHaveText('Etykieta Dobra Aplikacja');
    await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toBeFocused();
    expect(sent).toBe(2);
  });

  test('an answer pressed again is taken back, and the same button gives it again', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/decyzje/OPP-8040-K');
    const [no, reason] = [bar(page).getByRole('button', { name: 'Nie', exact: true }), bar(page).getByRole('button', { name: 'Nie nasz temat' })];
    for (const open of [true, false, true]) {
      await no.click();
      await expect(no).toHaveAttribute('aria-pressed', String(open));
      await expect(reason).toHaveCount(open ? 1 : 0);
    }
    await press(page, 'Tak');
    await press(page, 'Bierzemy');
    await expect(bar(page).getByLabel('Kto prowadzi?')).toBeVisible();
    await press(page, 'Bierzemy');
    await expect(bar(page).getByLabel('Kto prowadzi?')).toHaveCount(0);
    await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('Nie dla nas can be given another reason', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OPP-8016-K');
    await press(page, 'Zmień decyzję');
    await expect(bar(page).getByRole('button', { name: 'Nie spełniamy warunków' })).toHaveAttribute('aria-pressed', 'true');
    await press(page, 'Inny region');
    await expect(bar(page)).toContainText('Nie dla nas: inny region');
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(bar(page)).toContainText('Nie dla nas: nie spełniamy warunków');
  });

  test('the way back stands under the queue, on the programme that is open now, until the next decision', async ({ page }) => {
    await page.route('**/rest/v1/rpc/decide*', (route) => route.fulfill({ json: 1 }));
    await page.clock.install();
    await signIn(page, 'member', '#/kih/decyzje/OPP-8027-K');
    await press(page, 'Tak');
    await press(page, 'Obserwujemy');
    await expect(message(page)).toContainText('Dostępne Aplikacje: obserwujemy');
    const [toast, queue] = [await message(page).boundingBox(), await page.getByRole('region', { name: 'Kolejka' }).boundingBox()];
    expect(toast?.x).toBeGreaterThanOrEqual(queue?.x ?? 0);
    expect((toast?.x ?? 0) + (toast?.width ?? 0)).toBeLessThanOrEqual((queue?.x ?? 0) + (queue?.width ?? 0));
    await page.clock.runFor('10:00');
    await expect(message(page).getByRole('button', { name: 'Cofnij' })).toBeVisible();
    await page.clock.runFor('05:00'); // by now the database would refuse
    await expect(message(page)).toHaveCount(0);
  });

  test('two people: the second sees what the first chose, and keeps what they typed', async ({ page, browser }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8029-K');
    await card(page).getByLabel('Twoja opinia').fill('Wkład może być');
    await press(page, 'Nie wiem');
    await bar(page).getByLabel('Co Claude ma sprawdzić?').fill('Czy wkład rzeczowy');
    await press(page, 'Tak');

    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner', '#/kih/decyzje/OPP-8029-K');
    await press(owner, 'Nie');
    await press(owner, 'Brak partnera');
    await expect(message(owner)).toContainText('nie dla nas');

    await press(page, 'Obserwujemy');
    await expect(message(page)).toContainText('Badania Kliniczne dla MŚP: ktoś właśnie to zmienił. Pokazuję aktualny stan.');
    await expect(title(page)).toHaveText('Badania Kliniczne dla MŚP');
    await expect(bar(page)).toContainText('Nie dla nas: brak partnera');
    await expect(card(page).getByLabel('Twoja opinia')).toHaveValue('Wkład może być');
    await press(page, 'Zmień decyzję');
    await press(page, 'Nie wiem');
    await expect(bar(page).getByLabel('Co Claude ma sprawdzić?')).toHaveValue('Czy wkład rzeczowy');
    await press(page, 'Przywróć do oceny');
    await expect(message(page)).toContainText('Badania Kliniczne dla MŚP: wraca do oceny');
  });

  test('double click: one programme changes, the next one waits untouched', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8028-K');
    const before = await countOf(page, 'Do oceny');
    await press(page, 'Tak');
    await (await answer(page, 'Obserwujemy')).dblclick({ delay: 30 });
    await expect(message(page)).toContainText('Mentoring Kobiety w MedTech: obserwujemy');
    await expect(tab(page, 'Do oceny').locator('b')).toHaveText(String(before - 1));
    await expect(bar(page).getByRole('button', { name: 'Obserwujemy' })).toBeDisabled(); // Tak was not pressed on this one
    await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toHaveAttribute('aria-pressed', 'false');
  });

  test('says that nothing was saved when there is no connection, and comes back to it', async ({ page, context }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8026-K');
    await press(page, 'Tak');
    await context.setOffline(true);
    await press(page, 'Obserwujemy');
    await expect(message(page)).toContainText('Digital Food Lab: brak połączenia. Nic nie zostało zapisane.');
    await expect(title(page)).toHaveText('Digital Food Lab');
    await context.setOffline(false);
    await page.waitForTimeout(1500);
    await page.reload();
    await expect(rowOf(page, 'Digital Food Lab')).toBeVisible();
  });
});

for (const [width, letters] of [[1440, true], [1280, true], [1180, false], [1024, false], [768, false]] as const) {
  test(`both questions have their names in a window ${width} px wide, in one line where there is room`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, 'member', '#/kih/decyzje/OPP-8022-K'); // the longest words: a member proposes
    await press(page, 'Tak');
    const first = bar(page).getByText('Dla nas?'), second = bar(page).getByText('Warto?'), last = bar(page).getByRole('button', { name: 'Odpuszczamy' });
    await expect(second).toBeInViewport({ ratio: 1 });
    await expect(last).toBeInViewport({ ratio: 1 });
    expect((await first.boundingBox())?.y === (await second.boundingBox())?.y).toBe(width >= 1180);
    await expect(last.locator('kbd')).toBeVisible({ visible: letters });
    expect(await bar(page).evaluate((dock) => dock.scrollWidth - dock.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test.describe('what the bar says', () => {
  test('about a programme Claude turned down: restore it or confirm', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OPP-8036-K');
    await expect(bar(page)).toContainText('Claude odrzucił wstępnie: wnioskodawcą musi być szpital');
    await press(page, 'Potwierdź');
    await expect(bar(page)).toContainText('Nie dla nas: zgodnie z oceną Claude');
    await page.goto('/#/kih/programy/OPP-8037-K');
    await press(page, 'Przywróć do oceny');
    await expect(bar(page).getByText('Dla nas?')).toBeVisible();
  });

  test('about a programme only Claude parked, one that passed and one closed before its day', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OPP-8046-K');
    await expect(bar(page)).toContainText('Obserwujemy, wstępnie wybrał Claude');
    await expect(bar(page).getByRole('button', { name: 'Oceń' })).toBeVisible();
    await page.goto('/#/kih/programy/OPP-8041-K');
    await expect(bar(page)).toContainText(/Termin minął \d{1,2} \p{L}{3} \d{4}/u);
    await press(page, 'Nie dla nas');
    await expect(bar(page).getByText('Dlaczego?')).toBeVisible();
    await page.goto('/#/kih/programy/OPP-8058-K');
    await expect(bar(page)).toContainText('Nabór zamknięty');
    await expect(field(page, 'Termin')).toHaveText('nabór zamknięty');
  });

  test('about a restored programme whose deadline has passed: it does not pretend to be in the queue', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OPP-8059-K');
    await press(page, 'Przywróć do oceny');
    await expect(message(page)).toContainText('Kolej na Zdrowie: termin minął, zostaje w Programach');
  });

  test('about a finished programme: the result, and a new edition to assess again', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OPP-8043-K');
    await expect(bar(page)).toContainText('Odrzucone, nowa edycja');
    await press(page, 'Oceń ponownie');
    await expect(bar(page).getByText('Dla nas?')).toBeVisible();
    await page.goto('/#/kih/programy/OPP-8044-K');
    await expect(bar(page)).toContainText('Przyznane');
    await expect(bar(page).getByRole('button', { name: 'Przywróć do oceny' })).toHaveCount(0);
    await bar(page).getByLabel('Etap').selectOption({ label: 'Odrzucone' });
    await expect(message(page)).toContainText('Mikrogranty dla Dietetyki: odrzucone');
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(bar(page)).toContainText('Przyznane');
  });

  test('about an application: how it stands, without decisions that make no sense for it', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/programy/APP-8003');
    await expect(bar(page)).toContainText('Wynik nieznany');
    await expect(bar(page).getByRole('button')).toHaveCount(0);
    await expect(bar(page).getByLabel('Etap').locator('option:checked')).toHaveText('Wynik nieznany');
  });

  test('Escape in the card leads back to the programme\'s row', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8002-K');
    await rowOf(page, 'Pilotaż Miasto Zdrowia').click();
    await expect(title(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(rowOf(page, 'Pilotaż Miasto Zdrowia')).toBeFocused();
    await expect(menu(page)).toBeVisible();
  });
});
