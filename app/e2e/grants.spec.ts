import { expect, test } from '@playwright/test';

const OWNER = { email: 'wlascicielka@local.test', password: 'grants-local-dev' };

async function signIn(page: import('@playwright/test').Page, who = OWNER) {
  await page.goto('/');
  await page.getByLabel('Adres e-mail').fill(who.email);
  await page.getByLabel('Hasło').fill(who.password);
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  await expect(page.getByRole('button', { name: 'Wyloguj' })).toBeVisible();
}

test('an unknown account cannot sign in at all', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Adres e-mail').fill('nikt@local.test');
  await page.getByLabel('Hasło').fill('grants-local-dev');
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  await expect(page.getByText('Nie pasuje adres albo hasło.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Wyloguj' })).toBeHidden();
});

test('an account that signs in but is not on the allowlist is shown nothing', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Adres e-mail').fill('obcy@local.test');
  await page.getByLabel('Hasło').fill('grants-local-dev');
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  await expect(page.getByText('To konto nie ma dostępu. Poproś właścicielkę o dopisanie Twojego adresu.')).toBeVisible();
  await expect(page.locator('.row')).toHaveCount(0);
});

test('a member signs in, writes to a row, and the write survives a reload', async ({ page }) => {
  await signIn(page);

  // The seed carries no items, so the test makes its own and cleans it up at the end.
  await page.getByRole('button', { name: 'Dopisz własną pozycję' }).click();
  const title = `Zadanie testowe ${Date.now()}`;
  await page.getByLabel('Nazwa pozycji').fill(title);
  await page.getByRole('button', { name: 'Dopisz', exact: true }).click();

  const row = page.locator('.row', { hasText: title });
  await expect(row).toBeVisible();
  await expect(row.locator('.row-key')).toHaveText(/^OWN-\d{4}$/);

  // A task starts open and may only take the task vocabulary.
  const status = row.getByLabel(`Status: ${title}`);
  await expect(status).toHaveValue('otwarte');
  await expect(status.locator('option')).toHaveText(['bez statusu', 'otwarte', 'zrobione']);

  await status.selectOption('zrobione');
  await row.getByLabel(`Osoba: ${title}`).fill('Zespół');
  await row.getByLabel(`Osoba: ${title}`).blur();

  await page.reload();
  const again = page.locator('.row', { hasText: title });
  await expect(again.getByLabel(`Status: ${title}`)).toHaveValue('zrobione');
  await expect(again.getByLabel(`Osoba: ${title}`)).toHaveValue('Zespół');

  // The status change is recorded with the person who made it.
  await again.locator('.row-open-btn').click();
  await expect(again.locator('.history')).toContainText('Właścicielka (lokalnie)');

  // A row somebody typed in can be removed again.
  await again.getByRole('button', { name: 'Usuń tę pozycję' }).click();
  await again.getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(page.locator('.row', { hasText: title })).toHaveCount(0);
});

test('the two workspaces are separate and filters narrow the list', async ({ page }) => {
  await signIn(page);

  await page.getByRole('button', { name: 'Dopisz własną pozycję' }).click();
  const title = `Tylko KIH ${Date.now()}`;
  await page.getByLabel('Nazwa pozycji').fill(title);
  await page.getByRole('button', { name: 'Dopisz', exact: true }).click();
  await expect(page.locator('.row', { hasText: title })).toBeVisible();

  await page.getByRole('button', { name: 'Senior' }).click();
  await expect(page.locator('.row', { hasText: title })).toHaveCount(0);

  await page.getByRole('button', { name: 'Keep It Healthy' }).click();
  await expect(page.locator('.row', { hasText: title })).toBeVisible();

  // Searching is diacritics-insensitive and narrows the count line.
  await page.getByLabel('Szukaj').fill('tylko kih');
  await expect(page.locator('.row', { hasText: title })).toBeVisible();
  await page.getByLabel('Szukaj').fill('nie ma takiego naboru');
  await expect(page.getByText('Nic nie pasuje do tych filtrów. Zmień je albo wyczyść.')).toBeVisible();

  // clean up
  await page.getByRole('button', { name: 'Wyczyść' }).click();
  const row = page.locator('.row', { hasText: title });
  await row.locator('.row-open-btn').click();
  await row.getByRole('button', { name: 'Usuń tę pozycję' }).click();
  await row.getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(page.locator('.row', { hasText: title })).toHaveCount(0);
});
