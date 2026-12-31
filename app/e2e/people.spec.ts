import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ACCOUNTS, access, bar, fillSignIn, menu, message, openAccess, personRow, press, signIn, signOut } from './helpers';

interface Person { name: string; email: string }
/** Whoever is invited stays on the list until the next reset, so each has a name and an address of their own. */
function somebody(): Person {
  const n = Date.now();
  return { name: `Nowa Osoba ${n}`, email: `nowa-${n}@local.test` };
}
const KIH = 'KIH i Dr Kiwi', SENIOR = 'Projekt senioralny';

/** The owner has the list open. Returns the link, with its window still open. */
async function invite(page: Page, { name, email }: Person): Promise<string> {
  await access(page).getByRole('button', { name: 'Dodaj osobę' }).click();
  const form = page.getByRole('dialog', { name: 'Dodaj osobę' });
  await form.getByLabel('Imię i nazwisko').fill(name);
  await form.getByLabel('Adres e-mail').fill(email);
  await form.getByLabel(KIH).check();
  await form.getByRole('button', { name: 'Utwórz link' }).click();
  return linkOf(page, name);
}
const linkOf = (page: Page, name: string, label = 'Zaproszenie') => page.getByRole('dialog', { name: `Link dla: ${name}` }).getByLabel(label).inputValue();
const done = (page: Page) => page.getByRole('button', { name: 'Gotowe' }).click();

const secret = (page: Page) => page.getByLabel('Hasło, co najmniej 12 znaków');
async function choosePassword(page: Page, password: string) {
  await secret(page).fill(password);
  await page.getByRole('button', { name: 'Ustaw i wejdź' }).click();
}
/** What the browser does when somebody comes back to a window that has been in sight all the time. */
const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

test.describe('who sees what', () => {
  test('is for the owner only, who is on the list and cannot lose anything there', async ({ page }) => {
    await signIn(page, 'member');
    await page.getByRole('button', { name: /^Konto: / }).click();
    await expect(page.getByRole('button', { name: 'Skróty klawiszowe' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dostęp', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Wyloguj' }).click();
    await signIn(page, 'owner');
    await openAccess(page);
    await expect(access(page).getByRole('heading', { name: 'Dostęp' })).toBeFocused();
    await expect(personRow(page, ACCOUNTS.owner.name)).toContainText('(Ty)');
    await expect(personRow(page, ACCOUNTS.owner.name).getByRole('checkbox')).toHaveCount(0);
    await expect(personRow(page, ACCOUNTS.member.name).getByLabel(KIH)).toBeChecked();
    await expect(personRow(page, ACCOUNTS.member.name).getByLabel(SENIOR)).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expect(access(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Konto: / })).toBeFocused();
  });

  test('changes with one tick and with Cofnij, also while that person is at work', async ({ page, browser }) => {
    const { name } = ACCOUNTS.member;
    const theirs = await (await browser.newContext()).newPage();
    await signIn(theirs, 'member', '#/kih/programy');
    await expect(theirs.getByLabel('Projekt', { exact: true })).toHaveCount(0);
    await signIn(page, 'owner', '#/kih/decyzje');
    await openAccess(page);
    const senior = personRow(page, name).getByLabel(SENIOR);
    await senior.check();
    await expect(message(page)).toHaveText(new RegExp(`^${name.replace(/[()]/g, '\\$&')}: widzi teraz ${SENIOR}Cofnij$`));
    await expect(senior).toBeChecked();
    await comeBack(theirs);
    await theirs.getByLabel('Projekt', { exact: true }).selectOption({ label: SENIOR });
    await menu(theirs).getByRole('link', { name: 'Decyzje' }).click();
    await expect(bar(theirs)).toBeVisible();

    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(message(page)).toContainText(`${name}: nie widzi już Projektu senioralnego`);
    await expect(message(page).getByRole('button')).toHaveCount(0);
    await expect(senior).not.toBeChecked();
    // Nothing tells them; the next thing they do there does.
    await press(theirs, 'Nie wiem');
    await theirs.getByLabel('Co Claude ma sprawdzić?').fill('Czy zdążymy?');
    await theirs.getByRole('button', { name: 'Przekaż Claude' }).click();
    await expect(theirs).toHaveURL(/#\/kih\/decyzje/);
    await expect(theirs.getByLabel('Projekt', { exact: true })).toHaveCount(0);
  });

  test('is not changed by the second half of a double click that led back to the list', async ({ page }) => {
    let changes = 0;
    await page.route('**/rest/v1/rpc/set_access*', (route) => { changes += 1; return route.abort(); });
    await signIn(page, 'owner');
    await openAccess(page);
    await invite(page, somebody());
    await page.getByRole('button', { name: 'Gotowe' }).dblclick();
    await expect(access(page)).toBeVisible();
    for (const how of ['nowy link', 'Dodaj osobę']) { // the list is as long as it will be, so the buttons stand elsewhere
      await access(page).getByRole('button', { name: how }).last().click();
      await page.getByRole('button', { name: how === 'nowy link' ? 'Gotowe' : 'Anuluj' }).dblclick();
      await expect(access(page)).toBeVisible();
    }
    expect(changes).toBe(0);
  });

  test('stays as it was saved, also when the list cannot be read again', async ({ page }) => {
    await signIn(page, 'owner');
    await openAccess(page);
    await page.route('**/rest/v1/rpc/access*', (route) => route.abort());
    const senior = personRow(page, ACCOUNTS.member.name).getByLabel(SENIOR);
    await senior.focus();
    await page.keyboard.press('Space');
    await expect(message(page)).toContainText(`widzi teraz ${SENIOR}`);
    await expect(senior).toBeChecked();
    await page.unroute('**/rest/v1/rpc/access*');
    await message(page).getByRole('button', { name: 'Cofnij' }).press('Enter');
    await expect(message(page)).toContainText('nie widzi już');
    await expect(senior).not.toBeChecked();
    await expect(senior, 'whoever works from the keyboard goes on from there').toBeFocused();
  });

  test('a tick that could not be saved goes back', async ({ page }) => {
    await signIn(page, 'owner');
    await openAccess(page);
    await page.route('**/rest/v1/rpc/set_access*', (route) => route.abort());
    const senior = personRow(page, ACCOUNTS.member.name).getByLabel(SENIOR);
    await senior.click();
    await expect(message(page)).toContainText(`${ACCOUNTS.member.name}: brak połączenia.`);
    await expect(senior).not.toBeChecked();
    await page.unroute('**/rest/v1/rpc/set_access*');
    await message(page).getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(message(page)).toContainText(`widzi teraz ${SENIOR}`);
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(senior).not.toBeChecked();
  });

  test('says what is left with nobody to look after it', async ({ page }) => {
    const person = somebody();
    await signIn(page, 'owner', '#/kih/w-toku');
    await expect(page.getByLabel('Prowadzi: Wizytówka Innowacji').locator('option:checked')).toHaveText(ACCOUNTS.member.name);
    await openAccess(page);
    await invite(page, person);
    await done(page);
    await access(page).getByRole('button', { name: 'Zamknij' }).click();
    await page.getByLabel('Prowadzi: Wizytówka Innowacji').selectOption({ label: person.name });
    await expect(message(page)).toContainText(`prowadzi ${person.name}`);
    await openAccess(page);
    const left = 'Prowadzi 1 program, którego nie widzi. Wskaż kogoś innego w „W toku”.';
    await expect(personRow(page, person.name)).not.toContainText(left);
    await personRow(page, person.name).getByLabel(KIH).uncheck();
    await expect(message(page)).toContainText(`${person.name}: nie widzi już ${KIH}`);
    await expect(personRow(page, person.name)).toContainText('bez dostępu');
    await expect(personRow(page, person.name)).toContainText(left);
    await access(page).getByRole('button', { name: 'Zamknij' }).click();
    await openAccess(page);
    await expect(personRow(page, person.name), 'for as long as it is true').toContainText(left);
    await access(page).getByRole('button', { name: 'Zamknij' }).click();
    await page.getByLabel('Prowadzi: Wizytówka Innowacji').selectOption({ label: ACCOUNTS.member.name });
    await expect(message(page)).toContainText(`prowadzi ${ACCOUNTS.member.name}`);
    await openAccess(page);
    await expect(personRow(page, person.name)).toContainText('bez dostępu');
    await expect(personRow(page, person.name)).not.toContainText(left);
  });
});

test.describe('somebody new', () => {
  test('gets a link, sets a password and is inside', async ({ page, context, browser }) => {
    const person = somebody();
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page, 'owner');
    await openAccess(page);
    const link = await invite(page, person);
    await expect(page.getByRole('dialog')).toContainText(`Zobaczy: ${KIH}`);
    await expect(page.getByRole('button', { name: 'Kopiuj link' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Skopiowano' })).toBeFocused();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
    await done(page);
    await expect(personRow(page, person.name)).toContainText(/zaproszenie ważne do \d{1,2} \p{L}{3}, nowy link/u);

    const theirs = await (await browser.newContext()).newPage();
    await theirs.goto(link);
    await expect(theirs.getByRole('heading', { name: 'Cześć, Nowa. Ustaw hasło' })).toBeVisible();
    await expect(secret(theirs)).toBeFocused();
    await expect(theirs.locator('main')).toContainText(person.email);
    await expect(theirs.locator('main')).toContainText(`Zobaczysz: ${KIH}.`);
    await choosePassword(theirs, 'za-krótkie');
    await expect(theirs.getByRole('alert')).toHaveText('Hasło musi mieć co najmniej 12 znaków. Teraz ma 10.');
    await expect(secret(theirs)).toBeFocused();
    await choosePassword(theirs, 'zupełnie-nowe-hasło');
    await expect(theirs.getByRole('button', { name: `Konto: ${person.name}` })).toBeVisible();
    expect(theirs.url(), 'the link is not left in the address').not.toContain('start');
    await theirs.reload();
    await expect(menu(theirs)).toBeVisible();
    await comeBack(page);
    await expect(personRow(page, person.name)).toContainText('ostatnio dziś, nowe hasło');

    await theirs.goto(link);
    await expect(theirs.getByRole('heading', { name: 'Ten link już nie działa' })).toBeVisible();
    await theirs.getByRole('button', { name: 'Otwórz Granty' }).click();
    await expect(menu(theirs)).toBeVisible();
  });

  test('has one link at a time, and one password', async ({ page, browser }) => {
    const person = somebody();
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); }); // some browsers refuse
    await signIn(page, 'owner');
    await openAccess(page);
    const first = await invite(page, person);
    await page.getByRole('button', { name: 'Kopiuj link' }).click();
    await expect(page.getByRole('alert')).toHaveText('Nie udało się skopiować. Link jest zaznaczony, skopiuj go ręcznie.');
    expect(await page.evaluate(() => window.getSelection()?.toString()), 'one key copies it').toBe(first);
    const dead = 'Poprzedni link już nie działa.';
    await expect(page.getByRole('dialog')).not.toContainText(dead);
    await done(page);
    await personRow(page, person.name).getByRole('button', { name: /^nowy link/ }).click();
    const second = await linkOf(page, person.name);
    await expect(page.getByRole('dialog')).toContainText(dead);
    await done(page);

    const theirs = await (await browser.newContext()).newPage();
    await theirs.goto(first);
    await expect(theirs.getByRole('heading', { name: 'Ten link już nie działa' })).toBeVisible();
    await theirs.goto(second);
    await choosePassword(theirs, 'pierwsze-hasło');
    await expect(menu(theirs)).toBeVisible();
    await signOut(theirs);

    await comeBack(page);
    await personRow(page, person.name).getByRole('button', { name: /^nowe hasło/ }).click();
    await theirs.goto(await linkOf(page, person.name, 'Link do nowego hasła'));
    await choosePassword(theirs, 'drugie-hasło');
    await expect(menu(theirs)).toBeVisible();
    await signOut(theirs);
    await fillSignIn(theirs, person.email, 'pierwsze-hasło');
    await expect(theirs.getByRole('alert')).toHaveText('Nie pasuje adres albo hasło.');
    await fillSignIn(theirs, person.email, 'drugie-hasło');
    await expect(menu(theirs)).toBeVisible();
  });

  test('is not added without a name, an address and a project, nor twice', async ({ page }) => {
    await signIn(page, 'owner');
    await openAccess(page);
    await access(page).getByRole('button', { name: 'Dodaj osobę' }).click();
    const form = page.getByRole('dialog', { name: 'Dodaj osobę' }), name = form.getByLabel('Imię i nazwisko'), email = form.getByLabel('Adres e-mail');
    await expect(name).toBeFocused();
    await form.getByRole('button', { name: 'Utwórz link' }).click();
    for (const says of ['Wpisz imię i nazwisko.', 'Wpisz adres e-mail.', 'Zaznacz przynajmniej jeden projekt.']) await expect(form).toContainText(says);
    await expect(name).toBeFocused();
    await name.fill('Ktoś Drugi');
    await form.getByLabel(SENIOR).check();
    for (const address of ['ktos.drugi', 'ktos@przyklad.test,', 'ktoś@przyklad.test']) { // the last two paste themselves easily
      await email.fill(address);
      await form.getByRole('button', { name: 'Utwórz link' }).click();
      await expect(form, address).toContainText('To nie jest adres e-mail.');
    }
    await expect(form).not.toContainText('Zaznacz przynajmniej jeden projekt.');
    await expect(email).toBeFocused();
    await email.fill(` ${ACCOUNTS.member.email.toUpperCase()} `);
    await form.getByRole('button', { name: 'Utwórz link' }).click();
    await expect(form.getByRole('alert')).toHaveText(`Ten adres już jest na liście: ${ACCOUNTS.member.name}.`);
    await page.keyboard.press('Escape');
    await expect(access(page).getByRole('heading', { name: 'Dostęp' })).toBeFocused();
    await expect(personRow(page, 'Ktoś Drugi')).toHaveCount(0);
  });

  test('gets in although the answer was lost on its way, and tries again without a connection', async ({ page, browser }) => {
    const person = somebody();
    await signIn(page, 'owner');
    await openAccess(page);
    const link = await invite(page, person);
    const theirs = await (await browser.newContext()).newPage();
    await theirs.route('**/functions/v1/start', (route) => route.abort());
    await theirs.goto(link);
    await expect(theirs.getByRole('alert')).toHaveText('Brak połączenia.');
    await theirs.unroute('**/functions/v1/start');
    await theirs.getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(secret(theirs)).toBeVisible();
    await theirs.route('**/functions/v1/start', async (route) => { await route.fetch(); await route.abort(); });
    await choosePassword(theirs, 'zupełnie-nowe-hasło');
    await expect(menu(theirs)).toBeVisible();
  });
});
