import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { salao } from '../assistente/salao.js';
import { readFileSync } from 'node:fs';

const dia = 86400000;
const sexta = Date.parse('2026-12-11T20:15:00Z');
const gestor = { pin: '3456' };
function loja(base = {}) {
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    env: { SALAO_PIN: gestor.pin },
    sql: { exec: (s, ...args) => sqlite.prepare(s).all(...args) },
  };
  async function call(args = {}, now = sexta, status = 200) {
    const r = salao(
      db,
      {
        loja: 'gabba',
        cliente: 'grupo',
        dia: new Date(now - 10800000).toISOString().slice(0, 10),
        versao: 0,
        rev: 0,
        p: 'Natasha',
        turno: 'abertura',
        ...base,
        ...args,
      },
      now,
    );
    assert.equal(r.status, status);
    return r.json();
  }
  return call;
}

test('tarefas, falta, horário, ronda, confirmação e envio de sexta', async () => {
  const call = loja();
  const { C } = await call();
  const id = C.tarefas.find((x) => x.ajuda).id;
  await call({ op: 'tarefa', id: 't1', feita: true });
  await call({ op: 'tarefa', id: 't2', falta: 'Quebrado · tela' });
  await call({ op: 'ajuda', id, sim: true });
  await call({ op: 'confirma', id, p: 'Jessica', por: 'Natasha', sim: false });
  await call({ op: 'confirma', id, p: 'Jessica', por: 'Natasha', sim: true });
  await call({ op: 'ronda', p: 'Jessica', turno: 'turno' });
  const { S } = await call({ op: 'envia' });
  assert.equal(S.ajuda[id].conf, true);
  assert.deepEqual(S.Jessica.rondas, ['17:15']);
  const s = S.Natasha.abertura;
  assert.equal(s.done.t1, '17:15');
  assert.equal(s.miss.t2, 'Quebrado · tela');
  assert.equal(s.resumo.late, true);
  assert.equal(s.resumo.itens.length, 13);
  assert.equal(s.resumo.pc, 15);
  assert.equal((await call({ op: 'envia' }, sexta + dia)).S.Natasha.abertura.resumo.itens.length, 12);
});

test('diário privado não sai na resposta pública, leitura e desfazer depois de 40 dias', async () => {
  const call = loja();
  const item = { por: 'Jessy', txt: 'Restrito', tipo: 'Desabafo', priv: true };
  await call({ op: 'diario', item });
  const publicData = await call({
    op: 'diario',
    item: { ...item, txt: 'Recado', priv: false, tipo: 'Observação' },
  });
  assert.ok(!JSON.stringify(publicData).includes('Restrito'));
  assert.equal(publicData.S.diario.length, 1);
  const depois = sexta + 40 * dia;
  const id = (await call(gestor, depois)).diario.find((e) => e.priv).key;
  await assert.rejects(call({ op: 'lido', id, lido: true }, depois));
  for (const lido of [true, false]) {
    const r = await call({ ...gestor, op: 'lido', id, lido }, depois);
    assert.equal(!!r.diario.find((e) => e.key === id).lido, lido);
  }
});

test('vencimento, renovação e baixa entre celulares', async () => {
  const call = loja();
  const {
    pend: [{ id }],
  } = await call({ op: 'pend', item: { por: 'Jessica', tipo: 'Outro', cli: 'Mesa 3', oq: 'Água', tel: '' } });
  const depois = sexta + 8 * dia;
  assert.equal((await call({}, depois)).pend.length, 0);
  await assert.rejects(call({ op: 'renova', id }, depois));
  await call({ ...gestor, op: 'renova', id }, depois);
  assert.equal((await call({}, depois)).pend.length, 1);
  await call({ op: 'baixa', id, item: { como: 'Outro', obs: 'Resolvido', por: 'Natasha' } }, depois);
  assert.equal((await call({}, depois)).pend[0].baixa.por, 'Natasha');
});

test('PIN, lojas, folguista, revisão de ajustes e histórico preservado', async () => {
  const call = loja();
  await call({ loja: 'invalida' }, sexta, 404);
  await call({ pin: '1111' }, sexta, 403);
  const { C, lista } = await call(gestor);
  assert.equal((await call()).lista.length, 1);
  assert.equal((await call({ loja: 'feijuca' })).aberto, false);
  assert.equal((await call({ loja: 'feijuca' }, sexta + dia)).aberto, true);
  await call({ op: 'funcao', p: 'Jessy', f: 'Garçom' });
  assert.equal((await call()).S.roles.Jessy, 'Garçom');
  assert.deepEqual((await call({ loja: 'uau' })).S.roles, {});
  await call({ op: 'envia' });
  C.pessoas.shift();
  await assert.rejects(call({ op: 'cfg', C }));
  const result = await call({ ...gestor, op: 'cfg', C });
  assert.ok(result.historico[0][1].Natasha.abertura.resumo);
  await call({ ...gestor, op: 'cfg', C }, sexta, 409);
  await call({ ...gestor, op: 'lojas', rev: 1, lista: [...lista, { id: 'nova', nome: 'Nova' }] });
  const nova = await call({ loja: 'nova' });
  assert.equal(nova.C.pessoas.length, 0);
  assert.ok(nova.C.tarefas.length > 40);
});

test('demo reinicia na mudança de dia', async () => {
  const call = loja({ loja: 'demo', cliente: 'demo', p: 'Lia' });
  await call({ op: 'ronda', turno: 'turno' });
  assert.equal((await call()).S.Lia.rondas.length, 2);
  assert.equal((await call({}, sexta + dia)).S.Lia.rondas.length, 1);
});

test('arquivo do Hub é idempotente e aponta para a unidade escolhida', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE gabba_hub_links(id TEXT PRIMARY KEY,title TEXT,urls TEXT,active INTEGER)');
  const script = readFileSync(new URL('../salao/hub.sql', import.meta.url), 'utf8');
  db.exec(script);
  db.exec(script);
  const rows = db.prepare('SELECT * FROM gabba_hub_links').all();
  assert.equal(rows.length, 2);
  for (const row of rows)
    for (const [key, url] of Object.entries(JSON.parse(row.urls))) {
      assert.equal(new URL(url).searchParams.get('loja'), key);
      assert.equal(new URL(url).hash, row.id === 'salao' ? '' : '#painel');
    }
});
