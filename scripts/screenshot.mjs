import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import sharp from 'sharp';

/**
 * Renders the built web preview at desktop size and captures the main Gale
 * states for design review. Run `npm run build` first, then `npm run shot`.
 *
 * Full-size PNGs are written to docs/screenshots/ for review and ignored by git.
 * A compact 2x2 overview is written to docs/screenshots/overview.webp for the README.
 */
const HOST = '127.0.0.1';
const PORT = 4173;
const BASE = `http://${HOST}:${PORT}/`;
const outDir = path.join(process.cwd(), 'docs', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer(url, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Keep polling until Vite preview is listening.
    }
    await wait(150);
  }
  throw new Error(`Preview server did not start at ${url}`);
}

async function makeOverview() {
  const cells = [
    { file: '01-onboarding-welcome.png', label: '01  Onboarding' },
    { file: '05-live-view.png', label: '02  Live view' },
    { file: '13-run-acting.png', label: '03  Live task in motion' },
    { file: '11-settings-local.png', label: '04  Model settings' },
  ];
  const cellW = 720;
  const cellH = 500;
  const caption = 28;
  const gap = 14;
  const pad = 14;
  const width = pad * 2 + cellW * 2 + gap;
  const height = pad * 2 + (cellH + caption) * 2 + gap;

  const composites = [];
  const labels = [];

  for (let index = 0; index < cells.length; index += 1) {
    const cell = cells[index];
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = pad + col * (cellW + gap);
    const y = pad + row * (cellH + caption + gap);
    const source = path.join(outDir, cell.file);
    if (!fs.existsSync(source)) continue;

    composites.push({
      input: await sharp(source).resize(cellW, cellH, { fit: 'cover' }).png().toBuffer(),
      left: x,
      top: y,
    });
    labels.push(
      `<rect x="${x}" y="${y + cellH}" width="${cellW}" height="${caption}" fill="#0b121b"/>` +
        `<text x="${x + 10}" y="${y + cellH + 18}" font-family="Arial, Helvetica, sans-serif" font-size="10.5" font-weight="700" letter-spacing="1.4" fill="#9aa9b8">${cell.label.toUpperCase()}</text>`,
    );
  }

  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${labels.join('')}</svg>`,
  );
  composites.push({ input: overlay, left: 0, top: 0 });

  await sharp({
    create: { width, height, channels: 4, background: '#070d14' },
  })
    .composite(composites)
    .webp({ quality: 84 })
    .toFile(path.join(outDir, 'overview.webp'));
  console.log(`overview docs/screenshots/overview.webp · ${width}×${height}`);
}

const server = spawn(
  process.execPath,
  [path.join('node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', HOST, '--port', String(PORT), '--strictPort'],
  { stdio: ['ignore', 'pipe', 'pipe'] },
);

let serverLog = '';
server.stdout.on('data', (chunk) => (serverLog += chunk.toString()));
server.stderr.on('data', (chunk) => (serverLog += chunk.toString()));

const issues = [];
let browser;

function check(condition, message) {
  if (!condition) {
    issues.push(`check: ${message}`);
    console.error('CHECK FAILED:', message);
  } else {
    console.log('check ok:', message);
  }
}

try {
  await waitForServer(BASE);

  let launchOptions = { headless: true };
  if (process.env.GALE_CHROMIUM_PATH) {
    // Optional escape hatch for minimal Linux hosts without desktop libraries.
    // When the serverless Chromium build is installed, reuse its launch flags.
    let args = ['--no-sandbox', '--disable-setuid-sandbox'];
    try {
      const serverlessChromium = await import('@sparticuz/chromium');
      args = [...serverlessChromium.default.args, '--no-sandbox'];
    } catch {
      // The package is optional. Standard Chromium works with the basic flags.
    }
    launchOptions = { headless: true, executablePath: process.env.GALE_CHROMIUM_PATH, args };
  }
  browser = await chromium.launch(launchOptions);

  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  page.on('pageerror', (error) => issues.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') issues.push(`console: ${message.text()}`);
  });

  const shot = async (name) => {
    await wait(450);
    await page.screenshot({ path: path.join(outDir, name), fullPage: false });
    const frame = await page.locator('.app-frame').boundingBox();
    console.log(`shot ${name} · frame ${frame ? `${Math.round(frame.width)}×${Math.round(frame.height)}` : 'missing'}`);
  };

  const shotOf = async (name) => {
    await wait(450);
    await page.screenshot({ path: path.join(outDir, name), fullPage: false });
    console.log(`shot ${name}`);
  };

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await wait(700);

  // 1. Welcome
  await shot('01-onboarding-welcome.png');

  // 2. Screen access, allowed, with the preview connected
  await page.getByRole('button', { name: 'Set up Gale' }).click();
  await wait(550);
  await page.getByRole('button', { name: 'Allow screen access' }).click();
  await page.getByRole('button', { name: 'Continue' }).waitFor({ state: 'visible', timeout: 6000 });
  await wait(800);
  await shot('02-onboarding-screen.png');

  // 3. Voice
  await page.getByRole('button', { name: 'Continue' }).click();
  await wait(550);
  await page.getByRole('button', { name: 'Allow microphone' }).click();
  await page.getByRole('button', { name: 'Continue' }).waitFor({ state: 'visible', timeout: 6000 });
  await wait(350);
  await shot('03-onboarding-voice.png');

  // 4. Ready
  await page.getByRole('button', { name: 'Continue' }).click();
  await wait(650);
  await shot('04-onboarding-ready.png');

  // 5. Live view
  await page.getByRole('button', { name: 'Open Gale', exact: true }).click();
  await wait(500);
  await page.getByRole('button', { name: 'Open live view' }).click();
  await page.getByRole('heading', { name: 'What Gale sees' }).waitFor({ state: 'visible' });
  await wait(900);
  await shot('05-live-view.png');

  // 6. Demo while acting, on the annotation step
  await page.getByRole('button', { name: 'Play the demo task', exact: true }).click();
  await wait(5000);
  await shot('06-demo-acting.png');

  // 7. Demo complete. The panel must stay open after the demo finishes.
  await page.getByRole('heading', { name: 'Ready for your review.' }).waitFor({ state: 'visible', timeout: 8000 });
  await wait(550);
  await shot('07-demo-complete.png');
  check(await page.locator('.panel[aria-label="Gale demo task"]').isVisible(), 'demo panel stays open after completion');
  await page.keyboard.press('Escape');
  await wait(500);
  check(
    await page.locator('.panel[aria-label="Gale demo task"]').isVisible(),
    'Escape after completion does not close the demo panel',
  );
  check((await page.locator('.bar').getAttribute('data-state')) === 'idle', 'bar is idle after the demo finishes');

  // Close the demo panel with its own Close button.
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await wait(400);
  check((await page.locator('.panel').count()) === 0, 'Close button closes the demo panel');

  // 8. Listening state with the compact bar
  await page.getByRole('button', { name: 'Start listening' }).click();
  await wait(650);
  await shot('08-listening.png');
  await page.keyboard.press('Escape');
  await wait(450);
  await page.locator('.bar__wordmark').click();
  await wait(650);
  await shot('09-idle.png');

  // 10. Settings with no model set: the local card finds Ollama and lists pulled models.
  await page.getByRole('button', { name: 'Open Gale settings' }).click();
  await page.getByRole('heading', { name: 'Settings' }).waitFor({ state: 'visible' });
  await page.locator('.model-option').first().waitFor({ state: 'visible', timeout: 5000 });
  await wait(500);
  await shot('10-settings-demo.png');
  const unusable = page.locator('.model-option.is-unusable');
  check((await unusable.count()) >= 1, 'a model that cannot see images is listed as unusable');
  check(await unusable.first().isDisabled(), 'a model that cannot see images cannot be picked');
  check(
    /not usable for screen work/.test((await unusable.first().textContent()) ?? ''),
    'an unusable model says in plain words why it cannot be used',
  );
  check(
    (await page.locator('.model-option.is-picked').textContent())?.includes('not usable') !== true,
    'the pre-picked local model can see images',
  );

  // 11. Pick a local model and use it. The bar shows the model in use.
  await page.locator('.model-option', { hasText: 'qwen2.5vl:7b' }).click();
  await page.getByRole('button', { name: 'Use this model' }).click();
  await page.locator('.model-message.is-ok').waitFor({ state: 'visible', timeout: 4000 });
  await wait(450);
  await shot('11-settings-local.png');
  check(
    (await page.locator('.bar__model-name').textContent()) === 'qwen2.5vl:7b',
    'bar shows the chosen local model',
  );

  // 12. Cloud tab: base URL, model and key.
  await page.getByRole('tab', { name: 'Cloud' }).click();
  await page.getByRole('textbox', { name: 'Base URL', exact: true }).fill('https://your-provider.example/v1');
  await page.getByRole('textbox', { name: 'Model', exact: true }).fill('vision-pro');
  await page.locator('.model-field input[type="password"]').fill('sk-demo-key-not-saved');
  await page.getByRole('button', { name: 'Test connection' }).click();
  await page.locator('.model-message.is-ok').waitFor({ state: 'visible', timeout: 5000 });
  await wait(400);
  await shot('12-settings-cloud.png');

  // Request timeout can be set in settings.
  const timeoutInput = page.getByLabel('Request timeout in seconds');
  check((await timeoutInput.inputValue()) === '180', 'request timeout starts at 180 seconds');
  await timeoutInput.fill('240');
  await page.getByRole('button', { name: 'Save timeout' }).click();
  await page.locator('.model-message.is-ok', { hasText: '240 seconds' }).waitFor({ state: 'visible', timeout: 4000 });
  check(true, 'request timeout can be changed and saved');

  // Back to the local model for the run shots.
  await page.getByRole('tab', { name: 'Local' }).click();
  await page.locator('.model-option').first().waitFor({ state: 'visible' });
  await page.locator('.model-option', { hasText: 'qwen2.5vl:7b' }).click();
  await page.getByRole('button', { name: 'Use this model' }).click();
  await page.locator('.model-message.is-ok').waitFor({ state: 'visible', timeout: 4000 });
  await page.getByRole('button', { name: 'Close settings' }).click();
  await wait(400);

  // A fresh page keeps the run shots crisp (no stale layers from earlier screenshots).
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await wait(700);

  // 13. Real run while acting (fed by the preview's fake loop).
  const input = page.getByRole('textbox', { name: 'Ask Gale or steer it mid-task' });
  await input.click({ timeout: 6000 });
  await input.fill('Send the draft reply in Mail', { timeout: 6000 });
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Looking at your screen.' }).waitFor({ state: 'visible', timeout: 4000 });
  check((await page.locator('.bar').getAttribute('data-state')) === 'thinking', 'bar shows thinking');
  // A slow model call shows "Loading model · Ns" with the seconds counting up.
  await page.locator('.state-chip__label', { hasText: 'Loading model · 1s' }).waitFor({ state: 'visible', timeout: 4000 });
  check((await page.locator('.bar').getAttribute('data-state')) === 'loading', 'bar shows the loading state');
  await page.locator('.state-chip__label', { hasText: 'Loading model · 2s' }).waitFor({ state: 'visible', timeout: 4000 });
  check(true, 'loading seconds count up in the bar');
  await page.locator('.state-chip__label', { hasText: 'Clicking Send' }).waitFor({ state: 'visible', timeout: 6000 });
  check(
    (await page.locator('.bar__model-name').textContent()) === 'qwen2.5vl:7b',
    'bar shows the model in use while acting',
  );
  const shotImage = (await page.locator('.prompt-strip__image').textContent()) ?? '';
  check(/Image 1280 × 720 px/.test(shotImage), 'run panel shows the screen image size');
  // Let the first action settle, then shoot during the second action so the
  // frame shows the timeline filling in.
  await page.locator('.state-chip__label', { hasText: 'Typing' }).waitFor({ state: 'visible', timeout: 6000 });
  await wait(420);
  await page.screenshot({ path: path.join(outDir, '13-run-acting.png'), fullPage: false });
  console.log('shot 13-run-acting.png');

  // 14. Run complete: the panel stays open until the user closes it.
  await page.getByRole('heading', { name: 'All done.' }).waitFor({ state: 'visible', timeout: 12000 });
  await wait(500);
  await shot('14-run-complete.png');
  await page.keyboard.press('Escape');
  await wait(450);
  check(
    await page.locator('.panel[aria-label="Gale live task"]').isVisible(),
    'run panel stays open after completion and on Escape',
  );

  // 15. Confirmation before acting on a payment screen.
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await wait(300);
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await wait(700);
  await input.click({ timeout: 6000 });
  await input.fill('Pay the invoice in the shop', { timeout: 6000 });
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Gale needs your OK.' }).waitFor({ state: 'visible', timeout: 10000 });
  await wait(450);
  await shot('15-run-confirm.png');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('heading', { name: 'Stopped. Over to you.' }).waitFor({ state: 'visible', timeout: 4000 });
  await wait(400);
  check(
    await page.locator('.panel[aria-label="Gale live task"]').isVisible(),
    'stopping a run keeps the panel open',
  );
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await wait(400);

  // 16. Gale's own cursor overlay, shown over the sample desktop for review.
  await page.goto(`${BASE}?overlay=1&backdrop=1`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await wait(900);
  await page.screenshot({ path: path.join(outDir, '16-overlay.png'), fullPage: false });
  console.log('shot 16-overlay.png');

  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
  }));
  console.log('layout', JSON.stringify(sizes));

  await makeOverview();

  if (issues.length > 0) {
    console.error('ISSUES:');
    for (const issue of issues) console.error(' -', issue);
    process.exitCode = 1;
  } else {
    console.log('No console, page or layout errors.');
  }
} catch (error) {
  console.error('Screenshot run failed:', error);
  if (serverLog.trim()) console.error('Preview server log:\n' + serverLog);
  if (issues.length > 0) {
    console.error('ISSUES:');
    for (const issue of issues) console.error(' -', issue);
  }
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => undefined);
  server.kill('SIGTERM');
  setTimeout(() => process.exit(process.exitCode ?? 0), 150);
}
