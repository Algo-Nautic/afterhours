// Run against scripts/dev.mjs on port 8766. Only the public demo is used.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || chromium.executablePath()});
try {
  for (const [width,height] of [[320,640],[390,844],[1280,820]]) {
    const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:8766/') ? route.continue() : route.abort());
    page.setDefaultTimeout(10000);
    await page.goto('http://127.0.0.1:8766/', {timeout:45000});
    await page.waitForSelector('#vaultDialog[open]');
    await page.evaluate(() => { $('vaultDialog').close(); view='all'; render(); });
    await page.click('#libraryListing .vx-open');
    const panel = page.locator('#vxRoom');
    assert(await panel.evaluate(d => d.scrollWidth <= d.clientWidth));
    const search = panel.locator('[type=search]');
    await search.fill('Night Transit');
    assert.equal(await panel.locator('[data-play]').count(),1);
    await panel.locator('[data-action-vx]').click();
    assert.equal(await page.evaluate(() => trackBy(queue[0]).title),'Night Transit');
    await panel.locator('[data-queue]').click();
    await panel.locator('[data-undo]').click();
    assert(await page.evaluate(() => !queue.includes(list().find(t => t.title==="Night Transit").id)));
    await panel.locator('[data-library]').click();
    await panel.locator('[data-play]').click();
    await page.waitForFunction(() => current?.title==='Night Transit' && audio.currentTime>0);
    await panel.locator('[data-toggle]').click();
    await page.waitForFunction(() => audio.paused);
    const wheel = panel.locator('.vx-wheel');
    await wheel.scrollIntoViewIfNeeded();
    const {x,y,width:size} = await wheel.boundingBox();
    const turn = async () => {
      await page.mouse.move(x+size*.5,y+size*.1);
      await page.mouse.down();
      await page.mouse.move(x+size*.9,y+size*.5,{steps:10});
    };
    const start = await page.evaluate(() => audio.currentTime/audio.duration);
    await turn();
    await page.mouse.up();
    assert(Math.abs(await page.evaluate(() => audio.currentTime/audio.duration)-start-.25)<.02);
    await turn();
    await panel.locator('[data-forward]').evaluate(b => b.click());
    await page.mouse.up();
    await page.waitForFunction(() => current && current.title!=='Night Transit' && audio.currentTime>0);
    assert(await page.evaluate(() => audio.currentTime/audio.duration<.2));
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'hidden'});
    if (width < 721) await page.click('#mobileMiniOpen');
    await page.click('#right .vx-open:visible');
    await panel.waitFor({state:'visible'});
    await panel.locator('[data-close]').click();
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Vinyl passed at',width);
  }
} finally { await browser.close(); }
