const COLORS = ['#c8102e', '#1d5fa8', '#7a3fb0', '#1f8a4c', '#c96a00', '#0f7c86', '#8a5a2b', '#d1366f'];
const TURNOS = [
  ['abertura', 'Abertura'],
  ['turno', 'Durante'],
  ['fechamento', 'Fechamento'],
];
const DN = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'],
  DNL = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MOTIVOS = ['Acabou no estoque', 'Pedido, aguardando', 'Quebrado', 'Não deu tempo'];
const FOLG = 'Folguista';

/* ---------- Configuração padrão (o dono muda em Ajustes) ---------- */
let n = 0;
const T = (f, turno, g, q, dias, ajuda) => ({
  id: 't' + ++n,
  f,
  turno,
  g,
  q,
  dias: dias || [],
  ajuda: ajuda || '',
});
const PADRAO = {
  prazo: { abertura: '17:00', fechamento: '23:00' },
  funcoes: [
    {
      n: 'Recepção',
      ronda: {
        t: 'Vistoria do salão interno',
        d: 'Chopeira sem chope derramado, mesas limpas e chão limpo.',
        b: 'Salão vistoriado agora',
        min: 120,
      },
    },
    {
      n: 'Garçom',
      ronda: {
        t: 'Ronda do banheiro',
        d: 'Banheiro limpo, com papel, sabonete e lixo em ordem.',
        b: 'Banheiro conferido agora',
        min: 120,
      },
    },
  ],
  pessoas: [
    { n: 'Natasha', f: 'Recepção', c: COLORS[0] },
    { n: 'Jessica', f: 'Garçom', c: COLORS[1] },
    { n: 'Jessy', f: FOLG, c: COLORS[2] },
  ],
  tarefas: [
    T('Recepção', 'abertura', 'Equipamentos', 'Computador e impressora ligados'),
    T('Recepção', 'abertura', 'Equipamentos', 'Sistemas abertos (Saipos, iFood, WhatsApp)'),
    T('Recepção', 'abertura', 'Equipamentos', 'Telão e som ligados e testados'),
    T('Recepção', 'abertura', 'Equipamentos', 'Karaokê ligado e testado', [5]),
    T('Recepção', 'abertura', 'Equipamentos', 'Maquininhas e celular carregando'),
    T('Recepção', 'abertura', 'Salão interno', 'Balcão da recepção limpo e organizado'),
    T('Recepção', 'abertura', 'Salão interno', 'Mesas do salão interno organizadas'),
    T('Recepção', 'abertura', 'Salão interno', 'Salão varrido e com pano passado'),
    T('Recepção', 'abertura', 'Salão interno', 'Cardápios limpos'),
    T('Recepção', 'abertura', 'Estoque', 'Bebidas suficientes para o turno'),
    T('Recepção', 'abertura', 'Estoque', 'Produtos pausados conferidos com a cozinha'),
    T('Recepção', 'turno', 'Durante o turno', 'Pedidos de bebidas feitos ao estoque'),
    T('Recepção', 'fechamento', 'Salão', 'Salão interno limpo e mesas organizadas'),
    T('Recepção', 'fechamento', 'Salão', 'Salão interno fechado'),
    T('Recepção', 'fechamento', 'Desligar', 'Karaokê desligado e guardado', [5]),
    T('Recepção', 'fechamento', 'Desligar', 'Telão e som desligados'),
    T('Recepção', 'fechamento', 'Desligar', 'Ar e cortina de ar desligados'),
    T('Recepção', 'fechamento', 'Desligar', 'Computador e maquininhas desligados'),
    T('Recepção', 'fechamento', 'Caixa e pedidos', 'Caixa fechado'),
    T('Recepção', 'fechamento', 'Caixa e pedidos', 'Solicitação ao estoque para amanhã feita'),
    T('Garçom', 'abertura', 'Mesas e cadeiras', 'Mesas e cadeiras retiradas do salão', [], 'Recepção'),
    T('Garçom', 'abertura', 'Chope', 'Barril pego e chope ligado', [], 'Recepção'),
    T('Garçom', 'abertura', 'Chope', 'Chopeira limpa'),
    T('Garçom', 'abertura', 'Chope', 'Canecas limpas e no freezer'),
    T('Garçom', 'abertura', 'Abastecimento', 'Gelo abastecido'),
    T('Garçom', 'abertura', 'Abastecimento', 'Limão cortado'),
    T('Garçom', 'abertura', 'Abastecimento', 'Bebidas abastecidas no freezer'),
    T('Garçom', 'abertura', 'Abastecimento', 'Talheres, guardanapos e suportes'),
    T('Garçom', 'abertura', 'Abastecimento', 'Sachês de maionese e ketchup'),
    T('Garçom', 'abertura', 'Abastecimento', 'Cebola crispy'),
    T('Garçom', 'abertura', 'Abastecimento', 'Luvas'),
    T('Garçom', 'abertura', 'Limpeza e área externa', 'Mesas da calçada arrumadas'),
    T('Garçom', 'abertura', 'Limpeza e área externa', 'Calçada varrida'),
    T('Garçom', 'abertura', 'Limpeza e área externa', 'Corredor lateral limpo'),
    T('Garçom', 'abertura', 'Limpeza e área externa', 'Banheiro limpo'),
    T('Garçom', 'turno', 'Durante o turno', 'Gelo, limão e mesas repostos'),
    T('Garçom', 'turno', 'Durante o turno', 'Barril trocado quando acabou'),
    T('Garçom', 'fechamento', 'Chope', 'Chopeira limpa e chope desligado'),
    T('Garçom', 'fechamento', 'Chope', 'Barril retirado'),
    T('Garçom', 'fechamento', 'Chope', 'Baldes de sangria retirados e limpos'),
    T('Garçom', 'fechamento', 'Chope', 'Canecas da cozinha guardadas no freezer'),
    T('Garçom', 'fechamento', 'Área externa', 'Mesas e cadeiras recolhidas para o salão', [], 'Recepção'),
    T('Garçom', 'fechamento', 'Área externa', 'Luzes externas desligadas'),
    T('Garçom', 'fechamento', 'Área externa', 'Lixo retirado'),
    T('Garçom', 'fechamento', 'Área externa', 'Banheiro trancado'),
  ],
};

const grupo = [
  { id: 'gabba', nome: 'Gabba Hey Burger' },
  { id: 'uau', nome: 'Uau! Pastelaria' },
  { id: 'feijuca', nome: 'Feijuca do Gabba' },
];
const diaMs = 86400000;
const ok = (condition) => {
  if (!condition) throw new Error('Entrada inválida');
};
const texto = (s, max = 2000) => {
  ok(typeof s === 'string' && s.length <= max);
  return s.trim();
};
function valida(c) {
  const nomes = new Set(),
    funcoes = new Set(),
    ids = new Set();
  for (const f of c.funcoes) {
    ok(f.n === f.n.trim() && texto(f.n, 80) && !funcoes.has(f.n) && f.n !== FOLG);
    funcoes.add(f.n);
    ok([0, 30, 60, 90, 120, 180].includes(f.ronda.min));
    for (const k of ['t', 'b', 'd']) texto(f.ronda[k]);
  }
  for (const p of c.pessoas) {
    ok(
      p.n === p.n.trim() &&
        texto(p.n, 80) &&
        !(p.n in {}) &&
        !['diario', 'ajuda', 'roles'].includes(p.n) &&
        !nomes.has(p.n),
    );
    ok((funcoes.has(p.f) || p.f === FOLG) && COLORS.includes(p.c));
    nomes.add(p.n);
  }
  for (const t of c.tarefas) {
    ok(/^[a-z]\d+$/i.test(texto(t.id, 40)) && !ids.has(t.id));
    ids.add(t.id);
    ok(texto(t.q) && texto(t.g) && funcoes.has(t.f) && (!t.ajuda || funcoes.has(t.ajuda)));
    ok(TURNOS.some(([k]) => k === t.turno) && t.dias.every((d) => Number.isInteger(d) && d >= 0 && d <= 6));
  }
  for (const k of ['abertura', 'fechamento']) ok(/^([01]\d|2[0-3]):[0-5]\d$/.test(c.prazo[k]));
  ok(c.validade === undefined || (Number.isSafeInteger(c.validade) && c.validade > 0));
}

// Cada cliente tem uma instância SQLite própria, isolada do ponto.
export async function rotaSalao(req, env, responde) {
  if (req.method !== 'POST') return responde({}, 405);
  const body = await req.text();
  if (body.length > 100000) return responde({}, 413);
  let dados;
  try {
    dados = JSON.parse(body);
  } catch {
    return responde({}, 400);
  }
  const cliente = dados?.loja === 'demo' ? 'demo' : dados?.cliente;
  if (!['grupo', 'demo'].includes(cliente) || (cliente === 'demo' && dados.loja !== 'demo'))
    return responde({}, 404);
  const stub = env.PONTO.get(env.PONTO.idFromName('salao:' + cliente));
  const r = await stub.fetch('https://interno/salao', {
    method: 'POST',
    body: JSON.stringify({ ...dados, cliente }),
  });
  return responde(await r.json(), r.status);
}

export function salao(db, b, now = Date.now()) {
  const sql = (...args) => db.sql.exec(...args);
  sql('CREATE TABLE IF NOT EXISTS salao (loja TEXT, k TEXT, v TEXT, PRIMARY KEY(loja,k))');
  const { loja, op = 'ler', p, turno, id } = b;
  const demo = b.cliente === 'demo';
  if (typeof loja !== 'string' || !/^[a-z0-9]{1,25}$/.test(loja)) return Response.json({}, { status: 404 });
  const iso = new Date(now - 10800000).toISOString(),
    dia = iso.slice(0, 10),
    h = iso.slice(11, 16);
  const dow = new Date(dia).getUTCDay();
  const get = (k, padrao, l = loja) => {
    const [row] = sql('SELECT v FROM salao WHERE loja=? AND k=?', l, k);
    return row ? JSON.parse(row.v) : padrao;
  };
  const put = (k, v, l = loja) => sql('INSERT OR REPLACE INTO salao VALUES(?,?,?)', l, k, JSON.stringify(v));
  const lista = get('lojas', demo ? [{ id: 'demo', nome: 'Café Aurora · Demo' }] : grupo, '');
  const atual = lista.find((x) => x.id === loja);
  if (!atual) return Response.json({}, { status: 404 });
  const segredo = demo ? '1234' : db.env['SALAO_PIN_' + loja.toUpperCase()] || db.env.SALAO_PIN;
  let admin = false;
  if (b.pin) {
    const tent = get('tent', { n: 0, ate: 0 });
    if (tent.ate > now)
      return Response.json({ erro: 'Aguarde 15 minutos para tentar novamente.' }, { status: 429 });
    if (!/^\d{4}$/.test(segredo) || b.pin !== segredo) {
      put('tent', tent.n >= 4 ? { n: 0, ate: now + 900000 } : { n: tent.n + 1, ate: 0 });
      return Response.json({ erro: 'PIN inválido ou ainda não configurado.' }, { status: 403 });
    }
    if (tent.n) put('tent', { n: 0, ate: 0 });
    admin = true;
  }
  const inicial = structuredClone(PADRAO);
  if (demo) inicial.pessoas.forEach((a, i) => (a.n = ['Lia', 'Caio', 'Bia'][i]));
  else if (loja !== 'gabba') Object.assign(inicial, { pessoas: [], modelo: 1 });
  const key = 'dia:' + dia;
  const S = get(key, { roles: {}, ajuda: {} });
  if (demo && get('data') !== dia) {
    sql('DELETE FROM salao');
    put('data', dia);
    S.Lia = { abertura: { done: { t1: '15:40' }, miss: {} }, rondas: ['16:10'], f: 'Recepção' };
    put(key, S);
    put('pend:p1', {
      id: 'p1',
      cli: 'Mesa 4',
      tel: '',
      oq: 'Crédito de uma água',
      tipo: TIPOS_P[0],
      por: 'Lia',
      em: now,
      ex: 1,
    });
    db.proximoReset = Date.parse(dia + 'T03:00:00Z') + diaMs;
  }
  let C = get('cfg', inicial),
    rev = get('rev', 0),
    versao = get('versao', 0, '');
  // Um registro por pendência evita reescrever todo o histórico a cada baixa.
  const pend = Array.from(
    sql(
      "SELECT v FROM salao WHERE loja=? AND k LIKE 'pend:%' AND (json_extract(v,'$.baixa.em') IS NULL OR json_extract(v,'$.baixa.em')>?)",
      loja,
      now - 30 * diaMs,
    ),
    (r) => JSON.parse(r.v),
  );
  const vencida = (x) => !x.baixa && now - x.em >= (C.validade || 7) * diaMs;
  const pessoa = (n) => C.pessoas.find((x) => x.n === n);
  const role = (n) => (pessoa(n)?.f === FOLG ? S.roles[n] : pessoa(n)?.f);
  const aberto = loja !== 'feijuca' || [0, 6].includes(dow);
  const registros = (a, z) =>
    Array.from(
      sql('SELECT k,v FROM salao WHERE loja=? AND k>=? AND k<? ORDER BY k DESC', loja, a, z),
      (r) => [r.k, JSON.parse(r.v)],
    );
  if (op !== 'ler') {
    if (b.dia !== dia || b.rev !== rev || b.versao !== versao)
      return Response.json({ erro: 'Os ajustes mudaram. Confira e repita a ação.' }, { status: 409 });
    if (op === 'lojas') {
      ok(
        admin &&
          !demo &&
          Array.isArray(b.lista) &&
          b.lista.length >= lista.length &&
          b.lista.length <= lista.length + 1,
      );
      const ids = new Set();
      b.lista.forEach(({ id, nome }, i) => {
        ok(
          /^[a-z0-9]{1,25}$/.test(texto(id)) &&
            id === id.trim() &&
            id !== 'demo' &&
            !ids.has(id) &&
            (!lista[i] || lista[i].id === id) &&
            texto(nome, 80),
        );
        ids.add(id);
        lista[i] = { id, nome };
      });
      put('lojas', lista, '');
      put('versao', ++versao, '');
    } else if (op === 'cfg' || op === 'reset') {
      if (op === 'reset') b.C = inicial;
      ok(admin);
      valida(b.C);
      for (const n in S.roles) {
        if (b.rename && S.roles[n] === b.rename.de) S.roles[n] = texto(b.rename.para);
        if (op === 'reset' || !b.C.funcoes.some((f) => f.n === S.roles[n])) delete S.roles[n];
      }
      C = b.C;
      put('cfg', C);
      put('rev', ++rev);
      put(key, S);
    } else if (op === 'lido') {
      ok(admin && /^msg:[0-9-]+$/.test(id));
      const e = get(id);
      e.lido = b.lido ? now : null;
      put(id, e);
    } else if (op === 'diario' || op === 'pend') {
      const x = b.item,
        por = x.por;
      ok(pessoa(por));
      const base = { por, f: role(por) || FOLG, em: now, h, dia, tipo: texto(x.tipo) };
      if (op === 'diario') {
        ok(TIPOS_D.includes(x.tipo) && texto(x.txt));
        put('msg:' + now + '-' + crypto.getRandomValues(new Uint32Array(1))[0], {
          ...base,
          priv: x.priv !== false,
          txt: x.txt,
        });
      } else {
        ok(TIPOS_P.includes(x.tipo) && texto(x.oq) && texto(x.cli));
        pend.push({ ...base, id: crypto.randomUUID(), cli: texto(x.cli), tel: texto(x.tel, 40), oq: x.oq });
        put('pend:' + pend.at(-1).id, pend.at(-1));
      }
    } else if (op === 'baixa' || op === 'renova') {
      const x = pend.find((a) => a.id === id);
      ok(x && !x.baixa);
      if (op === 'renova') {
        ok(admin && vencida(x));
        x.criada = x.criada || x.em;
        x.em = now;
      } else {
        const { por, como, obs } = b.item;
        ok((admin || !vencida(x)) && (pessoa(por) || (admin && por === 'Gestor')) && COMO.includes(como));
        x.baixa = { por, como, obs: texto(obs), em: now, f: pessoa(por) ? role(por) || FOLG : 'Gestor' };
      }
      put('pend:' + id, x);
    } else {
      ok(aberto && pessoa(p));
      if (op === 'funcao') {
        ok(pessoa(p).f === FOLG && C.funcoes.some((x) => x.n === b.f));
        S.roles[p] = b.f;
      }
      const f = role(p);
      ok(f && TURNOS.some(([k]) => k === turno));
      const a = (S[p] ??= { rondas: [] });
      a.f = f;
      const s = (a[turno] ??= { done: {}, miss: {} });
      const tarefas = C.tarefas.filter((t) => t.turno === turno && (!t.dias.length || t.dias.includes(dow)));
      const t = tarefas.find((x) => x.id === id);
      if (op === 'ronda') {
        ok(turno === 'turno' && C.funcoes.find((x) => x.n === f).ronda.min);
        a.rondas.push(h);
      } else if (op === 'ajuda') {
        ok(t?.ajuda === f);
        if (b.sim) S.ajuda[id] = { por: p, h, f, q: t.q, destino: t.f };
        else {
          ok(S.ajuda[id]?.por === p);
          delete S.ajuda[id];
        }
      } else if (op === 'confirma') {
        ok(t?.f === f && S.ajuda[id]?.por === b.por && S.ajuda[id]);
        Object.assign(S.ajuda[id], { conf: b.sim == null ? undefined : !!b.sim, dono: p, quando: h });
      } else if (op === 'tarefa') {
        ok(t?.f === f);
        delete s.done[id];
        delete s.miss[id];
        if (b.falta) s.miss[id] = texto(b.falta);
        else if (b.feita) s.done[id] = h;
      } else if (op === 'envia') {
        const itens = tarefas
          .filter((x) => x.f === f || x.ajuda === f)
          .map((x) => ({
            q: x.q,
            feito: x.f === f ? s.done[x.id] : S.ajuda[x.id]?.por === p ? S.ajuda[x.id].h : null,
            falta: s.miss[x.id],
          }));
        const miss = itens.filter((x) => !x.feito).map((x) => x.q);
        s.sent = h;
        s.resumo = {
          p,
          f,
          turno,
          itens,
          miss,
          late: !!C.prazo[turno] && h > C.prazo[turno],
          pc: itens.length ? Math.round(100 * (1 - miss.length / itens.length)) : 100,
        };
        put('envio:' + now + ':' + crypto.randomUUID(), { ...s.resumo, h, dia });
      } else ok(op === 'funcao');
      put(key, S);
      put('evento:' + now + ':' + crypto.randomUUID(), {
        p,
        f,
        h,
        dia,
        op,
        turno,
        id,
        valor: t ? { feito: s.done[id], falta: s.miss[id], ajuda: S.ajuda[id] } : null,
      });
    }
  }
  const diario = registros('msg:' + (admin ? '' : Date.parse(dia + 'T03:00:00Z')), 'msg;').map(
    ([key, x]) => ({ ...x, key, dia: (Date.parse(dia) - Date.parse(x.dia)) / diaMs }),
  );
  S.diario = diario.filter((x) => !x.priv && !x.dia);
  const historico = admin
    ? registros('dia:' + new Date(now - 15 * diaMs).toISOString().slice(0, 10), 'dia;')
    : [];
  return Response.json({
    dia,
    h,
    aberto,
    rev,
    versao,
    C,
    S,
    admin,
    lista: admin ? lista : [atual],
    historico,
    diario: admin ? diario : [],
    pend: pend.filter((x) => admin || !vencida(x)).filter((x) => !x.baixa || now - x.baixa.em < 30 * diaMs),
  });
}
const TIPOS_P = ['Crédito de cliente', 'Item faltou', 'Outro'],
  TIPOS_D = ['Intercorrência', 'Observação', 'Ajuda entre a equipe', 'Desabafo'],
  COMO = ['Cliente voltou e recebeu', 'Devolvido em dinheiro/Pix', 'Cliente desistiu', 'Outro'];
