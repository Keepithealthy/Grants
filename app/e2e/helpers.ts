import { expect, type Locator, type Page } from '@playwright/test';

/** The invented accounts of supabase/seed.sql; they exist only in a local database. */
export const ACCOUNTS = {
  owner: { email: 'wlascicielka@local.test', name: 'Właścicielka (lokalnie)' },
  member: { email: 'czlonkini@local.test', name: 'Członkini (lokalnie)' },
  stranger: { email: 'obcy@local.test', name: '' },
} as const;
export type Who = keyof typeof ACCOUNTS;

export async function fillSignIn(page: Page, email: string) {
  await page.getByLabel('Adres e-mail').fill(email);
  await page.getByLabel('Hasło').fill('grants-local-dev');
  await page.getByRole('button', { name: 'Zaloguj' }).click();
}

/** Signs in and lands at `address`, for example `#/kih/programy`. */
export async function signIn(page: Page, who: Who, address = '') {
  await page.goto(`/${address}`);
  await fillSignIn(page, ACCOUNTS[who].email);
  await expect(menu(page)).toBeVisible();
}

export const menu = (page: Page): Locator => page.getByRole('navigation', { name: 'Widoki' });
