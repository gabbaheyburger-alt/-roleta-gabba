// Testes do servidor do Checklist do Salão. Uso: node assistente/dev/salao-testar.mjs
import { novoSalao } from './salao-simulador.mjs';

const salao = novoSalao(':memory:');
const chamar = async (acao, corpo) => { const r = await salao.fetch(new Request('http://x/salao/' + acao, { method: 'POST', body: JSON.stringify(corpo) })); return { status: r.status, ...(await r.json()) }; };
let ok = 0, ruim = 0;
const teste = async (nome, fn) => { try { await fn(); ok++; console.log('  ✓', nome); } catch (e) { ruim++; console.log('  ✗', nome, '→', e.message); } };
const igual = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); };
const verdade = (v, m) => { if (!v) throw new Error(m || 'falhou'); };

console.log('Checklist do Salão · testes');
await teste('link sem loja ou com loja que não existe é recusado', async () => {
  igual((await chamar('estado', {})).status, 404);
  igual((await chamar('estado', { loja: 'xyz' })).erro, 'loja_inexistente');
});
let E;
await teste('Gabba, Uau! e Feijuca existem desde o começo, sem pessoas', async () => {
  E = await chamar('estado', { loja: 'gabba' });
  igual(E.loja.nome, 'Gabba Hey Burger'); igual(E.config.pessoas.length, 0); verdade(E.config.tarefas.length > 40);
  igual((await chamar('estado', { loja: 'uau' })).config.modelo, 1);
});
await teste('PIN: primeira vez cria, depois confere e trava após 5 erros', async () => {
  igual((await chamar('dono', { loja: 'gabba', pin: '1111' })).erro, 'sem_pin');
  igual((await chamar('dono-pin', { loja: 'gabba', pin: '4321' })).ok, true);
  igual((await chamar('dono', { loja: 'gabba', pin: '0000' })).status, 401);
  igual((await chamar('dono', { loja: 'gabba', pin: '4321' })).status, 200);
});
let C;
await teste('Ajustes: cadastrar a equipe vale para todos', async () => {
  C = (await chamar('dono', { loja: 'gabba', pin: '4321' })).config;
  C.pessoas = [{ n: 'Natasha', f: 'Recepção' }, { n: 'Jessica', f: 'Garçom' }, { n: 'Jessy', f: 'Folguista' }];
  const r = await chamar('dono-config', { loja: 'gabba', pin: '4321', config: C });
  igual(r.ok, true); C = r.config;
  igual((await chamar('estado', { loja: 'gabba' })).config.pessoas.map((p) => p.n), ['Natasha', 'Jessica', 'Jessy']);
  igual((await chamar('estado', { loja: 'uau' })).config.pessoas.length, 0, 'Uau não pode ver a equipe do Gabba:');
});
const tarefa = (f, turno, i = 0) => C.tarefas.filter((t) => t.f === f && t.turno === turno && !t.dias.length && !t.ajuda)[i];
await teste('marcar tarefa grava o horário; falta tira o feito', async () => {
  const t = tarefa('Recepção', 'abertura');
  let r = await chamar('acao', { loja: 'gabba', op: { tipo: 'marcar', pessoa: 'Natasha', turno: 'abertura', item: t.id } });
  verdade(/^\d\d:\d\d$/.test(r.S.p.Natasha.abertura.done[t.id]));
  r = await chamar('acao', { loja: 'gabba', op: { tipo: 'falta', pessoa: 'Natasha', turno: 'abertura', item: t.id, motivo: 'Quebrado', obs: 'impressora' } });
  igual(r.S.p.Natasha.abertura.miss[t.id], 'Quebrado · impressora'); verdade(!r.S.p.Natasha.abertura.done[t.id]);
});
await teste('folguista escolhe a função do dia', async () => {
  igual((await chamar('acao', { loja: 'gabba', op: { tipo: 'enviar', pessoa: 'Jessy', turno: 'abertura' } })).status, 400);
  const r = await chamar('acao', { loja: 'gabba', op: { tipo: 'role', pessoa: 'Jessy', funcao: 'Garçom' } });
  igual(r.S.roles.Jessy, 'Garçom');
});
await teste('ajuda entre celulares: "Ajudei" num, "Sim, tive ajuda" no outro', async () => {
  const t = C.tarefas.find((x) => x.ajuda === 'Recepção' && x.turno === 'abertura');
  await chamar('acao', { loja: 'gabba', op: { tipo: 'ajudei', pessoa: 'Natasha', item: t.id } });
  const r = await chamar('acao', { loja: 'gabba', op: { tipo: 'conf', item: t.id, valor: true } });
  igual(r.S.ajuda[t.id].por, 'Natasha'); igual(r.S.ajuda[t.id].conf, true);
});
await teste('enviar guarda o resumo do turno (% e o que faltou)', async () => {
  const r = await chamar('acao', { loja: 'gabba', op: { tipo: 'enviar', pessoa: 'Natasha', turno: 'abertura' } });
  const s = r.S.p.Natasha.abertura;
  verdade(s.sent && s.snap); igual(s.snap.f, 'Recepção'); igual(s.snap.faltas.length, 1); verdade(s.snap.nao.length > 0); verdade(s.snap.pc < 100);
});
await teste('ronda grava o horário', async () => {
  const r = await chamar('acao', { loja: 'gabba', op: { tipo: 'ronda', pessoa: 'Jessica' } });
  igual(r.S.p.Jessica.rondas.length, 1);
});
await teste('pendência: criar num celular e dar baixa no outro', async () => {
  const n = await chamar('pend-nova', { loja: 'gabba', tipo: 'Crédito de cliente', cli: 'Carlos', tel: '(85) 9 9999-0000', oq: 'Coca não entregue', por: 'Natasha' });
  igual((await chamar('estado', { loja: 'gabba' })).pend.length, 1);
  await chamar('pend-baixa', { loja: 'gabba', id: n.pendencia.id, por: 'Jessica', como: 'Cliente voltou e recebeu' });
  const e = await chamar('estado', { loja: 'gabba' });
  igual(e.pend.length, 0); igual(e.resolvidas[0].baixa.por, 'Jessica');
  igual((await chamar('estado', { loja: 'uau' })).pend.length, 0);
});
await teste('diário: recado privado nunca aparece para a equipe', async () => {
  await chamar('diario-novo', { loja: 'gabba', tipo: 'Desabafo', txt: 'privado', por: 'Jessica', para: 'equipe' });
  await chamar('diario-novo', { loja: 'gabba', tipo: 'Observação', txt: 'recado geral', por: 'Natasha', para: 'equipe' });
  const e = await chamar('estado', { loja: 'gabba' });
  igual(e.diario.map((x) => x.txt), ['recado geral']);
  const d = await chamar('dono', { loja: 'gabba', pin: '4321' });
  igual(d.diario.length, 2);
  const priv = d.diario.find((x) => x.priv);
  await chamar('dono-lido', { loja: 'gabba', pin: '4321', id: priv.id, lido: true });
  verdade((await chamar('dono', { loja: 'gabba', pin: '4321' })).diario.find((x) => x.id === priv.id).lido);
});
await teste('loja nova começa com as tarefas como modelo e sem pessoas', async () => {
  const r = await chamar('dono-lojas', { loja: 'gabba', pin: '4321', op: 'nova', nome: 'Loja Nova' });
  igual(r.id, 'lojanova');
  const e = await chamar('estado', { loja: 'lojanova' });
  igual(e.config.pessoas.length, 0); igual(e.config.modelo, 1);
});
await teste('demonstração abre com dados fictícios e PIN 1234', async () => {
  const e = await chamar('estado', { loja: 'demo' });
  igual(e.demo, true); igual(e.config.pessoas.map((p) => p.n), ['Ana', 'Bruno', 'Carla']);
  const d = await chamar('dono', { loja: 'demo', pin: '1234' });
  verdade(Object.values(d.dias).filter((S) => S.p).length >= 10, 'sem histórico');
  igual((await chamar('dono', { loja: 'demo', pin: '4321' })).status, 401, 'PIN do Gabba não abre a demo:');
});
await teste('zerar apaga registros e mantém equipe e PIN', async () => {
  await chamar('pend-nova', { loja: 'gabba', txt: 'crédito teste', por: 'Natasha' }).catch(() => {});
  const antes = await chamar('dono', { loja: 'gabba', pin: '4321' });
  verdade(Object.values(antes.dias).some((S) => S && Object.keys(S).length) || antes.diario.length || antes.pend.length, 'nada para zerar');
  const recusa = await chamar('dono-zerar', { loja: 'gabba', pin: '4321', confirma: 'sim' });
  verdade(recusa.erro, 'zerou sem confirmação');
  await chamar('dono-zerar', { loja: 'gabba', pin: '4321', confirma: 'zerar' });
  const d = await chamar('dono', { loja: 'gabba', pin: '4321' });
  igual(d.diario.length, 0); igual(d.pend.length, 0);
  verdade(Object.values(d.dias).every((S) => !S || !Object.keys(S.p || {}).length), 'sobrou registro');
  verdade(d.config.pessoas.length > 0, 'apagou a equipe');
});
await teste('prazo de fim de semana vale nos dias marcados e passa da meia-noite', async () => {
  const { prazoDo, minPrazo, limparConfig } = await import('../salao-regras.js');
  const d = await chamar('dono', { loja: 'gabba', pin: '4321' });
  const cfg = limparConfig({ ...d.config, prazoFds: { dias: [5, 6, 0], abertura: '16:30', fechamento: '00:30' } });
  igual(cfg.prazoFds.dias, [5, 6, 0]);
  igual(prazoDo(cfg, '2026-12-12', 'fechamento'), '00:30'); // sábado
  igual(prazoDo(cfg, '2026-12-14', 'fechamento'), cfg.prazo.fechamento); // segunda
  igual(minPrazo('00:30'), 1470);
  igual(limparConfig({ ...d.config, prazoFds: { dias: [] } }).prazoFds, undefined);
});
await teste('logo da loja: salva, aparece para a equipe e pode ser tirada', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  igual((await chamar('dono-logo', { loja: 'gabba', pin: '4321', id: 'gabba', logo: 'data:text/html;base64,AAAA' })).status, 400);
  await chamar('dono-logo', { loja: 'gabba', pin: '4321', id: 'gabba', logo: png });
  igual((await chamar('estado', { loja: 'gabba' })).loja.logo, png);
  await chamar('dono-logo', { loja: 'gabba', pin: '4321', id: 'gabba', logo: null });
  igual((await chamar('estado', { loja: 'gabba' })).loja.logo, undefined);
});
await teste('lista vazia: apaga tarefas só da loja aberta', async () => {
  await chamar('dono-lojas', { loja: 'gabba', pin: '4321', op: 'nova', nome: 'Uau Teste' });
  const d = await chamar('dono', { loja: 'uauteste', pin: '4321' });
  await chamar('dono-config', { loja: 'uauteste', pin: '4321', config: { ...d.config, tarefas: [] } });
  igual((await chamar('estado', { loja: 'uauteste' })).config.tarefas.length, 0);
  verdade((await chamar('estado', { loja: 'gabba' })).config.tarefas.length > 0, 'apagou do Gabba');
});
await teste('prazo próprio da função e setor', async () => {
  const { prazoDo, setorDe, limparConfig } = await import('../salao-regras.js');
  const d = await chamar('dono', { loja: 'gabba', pin: '4321' });
  const funcoes = [...d.config.funcoes, { n: 'Cozinha', s: 'Cozinha', ronda: { min: 0 }, prazo: { abertura: '16:00', fechamento: '' } }];
  const cfg = limparConfig({ ...d.config, funcoes, prazoFds: { dias: [6], abertura: '15:00', fechamento: '00:30' } });
  igual(prazoDo(cfg, '2026-12-14', 'abertura', 'Cozinha'), '16:00'); // segunda: prazo da cozinha
  igual(prazoDo(cfg, '2026-12-14', 'fechamento', 'Cozinha'), cfg.prazo.fechamento); // sem prazo próprio de fechamento
  igual(prazoDo(cfg, '2026-12-12', 'abertura', 'Cozinha'), '15:00'); // sábado: fim de semana da loja
  igual(prazoDo(cfg, '2026-12-14', 'abertura', 'Recepção'), cfg.prazo.abertura);
  igual(setorDe(cfg, 'Cozinha'), 'Cozinha'); igual(setorDe(cfg, 'Recepção'), 'Salão');
});
await teste('esqueci o PIN: código errado é recusado e o PIN continua', async () => {
  const r = await chamar('pin-recupera', { loja: 'gabba', codigo: 'AAAA-BBBB-CCCC', novo: '9999' });
  verdade(r.erro && /errado/.test(r.erro), 'aceitou código errado');
  verdade(!(await chamar('dono', { loja: 'gabba', pin: '4321' })).erro, 'PIN antigo parou de funcionar');
});
await teste('minha semana: nota, comparação e sequência no prazo', async () => {
  const { semanaDaPessoa } = await import('../salao-regras.js');
  const snap = (pc, atraso = 0) => ({ snap: { f: 'Recepção', tot: 10, feitas: pc / 10, pc, faltas: [], nao: [], prazo: '17:00', atraso }, sent: '16:50', done: {}, miss: {} });
  const dia = (d, pc, atraso) => ({ d, S: pc == null ? {} : { p: { Ana: { abertura: snap(pc, atraso), fechamento: snap(pc) } } } });
  const D = ['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13','2026-12-14'];
  const dias = D.map((d, i) => dia(d, i < 7 ? 70 : i === 9 ? null : 90, i === 8 ? 10 : 0));
  const m = semanaDaPessoa(dias, 'Ana');
  igual(m.notaAnt, 7); igual(m.nota, 8.6); // 90% → 9,0 − 0,4 (1 atraso)
  igual(m.seq, 4); // 14, 13, 12, 11 no prazo; 10 folga; 9 atrasou
  igual(m.dias.length, 7);
});
await teste('PIN da pessoa: cria, confere e protege as marcações', async () => {
  const e = await chamar('estado', { loja: 'gabba' }); const nome = e.config.pessoas[0].n;
  const t = e.config.tarefas.find((x) => x.turno === 'abertura');
  const op = { tipo: 'marcar', pessoa: nome, turno: 'abertura', item: t.id, feito: true };
  verdade(!(await chamar('acao', { loja: 'gabba', op })).erro, 'sem PIN criado deveria passar');
  verdade(!(await chamar('ppin', { loja: 'gabba', pessoa: nome, op: 'criar', novo: '2580' })).erro, 'não criou');
  verdade((await chamar('ppin', { loja: 'gabba', pessoa: nome, op: 'criar', novo: '1111' })).erro, 'criou duas vezes');
  igual((await chamar('estado', { loja: 'gabba' })).ppins.includes(nome), true);
  verdade((await chamar('acao', { loja: 'gabba', op })).ppin, 'marcou sem PIN');
  verdade((await chamar('acao', { loja: 'gabba', op, ppin: '0000' })).ppin, 'marcou com PIN errado');
  verdade(!(await chamar('acao', { loja: 'gabba', op, ppin: '2580' })).erro, 'PIN certo recusado');
  verdade(!(await chamar('ppin', { loja: 'gabba', pessoa: nome, op: 'conferir', ppin: '2580' })).erro, 'conferir falhou');
  await chamar('dono-ppin-zerar', { loja: 'gabba', pin: '4321', nome });
  igual((await chamar('estado', { loja: 'gabba' })).ppins.includes(nome), false);
});
await teste('falta avisada não baixa a nota; feito com aviso conta como feito', async () => {
  const { aplicar, resumoDoDia, novaConfig } = await import('../salao-regras.js');
  const C = novaConfig(); const nome = C.pessoas.length ? C.pessoas[0].n : null;
  if (!nome) { C.pessoas.push({ n: 'Teste', f: C.funcoes[0].n, c: '#123' }); }
  const n = C.pessoas[0].n, f = C.pessoas[0].f, dia = '2026-12-14', ts = Date.parse(dia + 'T19:00:00Z');
  const lista = C.tarefas.filter((x) => x.f === f && x.turno === 'abertura' && !(x.dias && x.dias.length));
  verdade(lista.length >= 3, 'poucas tarefas');
  const S = {};
  lista.slice(1).forEach((x) => aplicar(C, S, { tipo: 'marcar', pessoa: n, turno: 'abertura', item: x.id }, dia, ts));
  aplicar(C, S, { tipo: 'falta', pessoa: n, turno: 'abertura', item: lista[0].id, motivo: 'Acabou no estoque' }, dia, ts);
  aplicar(C, S, { tipo: 'marcar', pessoa: n, turno: 'abertura', item: lista[1].id, obs: 'sem maracujá' }, dia, ts);
  igual(aplicar(C, S, { tipo: 'enviar', pessoa: n, turno: 'abertura' }, dia, ts), '');
  const sp = S.p[n].abertura.snap;
  igual(sp.avisos.length, 1); igual(sp.faltas.length, 1);
  igual(resumoDoDia(S, n).pc, Math.round(sp.feitas / (sp.tot - 1) * 100)); // a falta avisada saiu da conta
  verdade(resumoDoDia(S, n).pc > Math.round(sp.feitas / sp.tot * 100), 'falta ainda baixa a nota');
});
await teste('falta por estoque vira pendência Aguardando estoque (sem repetir)', async () => {
  const e = await chamar('estado', { loja: 'gabba' }); const p0 = e.config.pessoas[0];
  const t = e.config.tarefas.find((x) => x.turno === 'abertura' && x.f === p0.f);
  const op = { tipo: 'falta', pessoa: p0.n, turno: 'abertura', item: t.id, motivo: 'Pedido, aguardando', obs: 'pedi às 15h' };
  await chamar('acao', { loja: 'gabba', op }); await chamar('acao', { loja: 'gabba', op });
  const ps = (await chamar('estado', { loja: 'gabba' })).pend.filter((p) => p.item === t.id);
  igual(ps.length, 1); igual(ps[0].tipo, 'Aguardando estoque');
  await chamar('pend-baixa', { loja: 'gabba', id: ps[0].id, como: 'Chegou do estoque', por: p0.n });
  igual((await chamar('estado', { loja: 'gabba' })).pend.filter((p) => p.item === t.id).length, 0);
});
await teste('Não deu tempo e Outro baixam a nota; Outro exige justificativa', async () => {
  const { aplicar, resumoDoDia, novaConfig } = await import('../salao-regras.js');
  const C = novaConfig(); if (!C.pessoas.length) C.pessoas.push({ n: 'Teste', f: C.funcoes[0].n, c: '#123' });
  const n = C.pessoas[0].n, f = C.pessoas[0].f, dia = '2026-12-14', ts = Date.parse(dia + 'T19:00:00Z');
  const lista = C.tarefas.filter((x) => x.f === f && x.turno === 'abertura' && !(x.dias && x.dias.length));
  const S = {};
  verdade(aplicar(C, S, { tipo: 'falta', pessoa: n, turno: 'abertura', item: lista[0].id, motivo: 'Outro' }, dia, ts), 'Outro sem justificativa passou');
  aplicar(C, S, { tipo: 'falta', pessoa: n, turno: 'abertura', item: lista[0].id, motivo: 'Não deu tempo' }, dia, ts);
  aplicar(C, S, { tipo: 'enviar', pessoa: n, turno: 'abertura' }, dia, ts);
  const sp = S.p[n].abertura.snap;
  igual(resumoDoDia(S, n).pc, Math.round(sp.feitas / sp.tot * 100)); // Não deu tempo continua na conta
});
await teste('ciente na pendência: registra quem viu sem dar baixa', async () => {
  await chamar('pend-nova', { loja: 'gabba', tipo: 'Outro', cli: 'App de motoqueiros', oq: 'Confere', por: 'Natasha' });
  const p = (await chamar('estado', { loja: 'gabba' })).pend.find((x) => x.cli === 'App de motoqueiros');
  await chamar('pend-ciente', { loja: 'gabba', id: p.id, por: 'Jessica' });
  const q = (await chamar('estado', { loja: 'gabba' })).pend.find((x) => x.id === p.id);
  verdade(q && q.vistos && q.vistos.Jessica, 'não registrou'); verdade(!q.baixa, 'deu baixa');
});
await teste('PIN trava depois de 5 erros', async () => {
  for (let i = 0; i < 5; i++) await chamar('dono', { loja: 'gabba', pin: '9999' });
  const r = await chamar('dono', { loja: 'gabba', pin: '4321' });
  igual(r.status, 401); verdade(/Espere/.test(r.erro));
});
console.log(ruim ? `\n${ruim} teste(s) falharam, ${ok} passaram.` : `\nTodos os ${ok} testes passaram.`);
process.exit(ruim ? 1 : 0);
