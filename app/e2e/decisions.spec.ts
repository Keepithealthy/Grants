import { expect, test } from '@playwright/test';
import { bar, card, field, listed, press, queueRows, rowOf, section, signIn, tab, title } from './helpers';

test.describe('queue', () => {
  test('goes from what has to start first to what has no date', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje');
    await expect(page.getByRole('region', { name: 'Kolejka' }).getByRole('heading', { level: 2 })).toHaveText([
      'Zacząć w ciągu tygodnia', 'Zacząć w ciągu miesiąca', 'Później', 'Nabór ciągły, od najwyżej ocenionych',
      'Termin nieznany, od najwyżej ocenionych'].map((name) => new RegExp(`^${name} \\d+$`)));
    await expect(queueRows(page).first()).toContainText('Szybka Ścieżka: Żywienie');
    await expect(queueRows(page).first()).toContainText('za mało czasu');
  });

  test('opens the first programme by itself, and another when it is chosen', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje');
    await expect(title(page)).toHaveText('Szybka Ścieżka: Żywienie');
    await expect(page).toHaveURL(/#\/kih\/decyzje\/OPP-8020-K$/);
    await rowOf(page, 'MedStart Północ').click();
    await expect(title(page)).toHaveText('MedStart Północ');
    await expect(title(page)).toBeFocused();
    await expect(rowOf(page, 'MedStart Północ')).toHaveAttribute('aria-current', 'true');
    await expect(page).toHaveURL(/#\/kih\/decyzje\/OPP-8004-K$/);
  });

  test('has a tab for the owner\'s consent and one for questions, each with a count', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje');
    await expect(tab(page, 'Do oceny')).toHaveAttribute('aria-pressed', 'true');
    await tab(page, 'Czeka na zgodę').click();
    await expect(rowOf(page, 'Most Zdrowia Berlin')).toBeVisible();
    await expect(title(page)).toHaveText(await queueRows(page).first().locator('strong').innerText());
    await tab(page, 'Pytania').click();
    await expect(rowOf(page, 'Kredyty chmurowe dla zdrowia')).toBeVisible();
  });

  test('the three tabs stand in one line beside the card, in line with the questions', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje');
    await expect(bar(page)).toBeVisible();
    for (const width of [700, 1024, 1100, 1200, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const tabs = page.getByRole('region', { name: 'Kolejka' }).locator('.tabs');
      expect((await tabs.boundingBox())?.height, `${width} px`).toBe(44);
      expect(await tabs.evaluate((all) => all.scrollWidth - all.clientWidth), `${width} px`).toBe(0);
    }
  });

  test('says so when nothing waits', async ({ page }) => {
    await signIn(page, 'owner', '#/senior/decyzje');
    await tab(page, 'Pytania').click();
    await expect(page.getByRole('heading', { name: 'Brak otwartych pytań' })).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });
});

test('the last one decided: the queue says that it is done, and how much was done today', async ({ page }) => {
  let decided = false;
  await page.route('**/rest/v1/rpc/items*', async (route) => {
    const response = await route.fetch();
    const rows = await response.json() as { key: string; state: string | null; decided_at: string | null }[];
    const left = rows.filter((row) => ['OPP-8022-K', 'OPP-8014-K'].includes(row.key)); // the other one is filed, and was moved on today
    if (decided) for (const row of left) Object.assign(row, { state: row.state === 'ocena' ? 'obserwujemy' : row.state, decided_at: new Date().toISOString() });
    await route.fulfill({ response, json: left });
  });
  await page.route('**/rest/v1/rpc/decide*', (route) => { decided = true; return route.fulfill({ json: 1 }); });
  await signIn(page, 'member', '#/kih/decyzje');
  await expect(title(page)).toHaveText('Granty na Dane Medyczne');
  await press(page, 'Tak');
  await press(page, 'Obserwujemy');
  await expect(page.getByRole('heading', { name: 'Wszystko ocenione' })).toBeFocused();
  await expect(page.getByText('Dziś ocenione: 1')).toBeVisible();
  await expect(page.getByText('obserwujemy 1')).toBeVisible();
});

test('an emptied queue leads the owner on to what still waits for them', async ({ page }) => {
  await page.route('**/rest/v1/rpc/items*', async (route) => {
    const response = await route.fetch(), rows = await response.json() as { state: string | null }[];
    await route.fulfill({ response, json: rows.filter((row) => row.state !== 'ocena') });
  });
  await signIn(page, 'owner', '#/kih/decyzje');
  await expect(page.getByRole('heading', { name: 'Wszystko ocenione' })).toBeVisible();
  await page.getByRole('button', { name: /^Czekają na Twoją zgodę: \d+$/ }).click();
  await expect(tab(page, 'Twoja zgoda')).toHaveAttribute('aria-pressed', 'true');
  await expect(title(page)).toBeFocused();
});

test.describe('card', () => {
  test('shows everything needed to decide', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8001-K');
    await expect(title(page)).toHaveText('Zdrowie w Kodzie 2027');
    await expect(card(page)).toContainText('Fundacja Cyfrowe Zdrowie, grant B+R, Polska');
    await expect(card(page)).toContainText('Finansuje rozwój narzędzi AI dla dietetyków');
    await expect(field(page, 'Termin')).toHaveText(/^\d{1,2} \p{L}{3} \d{4}, za 19 dni$/u);
    await expect(field(page, 'Kwota')).toHaveText('do 400 tys. zł');
    await expect(field(page, 'Praca (szac.)'), 'Claude has worked it out').toHaveText(/^12 dni, zacząć do \d{1,2} \p{L}{3}$/u);
    await expect(field(page, 'Wkład własny')).toHaveText('min. 20%');
    await expect(section(page, 'Kto może')).toContainText('Mikro i małe firmy z gotowym prototypem');
    await expect(field(page, 'Rodzaj pomocy')).toHaveText('pomoc de minimis');
    await expect(field(page, 'Ocena Claude')).toHaveText('tak');
    for (const [name, points] of [['Dopasowanie', 5], ['Wartość', 4], ['Szansa', 3]]) await expect(field(page, String(name))).toHaveText(`${points} z 5`);
    await expect(field(page, 'Sprawdzone')).toHaveText(/^u operatora, /);
    await expect(listed(page, 'Co blokuje')).toHaveText(['Trzeba opisać wyniki pilotażu z co najmniej jedną placówką']);
    await expect(listed(page, 'Czego nie wiemy')).toHaveText(['Czy limit de minimis wystarczy na całą kwotę']);
    await expect(listed(page, 'Wcześniejsze zgłoszenia')).toHaveText([/^poprzednia edycja, .+: odrzucone$/]);
  });

  test('says when a call opens, what we would take on and what comes first, for a programme where it is known', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8005-K');
    await expect(field(page, 'Termin')).toContainText(/nabór rusza \d{1,2} \p{L}{3} \d{4}/u);
    await expect(field(page, 'Konsorcjum')).toHaveText('wymagany partner z innego kraju');
    await expect(field(page, 'TRL')).toHaveText('TRL 4–7');
    await expect(listed(page, 'Zobowiązania i wykluczenia')).toHaveText(['Trwałość projektu przez 3 lata',
      'Bez pomocy dla firm w trudnej sytuacji finansowej']);
    await expect(section(page, 'Następny krok')).toContainText('Napisać do trzech klinik w Czechach');
    await rowOf(page, 'MedStart Północ').click();
    await expect(title(page)).toHaveText('MedStart Północ');
    for (const name of ['Zobowiązania i wykluczenia', 'Następny krok']) await expect(card(page).getByRole('heading', { name })).toHaveCount(0);
    await expect(field(page, 'Konsorcjum')).toHaveCount(0);
  });

  test('leads to the operator in a new tab, and to the rules when there are any', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8001-K');
    const link = card(page).getByRole('link', { name: 'Strona naboru' });
    await expect(link).toHaveAttribute('href', 'https://example.test/opp-8001');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(card(page).getByRole('link', { name: 'Regulamin' })).toHaveAttribute('href', /regulamin\.pdf$/);
    await rowOf(page, 'MedStart Północ').click();
    await expect(title(page)).toHaveText('MedStart Północ');
    await expect(card(page).getByRole('link', { name: 'Regulamin' })).toHaveCount(0);
  });

  test('a bare programme says what is missing instead of leaving holes', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8038-K');
    await expect(title(page)).toHaveText('Nabór usłyszany na konferencji');
    await expect(card(page).getByText('nie podano', { exact: true })).toHaveCount(6);
    await expect(listed(page, 'Czego nie wiemy')).toHaveText(['Termin', 'Kwota', 'Nakład pracy', 'Wkład własny', 'Kto może', 'Rodzaj pomocy']);
    await expect(card(page).getByRole('link')).toHaveCount(0);
    await expect(card(page)).not.toContainText('null');
    await expect(field(page, 'Ocena Claude')).toHaveText('do sprawdzenia');
    await expect(field(page, 'Dopasowanie')).toHaveCount(0);
  });

  test('a deadline known only in words is shown in words', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8055-K');
    await expect(field(page, 'Termin')).toHaveText('nabór jeszcze nie ruszył');
    await expect(field(page, 'O terminie')).toHaveText('Nabór ma ruszyć wiosną, dzień poda operator.');
    await expect(listed(page, 'Czego nie wiemy')).toHaveText(['Termin', 'Kwota', 'Nakład pracy', 'Wkład własny', 'Kto może', 'Rodzaj pomocy', 'Prawa IP', 'TRL']);
    await rowOf(page, 'Fundusz Wdrożeń w Przychodniach').click();
    await expect(field(page, 'O terminie')).toHaveText('Wnioski do godz. 12.00.');
    await expect(listed(page, 'Co blokuje')).toHaveCount(2);
    await expect(field(page, 'Dopasowanie')).toHaveText('4 z 5');
    await expect(field(page, 'Szansa')).toHaveText('3 z 5');
    await expect(field(page, 'Wartość')).toHaveCount(0);
    await expect(listed(page, 'Wcześniejsze zgłoszenia')).toHaveText(['Złożone w 2025 r. w pierwszym naborze, bez odpowiedzi.']);
  });
});

test.describe('shared link', () => {
  test('opens a programme already turned down, on every screen', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OPP-8016-K');
    await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toHaveText('Eksport Usług Medycznych');
    await page.goto('/#/kih/decyzje/OPP-8016-K');
    await expect(title(page)).toHaveText('Eksport Usług Medycznych');
    await expect(page.locator('.row[aria-current]')).toHaveCount(0);
  });

  test('opens the tab the programme waits in', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8010-K');
    await expect(tab(page, 'Czeka na zgodę')).toHaveAttribute('aria-pressed', 'true');
    await expect(rowOf(page, 'Stypendium Założyciele Jutra')).toHaveAttribute('aria-current', 'true');
  });

  test('a link sent before the programme got its number still opens it', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OWN-0900');
    await expect(title(page)).toHaveText('Stypendium Założyciele Jutra');
    await expect(page).toHaveURL(/#\/kih\/programy\/OPP-8010-K$/);
  });

  test('an unknown programme and one in a project the reader cannot see look the same', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy/OPP-9999-K');
    await expect(page.getByRole('dialog')).toContainText('Nie ma takiego programu w tym projekcie.');
    await page.getByRole('button', { name: 'Wróć' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto('/#/senior/decyzje/OPP-8047-L');
    await expect(card(page)).toContainText('Nie ma takiego programu w tym projekcie.');
  });

  test('an application shows what there is to know about an application', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku/APP-8002');
    await expect(title(page)).toHaveText('Sieć Aniołów Zdrowia');
    await expect(field(page, 'Następny krok')).toHaveText('Czekamy na zaproszenie do rozmowy');
    await expect(card(page)).not.toContainText('nie podano');
    await expect(card(page).getByRole('heading', { name: 'Czego nie wiemy' })).toHaveCount(0);
  });
});

test.describe('opinions and history', () => {
  test('shows what people wrote and what Claude answered', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8001-K');
    await expect(card(page).getByText('Pasuje tematem. Pilotaż mamy, ale trzeba go spisać.')).toBeVisible();
    await rowOf(page, 'Telemedycyna w Szkołach').click();
    await expect(card(page).locator('.talk')).toContainText(/Claude wczoraj Tak\. Regulamin mówi/);
  });

  test('adds an opinion, and keeps a half-typed one while looking at another programme', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8034-K');
    const opinion = card(page).getByLabel('Twoja opinia');
    await opinion.fill('Nie zużywa limitu, więc');
    await rowOf(page, 'MedStart Północ').click();
    await expect(opinion).toHaveValue('');
    await rowOf(page, 'Program Partnerski Nimbus').click();
    await expect(opinion).toHaveValue('Nie zużywa limitu, więc');
    await opinion.fill('Nie zużywa limitu, więc warto.');
    await opinion.press('Enter');
    await expect(card(page).locator('.talk')).toContainText(/Członkini \(lokalnie\) dziś Nie zużywa limitu, więc warto\./);
    await expect(opinion).toHaveValue('');
  });

  test('keeps the opinion in its field when it could not be saved', async ({ page }) => {
    await signIn(page, 'member', '#/kih/decyzje/OPP-8024-K');
    await page.route('**/rest/v1/rpc/add_opinion*', (route) => route.abort());
    const opinion = card(page).getByLabel('Twoja opinia');
    await opinion.fill('Przyda się');
    await opinion.press('Enter');
    await expect(card(page).getByText('Brak połączenia. Nic nie zostało zapisane.')).toBeVisible();
    await expect(opinion).toHaveValue('Przyda się');
  });
});
