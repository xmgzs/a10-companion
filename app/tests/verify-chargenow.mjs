// 验证「我要充电」页面 + 高清场景渲染
import { browser, wait } from './cdp.mjs';
import { mkdirSync } from 'node:fs';

const origin = 'http://127.0.0.1:5175/';
const shotDir = '../docs/screenshots';
mkdirSync(shotDir, { recursive: true });
const b = await browser(origin, 390, 844);
await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const click = async (text, selector = 'button,a') => {
  await b.run(`(() => { const e = Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(e => e.getClientRects().length && e.textContent.trim() === ${JSON.stringify(text)}); if (!e) throw Error('missing ' + ${JSON.stringify(text)}); e.click(); })()`);
  await wait(180);
};

// 演示账号登录
await click('使用演示账号').catch(() => {});
await click('进入车辆').catch(() => {});
await wait(300);
// 我的 → A10 专区
await b.click('.tabbar .tab[aria-label="我的"]').catch(() => {});
await wait(400);
await b.run(`Array.from(document.querySelectorAll('.mine-page .list-row')).find(e => e.textContent.includes('A10 专区'))?.click()`);
await wait(600);
// 点「我要充电」
const clicked = await b.run(`(() => {
  const a = Array.from(document.querySelectorAll('a')).find(e => (e.getAttribute('href') || '').includes('charge-now'));
  if (a) { a.click(); return true; } return false;
})()`);
await wait(1000);

const info = await b.run(`(() => ({
  url: location.pathname,
  title: document.querySelector('.settings-title')?.textContent || '',
  hasBattery: !!document.querySelector('.charge-now-battery'),
  hasStations: !!document.querySelector('.charge-now-stations'),
  stationCount: document.querySelectorAll('.charge-now-station').length,
  hasHeatTip: !!document.querySelector('.charge-now-tip'),
  priceNotes: document.querySelectorAll('.charge-now-price').length,
  brands: Array.from(document.querySelectorAll('.charge-now-brand')).map(e => e.textContent),
  bodyText: (document.body.innerText || '').slice(0, 600),
}))()`);

console.log('clicked charge-now:', clicked);
console.log(JSON.stringify(info, null, 2));
console.log('page errors:', b.errors.length ? b.errors.slice(0, 5) : 'none');

// 截图
const shot = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
const { writeFileSync } = await import('node:fs');
writeFileSync(shotDir + '/a10-charge-now.png', Buffer.from(shot.data, 'base64'));
console.log('screenshot saved:', shotDir + '/a10-charge-now.png');

await b.close();
