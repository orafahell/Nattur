const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../prototype/index.html');
async function open(browser, qs = '', vp = {width:390, height:780}){
  const page = await browser.newPage({viewport: vp});
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) page.errors.push('console: ' + m.text()); });
  await page.goto(URL + qs);
  await page.waitForFunction(() => !document.getElementById('screen-splash').classList.contains('active'), null, {timeout: 6000});
  return page;
}
// estado da tela: tela ativa, navs, sobreposição
async function state(page){
  return page.evaluate(() => {
    const act = [...document.querySelectorAll('.screen.active')].map(s => s.id);
    const vis = id => { const n = document.getElementById(id); return !!n && getComputedStyle(n).display !== 'none'; };
    const scr = document.querySelector('.screen.active');
    const phone = document.querySelector('.phone').getBoundingClientRect();
    const r = scr ? scr.getBoundingClientRect() : null;
    const gap = r ? Math.round(phone.bottom - r.bottom) : null;
    const activeNav = [...document.querySelectorAll('#sindicoNav .nav-item.active')].map(n => n.id);
    return {act, globalNav: vis('globalNav'), sinNav: vis('sindicoNav'), gap, activeNav, profile: window.currentProfile ?? null, title: document.title};
  });
}
module.exports = { chromium, open, state, URL };
