import { expect, test } from '@playwright/test';
import { ACCOUNTS, bar, line, message, panel, press, signIn, signOut, state } from './helpers';

test.describe('in progress', () => {
  test('lists what we take, what is being prepared first, with who leads and the next step', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    // Other tests take programmes too, so only these five are compared.
    const five = ['Prototyp MedTech', 'Akcelerator Klinika Jutra', 'Laboratorium Zdrowych Miast', 'Wizytówka Innowacji', 'Sieć Aniołów Zdrowia'];
    await expect(page.getByRole('rowheader')).toHaveText([/^W przygotowaniu \d+$/, /^Złożone, czekamy na wynik \d+$/]);
    await expect(line(page, 'Prototyp MedTech')).toBeVisible();
    expect((await page.locator('tbody .name').allInnerTexts()).filter((name) => five.includes(name))).toEqual(five);
    await expect(line(page, 'Prototyp MedTech')).toContainText(ACCOUNTS.owner.name);
    await expect(line(page, 'Prototyp MedTech')).toContainText('Wysłać kosztorys do księgowości');
    await expect(line(page, 'Laboratorium Zdrowych Miast')).toContainText('Osoba z arkusza');
    await expect(line(page, 'Laboratorium Zdrowych Miast').getByRole('cell').last()).toHaveText('nie podano');
    await expect(line(page, 'Wizytówka Innowacji').locator('.meta').first(), 'a long organiser cannot cut the date off')
      .toHaveText(/^złożone \d{1,2} \p{L}{3} \d{4}, Izba Gospodarcza Południe$/u);
    await expect(line(page, 'Sieć Aniołów Zdrowia').getByRole('cell').nth(3), 'filed: no deadline matters any more').toHaveText('');
  });

  test('the owner changes who leads, a member only reads it', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    await expect(page.getByLabel('Prowadzi: Prototyp MedTech')).toHaveCount(0);
    await signOut(page);
    await signIn(page, 'owner', '#/kih/w-toku');
    const lead = page.getByLabel('Prowadzi: Prototyp MedTech');
    await lead.selectOption({ label: ACCOUNTS.member.name });
    await expect(message(page)).toContainText(`Prototyp MedTech: prowadzi ${ACCOUNTS.member.name}`);
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(message(page)).toContainText(`Prototyp MedTech: prowadzi ${ACCOUNTS.owner.name}`);
    await expect(message(page).getByRole('button')).toHaveCount(0);
    await expect(lead.locator('option:checked')).toHaveText(ACCOUNTS.owner.name);
    await lead.selectOption({ label: ACCOUNTS.member.name });
    await expect(message(page)).toContainText(`Prototyp MedTech: prowadzi ${ACCOUNTS.member.name}`);
    await page.reload();
    await expect(lead.locator('option:checked')).toHaveText(ACCOUNTS.member.name);
  });

  for (const [what, width] of [['a computer', 1280], ['a tablet', 800], ['a phone', 390]] as const) {
    test(`a message stands under the list and covers none of it on ${what}`, async ({ page }) => {
      await page.route('**/rest/v1/rpc/decide*', (route) => route.fulfill({ json: 1 }));
      await page.setViewportSize({ width, height: 700 });
      await signIn(page, 'member', '#/kih/w-toku');
      await page.getByLabel('Etap: Prototyp MedTech').selectOption({ label: 'Złożone' });
      await message(page).getByRole('button', { name: 'Cofnij' }).click({ trial: true }); // once it stands still
      const [says, list] = [await message(page).boundingBox(), await page.locator('main').boundingBox()];
      expect(says?.y).toBeGreaterThanOrEqual(Math.floor((list?.y ?? 0) + (list?.height ?? 0)));
      expect((says?.y ?? 0) + (says?.height ?? 0)).toBeLessThanOrEqual(700);
    });
  }

  test('somebody known only by name has to be replaced before the stage goes back', async ({ page }) => {
    await signIn(page, 'owner', '#/kih/w-toku');
    const name = 'Laboratorium Zdrowych Miast';
    await expect(page.getByLabel(`Prowadzi: ${name}`).locator('option:checked')).toHaveText('Osoba z arkusza');
    await page.getByLabel(`Etap: ${name}`).selectOption({ label: 'Złożone' });
    await expect(message(page)).toContainText(`${name}: złożone`);
    const back = page.getByLabel(`Etap: ${name}`).locator('option', { hasText: 'Przygotowanie' });
    await expect(back).toBeDisabled();
    await page.getByLabel(`Prowadzi: ${name}`).selectOption({ label: ACCOUNTS.owner.name });
    await expect(back).toBeEnabled();
  });

  test('a member moves the stage; what is over leaves the list and is found among the finished', async ({ page }) => {
    await signIn(page, 'member', '#/kih/w-toku');
    const stage = page.getByLabel('Etap: Akcelerator Klinika Jutra');
    await stage.selectOption({ label: 'Złożone' });
    await expect(message(page)).toContainText('Akcelerator Klinika Jutra: złożone');
    await expect(line(page, 'Akcelerator Klinika Jutra')).toBeVisible();
    await expect(stage.locator('option', { hasText: 'Przygotowanie' })).toBeDisabled();
    await stage.selectOption({ label: 'Odrzucone' });
    await expect(line(page, 'Akcelerator Klinika Jutra')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.goto('/#/kih/programy');
    await state(page, 'Zakończone').click();
    await expect(line(page, 'Akcelerator Klinika Jutra')).toContainText('Odrzucone');
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(line(page, 'Akcelerator Klinika Jutra')).toHaveCount(0);
  });

  test('the owner lets go of what we took, from the list or from the card, and Cofnij brings it back to whoever led it', async ({ page }) => {
    const name = 'Akcelerator Klinika Jutra', letGo = (where: string) => page.getByLabel(`Etap: ${where}`).locator('option', { hasText: 'Odpuszczamy' });
    await signIn(page, 'member', '#/kih/w-toku');
    await expect(line(page, name)).toBeVisible();
    await expect(letGo(name)).toHaveCount(0);
    await line(page, name).getByRole('button', { name }).click();
    await expect(panel(page)).toContainText('Bierzemy. Prowadzi');
    await expect(bar(page).getByRole('button')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await signOut(page);

    await signIn(page, 'owner', '#/kih/w-toku');
    await expect(letGo('Sieć Aniołów Zdrowia'), 'an application has been sent').toHaveCount(0);
    await page.getByLabel(`Etap: ${name}`).selectOption({ label: 'Odpuszczamy' });
    await expect(message(page)).toContainText(`${name}: odpuszczamy`);
    await expect(line(page, name)).toHaveCount(0);
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(page.getByLabel(`Prowadzi: ${name}`).locator('option:checked')).toHaveText(ACCOUNTS.member.name);

    await line(page, name).getByRole('button', { name }).click();
    await expect(bar(page)).toContainText(`Bierzemy. Prowadzi ${ACCOUNTS.member.name}`);
    const taken = await bar(page).textContent() as string; // another test may have changed the stage
    await press(page, 'Odpuszczamy');
    await expect(message(page)).toContainText(`${name}: odpuszczamy`);
    await expect(bar(page)).toContainText('Odpuszczone');
    await message(page).getByRole('button', { name: 'Cofnij' }).click();
    await expect(bar(page)).toHaveText(taken);
  });

  test('says when we have not taken anything yet', async ({ page }) => {
    await signIn(page, 'owner', '#/senior/w-toku');
    await expect(page.getByText('Program pojawi się tu, gdy Jan wybierze „Bierzemy”.')).toBeVisible();
  });
});
