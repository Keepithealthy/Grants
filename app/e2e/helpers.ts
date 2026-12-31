import { expect, type Locator, type Page } from '@playwright/test';

/** The invented accounts of supabase/seed.sql; they exist only in a local database. */
export const ACCOUNTS = {
  owner: { email: 'wlascicielka@local.test', name: 'Właścicielka (lokalnie)' },
  member: { email: 'czlonkini@local.test', name: 'Członkini (lokalnie)' },
  stranger: { email: 'obcy@local.test', name: '' },
} as const;
export type Who = keyof typeof ACCOUNTS;

/** So many days from today, which begins at midnight in Warsaw and not in London. */
export const inDays = (days: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(Date.now() + days * 86_400_000);

export async function fillSignIn(page: Page, email: string, password = 'grants-local-dev') {
  await page.getByLabel('Adres e-mail').fill(email);
  await page.getByLabel('Hasło').fill(password);
  await page.getByRole('button', { name: 'Zaloguj' }).click();
}

/** Signs in and lands at `address`, for example `#/kih/programy`. */
export async function signIn(page: Page, who: Who, address = '') {
  await page.goto(`/${address}`);
  await fillSignIn(page, ACCOUNTS[who].email);
  await expect(menu(page)).toBeVisible();
}

export const menu = (page: Page): Locator => page.getByRole('navigation', { name: 'Widoki' });
export async function signOut(page: Page) {
  await page.getByRole('button', { name: /^Konto: / }).click();
  await page.getByRole('button', { name: 'Wyloguj' }).click();
}

/** The open programme, beside the queue or in the panel. */
export const card = (page: Page): Locator => page.getByRole('article');
export const queueRows = (page: Page): Locator => page.getByRole('region', { name: 'Kolejka' }).locator('.row');
export const rowOf = (page: Page, title: string): Locator => queueRows(page).filter({ hasText: title });
/** The programmes in the queue from the top, once it has been read. */
export async function queueNames(page: Page): Promise<string[]> {
  await expect(queueRows(page).first()).toBeVisible();
  return queueRows(page).locator('strong').allInnerTexts();
}
/** The programmes in one part of Terminy. */
export const programmesIn = (page: Page, part: string): Locator => page.getByRole('region', { name: part }).locator('[data-key]');
export const tab = (page: Page, name: string): Locator => page.getByRole('group', { name: 'Kolejka' }).getByRole('button', { name });
/** A line of the card: what stands next to a field's name. */
export const field = (page: Page, name: string): Locator =>
  card(page).getByRole('term').filter({ hasText: new RegExp(`^${name.replace(/[()]/g, '\\$&')}$`) }).locator('xpath=following-sibling::dd[1]');
export const section = (page: Page, heading: string): Locator =>
  card(page).locator('section', { has: page.getByRole('heading', { name: heading }) });
export const listed = (page: Page, heading: string): Locator => section(page, heading).getByRole('listitem');
export const title = (page: Page): Locator => card(page).getByRole('heading', { level: 2 });
export const bar = (page: Page): Locator => card(page).getByRole('region', { name: 'Decyzja' });
/** What was decided about it a moment ago may still be on its way; until then its buttons take no press. */
export async function ready(button: Locator): Promise<Locator> {
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  return button;
}
export const answer = (page: Page, name: string) => ready(bar(page).getByRole('button', { name, exact: true }));
export const press = async (page: Page, name: string) => (await answer(page, name)).click();
/** The message after an action. */
export const message = (page: Page): Locator => page.getByRole('status').locator('.toast');
/** Everything in `where` that can be pressed is on the screen with nothing over it. */
export async function inReach(where: Locator) {
  for (const button of await where.locator('button:enabled, select').all()) await button.click({ trial: true, timeout: 2000 });
}
export const countOf = async (page: Page, name: string): Promise<number> => Number(await tab(page, name).locator('b').innerText());
export const panel = (page: Page): Locator => page.getByRole('dialog', { name: 'Karta programu' });
/** The owner's list of people. */
export const access = (page: Page): Locator => page.getByRole('dialog', { name: 'Dostęp' });
export const personRow = (page: Page, name: string): Locator => access(page).getByRole('listitem').filter({ hasText: name });
export async function openAccess(page: Page) {
  await page.getByRole('button', { name: /^Konto: / }).click();
  await page.getByRole('button', { name: 'Dostęp', exact: true }).click();
  await expect(personRow(page, ACCOUNTS.owner.name)).toBeVisible();
}
/** The states above the list of programmes. */
export const state = (page: Page, name: string): Locator => page.getByRole('group', { name: 'Stan' }).getByRole('button', { name: new RegExp(`^${name} \\d+$`) });
/** A row of a table, by the programme in it. */
export const line = (page: Page, name: string): Locator => page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });
