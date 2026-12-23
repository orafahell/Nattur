# Testes do protótipo (perfil Síndico)

Scripts Playwright que abrem `prototype/index.html` direto do disco.

```bash
npm i -D playwright && npx playwright install chromium
node tests/access.test.js   # aprovação do Admin, mandato vencido, papel errado, documentos
node tests/nav.test.js      # abas, pendências, voltar, layout da barra, alvos de toque, 600 cliques aleatórios
node tests/flows.test.js    # regras: convocação, alçada, degraus de ocorrência, teto da multa, configurações, regressão
```

Atalhos de demonstração: `?perfil=sindico&demo=1` (conta de teste, mandato perto do fim) e `?perfil=sindico&demo=vencido`.
