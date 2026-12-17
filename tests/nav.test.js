// Testes de navegação: abas, pendências, voltar, barra x telas de fluxo, becos sem saída, alvos de toque, clique aleatório
const { chromium, open, state } = require('./helpers');
const results = []; const check = (n, ok, info='') => results.push({n, ok:!!ok, info});
const TABS = {inicio:'sNavInicio', comunicados:'sNavComunicados', servicos:'sNavServicos', ocorrencias:'sNavOcorrencias', mais:'sNavMais'};
function layoutOk(s){ return s.act.length === 1 && (s.sinNav ? s.gap === 80 : s.gap === 0) && !s.globalNav; }
(async () => {
  const b = await chromium.launch();
  let p = await open(b, '?perfil=sindico&demo=1');

  // A. cada aba: tela certa, item ativo certo, layout sem sobreposição
  for(const [k, id] of Object.entries(TABS)){
    await p.click('#' + id); const s = await state(p);
    check(`Aba ${k}: item ativo e layout`, s.activeNav.length === 1 && s.activeNav[0] === id && layoutOk(s), JSON.stringify(s));
  }
  // B. cada pendência do Início abre algo e o voltar retorna ao Início
  await p.click('#sNavInicio');
  const nPend = await p.locator('#sindicoHomeBody .faq-list .faq-row').count();
  check('Início mostra pendências (seed)', nPend >= 6, nPend);
  for(let i = 0; i < nPend; i++){
    await p.click('#sNavInicio');
    const label = (await p.locator('#sindicoHomeBody .faq-list .faq-row b').nth(i).textContent()).trim();
    await p.locator('#sindicoHomeBody .faq-list .faq-row').nth(i).click();
    const s1 = await state(p);
    const back = s1.act[0] === 'screen-docs' ? '#screen-docs .back-btn' : '#screen-sin-detail .back-btn';
    check(`Pendência "${label}" abre tela com layout ok`, layoutOk(s1) && s1.act[0] !== 'screen-sindico-home', JSON.stringify(s1));
    await p.click(back); const s2 = await state(p);
    const expect = s1.act[0] === 'screen-docs' || /Mandato/.test(label) || /Cadastro/.test(label) ? null : 'screen-sindico-home';
    if(expect) check(`Voltar da pendência "${label}" retorna ao Início`, s2.act[0] === expect, s2.act[0]);
    else check(`Voltar da pendência "${label}" não deixa beco`, layoutOk(s2) && (s2.sinNav || s2.act[0] === 'screen-sin-detail'), JSON.stringify(s2));
  }
  // C. cada linha de lista em cada aba abre detalhe e o voltar volta à mesma aba
  for(const tab of ['comunicados','servicos','ocorrencias']){
    await p.click('#' + TABS[tab]);
    const chips = await p.locator('#sinTabBody .docs-chips .faq-chip').count();
    for(let c = 0; c < chips; c++){
      await p.locator('#sinTabBody .docs-chips .faq-chip').nth(c).click();
      const rows = await p.locator('#sinTabBody .faq-list .faq-row').count();
      for(let r = 0; r < rows; r++){
        await p.locator('#sinTabBody .faq-list .faq-row').nth(r).click();
        const s1 = await state(p);
        await p.click('#screen-sin-detail .back-btn');
        const s2 = await state(p);
        check(`${tab} filtro ${c} linha ${r}: abre e volta para a aba`, s1.act[0] === 'screen-sin-detail' && s1.activeNav[0] === TABS[tab] && s2.act[0] === 'screen-sin-tab' && s2.activeNav[0] === TABS[tab], `${s1.act[0]} -> ${s2.act[0]}`);
      }
    }
  }
  // D. telas de formulário escondem a barra; trocar de aba no meio não é possível
  await p.click('#sNavComunicados'); await p.click('text=Novo comunicado');
  let s = await state(p);
  check('Formulário de comunicado esconde a barra', !s.sinNav && s.gap === 0, JSON.stringify(s));
  // E. alvos de toque >= 44px no síndico
  const small = await p.evaluate(() => {
    const out = []; const go = () => {
      document.querySelectorAll('.screen.active button, .screen.active [role="button"], #sindicoNav .nav-item').forEach(el => {
        const r = el.getBoundingClientRect(); if(r.width && r.height && (r.height < 44 || r.width < 44)) out.push((el.id || el.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + el.textContent.trim().slice(0,30) + '"');
      }); };
    go(); return out; });
  check('Alvos de toque no formulário >= 44px', small.length === 0, small.join(' | '));
  const smallTabs = [];
  for(const id of Object.values(TABS)){
    await p.click('#sinDetActions').catch(()=>{});
    await p.evaluate(i => document.getElementById(i).click(), id);
    smallTabs.push(...await p.evaluate(() => [...document.querySelectorAll('.screen.active button, .screen.active [role="button"], #sindicoNav .nav-item')].map(el => { const r = el.getBoundingClientRect(); return r.width && r.height && (r.height < 44 || r.width < 44) ? (el.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + el.textContent.trim().slice(0,25) + '"') : null; }).filter(Boolean)));
  }
  check('Alvos de toque nas abas >= 44px', smallTabs.length === 0, [...new Set(smallTabs)].join(' | '));
  // F. foco do teclado: cada tela nova recebe foco no título
  await p.click('#sNavServicos');
  const foc = await p.evaluate(() => document.activeElement && document.activeElement.textContent.trim());
  check('Foco vai para o título ao trocar de aba', foc === 'Serviços', foc);
  // G. leitor de tela: rótulos nos botões só com ícone e nas linhas de pendência
  const unlabeled = await p.evaluate(() => [...document.querySelectorAll('#sindicoNav button, #screen-sin-detail .back-btn')].filter(b => !(b.getAttribute('aria-label') || b.textContent.trim())).length);
  check('Botões da barra e voltar têm nome acessível', unlabeled === 0, unlabeled);
  check('Sem erros JS na navegação dirigida', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // H. macaco: 600 cliques aleatórios, 3 sementes, procurando erro, beco sem saída e layout quebrado
  const monkey = []; let clicks = 0;
  for(const seed of [7, 42, 99]){
    p = await open(b, '?perfil=sindico&demo=1');
    let x = seed; const rnd = n => (x = (x * 9301 + 49297) % 233280) % n;
    for(let i = 0; i < 200; i++){
      const cands = await p.evaluate(() => {
        const els = [...document.querySelectorAll('.phone button:not([disabled]), .phone [onclick]:not(button)')].filter(el => {
          const r = el.getBoundingClientRect(); if(!r.width || !r.height) return false;
          const st = getComputedStyle(el); if(st.visibility === 'hidden') return false;
          if(el.closest('[inert]')) return false;
          const t = el.textContent; if(/Sair/.test(t)) return false; // não sai da conta
          return true; });
        document.querySelectorAll("[data-mk]").forEach(e => e.removeAttribute("data-mk")); els.forEach((el, i) => el.dataset.mk = i); return els.length; });
      if(!cands){ monkey.push(`semente ${seed}, passo ${i}: nenhum elemento clicável (beco sem saída)`); break; }
      const k = rnd(cands);
      const label = await p.evaluate(k => { const el = document.querySelector(`[data-mk="${k}"]`); return (el.id || el.className) + ' "' + el.textContent.trim().slice(0,30) + '"'; }, k);
      await p.locator(`[data-mk="${k}"]`).first().click({timeout: 2000, force: true}).catch(e => monkey.push(`semente ${seed}: clique falhou em ${label}`));
      clicks++;
      const s = await state(p);
      if(p.errors.length){ monkey.push(`semente ${seed}, após ${label}: ${p.errors.join(' | ')}`); p.errors = []; }
      if(s.act[0] && s.act[0].startsWith('screen-sin') || s.act[0] === 'screen-sindico-home' || s.act[0] === 'screen-docs'){
        if(!layoutOk(s)) monkey.push(`semente ${seed}, após ${label}: layout ${JSON.stringify(s)}`);
        const exits = await p.evaluate(() => !!document.querySelector('.screen.active .back-btn') || getComputedStyle(document.getElementById('sindicoNav')).display !== 'none' || document.querySelectorAll('.screen.active button').length > 0);
        if(!exits) monkey.push(`semente ${seed}, após ${label}: tela sem saída ${s.act[0]}`);
      } else if(s.act[0] !== 'screen-sin-status') {
        monkey.push(`semente ${seed}, após ${label}: saiu da jornada do síndico para ${s.act[0]} (perfil ${s.profile})`);
      }
    }
    await p.close();
  }
  const uniq = [...new Set(monkey)];
  check(`Clique aleatório (${clicks} cliques) sem erro, beco ou layout quebrado`, uniq.length === 0, '\n   ' + uniq.slice(0, 25).join('\n   '));
  await b.close();
  results.forEach(r => console.log((r.ok ? 'PASS' : 'FAIL') + '  ' + r.n + (r.ok ? '' : '   -> ' + r.info)));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passaram`);
})();
