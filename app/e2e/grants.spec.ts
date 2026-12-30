import { expect, test } from '@playwright/test';

const OWNER = { email: 'wlascicielka@local.test', password: 'grants-local-dev' };
const MEMBER = { email: 'czlonkini@local.test', password: 'grants-local-dev' };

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
  await expect(page.getByText('To konto nie ma dostępu. Poproś Jana o dopisanie Twojego adresu.')).toBeVisible();
  await expect(page.getByLabel('Projekt')).toHaveCount(0);
});

/** The number next to a state on the list. */
function count(page: import('@playwright/test').Page, state: string) {
  return page.getByRole('term').filter({ hasText: state }).locator('xpath=following-sibling::dd');
}

test('the owner sees both projects and what waits in each', async ({ page }) => {
  await signIn(page);
  const project = page.getByLabel('Projekt');
  await expect(project.locator('option')).toHaveText(['Keep It Healthy', 'Senior']);
  await expect(page.getByRole('term')).toHaveText(['Do oceny', 'Twoja zgoda', 'Pytania', 'W toku', 'Zakończone',
    'Obserwujemy', 'Odpuszczone', 'Nie dla nas', 'Odrzucone przez Claude', 'Minął']);
  await expect(count(page, 'Do oceny')).toHaveText('28');
  await project.selectOption({ label: 'Senior' });
  await expect(count(page, 'Do oceny')).toHaveText('6');
});

test('a member sees only the project they were given', async ({ page }) => {
  await signIn(page, MEMBER);
  await expect(page.getByLabel('Projekt').locator('option')).toHaveText(['Keep It Healthy']);
  await expect(count(page, 'Do oceny')).not.toHaveText('0');
});
