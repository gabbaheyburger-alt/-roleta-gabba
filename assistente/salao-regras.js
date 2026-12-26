/*
 * Regras do Checklist do Salão (Mettra Checklist), usadas nos DOIS lados:
 *  - pelo servidor (assistente/salao.js, dentro do Worker gabba-assistente)
 *  - pelo app (salao/app.js, que importa este arquivo pelo GitHub Pages)
 * Assim o celular mostra na hora o mesmo resultado que o servidor vai gravar.
 * Nada aqui guarda dados nem tem nomes de pessoas: só regras e a configuração inicial das tarefas.
 */

export const FOLG = 'Folguista';
export const TURNOS = [['abertura', 'Abertura'], ['turno', 'Durante'], ['fechamento', 'Fechamento']];
export const MOTIVOS = ['Acabou no estoque', 'Pedido, aguardando', 'Quebrado', 'Não deu tempo', 'Outro'];
// Causa de fora: a falta sai da conta da nota. "Não deu tempo" e "Outro" contam como não feito.
export const MOTIVOS_JUSTOS = ['Acabou no estoque', 'Pedido, aguardando', 'Quebrado'];
export const faltaJusta = (m) => MOTIVOS_JUSTOS.includes(String(m || '').split(' · ')[0]);
export const TIPOS_P = ['Crédito de cliente', 'Item faltou', 'Aguardando estoque', 'Outro'];
export const MOTIVOS_ESTOQUE = ['Acabou no estoque', 'Pedido, aguardando']; // viram pendência até chegar
export const COMO_BAIXA = ['Cliente voltou e recebeu', 'Devolvido em dinheiro/Pix', 'Cliente desistiu', 'Chegou do estoque', 'Outro'];
export const TIPOS_D = ['Intercorrência', 'Observação', 'Ajuda entre a equipe', 'Desabafo'];
export const CORES = ['#c8102e', '#1d5fa8', '#7a3fb0', '#1f8a4c', '#c96a00', '#0f7c86', '#8a5a2b', '#d1366f'];
export const RONDA_MIN = [0, 30, 60, 90, 120, 180];

// ---------- Datas (Paracuru: UTC-3, sem horário de verão) ----------
// O turno vai até meia-noite: o que acontece até 05:00 conta no dia anterior (igual ao ponto).
const FUSO = -3 * 3600e3, VIRADA = 5 * 3600e3;
export const diaDo = (ts) => new Date(ts + FUSO - VIRADA).toISOString().slice(0, 10);
export const horaDe = (ts) => new Date(ts + FUSO).toISOString().slice(11, 16);
export const diaSemana = (dia) => new Date(dia + 'T12:00:00Z').getUTCDay();
export const somarDias = (dia, n) => { const t = new Date(dia + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
// minutos desde o começo do dia lógico (01:30 da madrugada = 25:30 = 1530)
export const minutosNoDia = (ts, dia) => Math.round((ts - Date.parse(dia + 'T00:00:00Z') - 3 * 3600e3) / 60e3);
export const minutosDe = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
// Prazo em minutos do dia de trabalho: antes das 05:00 conta como madrugada (depois da meia-noite).
export const minPrazo = (hhmm) => { const m = minutosDe(hhmm); return m < 300 ? m + 1440 : m; };
// Prazo do turno no dia: se o dia estiver marcado como fim de semana, vale o horário de fim de semana.
// A função pode ter prazo próprio (ex.: cozinha abre mais cedo); senão vale o da loja.
export function prazoDo(C, dia, turno, funcao) {
  const f = C.prazoFds, F = funcao ? (C.funcoes || []).find((x) => x.n === funcao) : null;
  const fds = f && Array.isArray(f.dias) && f.dias.includes(diaSemana(dia));
  if (fds) return (F && F.prazoFds && F.prazoFds[turno]) || f[turno] || (C.prazo || {})[turno] || '';
  return (F && F.prazo && F.prazo[turno]) || (C.prazo || {})[turno] || '';
}
export const setorDe = (C, funcao) => { const F = (C.funcoes || []).find((x) => x.n === funcao); return (F && F.s) || 'Salão'; };

// ---------- Configuração inicial (o dono muda tudo em Ajustes) ----------
let n = 0;
const T = (f, turno, g, q, dias, ajuda) => ({ id: 't' + (++n), f, turno, g, q, dias: dias || [], ajuda: ajuda || '' });
export const PADRAO = {
  prazo: { abertura: '17:00', fechamento: '23:00' },
  validade: 7,
  funcoes: [
    { n: 'Recepção', ronda: { t: 'Vistoria do salão interno', d: 'Chopeira sem chope derramado, mesas limpas e chão limpo.', b: 'Salão vistoriado agora', min: 120 } },
    { n: 'Garçom', ronda: { t: 'Ronda do banheiro', d: 'Banheiro limpo, com papel, sabonete e lixo em ordem.', b: 'Banheiro conferido agora', min: 120 } }
  ],
  pessoas: [],
  tarefas: [
    T('Recepção', 'abertura', 'Equipamentos', 'Computador e impressora ligados'), T('Recepção', 'abertura', 'Equipamentos', 'Sistemas abertos (Saipos, iFood, WhatsApp)'),
    T('Recepção', 'abertura', 'Equipamentos', 'Telão e som ligados e testados'), T('Recepção', 'abertura', 'Equipamentos', 'Karaokê ligado e testado', [5]),
    T('Recepção', 'abertura', 'Equipamentos', 'Maquininhas e celular carregando'),
    T('Recepção', 'abertura', 'Salão interno', 'Balcão da recepção limpo e organizado'), T('Recepção', 'abertura', 'Salão interno', 'Mesas do salão interno organizadas'),
    T('Recepção', 'abertura', 'Salão interno', 'Salão varrido e com pano passado'), T('Recepção', 'abertura', 'Salão interno', 'Cardápios limpos'),
    T('Recepção', 'abertura', 'Estoque', 'Bebidas suficientes para o turno'), T('Recepção', 'abertura', 'Estoque', 'Produtos pausados conferidos com a cozinha'),
    T('Recepção', 'turno', 'Durante o turno', 'Pedidos de bebidas feitos ao estoque'),
    T('Recepção', 'fechamento', 'Salão', 'Salão interno limpo e mesas organizadas'), T('Recepção', 'fechamento', 'Salão', 'Salão interno fechado'),
    T('Recepção', 'fechamento', 'Desligar', 'Karaokê desligado e guardado', [5]), T('Recepção', 'fechamento', 'Desligar', 'Telão e som desligados'),
    T('Recepção', 'fechamento', 'Desligar', 'Ar e cortina de ar desligados'), T('Recepção', 'fechamento', 'Desligar', 'Computador e maquininhas desligados'),
    T('Recepção', 'fechamento', 'Caixa e pedidos', 'Caixa fechado'), T('Recepção', 'fechamento', 'Caixa e pedidos', 'Solicitação ao estoque para amanhã feita'),
    T('Garçom', 'abertura', 'Mesas e cadeiras', 'Mesas e cadeiras retiradas do salão', [], 'Recepção'), T('Garçom', 'abertura', 'Chope', 'Barril pego e chope ligado', [], 'Recepção'),
    T('Garçom', 'abertura', 'Chope', 'Chopeira limpa'), T('Garçom', 'abertura', 'Chope', 'Canecas limpas e no freezer'),
    T('Garçom', 'abertura', 'Abastecimento', 'Gelo abastecido'), T('Garçom', 'abertura', 'Abastecimento', 'Limão cortado'), T('Garçom', 'abertura', 'Abastecimento', 'Bebidas abastecidas no freezer'),
    T('Garçom', 'abertura', 'Abastecimento', 'Talheres, guardanapos e suportes'), T('Garçom', 'abertura', 'Abastecimento', 'Sachês de maionese e ketchup'),
    T('Garçom', 'abertura', 'Abastecimento', 'Cebola crispy'), T('Garçom', 'abertura', 'Abastecimento', 'Luvas'),
    T('Garçom', 'abertura', 'Limpeza e área externa', 'Mesas da calçada arrumadas'), T('Garçom', 'abertura', 'Limpeza e área externa', 'Calçada varrida'),
    T('Garçom', 'abertura', 'Limpeza e área externa', 'Corredor lateral limpo'), T('Garçom', 'abertura', 'Limpeza e área externa', 'Banheiro limpo'),
    T('Garçom', 'turno', 'Durante o turno', 'Gelo, limão e mesas repostos'), T('Garçom', 'turno', 'Durante o turno', 'Barril trocado quando acabou'),
    T('Garçom', 'fechamento', 'Chope', 'Chopeira limpa e chope desligado'), T('Garçom', 'fechamento', 'Chope', 'Barril retirado'),
    T('Garçom', 'fechamento', 'Chope', 'Baldes de sangria retirados e limpos'), T('Garçom', 'fechamento', 'Chope', 'Canecas da cozinha guardadas no freezer'),
    T('Garçom', 'fechamento', 'Área externa', 'Mesas e cadeiras recolhidas para o salão', [], 'Recepção'), T('Garçom', 'fechamento', 'Área externa', 'Luzes externas desligadas'),
    T('Garçom', 'fechamento', 'Área externa', 'Lixo retirado'), T('Garçom', 'fechamento', 'Área externa', 'Banheiro trancado')
  ]
};
export const novaConfig = (modelo) => { const c = JSON.parse(JSON.stringify(PADRAO)); if (modelo) c.modelo = 1; return c; };

// ---------- Quem faz o quê no dia ----------
export const pessoaDe = (C, nome) => C.pessoas.find((p) => p.n === nome);
export const funcaoDoDia = (C, S, nome) => { const p = pessoaDe(C, nome); if (!p) return null; return p.f === FOLG ? ((S.roles || {})[nome] || null) : p.f; };
export const quemNaFuncao = (C, S, f) => C.pessoas.filter((p) => funcaoDoDia(C, S, p.n) === f).map((p) => p.n);
const valeNoDia = (t, dow) => !t.dias || !t.dias.length || t.dias.includes(dow);
export function tarefasDe(C, funcao, turno, dow) { return C.tarefas.filter((x) => x.f === funcao && x.turno === turno && valeNoDia(x, dow)); }
export function ajudasDe(C, funcao, turno, dow) { return C.tarefas.filter((x) => x.ajuda && x.ajuda === funcao && x.f !== funcao && x.turno === turno && valeNoDia(x, dow)); }
export function grupos(lista) { const G = []; lista.forEach((x) => { let g = G.find((y) => y[0] === x.g); if (!g) G.push(g = [x.g, []]); g[1].push(x); }); return G; }

// estado de uma pessoa num turno (cria se não existir)
export function turnoDe(S, nome, turno) {
  S.p = S.p || {}; S.p[nome] = S.p[nome] || {}; const P = S.p[nome];
  P[turno] = P[turno] || {}; const s = P[turno]; s.done = s.done || {}; s.miss = s.miss || {}; return s;
}

// ---------- Aplicar uma ação da equipe no estado do dia ----------
// S = estado do dia (roles, p[nome][turno], rondas, ajuda). Devolve '' se deu certo ou o motivo do erro.
const limpa = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
export function aplicar(C, S, op, dia, ts) {
  const h = horaDe(ts), dow = diaSemana(dia);
  const nome = limpa(op.pessoa, 40);
  const pes = pessoaDe(C, nome);
  if (op.tipo !== 'conf' && !pes) return 'Pessoa não encontrada. Atualize a página.';
  const turno = TURNOS.some((t) => t[0] === op.turno) ? op.turno : null;
  switch (op.tipo) {
    case 'role': {
      if (pes.f !== FOLG) return 'Só a folguista escolhe a função do dia.';
      if (!C.funcoes.some((f) => f.n === op.funcao)) return 'Função não encontrada.';
      S.roles = { ...(S.roles || {}), [nome]: op.funcao }; return '';
    }
    case 'marcar': {
      if (!turno) return 'Turno inválido.';
      const t = C.tarefas.find((x) => x.id === op.item); if (!t) return 'Tarefa não encontrada. Atualize a página.';
      const s = turnoDe(S, nome, turno);
      delete s.miss[op.item];
      if (op.feito === false) delete s.done[op.item]; else s.done[op.item] = h;
      // "Feito, mas…": feito com observação (ex.: conferiu, mas faltou produto)
      const ob = op.feito === false ? '' : limpa(op.obs, 200);
      if (ob) { s.obs = s.obs || {}; s.obs[op.item] = ob; } else if (s.obs) delete s.obs[op.item];
      return '';
    }
    case 'falta': {
      if (!turno) return 'Turno inválido.';
      if (!C.tarefas.some((x) => x.id === op.item)) return 'Tarefa não encontrada. Atualize a página.';
      const s = turnoDe(S, nome, turno);
      if (!op.motivo) { delete s.miss[op.item]; return ''; }
      const m = MOTIVOS.includes(op.motivo) ? op.motivo : 'Falta';
      const o = limpa(op.obs, 200);
      if (m === 'Outro' && !o) return 'Em "Outro", escreva a justificativa.';
      delete s.done[op.item]; if (s.obs) delete s.obs[op.item]; s.miss[op.item] = o ? m + ' · ' + o : m; return '';
    }
    case 'ronda': {
      S.p = S.p || {}; S.p[nome] = S.p[nome] || {};
      const R = S.p[nome].rondas = S.p[nome].rondas || [];
      if (R.length >= 40) return 'Muitas rondas hoje.';
      R.push(h); return '';
    }
    case 'ajudei': {
      const t = C.tarefas.find((x) => x.id === op.item); if (!t || !t.ajuda) return 'Tarefa não encontrada.';
      S.ajuda = S.ajuda || {};
      if (op.ajudou === false) { if ((S.ajuda[op.item] || {}).por === nome) delete S.ajuda[op.item]; }
      else S.ajuda[op.item] = { por: nome, h, f: t.f };
      return '';
    }
    case 'conf': {
      const a = (S.ajuda || {})[op.item]; if (!a) return 'Ninguém marcou ajuda nesta tarefa.';
      if (op.valor === null || op.valor === undefined) delete a.conf; else a.conf = !!op.valor;
      return '';
    }
    case 'enviar': {
      if (!turno) return 'Turno inválido.';
      const funcao = funcaoDoDia(C, S, nome); if (!funcao) return 'Escolha a função do dia antes de enviar.';
      const s = turnoDe(S, nome, turno);
      const lista = tarefasDe(C, funcao, turno, dow), hl = ajudasDe(C, funcao, turno, dow);
      const feitas = lista.filter((x) => s.done[x.id]).length + hl.filter((x) => ((S.ajuda || {})[x.id] || {}).por === nome).length;
      const faltas = lista.filter((x) => s.miss[x.id]).map((x) => ({ q: x.q, m: s.miss[x.id] }));
      const nao = [...lista.filter((x) => !s.done[x.id] && !s.miss[x.id]).map((x) => x.q), ...hl.filter((x) => ((S.ajuda || {})[x.id] || {}).por !== nome).map((x) => 'Ajudar: ' + x.q)];
      const tot = lista.length + hl.length;
      const prazo = prazoDo(C, dia, turno, funcao);
      const minutos = minutosNoDia(ts, dia);
      s.sent = h;
      const avisos = lista.filter((x) => s.done[x.id] && (s.obs || {})[x.id]).map((x) => ({ q: x.q, o: s.obs[x.id] }));
      const conta = tot - faltas.filter((x) => faltaJusta(x.m)).length; // falta com causa de fora sai da conta da nota
      s.snap = { f: funcao, tot, feitas, pc: conta > 0 ? Math.round(feitas / conta * 100) : 100, faltas, nao, avisos, prazo, atraso: prazo ? Math.max(0, minutos - minPrazo(prazo)) : 0 };
      return '';
    }
    default: return 'Ação desconhecida.';
  }
}

// ---------- Contas do painel (nota da semana) ----------
// Um "turno trabalhado" = dia em que a pessoa enviou abertura ou fechamento.
// Conta da nota: tarefas feitas ÷ (total − faltas com causa de fora: estoque, pedido, quebrado).
export const contaSnap = (x) => Math.max(0, x.tot - (x.faltas || []).filter((y) => faltaJusta(y.m)).length);
export const pcSnap = (x) => { const c = contaSnap(x); return c > 0 ? Math.round(x.feitas / c * 100) : 100; };
export function resumoDoDia(S, nome) {
  const P = (S.p || {})[nome] || {};
  const snaps = ['abertura', 'fechamento'].map((t) => (P[t] || {}).snap).filter(Boolean);
  if (!snaps.length) return null;
  const tot = snaps.reduce((a, x) => a + contaSnap(x), 0), feitas = snaps.reduce((a, x) => a + x.feitas, 0);
  return { pc: tot ? Math.round(feitas / tot * 100) : 100, atrasos: snaps.filter((x) => x.atraso > 0).length, rondas: (P.rondas || []).length, f: snaps[0].f,
    esquecidos: snaps.flatMap((x) => [...x.nao, ...x.faltas.map((y) => y.q)]) };
}
// "Minha semana" da tela da pessoa: nota dos últimos 7 dias, da semana anterior, bolinhas e sequência no prazo.
// dias: [{ d, S }] do mais antigo ao mais novo, terminando hoje. Só lê; não grava nada.
export function semanaDaPessoa(dias, nome) {
  const R = dias.map(({ d, S }) => {
    const P = (S.p || {})[nome], r = resumoDoDia(S, nome);
    const trabalhou = !!P && (['abertura', 'turno', 'fechamento'].some((x) => P[x] && (P[x].sent || Object.keys(P[x].done || {}).length)) || (P.rondas || []).length > 0);
    const dois = !!(P && P.abertura && P.abertura.snap && P.fechamento && P.fechamento.snap);
    return { d, r, trabalhou, emDia: !!r && dois && r.atrasos === 0 };
  });
  const ult = R.slice(-7), ant = R.slice(-14, -7);
  const nota = notaDaSemana(ult.filter((x) => x.r).map((x) => x.r)), notaAnt = notaDaSemana(ant.filter((x) => x.r).map((x) => x.r));
  let seq = 0;
  for (let i = R.length - 1; i >= 0; i--) {
    const x = R[i];
    if (i === R.length - 1 && !x.emDia) continue; // hoje ainda não fechou: não quebra a sequência
    if (!x.trabalhou) continue; // folga não quebra
    if (x.emDia) seq++; else break;
  }
  return {
    nota: nota ? Math.round(nota.nota * 10) / 10 : null, notaAnt: notaAnt ? Math.round(notaAnt.nota * 10) / 10 : null, seq,
    dias: ult.map((x) => ({ d: x.d, pc: x.r ? x.r.pc : null, at: x.r ? x.r.atrasos : 0, t: x.trabalhou }))
  };
}
export function notaDaSemana(dias) {
  if (!dias.length) return null;
  const avg = Math.round(dias.reduce((a, x) => a + x.pc, 0) / dias.length);
  const atrasos = dias.reduce((a, x) => a + x.atrasos, 0);
  return { avg, atrasos, nota: Math.max(0, avg / 10 - atrasos * 0.4), rondas: Math.round(dias.reduce((a, x) => a + x.rondas, 0) / dias.length * 10) / 10 };
}

// ---------- Validar a configuração que vem dos Ajustes ----------
export function limparConfig(c) {
  if (!c || !Array.isArray(c.funcoes) || !Array.isArray(c.tarefas) || !Array.isArray(c.pessoas)) throw new Error('Configuração inválida.');
  const funcoes = c.funcoes.slice(0, 12).map((f) => {
    const r = f.ronda || {};
    const min = RONDA_MIN.includes(Number(r.min)) ? Number(r.min) : 0;
    const hh = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
    const pz = (o) => { if (!o) return null; const x = { abertura: hh(o.abertura), fechamento: hh(o.fechamento) }; return x.abertura || x.fechamento ? x : null; };
    const prazo = pz(f.prazo), prazoFds = pz(f.prazoFds), s = limpa(f.s, 20);
    return { n: limpa(f.n, 30), ronda: { t: limpa(r.t, 60), d: limpa(r.d, 160), b: limpa(r.b, 40), min }, ...(s && s !== 'Salão' ? { s } : {}), ...(prazo ? { prazo } : {}), ...(prazoFds ? { prazoFds } : {}) };
  }).filter((f) => f.n && f.n !== FOLG);
  if (!funcoes.length) throw new Error('Precisa existir pelo menos uma função.');
  const nomesF = new Set(funcoes.map((f) => f.n));
  if (nomesF.size !== funcoes.length) throw new Error('Duas funções com o mesmo nome.');
  const pessoas = c.pessoas.slice(0, 40).map((p, i) => ({ n: limpa(p.n, 30), f: nomesF.has(p.f) || p.f === FOLG ? p.f : FOLG, c: /^#[0-9a-f]{6}$/i.test(p.c) ? p.c : CORES[i % CORES.length] })).filter((p) => p.n);
  if (new Set(pessoas.map((p) => p.n.toLowerCase())).size !== pessoas.length) throw new Error('Duas pessoas com o mesmo nome.');
  const ids = new Set();
  const tarefas = c.tarefas.slice(0, 300).map((t) => {
    let id = limpa(t.id, 30).replace(/[^a-z0-9_-]/gi, '') || 't' + Math.random().toString(36).slice(2, 9);
    while (ids.has(id)) id += 'x';
    ids.add(id);
    return { id, f: nomesF.has(t.f) ? t.f : funcoes[0].n, turno: TURNOS.some((x) => x[0] === t.turno) ? t.turno : 'abertura', g: limpa(t.g, 40) || 'Outras', q: limpa(t.q, 120),
      dias: Array.isArray(t.dias) ? [...new Set(t.dias.map(Number).filter((d) => d >= 0 && d <= 6))] : [], ajuda: nomesF.has(t.ajuda) && t.ajuda !== t.f ? t.ajuda : '' };
  }).filter((t) => t.q);
  const hora = (v, p) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : p);
  const prazo = { abertura: hora((c.prazo || {}).abertura, '17:00'), fechamento: hora((c.prazo || {}).fechamento, '23:00') };
  const validade = Math.min(60, Math.max(1, parseInt(c.validade, 10) || 7));
  const fz = c.prazoFds, fdsDias = fz && Array.isArray(fz.dias) ? [...new Set(fz.dias.map(Number).filter((d) => d >= 0 && d <= 6))] : [];
  const prazoFds = fdsDias.length ? { dias: fdsDias, abertura: hora(fz.abertura, prazo.abertura), fechamento: hora(fz.fechamento, prazo.fechamento) } : undefined;
  // gestão: nomes que registram pendências/diário/baixas, sem checklist (ex.: dono, sócia)
  const gestao = [...new Set((Array.isArray(c.gestao) ? c.gestao : []).map((n) => limpa(n, 30)).filter(Boolean))].slice(0, 10);
  return { prazo, ...(prazoFds ? { prazoFds } : {}), validade, funcoes, pessoas, tarefas, ...(gestao.length ? { gestao } : {}) };
}
