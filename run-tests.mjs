import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const APP = 'index.html';
const files = [APP, 'tests.html'];

// Small local server: tests.html loads the app with fetch()
const server = createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1);
  if (!files.includes(name)) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(name, import.meta.url));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/tests.html?app=${APP}`);

  // Finished when the Run button is active again, or the app could not be loaded
  await page.waitForFunction(() => {
    const sum = document.querySelector('#sum').textContent;
    const status = document.querySelector('#status').textContent;
    return (!document.querySelector('#run').disabled && /passed|Error/.test(sum))
      || /Could not load|is not the/.test(status);
  }, null, { timeout: 120000 });

  const result = await page.evaluate(() => ({
    summary: document.querySelector('#sum').textContent,
    status: document.querySelector('#status').textContent,
    passed: document.querySelectorAll('.test.pass').length,
    failed: [...document.querySelectorAll('.test.fail')].map(e => e.innerText.replace(/\n+/g, '\n '))
  }));

  console.log(result.summary || result.status);
  for (const f of result.failed) console.log('\n' + f);

  if (result.failed.length || !result.passed || result.summary.startsWith('Error')) process.exitCode = 1;
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
}