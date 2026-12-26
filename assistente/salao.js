/*
 * Checklist do Salão (Mettra Checklist): parte do servidor, dentro do Worker gabba-assistente.
 *
 * Rotas (todas POST /salao/<ação>, chamadas pelo app em salao/):
 *   Equipe (sem login, a loja vem do link ?loja=):
 *     estado        {loja}                     → configuração, estado do dia, pendências abertas e recados do diário
 *     acao          {loja, op, ts}             → marcar tarefa, falta, ronda, "Ajudei", confirmar ajuda, enviar turno, função do dia
 *     pend-nova     {loja, tipo, cli, tel, oq, por}
 *     pend-baixa    {loja, id, por, como, obs}
 *     diario-novo   {loja, tipo, txt, por, para}
 *   Dono/gestor (com PIN):
 *     dono          {loja, pin}                → tudo do painel (14 dias, diário de 60 dias, todas as pendências)
 *     dono-config   {loja, pin, config}        → salva os Ajustes
 *     dono-lojas    {loja, pin, op, nome, id}  → adicionar ou renomear loja
 *     dono-lido     {loja, pin, id, lido}      → "Li e entendi" no diário (ou desfazer)
 *     dono-renova   {loja, pin, id}            → pendência vencida ganha mais N dias
 *     dono-pin      {loja, pin, novo}          → cria (primeira vez) ou troca o PIN
 *     dono-reset    {loja, pin}                → tarefas e funções voltam ao padrão (as pessoas ficam)
 *
 * Os dados ficam num Durable Object (banco SQLite da Cloudflare), separados por CLIENTE e por LOJA.
 * Cliente "grupo-gabba" = lojas do Grupo Gabba. Cliente "demo" = loja de demonstração, que se apaga todo dia.
 * Clientes futuros da Mettra ganham outro código de cliente e nunca enxergam os dados de outro cliente.
 */
import { PADRAO, FOLG, CORES, TIPOS_P, COMO_BAIXA, TIPOS_D, MOTIVOS_ESTOQUE, novaConfig, aplicar, limparConfig, diaDo, horaDe, somarDias, turnoDe, semanaDaPessoa } from './salao-regras.js';

const LOJAS_GABBA = [['gabba', 'Gabba Hey Burger', 0], ['uau', 'Uau! Pastelaria', 1], ['feijuca', 'Feijuca do Gabba', 1]];
const MAX_CORPO = 80000;
const ERROS_PIN = 5, TRAVA_MS = 15 * 60e3;
// Recuperação do PIN do dono: só o resumo (SHA-256) do código fica aqui; o código foi entregue ao dono em particular.
// Cada código vale UMA vez. Para gerar outro, crie um código novo e acrescente o resumo dele nesta lista.
const CODIGOS_RECUPERACAO = ['10acb41ee85365560879d4d34d876ca8e76437a50f82354ec8bcc494a58a4dbb'];
const limpa = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const texto = (s, n) => String(s == null ? '' : s).replace(/\r/g, '').trim().slice(0, n);
const idLoja = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 20);
const novoId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

async function hashPin(pin, sal) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sal + ':' + pin));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class SalaoDB {
  constructor(state, env) {
    this.state = state; this.env = env; this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS lojas (cliente TEXT NOT NULL, id TEXT NOT NULL, nome TEXT NOT NULL, criado INTEGER NOT NULL, PRIMARY KEY (cliente, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS config (cliente TEXT NOT NULL, loja TEXT NOT NULL, dados TEXT NOT NULL, versao INTEGER NOT NULL, PRIMARY KEY (cliente, loja))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS dias (cliente TEXT NOT NULL, loja TEXT NOT NULL, dia TEXT NOT NULL, dados TEXT NOT NULL, PRIMARY KEY (cliente, loja, dia))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS pendencias (cliente TEXT NOT NULL, loja TEXT NOT NULL, id TEXT NOT NULL, em INTEGER NOT NULL, dados TEXT NOT NULL, PRIMARY KEY (cliente, loja, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS diario (cliente TEXT NOT NULL, loja TEXT NOT NULL, id TEXT NOT NULL, dia TEXT NOT NULL, em INTEGER NOT NULL, dados TEXT NOT NULL, PRIMARY KEY (cliente, loja, id))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS diario_dia ON diario (cliente, loja, dia)');
  }
  meta(k, v) {
    if (v === undefined) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray(); return r.length ? r[0].v : null; }
    if (v === null) { this.sql.exec('DELETE FROM meta WHERE k = ?', k); return; }
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v));
  }

  // ---------- Lojas e clientes ----------
  semear(cliente) {
    if (cliente !== 'grupo-gabba' || this.meta('semeado:grupo-gabba')) return;
    for (const [id, nome, modelo] of LOJAS_GABBA) this.criarLoja(cliente, id, nome, modelo);
    this.meta('semeado:grupo-gabba', Date.now());
  }
  criarLoja(cliente, id, nome, modelo) {
    if (this.sql.exec('SELECT 1 FROM lojas WHERE cliente = ? AND id = ?', cliente, id).toArray().length) return false;
    this.sql.exec('INSERT INTO lojas (cliente, id, nome, criado) VALUES (?, ?, ?, ?)', cliente, id, nome, Date.now());
    this.sql.exec('INSERT INTO config (cliente, loja, dados, versao) VALUES (?, ?, ?, 1)', cliente, id, JSON.stringify(novaConfig(modelo)));
    return true;
  }
  lojas(cliente) {
    return this.sql.exec('SELECT id, nome FROM lojas WHERE cliente = ? ORDER BY criado', cliente).toArray()
      .map((l) => { const logo = this.meta('logo:' + cliente + ':' + l.id); return logo ? { ...l, logo } : l; });
  }
  config(cliente, loja) { const r = this.sql.exec('SELECT dados FROM config WHERE cliente = ? AND loja = ?', cliente, loja).toArray(); return r.length ? JSON.parse(r[0].dados) : null; }
  salvarConfig(cliente, loja, c) { this.sql.exec('UPDATE config SET dados = ?, versao = versao + 1 WHERE cliente = ? AND loja = ?', JSON.stringify(c), cliente, loja); }
  diaDados(cliente, loja, dia) { const r = this.sql.exec('SELECT dados FROM dias WHERE cliente = ? AND loja = ? AND dia = ?', cliente, loja, dia).toArray(); return r.length ? JSON.parse(r[0].dados) : {}; }
  salvarDia(cliente, loja, dia, S) {
    this.sql.exec('INSERT INTO dias (cliente, loja, dia, dados) VALUES (?, ?, ?, ?) ON CONFLICT(cliente, loja, dia) DO UPDATE SET dados = excluded.dados', cliente, loja, dia, JSON.stringify(S));
  }

  // ---------- Loja de demonstração (se apaga e volta ao começo todo dia) ----------
  prepararDemo(hoje) {
    if (this.meta('demo:dia') === hoje) return;
    for (const t of ['lojas', 'config', 'dias', 'pendencias', 'diario']) this.sql.exec(`DELETE FROM ${t} WHERE cliente = 'demo'`);
    this.criarLoja('demo', 'demo', 'Lanchonete Demonstração', 0);
    const C = novaConfig(0);
    C.pessoas = [{ n: 'Ana', f: 'Recepção', c: CORES[0] }, { n: 'Bruno', f: 'Garçom', c: CORES[1] }, { n: 'Carla', f: FOLG, c: CORES[2] }];
    this.salvarConfig('demo', 'demo', C);
    // 13 dias de histórico inventado para o painel ter o que mostrar
    let seed = 11; const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let k = 13; k >= 1; k--) {
      const dia = somarDias(hoje, -k), S = { roles: {} };
      const folga = ['Ana', 'Bruno', 'Carla'][k % 3];
      for (const p of C.pessoas) {
        if (p.n === folga) continue;
        const f = p.f === FOLG ? (folga === 'Ana' ? 'Recepção' : 'Garçom') : p.f;
        if (p.f === FOLG) S.roles[p.n] = f;
        const base = [0.93, 0.82, 0.88][C.pessoas.indexOf(p)];
        for (const turno of ['abertura', 'fechamento']) {
          const lista = C.tarefas.filter((t) => t.f === f && t.turno === turno && (!t.dias.length || t.dias.includes(new Date(dia + 'T12:00:00Z').getUTCDay())));
          const s = turnoDe(S, p.n, turno);
          const nao = [];
          lista.forEach((t) => { if (r() < base) s.done[t.id] = turno === 'abertura' ? '16:2' + Math.floor(r() * 9) : '22:4' + Math.floor(r() * 9); else nao.push(t.q); });
          const atraso = r() > base + 0.04 ? Math.round(5 + r() * 30) : 0;
          s.sent = turno === 'abertura' ? (atraso ? '17:' + String(atraso).padStart(2, '0') : '16:5' + Math.floor(r() * 9)) : '22:5' + Math.floor(r() * 9);
          s.snap = { f, tot: lista.length, feitas: lista.length - nao.length, pc: lista.length ? Math.round((lista.length - nao.length) / lista.length * 100) : 100, faltas: [], nao, prazo: C.prazo[turno], atraso: turno === 'abertura' ? atraso : 0 };
        }
        S.p[p.n].rondas = Array.from({ length: 2 + Math.floor(r() * 3) }, (_, i) => String(18 + i * 2) + ':0' + Math.floor(r() * 9));
      }
      this.salvarDia('demo', 'demo', dia, S);
    }
    const agora = Date.now();
    const pend = [{ id: 'pd1', tipo: 'Crédito de cliente', cli: 'Seu Zé (mesa 4)', tel: '', oq: 'Pediu 1 refrigerante lata e não foi entregue. Ficou como crédito para a próxima visita.', por: 'Ana', em: agora - 2 * 864e5 },
      { id: 'pd2', tipo: 'Item faltou', cli: 'Mesa 7', tel: '', oq: 'Faltou a batata do combo. Cliente volta amanhã para buscar.', por: 'Bruno', em: agora - 864e5 }];
    for (const p of pend) this.sql.exec('INSERT INTO pendencias (cliente, loja, id, em, dados) VALUES (?, ?, ?, ?, ?)', 'demo', 'demo', p.id, p.em, JSON.stringify(p));
    const di = [{ tipo: 'Ajuda entre a equipe', txt: 'Bruno me ajudou a recolher as mesas antes da chuva.', por: 'Ana', priv: false, dia: somarDias(hoje, -1), h: '22:10' },
      { tipo: 'Intercorrência', txt: 'Faltou gelo às 20h, pedi à cozinha.', por: 'Bruno', priv: true, dia: somarDias(hoje, -1), h: '20:05' }];
    di.forEach((e, i) => { const id = 'dd' + i; this.sql.exec('INSERT INTO diario (cliente, loja, id, dia, em, dados) VALUES (?, ?, ?, ?, ?, ?)', 'demo', 'demo', id, e.dia, agora - 864e5, JSON.stringify({ id, ...e })); });
    this.meta('demo:dia', hoje);
    this.meta('pin:demo', null); // PIN da demonstração é público: 1234
    for (const n of ['Ana', 'Bruno', 'Carla']) this.meta('ppin:demo:demo:' + n, null); // PINs pessoais da demonstração somem todo dia
  }

  // ---------- PIN de cada pessoa (equipe) ----------
  // Guardado embaralhado (hash + sal). Se a pessoa ainda não criou, as marcações passam sem PIN.
  ppinChave(cliente, loja, nome) { return 'ppin:' + cliente + ':' + loja + ':' + nome; }
  temPPin(cliente, loja, nome) { return !!this.meta(this.ppinChave(cliente, loja, nome)); }
  async conferirPPin(cliente, loja, nome, ppin) {
    const k = this.ppinChave(cliente, loja, nome), salvo = this.meta(k);
    if (!salvo) return '';
    const ate = Number(this.meta('trava:' + k) || 0);
    if (ate > Date.now()) return 'Muitas tentativas erradas. Espere ' + Math.ceil((ate - Date.now()) / 60e3) + ' min ou peça ao gestor.';
    const { h, s } = JSON.parse(salvo);
    if ((await hashPin(String(ppin || ''), s)) !== h) {
      const n = Number(this.meta('erros:' + k) || 0) + 1;
      if (n >= ERROS_PIN) { this.meta('trava:' + k, Date.now() + TRAVA_MS); this.meta('erros:' + k, 0); } else this.meta('erros:' + k, n);
      return 'PIN errado.';
    }
    this.meta('erros:' + k, 0); return '';
  }

  // ---------- PIN ----------
  async recuperarPin(cliente, c) {
    if (cliente === 'demo') throw new Error('Na demonstração o PIN é 1234.');
    const ate = Number(this.meta('trava-recup:' + cliente) || 0);
    if (ate > Date.now()) throw new Error('Muitas tentativas. Espere ' + Math.ceil((ate - Date.now()) / 60e3) + ' minutos.');
    const cod = String(c.codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cod));
    const h = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (!CODIGOS_RECUPERACAO.includes(h) || this.meta('recup-usado:' + h)) {
      const n = Number(this.meta('erros-recup:' + cliente) || 0) + 1;
      if (n >= ERROS_PIN) { this.meta('trava-recup:' + cliente, Date.now() + TRAVA_MS); this.meta('erros-recup:' + cliente, 0); } else this.meta('erros-recup:' + cliente, n);
      throw new Error(this.meta('recup-usado:' + h) ? 'Esse código já foi usado.' : 'Código de recuperação errado.');
    }
    if (!/^\d{4}$/.test(String(c.novo))) throw new Error('O PIN novo precisa ter 4 números.');
    const s = crypto.randomUUID(); this.meta('sal:' + cliente, s); this.meta('pin:' + cliente, await hashPin(String(c.novo), s));
    for (const l of this.lojas(cliente)) { this.meta('pin:' + cliente + ':' + l.id, null); this.meta('trava:' + cliente + ':' + l.id, null); }
    this.meta('trava:' + cliente, null); this.meta('erros:' + cliente, 0); this.meta('erros-recup:' + cliente, 0);
    this.meta('recup-usado:' + h, String(Date.now()));
    return json({ ok: true });
  }
  async conferirPin(cliente, loja, pin, criar) {
    if (cliente === 'demo') return pin === '1234' ? '' : 'PIN errado. Na demonstração o PIN é 1234.';
    const chave = this.meta('pin:' + cliente + ':' + loja) ? cliente + ':' + loja : cliente; // PIN da loja, se existir, vale mais que o do cliente
    const ate = Number(this.meta('trava:' + chave) || 0);
    if (ate > Date.now()) return 'Muitas tentativas erradas. Espere ' + Math.ceil((ate - Date.now()) / 60e3) + ' minutos.';
    const salvo = this.meta('pin:' + chave), sal = this.meta('sal:' + chave);
    if (!salvo) {
      if (!criar) return 'sem_pin';
      if (!/^\d{4}$/.test(pin)) return 'O PIN precisa ter 4 números.';
      const s = crypto.randomUUID(); this.meta('sal:' + chave, s); this.meta('pin:' + chave, await hashPin(pin, s)); return '';
    }
    if (!pin) return 'precisa_pin'; // só pergunta se já existe PIN; não conta como erro
    if ((await hashPin(String(pin), sal)) !== salvo) {
      const n = Number(this.meta('erros:' + chave) || 0) + 1;
      if (n >= ERROS_PIN) { this.meta('trava:' + chave, Date.now() + TRAVA_MS); this.meta('erros:' + chave, 0); } else this.meta('erros:' + chave, n);
      return 'PIN errado.';
    }
    this.meta('erros:' + chave, 0);
    return '';
  }

  // ---------- Leituras ----------
  pendencias(cliente, loja) { return this.sql.exec('SELECT dados FROM pendencias WHERE cliente = ? AND loja = ? ORDER BY em DESC LIMIT 500', cliente, loja).toArray().map((r) => JSON.parse(r.dados)); }
  diario(cliente, loja, desde) { return this.sql.exec('SELECT dados FROM diario WHERE cliente = ? AND loja = ? AND dia >= ? ORDER BY em', cliente, loja, desde).toArray().map((r) => JSON.parse(r.dados)); }
  estadoEquipe(cliente, loja, agora) {
    const C = this.config(cliente, loja), dia = diaDo(agora), val = C.validade || 7;
    const P = this.pendencias(cliente, loja);
    const aberta = (p) => !p.baixa && (agora - p.em) / 864e5 < val;
    return {
      dia, agora, config: C,
      S: this.diaDados(cliente, loja, dia),
      pend: P.filter(aberta),
      resolvidas: P.filter((p) => p.baixa).sort((a, b) => b.baixa.em - a.baixa.em).slice(0, 8),
      // recados privados (só para o dono) nunca saem daqui para a equipe
      diario: this.diario(cliente, loja, dia).filter((e) => !e.priv).map(({ lido, ...e }) => e),
      minha: this.minhaSemana(cliente, loja, C, dia),
      ppins: C.pessoas.filter((p) => this.temPPin(cliente, loja, p.n)).map((p) => p.n)
    };
  }
  minhaSemana(cliente, loja, C, dia) {
    const dias = []; for (let k = 29; k >= 0; k--) { const d = somarDias(dia, -k); dias.push({ d, S: this.diaDados(cliente, loja, d) }); }
    return Object.fromEntries(C.pessoas.map((p) => [p.n, semanaDaPessoa(dias, p.n)]));
  }

  // ---------- Entrada ----------
  async fetch(req) {
    const url = new URL(req.url);
    const acao = url.pathname.replace(/^\/salao\//, '');
    let c = {};
    try { c = JSON.parse((await req.text()) || '{}'); } catch (e) { return json({ erro: 'Pedido inválido.' }, 400); }
    const agora = Date.now(), hoje = diaDo(agora);
    let cliente = 'grupo-gabba', loja = idLoja(c.loja);
    if (loja === 'demo') { cliente = 'demo'; this.prepararDemo(hoje); }
    else if (c.cliente) cliente = idLoja(c.cliente) || 'grupo-gabba';
    this.semear(cliente);
    const lojaInfo = this.lojas(cliente).find((l) => l.id === loja);
    if (!lojaInfo) return json({ erro: 'loja_inexistente' }, 404);
    const L = { cliente, loja, lojaInfo };
    try {
      if (acao === 'pin-recupera') return await this.recuperarPin(cliente, c);
      if (acao.startsWith('dono')) return await this.dono(acao, c, L, agora);
      return await this.equipe(acao, c, L, agora);
    } catch (e) {
      return json({ erro: e && e.message ? e.message : 'Algo deu errado.' }, 400);
    }
  }

  async equipe(acao, c, { cliente, loja, lojaInfo }, agora) {
    const C = this.config(cliente, loja);
    if (acao === 'estado') return json({ loja: lojaInfo, demo: cliente === 'demo', ...this.estadoEquipe(cliente, loja, agora) });
    if (acao === 'ppin') {
      const nome = limpa(c.pessoa, 40);
      if (!C.pessoas.some((p) => p.n === nome)) throw new Error('Pessoa não encontrada. Atualize a página.');
      if (c.op === 'criar') {
        if (this.temPPin(cliente, loja, nome)) throw new Error('Essa pessoa já tem PIN. Se esqueceu, peça ao gestor para zerar.');
        if (!/^\d{4}$/.test(String(c.novo))) throw new Error('O PIN precisa ter 4 números.');
        const s = crypto.randomUUID();
        this.meta(this.ppinChave(cliente, loja, nome), JSON.stringify({ h: await hashPin(String(c.novo), s), s }));
        return json({ ok: true });
      }
      const erro = await this.conferirPPin(cliente, loja, nome, c.ppin);
      return erro ? json({ erro, ppin: true }, 401) : json({ ok: true });
    }
    if (acao === 'acao') {
      const quem = limpa((c.op || {}).pessoa, 40);
      const erroP = await this.conferirPPin(cliente, loja, quem, c.ppin);
      if (erroP) return json({ erro: 'Digite o PIN de ' + quem + ' de novo.', ppin: true, pessoa: quem }, 401);
      // horário do toque no celular (pode ter ficado sem internet); aceita até 12 h para trás
      let ts = Number(c.ts);
      if (!Number.isFinite(ts) || ts > agora + 5 * 60e3 || ts < agora - 12 * 3600e3) ts = agora;
      const dia = diaDo(ts), S = this.diaDados(cliente, loja, dia);
      const erro = aplicar(C, S, c.op || {}, dia, ts);
      if (erro) return json({ erro }, 400);
      this.salvarDia(cliente, loja, dia, S);
      // falta por estoque vira pendência "Aguardando estoque" (uma só por tarefa até alguém dar baixa)
      const op = c.op || {};
      if (op.tipo === 'falta' && MOTIVOS_ESTOQUE.includes(op.motivo)) {
        const t = C.tarefas.find((x) => x.id === op.item);
        if (t && !this.pendencias(cliente, loja).some((p) => p.item === op.item && !p.baixa)) {
          const obs = limpa(op.obs, 200);
          const p = { id: novoId('p'), tipo: 'Aguardando estoque', cli: 'Aguardando do estoque', tel: '', oq: t.q + (obs ? ' · ' + obs : ''), por: quem, em: ts, item: op.item, motivo: op.motivo };
          this.sql.exec('INSERT INTO pendencias (cliente, loja, id, em, dados) VALUES (?, ?, ?, ?, ?)', cliente, loja, p.id, p.em, JSON.stringify(p));
        }
      }
      return json({ ok: true, dia, S: dia === diaDo(agora) ? S : this.diaDados(cliente, loja, diaDo(agora)) });
    }
    if (acao === 'pend-nova') {
      const oq = texto(c.oq, 500); if (!oq) throw new Error('Escreva o que aconteceu.');
      const p = { id: novoId('p'), tipo: TIPOS_P.includes(c.tipo) ? c.tipo : 'Outro', cli: limpa(c.cli, 60), tel: limpa(c.tel, 20).replace(/[^\d ()+-]/g, ''), oq, por: limpa(c.por, 30), em: agora };
      this.sql.exec('INSERT INTO pendencias (cliente, loja, id, em, dados) VALUES (?, ?, ?, ?, ?)', cliente, loja, p.id, p.em, JSON.stringify(p));
      return json({ ok: true, pendencia: p });
    }
    if (acao === 'pend-ciente') {
      // "Ciente": a pessoa viu a pendência (não resolve nada; só registra quem viu)
      const p = this.umaPend(cliente, loja, c.id), quem = limpa(c.por, 30);
      if (!quem) throw new Error('Escolha quem está dando ciente.');
      p.vistos = p.vistos || {}; if (!p.vistos[quem]) p.vistos[quem] = agora;
      this.salvarPend(cliente, loja, p);
      return json({ ok: true });
    }
    if (acao === 'pend-baixa') {
      const p = this.umaPend(cliente, loja, c.id);
      if (p.baixa) return json({ ok: true, ja: true });
      p.baixa = { por: limpa(c.por, 30), como: COMO_BAIXA.includes(c.como) ? c.como : 'Outro', obs: limpa(c.obs, 200), em: agora };
      this.salvarPend(cliente, loja, p);
      return json({ ok: true });
    }
    if (acao === 'diario-novo') {
      const txt = texto(c.txt, 1000); if (!txt) throw new Error('Escreva o recado.');
      const tipo = TIPOS_D.includes(c.tipo) ? c.tipo : 'Observação';
      const priv = tipo === 'Desabafo' || c.para !== 'equipe';
      const id = novoId('d'), dia = diaDo(agora);
      const e = { id, tipo, txt, por: limpa(c.por, 30), priv, dia, h: horaDe(agora) };
      this.sql.exec('INSERT INTO diario (cliente, loja, id, dia, em, dados) VALUES (?, ?, ?, ?, ?, ?)', cliente, loja, id, dia, agora, JSON.stringify(e));
      return json({ ok: true, priv, h: e.h });
    }
    return json({ erro: 'Ação desconhecida.' }, 404);
  }
  umaPend(cliente, loja, id) {
    const r = this.sql.exec('SELECT dados FROM pendencias WHERE cliente = ? AND loja = ? AND id = ?', cliente, loja, limpa(id, 40)).toArray();
    if (!r.length) throw new Error('Pendência não encontrada. Atualize a tela.');
    return JSON.parse(r[0].dados);
  }
  salvarPend(cliente, loja, p) { this.sql.exec('UPDATE pendencias SET dados = ?, em = ? WHERE cliente = ? AND loja = ? AND id = ?', JSON.stringify(p), p.em, cliente, loja, p.id); }

  async dono(acao, c, { cliente, loja, lojaInfo }, agora) {
    const pin = String(c.pin || '');
    const erroPin = await this.conferirPin(cliente, loja, pin, acao === 'dono-pin' && !c.novo); // primeira vez: dono-pin sem 'novo' cria o PIN
    if (erroPin === 'sem_pin') return json({ erro: 'sem_pin' }, 401);
    if (erroPin) return json({ erro: erroPin }, 401);
    if (acao === 'dono-pin') {
      if (c.novo) {
        if (cliente === 'demo') throw new Error('Na demonstração o PIN não muda.');
        if (!/^\d{4}$/.test(String(c.novo))) throw new Error('O PIN precisa ter 4 números.');
        const s = crypto.randomUUID(); this.meta('sal:' + cliente, s); this.meta('pin:' + cliente, await hashPin(String(c.novo), s));
      }
      return json({ ok: true });
    }
    if (acao === 'dono') {
      const hoje = diaDo(agora), dias = {};
      const nDias = Math.min(62, Math.max(15, parseInt(c.dias, 10) || 15)); // o Painel pede até 62 dias para o filtro de mês
      for (let k = 0; k < nDias; k++) { const d = somarDias(hoje, -k); dias[d] = this.diaDados(cliente, loja, d); }
      return json({ loja: lojaInfo, lojas: this.lojas(cliente), demo: cliente === 'demo', dia: hoje, agora, config: this.config(cliente, loja), dias,
        pend: this.pendencias(cliente, loja), diario: this.diario(cliente, loja, somarDias(hoje, -60)) });
    }
    if (acao === 'dono-config') {
      const novo = limparConfig(c.config);
      this.salvarConfig(cliente, loja, novo);
      return json({ ok: true, config: novo });
    }
    if (acao === 'dono-reset') {
      const atual = this.config(cliente, loja), novo = novaConfig(0);
      novo.pessoas = atual.pessoas.map((p) => ({ ...p, f: novo.funcoes.some((f) => f.n === p.f) || p.f === FOLG ? p.f : FOLG }));
      this.salvarConfig(cliente, loja, novo);
      return json({ ok: true, config: novo });
    }
    if (acao === 'dono-ppin-zerar') {
      const k = this.ppinChave(cliente, loja, limpa(c.nome, 40));
      this.meta(k, null); this.meta('trava:' + k, null); this.meta('erros:' + k, null);
      return json({ ok: true });
    }
    if (acao === 'dono-zerar') {
      // Apaga só os registros desta loja (marcações, rondas, envios, pendências e diário). Equipe, tarefas, prazos e PIN ficam.
      if (String(c.confirma || '').trim().toUpperCase() !== 'ZERAR') throw new Error('Escreva ZERAR para confirmar.');
      for (const t of ['dias', 'pendencias', 'diario']) this.sql.exec(`DELETE FROM ${t} WHERE cliente = ? AND loja = ?`, cliente, loja);
      return json({ ok: true });
    }
    if (acao === 'dono-logo') {
      // Logo da loja (imagem pequena, já reduzida no celular). Fica guardada à parte; não mexe nos registros.
      const id = String(c.id || loja);
      if (!this.lojas(cliente).some((l) => l.id === id)) throw new Error('Loja não encontrada.');
      if (c.logo === null) { this.meta('logo:' + cliente + ':' + id, null); return json({ ok: true }); }
      const logo = String(c.logo || '');
      if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)) throw new Error('Imagem inválida. Use PNG ou JPG.');
      if (logo.length > 200000) throw new Error('Imagem grande demais. Tente outra menor.');
      this.meta('logo:' + cliente + ':' + id, logo);
      return json({ ok: true });
    }
    if (acao === 'dono-lojas') {
      if (cliente === 'demo') throw new Error('Na demonstração não dá para criar lojas.');
      if (c.op === 'nova') {
        const nome = limpa(c.nome, 40); if (!nome) throw new Error('Escreva o nome da loja.');
        let id = idLoja(nome) || 'loja'; let n = 2; const base = id;
        while (this.lojas(cliente).some((l) => l.id === id) || id === 'demo') id = base + n++;
        if (this.lojas(cliente).length >= 30) throw new Error('Limite de lojas atingido.');
        // loja nova começa com as tarefas da loja atual como modelo, sem pessoas
        this.criarLoja(cliente, id, nome, 1);
        const modelo = this.config(cliente, loja); const C = { ...modelo, pessoas: [], modelo: 1 };
        this.salvarConfig(cliente, id, C);
        return json({ ok: true, id, lojas: this.lojas(cliente) });
      }
      if (c.op === 'renomear') {
        const nome = limpa(c.nome, 40); if (!nome) throw new Error('Escreva o nome da loja.');
        this.sql.exec('UPDATE lojas SET nome = ? WHERE cliente = ? AND id = ?', nome, cliente, idLoja(c.id));
        return json({ ok: true, lojas: this.lojas(cliente) });
      }
      throw new Error('Operação inválida.');
    }
    if (acao === 'dono-lido') {
      const r = this.sql.exec('SELECT dados FROM diario WHERE cliente = ? AND loja = ? AND id = ?', cliente, loja, limpa(c.id, 40)).toArray();
      if (!r.length) throw new Error('Recado não encontrado.');
      const e = JSON.parse(r[0].dados);
      if (c.lido) e.lido = agora; else delete e.lido;
      this.sql.exec('UPDATE diario SET dados = ? WHERE cliente = ? AND loja = ? AND id = ?', JSON.stringify(e), cliente, loja, e.id);
      return json({ ok: true });
    }
    if (acao === 'dono-renova') {
      const p = this.umaPend(cliente, loja, c.id);
      p.em = agora; p.renovada = (p.renovada || 0) + 1;
      this.salvarPend(cliente, loja, p);
      return json({ ok: true });
    }
    return json({ erro: 'Ação desconhecida.' }, 404);
  }
}

// Encaminha /salao/... do Worker para o banco (um só banco para todos os clientes, separado por cliente e loja).
export async function rotaSalao(req, env, cors) {
  const resp = (o, s) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (!env.SALAO) return resp({ erro: 'salao_desligado' }, 503);
  if (req.method !== 'POST') return resp({ erro: 'metodo' }, 405);
  const b = await req.text();
  if (b.length > MAX_CORPO) return resp({ erro: 'grande' }, 413);
  const stub = env.SALAO.get(env.SALAO.idFromName('mettra-checklist'));
  const r = await stub.fetch(new Request(req.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b }));
  return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export { PADRAO };
