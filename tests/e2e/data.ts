// The title list as the page has it, per country.
import fs from 'node:fs';
import {expect, type Page} from '@playwright/test';
import {elsewhere, regions} from '../../src/data/make';
export const region = regions(JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8')));
export const DATA = region('US').titles;
export {elsewhere};
/** One of the three, by place or by title, brought to the front first as you'd do by hand. */
export async function front(page: Page, which: number | string) {
  const card = typeof which === 'number' ? page.locator('.card').nth(which) : page.locator(`.card[data-title="${which}"]`), id = await card.getAttribute('data-title');
  await expect(page.locator('.sheets')).toHaveCount(0); const tab = page.locator(`[data-cover="${id}"]`); if (await tab.getAttribute('aria-selected') !== 'true') await tab.click(); await expect(card).toHaveClass(/front/); return card;
}
