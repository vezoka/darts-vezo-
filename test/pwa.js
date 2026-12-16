const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.goto('http://localhost:8766/'); await p.waitForTimeout(1500); await p.reload(); await p.waitForTimeout(1000);
  const cdp = await ctx.newCDPSession(p);
  const man = await cdp.send('Page.getAppManifest');
  const inst = await cdp.send('Page.getInstallabilityErrors');
  const sw = await p.evaluate(() => !!navigator.serviceWorker.controller);
  console.log('manifest errors:', JSON.stringify(man.errors), '| installability errors:', JSON.stringify(inst.installabilityErrors), '| sw controls page:', sw);
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(800);
  console.log('offline reload title:', await p.title(), '| font:', await p.evaluate(() => document.fonts.check('600 20px Nunito')));
  await b.close();
})();
