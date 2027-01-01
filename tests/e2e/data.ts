// The title list as the page has it, per country.
import fs from 'node:fs';
import {expect, type Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {elsewhere, freshen, regions} from '../../src/data/make';
const list = JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8')), live = process.env.APP?.startsWith('https:') ? process.env.APP : '';
// On the live site the weekly refresh has moved things since: judge it by the list as it is there now.
const news = live ? JSON.parse(execFileSync('curl', ['-fsS', '--compressed', live + 'api/news'], {encoding: 'utf8', maxBuffer: 1e8})) : null;
export const region = regions(news ? freshen(list, news, news.base) : list);
export const DATA = region('US').titles;
export {elsewhere};
/** One of the three, by place or by title, brought to the front first as you'd do by hand. */
export async function front(page: Page, which: number | string) {
  const card = typeof which === 'number' ? page.locator('.card').nth(which) : page.locator(`.card[data-title="${which}"]`), id = await card.getAttribute('data-title');
  await expect(page.locator('.sheets')).toHaveCount(0); const tab = page.locator(`[data-cover="${id}"]`); if (await tab.getAttribute('aria-selected') !== 'true') await tab.click(); await expect(card).toHaveClass(/front/); return card;
}
