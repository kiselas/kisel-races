// Chrome с настоящей видеокартой и страница игры. Ошибки страницы собираются в page.errors.
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';
export async function open({ built = false, query = '', width = 1280, height = 720, gpu = process.env.GPU || 'default' } = {}) {
  const server = built ? await preview({ logLevel: 'error', preview: { port: 0 } }) : await (await createServer({ logLevel: 'error', server: { port: 0, hmr: false, watch: null } })).listen(), url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required', ...(gpu === 'high' ? ['--force_high_performance_gpu'] : [])] });
  const page = await browser.newPage({ viewport: { width, height } }); page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || /THREE|WebGL/.test(m.text()) && m.type() === 'warning') page.errors.push(m.text().slice(0, 1800)); });
  await page.goto(url + query); return { page, browser, server, url, async close() { await browser.close(); await (server.close ? server.close() : new Promise(r => server.httpServer.close(r))); } };
}
