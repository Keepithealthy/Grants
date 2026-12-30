import { expect, test } from '@playwright/test';
import { ACCOUNTS, fillSignIn, menu, signIn, signOut } from './helpers';

test.describe('sign-in', () => {
  test('an unknown account cannot sign in at all', async ({ page }) => {
    await page.goto('/');
    await fillSignIn(page, 'nikt@local.test');
    await expect(page.getByText('Nie pasuje adres albo hasło.')).toBeVisible();
    await expect(menu(page)).toBeHidden();
  });

  test('an account that is not on the list is told so and shown nothing', async ({ page }) => {
    await page.goto('/');
    await fillSignIn(page, ACCOUNTS.stranger.email);
    await expect(page.getByText('To konto nie ma dostępu. Poproś Jana o dopisanie Twojego adresu.')).toBeVisible();
    await expect(menu(page)).toBeHidden();
  });

  test('signing out leads back to the sign-in screen', async ({ page }) => {
    await signIn(page, 'member');
    await expect(page.getByRole('button', { name: `Konto: ${ACCOUNTS.member.name}` })).toBeVisible();
    await signOut(page);
    await expect(page.getByLabel('Hasło')).toBeVisible();
    await expect(page.getByText('Sesja wygasła')).toHaveCount(0);
  });
});

test.describe('navigation', () => {
  test('each menu entry has its own address and heading, and both survive a reload and the back button', async ({ page }) => {
    await signIn(page, 'owner');
    for (const [name, address] of [['Terminy', 'terminy'], ['W toku', 'w-toku'], ['Programy', 'programy'], ['Decyzje', 'decyzje']]) {
      await menu(page).getByRole('link', { name }).click();
      await expect(page).toHaveURL(new RegExp(`#/kih/${address}`));
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name as string);
      await expect(menu(page).getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
    }
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Programy');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Programy');
  });

  test('the owner changes the project and sees how many programmes wait in it', async ({ page }) => {
    await signIn(page, 'owner');
    const project = page.getByLabel('Projekt');
    await expect(project.locator('option')).toHaveText(['KIH i Dr Kiwi', 'Projekt senioralny']);
    await expect(menu(page).getByRole('link', { name: 'Decyzje' })).toHaveAccessibleName(/^Decyzje \d+ do decyzji$/);
    await menu(page).getByRole('link', { name: 'Programy' }).click();
    await project.selectOption({ label: 'Projekt senioralny' });
    await expect(page).toHaveURL(/#\/senior\/programy$/);
  });

  test('a tab, the history and a bookmark are called after what is open', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/terminy');
    await expect(page).toHaveTitle('Terminy, KIH i Dr Kiwi | Granty');
    await page.getByRole('button', { name: /^Nagroda Cyfrowy Pacjent termin/ }).click();
    await expect(page).toHaveTitle('Nagroda Cyfrowy Pacjent, KIH i Dr Kiwi | Granty');
    await page.getByRole('button', { name: 'Wróć' }).click();
    await page.getByLabel('Projekt').selectOption('senior');
    await expect(page).toHaveTitle('Terminy, Projekt senioralny | Granty');
    await signOut(page);
    await expect(page).toHaveTitle(/^Granty/);
  });

  test('somebody with one project gets no choice, and the address of another leads to their own', async ({ page }) => {
    await signIn(page, 'member', '#/senior/programy/OPP-8047-L');
    await expect(page).toHaveURL(/#\/kih\/programy/);
    await expect(page.getByLabel('Projekt')).toHaveCount(0);
  });
});

test('a short card reaches the bottom of the window', async ({ page }) => {
  await signIn(page, 'owner', '#/kih/decyzje/OPP-8010-K');
  await expect(page.getByRole('article')).toBeVisible();
  const bottom = await page.locator('main').evaluate((main) => main.getBoundingClientRect().bottom - window.innerHeight);
  expect(Math.round(bottom)).toBe(0);
});

test.describe('when something breaks', () => {
  test('an expired session leads to sign-in, says so, and comes back to the same place', async ({ page }) => {
    await signIn(page, 'member', '#/kih/terminy');
    // What a revoked session looks like: the browser still has a token, the database does not accept it.
    await page.route('**/rest/v1/rpc/items*', (route) => route.fulfill({ status: 401, json: { code: 'PGRST303', message: 'JWT expired' } }));
    await page.reload();
    await expect(page.getByText('Sesja wygasła. Zaloguj się ponownie.')).toBeVisible();
    await page.unroute('**/rest/v1/rpc/items*');
    await fillSignIn(page, ACCOUNTS.member.email);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminy');
  });

  test('a first load that fails can be tried again', async ({ page }) => {
    await signIn(page, 'member', '#/kih/programy');
    await page.route('**/rest/v1/rpc/items*', (route) => route.abort());
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Nie udało się wczytać programów' })).toBeVisible();
    await expect(page.getByText('Brak połączenia.')).toBeVisible();
    await page.unroute('**/rest/v1/rpc/items*');
    await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Programy');
    await expect(page.getByText('Brak połączenia.')).toBeHidden();
  });

  test('a refresh that fails keeps the list and says how old it is', async ({ page, context }) => {
    await signIn(page, 'member', '#/kih/programy');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Programy');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText(/^Nie udało się odświeżyć\. Dane z godz\. \d{1,2}:\d{2}\. Spróbuj teraz$/)).toBeVisible();
    await expect(page.locator('tbody .name').first()).toBeVisible();
    await page.route('**/rest/v1/rpc/items*', (route) => route.abort()); // so that coming back online does not help yet
    await context.setOffline(false);
    await page.waitForTimeout(300);
    await page.unroute('**/rest/v1/rpc/items*');
    await page.getByRole('button', { name: 'Spróbuj teraz' }).click();
    await expect(page.getByText('Nie udało się odświeżyć')).toBeHidden();
  });
});
