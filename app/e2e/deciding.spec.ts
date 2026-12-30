import { expect, test } from '@playwright/test';
import { ACCOUNTS, bar, card, countOf, field, menu, message, press, queueRows, rowOf, signIn, tab, title } from './helpers';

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

  test('Nie wiem offers what is missing as the question and hands it to Claude', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8007-K');
    await press(page, 'Nie wiem');
    const question = bar(page).getByLabel('Co Claude ma sprawdzić?');
    await expect(question).toHaveValue('Kto prowadzi konsorcja w tym temacie');
    await question.fill('Kto prowadzi konsorcja i czy szukają partnera od żywienia?');
    await press(page, 'Przekaż Claude');
    await expect(message(page)).toContainText('EuroPrevent, konkurs 3: pytanie do Claude');
    await tab(page, 'Pytania').click();
    await rowOf(page, 'EuroPrevent, konkurs 3').click();
    await expect(bar(page)).toContainText('Claude sprawdza: Kto prowadzi konsorcja i czy szukają partnera od żywienia?');
    await press(page, 'Oceń bez czekania');
    await expect(title(page)).toHaveText('EuroPrevent, konkurs 3');
    await expect(tab(page, 'Do oceny')).toHaveAttribute('aria-pressed', 'true');
    await expect(bar(page).getByText('Dla nas?')).toBeVisible();
  });

  test('Tak only opens the second question; a member proposes, the owner takes and says who leads', async ({ page, browser }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8025-K');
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
    await expect(bar(owner)).toContainText(`${ACCOUNTS.member.name} proponuje wziąć. Decyzja należy do Ciebie.`);
    await press(owner, 'Bierzemy');
    await bar(owner).getByLabel('Kto prowadzi?').selectOption({ label: ACCOUNTS.member.name });
    await press(owner, 'Potwierdź');
    await expect(message(owner)).toContainText(`Konkurs Innowator Mazur: bierzemy, prowadzi ${ACCOUNTS.member.name}`);
    await owner.goto('/#/kih/w-toku/OPP-8025-K');
    await expect(bar(owner)).toContainText(`Bierzemy. Prowadzi ${ACCOUNTS.member.name}`);
    await expect(card(owner).locator('.talk')).toContainText('Proponuję wziąć');
    await expect(bar(owner).getByRole('button', { name: 'Zmień decyzję' })).toBeVisible();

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

  test('Zmień decyzję brings it back later, and the card stays open', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8031-K');
    await press(page, 'Tak');
    await press(page, 'Obserwujemy');
    await expect(rowOf(page, 'Etykieta Dobra Aplikacja')).toHaveCount(0);
    await page.goto('/#/kih/programy/OPP-8031-K');
    await expect(bar(page)).toContainText('Obserwujemy');
    await press(page, 'Zmień decyzję');
    await expect(message(page)).toContainText('Etykieta Dobra Aplikacja: wraca do oceny');
    await expect(title(page)).toHaveText('Etykieta Dobra Aplikacja');
    await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toBeFocused();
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
  });

  test('double click: one programme changes, the next one waits untouched', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8028-K');
    const before = await countOf(page, 'Do oceny');
    await press(page, 'Tak');
    await bar(page).getByRole('button', { name: 'Obserwujemy' }).dblclick({ delay: 30 });
    await expect(message(page)).toContainText('Mentoring Kobiety w MedTech: obserwujemy');
    await expect(tab(page, 'Do oceny').locator('b')).toHaveText(String(before - 1));
    await expect(bar(page).getByRole('button', { name: 'Obserwujemy' })).toBeDisabled(); // Tak was not pressed on this one
    await expect(bar(page).getByRole('button', { name: 'Tak', exact: true })).toHaveAttribute('aria-pressed', 'false');
  });

  test('says that nothing was saved when there is no connection, and stays', async ({ page, context }) => {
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
    await expect(bar(page).getByRole('button', { name: 'Zmień decyzję' })).toHaveCount(0);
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
