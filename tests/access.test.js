// Testes de acesso: aprovação do Admin, mandato, papel errado, documentos
const { chromium, open, state } = require('./helpers');
const results = [];
const check = (name, ok, info='') => results.push({name, ok: !!ok, info});
(async () => {
  const b = await chromium.launch();
  // 1. Onboarding completo do síndico -> aguarda Admin
  let p = await open(b, '?perfil=sindico');
  const fill = async v => { await p.locator('#loginContent input').first().fill(v); await p.click('#loginNextBtn'); };
  await p.click('#loginNextBtn'); // aceitar convite
  await fill('Marcos Almeida'); await fill('marcos@exemplo.com'); await fill('11999998888'); await fill('12345678901');
  const opts = await p.locator('#loginContent .wizard-option h3').allTextContents();
  check('Onboarding não oferece mais "Síndico morador"', !opts.join('|').includes('morador'), opts.join(' / '));
  await p.click('#loginContent .wizard-option >> nth=1'); await p.click('#loginNextBtn');
  const t = await p.textContent('#loginStepTitle');
  check('Empresa pede razão social', t === 'Razão social', t);
  await fill('Gestão Predial Ltda');
  const today = new Date(); const iso = d => d.toISOString().slice(0,10);
  const ini = new Date(today); ini.setMonth(ini.getMonth()-1); const fim = new Date(today); fim.setFullYear(fim.getFullYear()+1);
  await p.fill('#login_mandatoInicio', iso(ini)); await p.fill('#login_mandatoFim', iso(fim)); await p.click('#loginNextBtn');
  let s = await state(p);
  check('Após cadastro: tela de aguardando Admin, sem barra', s.act[0] === 'screen-sin-status' && !s.sinNav && !s.globalNav, JSON.stringify(s));
  await p.evaluate(() => sinGo('servicos'));
  s = await state(p);
  check('Sem aprovação, ir direto para Serviços é barrado', s.act[0] === 'screen-sin-status', s.act[0]);
  await p.click('text=Simular aprovação do Admin');
  s = await state(p);
  check('Aprovado: entra no Início com a barra do síndico', s.act[0] === 'screen-sindico-home' && s.sinNav && !s.globalNav, JSON.stringify(s));
  check('Sem erros JS no onboarding', p.errors.length === 0, p.errors.join(' | '));
  await p.close();

  // 2. Mandato vencido
  p = await open(b, '?perfil=sindico&demo=vencido');
  s = await state(p);
  check('Mandato vencido: bloqueado ao entrar', s.act[0] === 'screen-sin-status' && !s.sinNav, JSON.stringify(s));
  for(const fn of ["sinGo('comunicados')","sinGo('mais')","goToSindicoHome()","sinGo('inicio')"]){
    await p.evaluate(fn); s = await state(p);
    check(`Vencido: ${fn} continua bloqueado`, s.act[0] === 'screen-sin-status', s.act[0]);
  }
  await p.click('text=Enviar nova ata');
  await p.click('#sinDetActions .btn-primary');
  const err = await p.textContent('#sinAtaErr');
  check('Nova ata sem arquivo é recusada', /Anexe/.test(err), err);
  await p.setInputFiles('#sinAtaArq', {name:'ata.pdf', mimeType:'application/pdf', buffer: Buffer.from('%PDF')});
  const f2 = new Date(); f2.setFullYear(f2.getFullYear()+3);
  await p.fill('#sinAtaFim', iso(f2)); await p.click('#sinDetActions .btn-primary');
  check('Nova ata com mais de 2 anos é recusada', /2 anos/.test(await p.textContent('#sinAtaErr')));
  f2.setFullYear(f2.getFullYear()-2); await p.fill('#sinAtaFim', iso(f2)); await p.click('#sinDetActions .btn-primary');
  s = await state(p);
  check('Nova ata válida vai para aprovação do Admin', s.act[0] === 'screen-sin-status' && /Admin/.test(await p.textContent('#sinStatusBody')));
  await p.click('text=Simular aprovação do Admin');
  s = await state(p);
  check('Depois da aprovação, painel liberado', s.act[0] === 'screen-sindico-home', s.act[0]);
  await p.close();

  // 3. Papel errado: morador não chega no painel do síndico
  p = await open(b, '?perfil=morador');
  await p.evaluate(() => sinGo('ocorrencias'));
  s = await state(p);
  check('Morador chamando o painel do síndico não entra nele', !s.act[0].startsWith('screen-sin') && s.act[0] !== 'screen-sindico-home' && !s.sinNav, JSON.stringify(s));
  await p.close();

  // 4. Documentos por papel
  p = await open(b, '?perfil=sindico&demo=1');
  await p.click('#sNavMais'); await p.click('text=Documentos');
  const nSin = await p.locator('#docsList .faq-row').count();
  const addSin = await p.isVisible('#docsAdd');
  s = await state(p);
  check('Síndico vê o acervo completo e o botão de envio', nSin === 21 && addSin, `${nSin} docs`);
  check('Documentos do síndico mantêm a barra com "Mais" ativo', s.sinNav && s.activeNav[0] === 'sNavMais' && s.gap === 80, JSON.stringify(s));
  await p.click('#screen-docs .back-btn'); s = await state(p);
  check('Voltar de Documentos leva para Mais', s.act[0] === 'screen-sin-tab' && (await p.textContent('#sinTabTitle')) === 'Mais', s.act[0]);
  await p.click('#sNavMais'); await p.click('text=Perfil e mandato'); await p.click('#sinDetActions >> text=Sair');
  s = await state(p);
  check('Sair do síndico esconde a barra do síndico', !s.sinNav, JSON.stringify(s));
  await p.close();
  const pz = await open(b, '?perfil=zelador');
  await pz.evaluate(() => goToDocs());
  const nZel = await pz.locator('#docsList .faq-row').count();
  s = await state(pz);
  check('Zelador vê só os liberados e sem barra do síndico', nZel < 21 && !s.sinNav && !(await pz.isVisible('#docsAdd')), `${nZel} docs`);
  await pz.close();

  await b.close();
  results.forEach(r => console.log((r.ok ? 'PASS' : 'FAIL') + '  ' + r.name + (r.ok ? '' : '   -> ' + r.info)));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passaram`);
})();
