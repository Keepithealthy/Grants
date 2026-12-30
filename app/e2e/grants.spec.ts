import { expect, test } from '@playwright/test';
import { ACCOUNTS, fillSignIn, menu, signIn } from './helpers';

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
    await expect(page.getByText(ACCOUNTS.member.name)).toBeVisible();
    await page.getByRole('button', { name: 'Wyloguj' }).click();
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

  test('somebody with one project gets no choice, and the address of another leads to their own', async ({ page }) => {
    await signIn(page, 'member', '#/senior/programy/OPP-8047-L');
    await expect(page).toHaveURL(/#\/kih\/decyzje/);
    await expect(page.getByLabel('Projekt')).toHaveCount(0);
  });
});
