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

/** The open programme, beside the queue or in the panel. */
export const card = (page: Page): Locator => page.getByRole('article');
export const queueRows = (page: Page): Locator => page.getByRole('region', { name: 'Kolejka' }).locator('.row');
export const rowOf = (page: Page, title: string): Locator => queueRows(page).filter({ hasText: title });
export const tab = (page: Page, name: string): Locator => page.getByRole('group', { name: 'Kolejka' }).getByRole('button', { name });
/** A line of the card: what stands next to a field's name. */
export const field = (page: Page, name: string): Locator =>
  card(page).getByRole('term').filter({ hasText: new RegExp(`^${name}$`) }).locator('xpath=following-sibling::dd[1]');
export const listed = (page: Page, heading: string): Locator =>
  card(page).locator('section', { has: page.getByRole('heading', { name: heading }) }).getByRole('listitem');
export const title = (page: Page): Locator => card(page).getByRole('heading', { level: 2 });
export const bar = (page: Page): Locator => card(page).getByRole('region', { name: 'Decyzja' });
export const press = (page: Page, name: string) => bar(page).getByRole('button', { name, exact: true }).click();
/** The message after an action. */
export const message = (page: Page): Locator => page.getByRole('status').locator('.toast');
export const countOf = async (page: Page, name: string): Promise<number> => Number(await tab(page, name).locator('b').innerText());
export const panel = (page: Page): Locator => page.getByRole('dialog', { name: 'Karta programu' });
/** A row of a table, by the programme in it. */
export const line = (page: Page, name: string): Locator => page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });
