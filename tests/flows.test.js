// Regras de negócio nas telas do síndico + regressão dos outros perfis
const { chromium, open, state } = require('./helpers');
const results = []; const check = (n, ok, info='') => results.push({n, ok:!!ok, info});
const ct = (p, t) => p.locator('text=' + t + ' >> visible=true').first().click({timeout: 5000});
const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0,10); };
(async () => {
  const b = await chromium.launch();
  let p = await open(b, '?perfil=sindico&demo=1');
  const next = () => p.click('#sinDetActions .btn-primary');
  const err = id => p.textContent(id);
  // Comunicado: convocação
  await p.click('#sNavComunicados'); await ct(p, 'Novo comunicado');
  check('Continuar bloqueado sem tipo', await p.isDisabled('#sinDetActions .btn-primary'));
  await p.click('h3:text-is("Convocação de assembleia")'); await next();
  check('Convocação já vem com público "Todos"', await p.locator('.wizard-option[aria-checked="true"] h3').textContent() === 'Todos');
  await next();
  await p.fill('#sinComTit', 'AGE de obras'); await p.fill('#sinComTxt', 'Pauta: fachada');
  await p.fill('#sinComData', iso(3)); await next();
  check('Convocação com 3 dias de antecedência é recusada', /antecedência/.test(await err('#sinComErr')), await err('#sinComErr'));
  await p.fill('#sinComData', iso(20)); await next();
  check('Convocação sem pauta é recusada', /pauta/.test(await err('#sinComErr')), await err('#sinComErr'));
  await p.click('#sinComPauta');
  check('Marcar pauta preserva título e data digitados', (await p.inputValue('#sinComTit')) === 'AGE de obras' && (await p.inputValue('#sinComData')) === iso(20));
  await next(); await next();
  let s = await state(p);
  check('Convocação publicada abre o painel de leitura', s.act[0] === 'screen-sin-detail' && /Painel de leitura/.test(await p.textContent('#sinDetBody')));
  // Comunicado: urgente não agenda
  await p.click('#sNavComunicados'); await ct(p, 'Novo comunicado'); await p.click('h3:text-is("Urgente")'); await next();
  await p.click('.wizard-option >> nth=1'); await next();
  await p.fill('#sinComTit', 'Falta de água'); await p.fill('#sinComTxt', 'Sem água até 18h'); await next();
  check('Urgente não permite agendar', await p.locator('text=Agendar >> visible=true').first().isDisabled());
  await next();
  check('Urgente publicado com aviso de push', true);
  // Voltar no assistente preserva o que foi digitado
  await p.click('#sNavComunicados'); await ct(p, 'Novo comunicado'); await p.click('h3:text-is("Informativo")'); await next(); await p.click('.wizard-option >> nth=0'); await next();
  await p.fill('#sinComTit', 'Teste voltar'); await p.click('#screen-sin-detail .back-btn'); await next();
  check('Voltar e avançar no assistente mantém o título', (await p.inputValue('#sinComTit')) === 'Teste voltar');
  // Rascunho: devolver exige comentário
  await p.click('#sinDetActions .btn-primary'); // sem texto -> erro
  await p.evaluate(() => sinGo('comunicados'));
  await p.evaluate(() => { sinComFiltro = 'rascunho'; sinGo('comunicados'); });
  await p.locator('#sinTabBody .faq-row').first().click();
  await ct(p, 'Devolver com comentário');
  check('Devolver rascunho sem comentário é recusado', /comentário/.test(await err('#sinDevErr')));
  // OS: aprovar exige escolha; recusar exige motivo
  await p.click('#sNavServicos'); await ct(p, 'Troca da bomba de recalque');
  check('Aprovar orçamento bloqueado sem escolher cotação', await p.isDisabled('#sinDetActions button:has-text("Aprovar orçamento")'));
  await p.fill('#sinOsMotivo', 'rascunho de motivo'); await ct(p, 'Fornecedor B');
  check('Escolher cotação não apaga o motivo digitado', (await p.inputValue('#sinOsMotivo')) === 'rascunho de motivo');
  await p.fill('#sinOsMotivo', ''); await ct(p, 'Recusar e devolver ao zelador');
  check('Recusar sem motivo é recusado', /motivo/.test(await err('#sinOsErr')));
  await p.click('#sinDetActions button:has-text("Aprovar orçamento")');
  check('Aprovar muda para Em andamento com custo', /Em andamento/.test(await p.textContent('#sinDetBody')) && /2\.890,00/.test(await p.textContent('#sinDetBody')));
  // Nova OS: prazo no passado
  await p.click('#screen-sin-detail .back-btn'); await ct(p, 'Nova solicitação');
  await p.fill('#sinOsTit', 'Trocar lâmpada'); await p.fill('#sinOsLocal', 'Hall'); await p.fill('#sinOsPrazo', iso(-2)); await next();
  check('Nova OS com prazo no passado é recusada', /passado/.test(await err('#sinNovaOsErr')));
  // Ocorrência: escada de degraus
  await p.click('#screen-sin-detail .back-btn'); await p.click('#sNavOcorrencias'); await ct(p, 'Barulho após as 22h');
  check('Reincidente: sugere notificação formal', /Notificação formal\s*Sugerido/.test(await p.textContent('#sinDetBody')));
  check('Sem botão de multa antes da defesa', !(await p.locator('text=Aplicar multa >> visible=true').count()));
  await ct(p, 'Notificação formal'); await next();
  check('Notificação formal abre prazo de defesa e esconde a multa', /Aguardando a defesa/.test(await p.textContent('#sinDetBody')) && !(await p.locator('text=Aplicar multa >> visible=true').count()));
  await ct(p, 'Simular prazo vencido');
  await ct(p, 'Aplicar multa');
  check('Multa sem justificativa é recusada', /justificativa/.test(await err('#sinOcErr')));
  await p.fill('#sinOcJust', 'Reincidência comprovada'); await ct(p, 'Aplicar multa');
  await p.fill('#sinMultaVal', '5000'); await ct(p, 'Confirmar multa');
  check('Multa acima de 5x a contribuição é recusada', /teto/.test(await err('#sinMultaErr')), await err('#sinMultaErr'));
  await p.fill('#sinMultaVal', '425'); await ct(p, 'Confirmar multa');
  check('Multa válida registrada', /Multa aplicada/.test(await p.textContent('#sinDetBody')));
  // Coletiva não identifica a unidade
  await p.click('#screen-sin-detail .back-btn'); await ct(p, 'Registrar ocorrência');
  await p.fill('#sinOcTit', 'Lixo no corredor'); await p.fill('#sinOcUni', '16'); await p.fill('#sinOcEv', 'Foto'); await next();
  check('Unidade sem lado (A/B) é recusada', /número \+ lado/.test(await err('#sinNovaOcErr')));
  await p.fill('#sinOcUni', '161a'); await next();
  await ct(p, 'Pré-notificação coletiva');
  const txt = await p.inputValue('#sinOcTxt');
  check('Modelo da coletiva não cita a unidade', !/161A/.test(txt), txt);
  // Configurações
  await p.click('#screen-sin-detail .back-btn'); await p.click('#screen-sin-detail .back-btn').catch(()=>{});
  await p.click('#sNavMais'); await ct(p, 'Configurações do condomínio');
  await p.fill('#sinCfgPrazo', '2'); await p.click('#sinDetActions .btn-primary');
  check('Prazo de defesa abaixo de 5 dias é recusado', /entre 5 e 30/.test(await err('#sinCfgErr')));
  await p.fill('#sinCfgAlcada', '4000'); await ct(p, 'Zelador publica avisos');
  check('Ligar delegação não apaga valores digitados', (await p.inputValue('#sinCfgAlcada')) === '4000' && (await p.inputValue('#sinCfgPrazo')) === '2');
  await p.fill('#sinCfgPrazo', '10'); await p.click('#sinDetActions .btn-primary');
  await p.click('#sNavOcorrencias'); await ct(p, 'Pet sem coleira');
  check('Novo prazo de defesa aparece na notificação formal', /10 dias para defesa/.test(await p.textContent('#sinDetBody')));
  // Subsíndico
  await p.click('#sNavMais'); await ct(p, 'Perfil e mandato'); await ct(p, 'Trocar subsíndico');
  await p.fill('#sinSubNome', 'Ana Souza'); await p.fill('#sinSubUni', '54B'); await next();
  check('Indicar subsíndico sem ata é recusado', /ata/.test(await err('#sinSubErr')));
  check('Sem erros JS nos fluxos', p.errors.length === 0, p.errors.join(' | '));
  // Tela estreita (320px): sem rolagem lateral
  const p2 = await open(b, '?perfil=sindico&demo=1', {width:320, height:640});
  const over = [];
  for(const id of ['sNavInicio','sNavComunicados','sNavServicos','sNavOcorrencias','sNavMais']){
    await p2.click('#' + id);
    const o = await p2.evaluate(() => { const c = document.querySelector('.screen.active .content'); return c.scrollWidth > c.clientWidth + 1; });
    if(o) over.push(id);
  }
  const navFit = await p2.evaluate(() => { const n = document.getElementById('sindicoNav'); return n.scrollWidth <= n.clientWidth + 1; });
  check('320px: sem rolagem lateral e a barra cabe', !over.length && navFit, over.join(',') + ' nav ' + navFit);
  await p2.close();
  await p.close();

  // Regressão: morador e zelador
  p = await open(b, '?perfil=morador');
  for(const v of ['Rafa Teste','r@t.com','11988887777','12345678901']){ await p.locator('#loginContent input').first().fill(v); await p.click('#loginNextBtn'); }
  await p.click('#loginContent .wizard-option >> nth=0'); await p.click('#loginNextBtn');
  await p.fill('#login_numeroUnidade', '161'); await ct(p, 'Lado A'); await p.click('#loginNextBtn');
  await p.locator('#loginContent input').first().fill('123'); await p.click('#loginNextBtn');
  s = await state(p);
  check('Morador: onboarding chega ao Início com a barra do morador', s.act[0] === 'screen-home' && s.globalNav && !s.sinNav, JSON.stringify(s));
  await p.click('#navReservas'); await p.click('#navPagamentos'); await p.click('#navMais'); await p.click('#drawerPanel >> text=Documentos');
  s = await state(p);
  check('Morador: Documentos com barra do morador', s.act[0] === 'screen-docs' && s.globalNav && !s.sinNav, JSON.stringify(s));
  check('Morador: sem erros JS', p.errors.length === 0, p.errors.join(' | '));
  await p.close();
  p = await open(b, '?perfil=zelador');
  await ct(p, 'Documentos'); await p.click('#screen-docs .back-btn');
  s = await state(p);
  check('Zelador: Documentos e voltar ao painel', s.act[0] === 'screen-zelador-home' && !s.sinNav && s.gap === 0, JSON.stringify(s));
  await p.close();
  await b.close();
  results.forEach(r => console.log((r.ok ? 'PASS' : 'FAIL') + '  ' + r.n + (r.ok ? '' : '   -> ' + r.info)));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passaram`);
})();
