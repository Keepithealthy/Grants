import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bar, card, inReach, line, message, panel, press, signIn, state } from './helpers';

const names = (page: Page) => page.locator('tbody .name');
const tick = (page: Page, name: string) => page.getByLabel(`Zaznacz: ${name}`);
const search = (page: Page, text: string) => page.getByLabel('Szukaj').fill(text);

test.describe('searching', () => {
  test('finds without Polish letters, by name or operator, and keeps the search while a card is open', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await search(page, 'pilotaz zielonogorz');
    await expect(names(page)).toHaveText(['Pilotaż Miasto Zdrowia']);
    await names(page).first().click();
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Pilotaż Miasto Zdrowia');
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(names(page)).toHaveText(['Pilotaż Miasto Zdrowia']);
    await expect(names(page).first()).toBeFocused();
  });

  test('filters by each of the ten states and by kind', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(page.getByRole('group', { name: 'Stan' }).getByRole('button')).toHaveText(['Wszystkie', 'Do oceny', 'Czeka na zgodę',
      'Pytania', 'W toku', 'Zakończone', 'Obserwujemy', 'Odpuszczone', 'Nie dla nas', 'Minął', 'Odrzucone przez Claude']
      .map((name) => new RegExp(`^${name} \\d+$`)));
    await state(page, 'Obserwujemy').click();
    await expect(line(page, 'Horyzont Prewencji')).toContainText('Obserwujemy, wstępnie Claude');
    await state(page, 'Wszystkie').click();
    await page.getByLabel('Rodzaj').selectOption({ label: 'Pożyczka' });
    await expect(names(page)).toHaveText(['Pożyczka Rozwój Cyfrowy']);
  });

  test('counts what is found in every state', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await search(page, 'podgorze');
    await expect(state(page, 'Wszystkie')).toHaveText('Wszystkie 0');
    await expect(state(page, 'Odrzucone przez Claude')).toHaveText('Odrzucone przez Claude 1');
    await search(page, 'pilotaz zielonogorz');
    await expect(state(page, 'Wszystkie')).toHaveText('Wszystkie 1');
  });

  test('the whole line opens the programme, its box only ticks it', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await tick(page, 'Naukowiec w Firmie').click();
    await expect(panel(page)).toHaveCount(0);
    await line(page, 'Naukowiec w Firmie').getByRole('cell').nth(3).click();
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Naukowiec w Firmie');
    await page.mouse.click(300, 400); // beside the card
    await expect(panel(page)).toHaveCount(0);
    await expect(tick(page, 'Naukowiec w Firmie')).toBeChecked();
  });

  for (const view of ['programy', 'w-toku']) {
    test(`a long name can be read to its end in ${view}`, async ({ page }) => {
      const long = 'Wdrożenie rozwiązań cyfrowych w ochronie zdrowia, III nabór';
      await page.route('**/rest/v1/rpc/items*', async (route) => {
        const response = await route.fetch(), rows = await response.json() as { title: string }[];
        await route.fulfill({ response, json: rows.map((row) => ({ ...row, title: long })) });
      });
      await signIn(page, 'member', `#/kih/${view}`);
      await expect(names(page).first()).toHaveText(long);
      expect(await names(page).evaluateAll((all) => all.filter((name) => name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight).length)).toBe(0);
    });
  }

  test('puts what can still be filed first and what has passed last', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(names(page).first()).toHaveText('Akcelerator HealthHub Zima');
    await expect(names(page).last()).toHaveText('Mikrogranty dla Dietetyki');
    await expect(line(page, 'Mikrogranty dla Dietetyki')).toContainText(/minął \d/);
  });

  test('finds what we have filed as well, without asking for it apart', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await search(page, 'aniolow');
    await expect(names(page)).toHaveText(['Sieć Aniołów Zdrowia']);
    await expect(tick(page, 'Sieć Aniołów Zdrowia')).toBeDisabled();
  });

  test('says when a state is empty, without speaking of a search nobody has made', async ({ page }) => {
    let decided = false;
    await page.route('**/rest/v1/rpc/items*', async (route) => {
      const response = await route.fetch(), rows = await response.json() as { state: string }[];
      if (decided) for (const row of rows) if (row.state === 'minal') row.state = 'nie_dla_nas';
      await route.fulfill({ response, json: rows });
    });
    await signIn(page, 'member', '#/kih/programy');
    await state(page, 'Minął').click();
    await expect(names(page).first()).toBeVisible();
    decided = true;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByRole('heading', { name: 'Nic tu nie ma' })).toBeVisible();
    await page.getByRole('button', { name: /^Nie dla nas: \d+$/ }).click();
    await expect(names(page).first()).toBeVisible();
  });

  test('says when nothing fits, and where it is when it is somewhere else', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await search(page, 'nie ma takiego');
    await expect(page.getByRole('heading', { name: 'Nic nie znaleźliśmy' })).toBeVisible();
    await expect(page.getByText('Zmień słowo. Nowy program możesz dodać ręcznie.')).toBeVisible();
    await state(page, 'Obserwujemy').click();
    await search(page, 'mikrogranty');
    await page.getByRole('button', { name: 'Zakończone: 1' }).click();
    await expect(names(page)).toHaveText(['Mikrogranty dla Dietetyki']);
    await state(page, 'Wszystkie').click();
    await search(page, 'podgorze');
    await expect(page.getByRole('heading', { name: 'Tu nic nie pasuje' })).toBeVisible();
    await page.getByRole('button', { name: 'Odrzucone przez Claude: 1' }).click();
    await expect(names(page)).toHaveText(['Inkubator Podgórze Start']);
    await search(page, 'fundusz');
    await state(page, 'Wszystkie').click();
    await expect(page.getByText(/^Pasuje też do odrzuconych przez Claude: \d+\. Pokaż$/)).toBeVisible();
    await page.getByRole('button', { name: 'Pokaż' }).click();
    await expect(names(page).first()).toBeVisible();
    await expect(state(page, 'Odrzucone przez Claude')).toHaveAttribute('aria-pressed', 'true');
  });

  test('is still there after a look at another screen, and each project has its own', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/programy');
    await search(page, 'zdrow');
    await state(page, 'Do oceny').click();
    const found = await names(page).allInnerTexts();
    await page.getByRole('link', { name: 'Terminy' }).click();
    await page.getByRole('link', { name: 'Programy' }).click();
    await expect(page.getByLabel('Szukaj')).toHaveValue('zdrow');
    await expect(state(page, 'Do oceny')).toHaveAttribute('aria-pressed', 'true');
    await expect(names(page)).toHaveText(found);
    await page.getByLabel('Projekt').selectOption('senior');
    await expect(page.getByLabel('Szukaj')).toHaveValue('');
  });

  test('one card after another, in the order of the list, also when a decided one has left it', async ({ page }) => {
    await page.route('**/rest/v1/rpc/decide*', (route) => route.fulfill({ json: 1 }));
    await signIn(page, 'member', '#/kih/programy');
    await state(page, 'Do oceny').click();
    const [one, two, three] = await names(page).allInnerTexts() as [string, string, string];
    const opened = panel(page).getByRole('heading', { level: 2 });
    await names(page).first().click();
    await expect(panel(page).getByRole('button', { name: 'Poprzedni program' })).toBeDisabled();
    await expect(panel(page).getByText(/^1 z \d+$/)).toBeVisible();
    await page.keyboard.press('j');
    await expect(opened).toHaveText(two);
    await expect(opened).toBeFocused();

    await page.route('**/rest/v1/rpc/items*', async (route) => { // as if the second one had been decided
      const response = await route.fetch(), rows = await response.json() as { title: string; state: string }[];
      for (const row of rows) if (row.title === two) row.state = 'obserwujemy';
      await route.fulfill({ response, json: rows });
    });
    await press(page, 'Tak');
    await press(page, 'Obserwujemy');
    await expect(names(page).filter({ hasText: two })).toHaveCount(0);
    await expect(opened).toHaveText(two);
    await page.keyboard.press('j');
    await expect(opened).toHaveText(three);
    await page.keyboard.press('k');
    await expect(opened).toHaveText(one);
    await page.keyboard.press('Escape');
    await expect(names(page).first()).toBeFocused();
  });
});

test('what is said about the last decision stands in the bar above the card, and nothing in the card moves for it', async ({ page }) => {
  await page.route('**/rest/v1/rpc/decide*', (route) => route.fulfill({ json: 1 }));
  await page.clock.install();
  await signIn(page, 'member', '#/kih/programy');
  await state(page, 'Do oceny').click();
  const [one, two] = await names(page).allInnerTexts() as [string, string];
  await names(page).first().click();
  const opened = panel(page).getByRole('heading', { level: 2 });
  const place = async () => { await opened.click({ trial: true }); return (await opened.boundingBox())?.y; }; // once it stands still
  const before = await place();
  await press(page, 'Tak');
  await press(page, 'Obserwujemy');
  await expect(message(page)).toContainText(`${one}: obserwujemy`);
  await page.keyboard.press('j');
  await expect(opened).toHaveText(two);
  await expect(message(page)).toContainText(`${one}: obserwujemy`);
  await expect(card(page).locator('.toast'), 'it is not about this programme').toHaveCount(0);
  await inReach(panel(page).locator('.panel-bar'));
  expect(await place()).toBe(before);
  await page.clock.runFor('00:11');
  await expect(message(page)).toHaveCount(0);
  expect(await place()).toBe(before);
});

for (const width of [1440, 1280, 1024, 768]) {
  test(`every state is on the screen in a window ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route('**/rest/v1/rpc/items*', async (route) => { // as many of them as there are in real life
      const response = await route.fetch(), rows = await response.json() as { key: string; state: string }[];
      const more = rows.flatMap((row) => (row.state === 'odrzucone_claude' || row.state === 'zakonczone'
        ? Array.from({ length: 120 }, (_, i) => ({ ...row, key: `${row.key}-${i}` })) : [row]));
      await route.fulfill({ response, json: more });
    });
    await signIn(page, 'owner', '#/kih/programy');
    const states = page.getByRole('group', { name: 'Stan' }).getByRole('button');
    await expect(states).toHaveCount(11);
    for (const one of await states.all()) await expect(one).toBeInViewport({ ratio: 1 });
  });
}

test('a tablet gives the reason more room than the kind, and all of them begin in one place', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await signIn(page, 'member', '#/kih/programy');
  await state(page, 'Odrzucone przez Claude').click();
  const width = async (text: string) => (await line(page, 'Inkubator Podgórze Start').locator('td', { hasText: text }).boundingBox())?.width ?? 0;
  expect(await width('Siedziba i praca na Podkarpaciu')).toBeGreaterThan(await width('do 100 tys. zł'));
  const starts = await page.locator('tbody td:nth-child(3)').evaluateAll((all) => all.map((cell) => cell.getBoundingClientRect().left));
  expect(new Set(starts).size).toBe(1);
});

test.describe('deciding many at once', () => {
  test('one reason for three, one Cofnij for all of them', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    const three = ['Bon na bezpieczeństwo danych', 'Nagroda Cyfrowy Pacjent', 'Dostępne Aplikacje'];
    for (const name of three) await tick(page, name).check();
    await expect(page.getByText('Zaznaczone: 3')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nie dla nas', exact: true })).toBeDisabled(); // not before a reason is chosen
    await page.getByLabel('Powód').selectOption('Inny region');
    await page.getByRole('button', { name: 'Nie dla nas', exact: true }).click();
    await expect(message(page)).toContainText('3 programy: nie dla nas, inny region');
    for (const name of three) await expect(line(page, name)).toContainText('Nie dla nas');
    await expect(page.getByText('Zaznaczone:')).toHaveCount(0);
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(message(page)).toContainText('3 programy: cofnięto');
    for (const name of three) await expect(line(page, name)).toContainText('Do oceny');
    await expect(page.getByText('Zaznaczone: 3'), 'whoever chose the wrong reason has only the reason to choose again').toBeVisible();
  });

  test('what Claude turned down can be brought back together, or confirmed', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await state(page, 'Odrzucone przez Claude').click();
    await tick(page, 'Zielona Energia dla Wsi').check();
    await tick(page, 'Inkubator Podgórze Start').check();
    await expect(page.getByLabel('Powód')).toHaveCount(0);
    await expect(page.getByRole('columnheader').last()).toHaveText('Powód');
    await expect(line(page, 'Inkubator Podgórze Start'), 'nobody has to open it to learn why').toContainText('Siedziba i praca na Podkarpaciu');
    await page.getByRole('button', { name: 'Przywróć do oceny' }).click();
    await expect(message(page)).toContainText('2 programy: z powrotem do oceny');
    await expect(tick(page, 'Zielona Energia dla Wsi')).toHaveCount(0);
    await tick(page, 'Dopłaty do szkoleń produkcyjnych').check();
    await page.getByRole('button', { name: 'Potwierdź' }).click();
    await expect(message(page)).toContainText('Dopłaty do szkoleń produkcyjnych: nie dla nas, zgodnie z oceną Claude');
    await page.goto('/#/kih/decyzje');
    await expect(page.locator('.row', { hasText: 'Zielona Energia dla Wsi' })).toBeVisible();
  });

  test('what we take and what is finished cannot be ticked; a search keeps the ticks, another state clears them', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(tick(page, 'Akcelerator Klinika Jutra')).toBeDisabled();
    await expect(tick(page, 'Mikrogranty dla Dietetyki')).toBeDisabled();
    await page.getByLabel('Zaznacz wszystkie').check();
    await expect(tick(page, 'Akcelerator Klinika Jutra')).not.toBeChecked();
    await expect(tick(page, 'Naukowiec w Firmie')).toBeChecked();
    await page.getByRole('button', { name: 'Odznacz' }).click();
    await tick(page, 'Naukowiec w Firmie').check();
    await search(page, 'dostepne');
    await tick(page, 'Dostępne Aplikacje').check();
    await expect(page.getByText('Zaznaczone: 2, poza listą: 1')).toBeVisible();
    await search(page, '');
    await expect(tick(page, 'Naukowiec w Firmie')).toBeChecked();
    await expect(page.getByText('Zaznaczone: 2')).toBeVisible();
    await state(page, 'Do oceny').click();
    await expect(page.getByText('Zaznaczone:')).toHaveCount(0);
  });

  test('with Shift everything between two of them is ticked, and unticked', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await state(page, 'Do oceny').click();
    const boxes = page.locator('tbody').getByRole('checkbox');
    await boxes.nth(1).click();
    await boxes.nth(5).click({ modifiers: ['Shift'] });
    await expect(page.getByText('Zaznaczone: 5')).toBeVisible();
    await boxes.nth(3).click({ modifiers: ['Shift'] });
    await expect(page.getByText('Zaznaczone: 2')).toBeVisible();
  });

  test('more than twenty at once have to be pressed twice', async ({ page }) => {
    const sent: { p_keys: string[]; p_to: string; p_reason: string }[] = [];
    let lost = true;
    await page.route('**/rest/v1/rpc/decide*', (route) => {
      if (lost) return route.abort();
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: 1 });
    });
    await signIn(page, 'member', '#/kih/programy');
    await state(page, 'Do oceny').click();
    await page.getByLabel('Zaznacz wszystkie').check();
    const many = await names(page).count();
    expect(many).toBeGreaterThan(20);
    const bulk = page.getByRole('region', { name: 'Zaznaczone programy' });
    await bulk.getByLabel('Powód').selectOption('Inny region');
    const no = bulk.getByRole('button', { name: 'Nie dla nas' });
    await no.click();
    await expect(bulk).toContainText(new RegExp(`^${many} program(y|ów): nie dla nas, inny region\\?`));
    await expect(bulk.getByRole('button', { name: 'Tak, zapisz' })).toBeFocused();
    await bulk.getByRole('button', { name: 'Anuluj' }).click();
    await expect(bulk).toContainText(`Zaznaczone: ${many}`);
    await expect(no).toBeFocused();
    // Neither the second half of a double click nor Enter held too long is an answer.
    await page.keyboard.down('Enter');
    await expect(bulk.getByRole('button', { name: 'Tak, zapisz' })).toBeFocused();
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(bulk.getByRole('button', { name: 'Tak, zapisz' })).toBeVisible();
    await page.waitForTimeout(500);
    await bulk.getByRole('button', { name: 'Anuluj' }).click();
    await no.dblclick({ delay: 30 });
    await bulk.getByRole('button', { name: 'Tak, zapisz' }).press('Enter');
    await expect(message(page)).toContainText('Brak połączenia');
    await expect(no, 'what was lost can be pressed again').toBeFocused();
    await expect(bulk).toContainText(`Zaznaczone: ${many}`);
    await inReach(bulk);
    lost = false;
    await no.press('Enter');
    await bulk.getByRole('button', { name: 'Tak, zapisz' }).press('Enter');
    await expect(message(page)).toContainText(new RegExp(`^${many} program(y|ów): nie dla nas, inny region`));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ p_to: 'nie', p_reason: 'Inny region' });
    expect(sent[0]?.p_keys).toHaveLength(many);
  });

  test('somebody else was faster: nothing is saved, the changed one is named, the rest stays ticked', async ({ page, browser }) => {
    await signIn(page, 'member', '#/kih/programy');
    await tick(page, 'Partnerstwa Szpitalne').check();
    await tick(page, 'Naukowiec w Firmie').check();
    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner', '#/kih/programy/OPP-8032-K');
    await press(owner, 'Tak');
    await press(owner, 'Odpuszczamy');
    await expect(bar(owner)).toContainText('Odpuszczone');
    await page.getByRole('button', { name: 'Obserwujemy', exact: true }).click();
    await expect(message(page)).toContainText('Nic nie zostało zapisane. Ktoś właśnie zmienił: Partnerstwa Szpitalne.');
    await expect(line(page, 'Partnerstwa Szpitalne')).toContainText('Odpuszczone');
    await expect(page.getByText('Zaznaczone: 1')).toBeVisible();
    await expect(tick(page, 'Naukowiec w Firmie')).toBeChecked();
    await page.getByRole('button', { name: 'Odznacz' }).click();
    await expect(tick(page, 'Naukowiec w Firmie')).not.toBeChecked();
  });
});
