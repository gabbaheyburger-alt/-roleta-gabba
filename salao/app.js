/*
 * Checklist do Salão (Mettra Checklist): o app da equipe, o Painel e os Ajustes.
 * Visual e fluxo do modelo aprovado (modelo-checklist/modelo-app.html). Os dados ficam no servidor
 * (Worker gabba-assistente, rotas /salao/...) e são os mesmos em todos os celulares.
 *
 * Links: salao/?loja=gabba (equipe) · salao/?loja=gabba#painel · salao/?loja=gabba#ajustes (dono, com PIN)
 * A loja fica presa ao link: a equipe não troca de loja. Sem ?loja= o app não abre nenhuma loja.
 *
 * Cada toque vira uma "ação" (marcar, falta, ronda, ajudei…). O app mostra na hora, guarda a ação
 * numa fila no celular e envia ao servidor; sem internet, a fila espera e envia quando a conexão voltar.
 */
import { FOLG, TURNOS, MOTIVOS, TIPOS_P, COMO_BAIXA, TIPOS_D, CORES, RONDA_MIN, aplicar, funcaoDoDia, quemNaFuncao, tarefasDe, ajudasDe, grupos,
  turnoDe, diaSemana, somarDias, minutosNoDia, minutosDe, resumoDoDia, notaDaSemana } from '../assistente/salao-regras.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ld = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem espaço */ } };
const DN = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'], DNL = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const dias = (k) => (k === 0 ? 'hoje' : k === 1 ? 'ontem' : 'há ' + k + ' dias');
const hm = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(11, 16);

// ---------- Loja do link ----------
const qs = new URLSearchParams(location.search);
const LOJA = (qs.get('loja') || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const CLIENTE = (qs.get('c') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
let SRV = '';
let C = null, S = {}, DIA = '', DOW = 0, PEND = [], RESOLV = [], DIARIO = [], LOJAINFO = null, DEMO = false;
let D = null; // dados do dono (painel e ajustes), só depois do PIN
let cur = null, tab = 'abertura', busca = '', dOk = '', week = 0, ajT = 'abertura';
const chavePin = 'salao-pin-' + (CLIENTE || (LOJA === 'demo' ? 'demo' : 'grupo-gabba'));
let pin = '', pinDig = '', criandoPin = null, erroPin = '';
// O PIN fica guardado no navegador junto com a hora do último uso. Passou 15 minutos sem uso, ele é apagado.
const PIN_EXPIRA_MS = 15 * 60e3;
const lerGuardado = () => { try { const v = JSON.parse(sessionStorage.getItem(chavePin)); return v && typeof v.p === 'string' && typeof v.u === 'number' ? v : null; } catch (e) { return null; } };
const pinVencido = (v) => !v || Date.now() - v.u > PIN_EXPIRA_MS;
const lerPin = () => { const v = lerGuardado(); if (pinVencido(v)) { guardarPin(null); return ''; } return v.p; };
function guardarPin(p) { try { p ? sessionStorage.setItem(chavePin, JSON.stringify({ p, u: Date.now() })) : sessionStorage.removeItem(chavePin); } catch (e) { /* ok */ } }
// qualquer toque ou tecla com a gestão aberta conta como uso
const marcarUso = () => { if (D && pin) guardarPin(pin); };

// ---------- Conversa com o servidor ----------
async function api(acao, corpo) {
  let r;
  try {
    r = await fetch(SRV + '/salao/' + acao, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ loja: LOJA, ...(CLIENTE ? { cliente: CLIENTE } : {}), ...corpo }) });
  } catch (e) { const er = new Error('Sem internet. Tente de novo quando a conexão voltar.'); er.rede = true; throw er; }
  let d = {}; try { d = await r.json(); } catch (e) { /* vazio */ }
  if (!r.ok) { const er = new Error(d.erro || 'Algo deu errado. Tente de novo.'); er.status = r.status; er.codigo = d.erro; throw er; }
  return d;
}
function toast(msg, erro) { const t = $('#toast'); t.textContent = msg || 'Salvo'; t.classList.toggle('err', !!erro); t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => (t.hidden = true), erro ? 3200 : 1300); }

// ---------- Fila de ações (funciona sem internet) ----------
const chaveFila = 'salao-fila-' + LOJA;
let fila = ld(chaveFila, []), enviando = false;
function acao(op) {
  const ts = Date.now();
  const erro = aplicar(C, S, op, DIA, ts);
  if (erro) { toast(erro, true); return false; }
  fila.push({ op, ts }); sv(chaveFila, fila);
  esvaziar();
  return true;
}
async function esvaziar() {
  if (enviando || !fila.length) return mostrarOffline();
  enviando = true;
  try {
    while (fila.length) {
      const a = fila[0];
      try {
        const r = await api('acao', a);
        fila.shift(); sv(chaveFila, fila);
        if (!fila.length && r.S && r.dia === DIA) { S = r.S; redesenhar(); }
      } catch (e) {
        if (e.rede) break;
        fila.shift(); sv(chaveFila, fila); toast(e.message, true); await carregar(true);
      }
    }
  } finally { enviando = false; mostrarOffline(); }
}
function mostrarOffline() {
  const el = $('#offline');
  el.hidden = !fila.length;
  if (fila.length) el.textContent = 'Sem internet: ' + fila.length + (fila.length === 1 ? ' marcação guardada' : ' marcações guardadas') + ' no celular. Envia sozinho quando a conexão voltar.';
}
addEventListener('online', esvaziar);
setInterval(() => { if (fila.length) esvaziar(); }, 20000);
// atualiza o que outros celulares marcaram
setInterval(() => { if (!fila.length && document.visibilityState === 'visible' && $('#dlg').hidden) carregar(true); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !fila.length) carregar(true); });

// ---------- Carregar ----------
function erroTela(titulo, texto) {
  $('#carregando').hidden = true;
  ['vHome', 'vList', 'vPainel', 'vAjustes', 'vPend', 'vDiario', 'sendBar'].forEach((id) => ($('#' + id).hidden = true));
  $('#erroTela').hidden = false; $('#erroTela').innerHTML = '<h1>' + esc(titulo) + '</h1><p>' + texto + '</p>';
}
async function carregar(silencioso) {
  let r;
  try { r = await api('estado', {}); }
  catch (e) {
    if (e.codigo === 'loja_inexistente') return erroTela('Link incompleto', 'Peça ao seu gestor o link da sua loja.');
    if (!silencioso) erroTela('Não deu para abrir', esc(e.message) + '<br><br><button class="btn2" onclick="location.reload()">Tentar de novo</button>');
    return;
  }
  LOJAINFO = r.loja; DEMO = r.demo; C = r.config; DIA = r.dia; DOW = diaSemana(DIA); PEND = r.pend; RESOLV = r.resolvidas; DIARIO = r.diario;
  S = r.S;
  for (const a of fila) aplicar(C, S, a.op, DIA, a.ts); // o que ainda não chegou ao servidor continua aparecendo
  $('#carregando').hidden = true; $('#erroTela').hidden = true; $('#nav').hidden = false;
  marca();
  if (!silencioso) go(); else redesenhar();
}
function redesenhar() {
  if (!$('#dlg').hidden) return; // não atrapalha quem está escrevendo
  const r = location.hash.slice(1) || 'equipe';
  if (!$('#vList').hidden && cur) list(); else if (r === 'equipe') home(); else if (r === 'pendencias') pendencias(); else if (r === 'diario') diario();
}
function marca() {
  $('#lojaNome').textContent = LOJAINFO.nome; $('#logo').textContent = LOJAINFO.nome[0].toUpperCase();
  document.title = 'Checklist · ' + LOJAINFO.nome;
  $('#hoje').textContent = new Date(DIA + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  $('#demoAviso').hidden = !DEMO;
}

// ---------- Ajudantes do dia ----------
const P = (nm) => C.pessoas.find((x) => x.n === nm);
const role = (nm) => funcaoDoDia(C, S, nm);
const FN = (f) => C.funcoes.find((x) => x.n === f);
const items = (nm, t) => tarefasDe(C, role(nm), t, DOW);
const helps = (nm, t) => ajudasDe(C, role(nm), t, DOW);
const AJ = () => S.ajuda || {};
const st = (p, t) => { const P0 = ((S.p || {})[p] || {})[t]; return P0 ? { done: P0.done || {}, miss: P0.miss || {}, sent: P0.sent } : { done: {}, miss: {} }; };
const av = (p, cls = '') => `<span class="av ${cls}" style="background:${p.c}">${esc(p.n[0].toUpperCase())}</span>`;
const VAL = () => C.validade || 7;
const age = (p) => Math.floor((Date.now() - p.em) / 864e5);
const pessoasSel = (id, sel) => `<select id="${id}">${C.pessoas.map((p) => `<option ${p.n === sel ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select>`;
const hora = () => { const h = Number(hm(Date.now()).slice(0, 2)); return h < 5 ? h + 24 : h; };

function quick() {
  const a = PEND.length;
  return `<button class="qc ${a ? 'alert' : ''}" data-go="pendencias"><b>${a}</b><span>${a === 1 ? 'Pendência aberta' : 'Pendências abertas'}</span></button><button class="qc lt" data-go="diario"><b>${DIARIO.length}</b><span>Diário do dia</span></button>`;
}
function home() {
  const h = hora();
  $('#saud').textContent = h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!';
  $('#quick').innerHTML = quick();
  $('#people').innerHTML = C.pessoas.map((p) => {
    const dots = TURNOS.map(([t]) => { const s = st(p.n, t), k = Object.keys(s.done).length + Object.keys(s.miss).length; return `<span class="dot ${s.sent ? 'ok' : k ? 'mid' : ''}"></span>`; }).join('');
    return `<button class="person" data-p="${esc(p.n)}">${av(p)}<span><b>${esc(p.n)}</b><span>${esc(role(p.n) || p.f)}</span></span><span class="st">${dots}</span></button>`;
  }).join('') || '<div class="aviso"><b>Nenhuma pessoa cadastrada.</b> O dono ou gestor cadastra a equipe em <b>Ajustes</b> (com PIN).</div>';
}
function ring(pc) { const r = 42, c = 2 * Math.PI * r; return `<div class="ring"><svg width="96" height="96"><circle cx="48" cy="48" r="${r}" stroke="#ffffff22" stroke-width="9" fill="none"/><circle cx="48" cy="48" r="${r}" stroke="${pc == 100 ? '#3ecf7a' : '#f5f2dc'}" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pc / 100)}" style="transition:stroke-dashoffset .3s"/></svg><b>${pc}%</b></div>`; }
function list() {
  const p = P(cur); if (!p) { cur = null; go('equipe'); return; }
  const r = role(cur); if (!r) { askRole(); return; }
  const s = st(cur, tab), F = FN(r);
  $('#who').innerHTML = `${av(p)}<div><h2>${esc(p.n)}</h2><span>${esc(r)}${p.f === FOLG ? ' · <button class="lnk" id="troca">trocar função</button>' : ''}</span></div>`;
  $('#pendBar').innerHTML = quick();
  $('#seg').innerHTML = TURNOS.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
  const hl = helps(cur, tab), all = items(cur, tab), tot = all.length + hl.length;
  const k = all.filter((i) => s.done[i.id] || s.miss[i.id]).length + hl.filter((x) => (AJ()[x.id] || {}).por === cur).length, pc = tot ? Math.round(k / tot * 100) : 100;
  let sub; const pz = C.prazo[tab];
  if (pz) {
    const m = minutosDe(pz) - minutosNoDia(Date.now(), DIA);
    sub = s.sent ? `Enviado às ${s.sent}` : m >= 0 ? `Prazo ${pz} · faltam ${m > 59 ? Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0') : m + ' min'}` : `<span class="late">Prazo ${pz} passou há ${-m > 59 ? Math.floor(-m / 60) + 'h' + String(-m % 60).padStart(2, '0') : -m + ' min'}</span>`;
  } else sub = s.sent ? `Enviado às ${s.sent}` : 'Marque ao longo do turno';
  $('#hero').innerHTML = `<div class="hero">${ring(pc)}<div><h3>${k} de ${tot} tarefas</h3><p>${sub}</p></div></div>`;
  let html = '';
  if (tab === 'turno' && F && F.ronda && F.ronda.min) {
    const R = ((S.p || {})[cur] || {}).rondas || [], RD = F.ronda;
    let prox = null;
    if (R.length) { const m = minutosDe(R[R.length - 1]) + RD.min; prox = String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
    const iv = RD.min % 60 ? (RD.min > 60 ? Math.floor(RD.min / 60) + 'h' + RD.min % 60 : RD.min + ' minutos') : RD.min === 60 ? '1 hora' : RD.min / 60 + ' horas';
    html += `<div class="ronda"><h3>${esc(RD.t)}</h3><p>${esc(RD.d)} A cada ${iv}. ${prox ? 'Próxima até <b>' + prox + '</b>.' : 'Nenhuma ainda hoje.'}</p><button class="rbtn" id="ronda">${esc(RD.b)}</button><div class="times">${R.map((t) => `<span>✓ ${t}</span>`).join('')}</div></div>`;
  }
  if (hl.length) html += `<div class="sec">Ajudar o colega</div>` + hl.map((x) => {
    const a = AJ()[x.id], d = a && a.por === cur, q = quemNaFuncao(C, S, x.f).join(', ') || x.f;
    return `<div class="item help ${d ? 'done' : ''}"><button class="tap" data-h="${x.id}"><span class="chk"></span><span><span class="t">${esc(x.q)}</span><small>Ajudar ${esc(q)} (${esc(x.f)})${d ? ' · você ajudou às ' + a.h : ''}${d && a.conf === true ? ' · confirmado ✓' : d && a.conf === false ? ' · não confirmado' : ''}</small></span></button><button class="fb hb" data-h="${x.id}">${d ? 'Ajudei ✓' : 'Ajudei'}</button></div>`;
  }).join('');
  html += grupos(all).map(([g, its]) => `<div class="sec">${esc(g)}</div>` + its.map((i) => {
    const d = s.done[i.id], m = s.miss[i.id], a = i.ajuda && AJ()[i.id];
    const quemAjuda = i.ajuda ? (quemNaFuncao(C, S, i.ajuda).join(', ') || i.ajuda) : '';
    const cf = !i.ajuda ? '' : !a ? `<div class="conf">Com ajuda de ${esc(quemAjuda)} · aguardando marcar "Ajudei"</div>`
      : a.conf === undefined ? `<div class="conf ask"><span>${esc(a.por)} disse que ajudou às ${a.h}. Teve ajuda?</span><button data-cy="${i.id}">Sim, tive ajuda</button><button data-cno="${i.id}">Não</button></div>`
        : `<div class="conf ${a.conf ? 'yes' : 'no'}">${a.conf ? '✓ Ajuda de ' + esc(a.por) + ' confirmada' : '✗ Você disse que ' + esc(a.por) + ' não ajudou'} · <button class="lnk" data-cr="${i.id}">mudar</button></div>`;
    return `<div class="item ${d ? 'done' : m ? 'miss' : ''}"><button class="tap" data-i="${i.id}"><span class="chk"></span><span><span class="t">${esc(i.q)}</span>${d ? `<small>Feito às ${d}</small>` : m ? `<small>Falta: ${esc(m)}</small>` : ''}</span></button><button class="fb" data-f="${i.id}">${m ? 'Falta' : 'Falta?'}</button>${cf}</div>`;
  }).join('')).join('');
  if (!tot && !html) html = '<p class="demo">Nenhuma tarefa neste turno.</p>';
  if (s.sent) html += `<p class="sent">✓ ${TURNOS.find((t) => t[0] === tab)[1]} enviada às ${s.sent}</p>`;
  $('#list').innerHTML = html;
  $('#sendBtn').textContent = s.sent ? 'Reenviar com alterações' : `Enviar ${TURNOS.find((t) => t[0] === tab)[1].toLowerCase()}`;
}
function dlg(html) { $('#dlgIn').innerHTML = html; $('#dlg').hidden = false; }
function close() { $('#dlg').hidden = true; }
$('#dlg').addEventListener('click', (e) => { if (e.target.id === 'dlg') close(); });
function askRole() { dlg(`<h3>Oi, ${esc(cur)}! Qual sua função hoje?</h3><p>Escolha uma vez por dia, conforme a folga que você está cobrindo. Vale em todos os celulares.</p><div class="row" style="flex-wrap:wrap">${C.funcoes.map((f) => `<button class="pri" data-r="${esc(f.n)}">${esc(f.n)}</button>`).join('')}</div>`); }
const tq = (id) => C.tarefas.find((x) => x.id === id) || { q: id };
const vibra = (n) => { if (navigator.vibrate) navigator.vibrate(n); };

// ---------- Toques ----------
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return; const Dd = b.dataset;
  if (Dd.p) { cur = Dd.p; const h = hora(); tab = h < 17 ? 'abertura' : h < 22 ? 'turno' : 'fechamento'; if (!role(cur)) askRole(); else go('lista'); }
  else if (b.id === 'troca') askRole();
  else if (Dd.r) { if (acao({ tipo: 'role', pessoa: cur, funcao: Dd.r })) { close(); go('lista'); } }
  else if (Dd.t && !b.closest('#vAjustes')) { tab = Dd.t; list(); }
  else if (Dd.h) { const mine = (AJ()[Dd.h] || {}).por === cur; if (acao({ tipo: 'ajudei', pessoa: cur, item: Dd.h, ajudou: !mine })) { vibra(15); list(); } }
  else if (Dd.cy || Dd.cno) { if (acao({ tipo: 'conf', pessoa: cur, item: Dd.cy || Dd.cno, valor: !!Dd.cy })) list(); }
  else if (Dd.cr) { if (acao({ tipo: 'conf', pessoa: cur, item: Dd.cr, valor: null })) list(); }
  else if (Dd.i) { const s = st(cur, tab); if (acao({ tipo: 'marcar', pessoa: cur, turno: tab, item: Dd.i, feito: !s.done[Dd.i] })) { vibra(12); list(); } }
  else if (Dd.f) {
    const i = Dd.f, s = st(cur, tab), sel = (s.miss[i] || '').split(' · ')[0];
    dlg(`<h3>${esc(tq(i).q)}</h3><p>O que está faltando ou deu errado?</p><div class="chips">${MOTIVOS.map((m) => `<button data-m="${m}" class="${sel === m ? 'on' : ''}">${m}</button>`).join('')}</div><textarea id="obs" placeholder="Observação (opcional)" maxlength="200"></textarea><div class="row">${s.miss[i] ? '<button id="clr">Tirar falta</button>' : '<button id="cn">Cancelar</button>'}<button class="pri" id="okm">Marcar falta</button></div>`);
    $('#dlgIn').dataset.item = i;
  }
  else if (Dd.m) { $('#dlgIn').querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); if (Dd.m === 'Desabafo') $('#dlgIn').querySelectorAll('[data-pa]').forEach((x) => x.classList.toggle('on', x.dataset.pa === 'dono')); }
  else if (Dd.pa) { $('#dlgIn').querySelectorAll('[data-pa]').forEach((x) => x.classList.toggle('on', x === b)); }
  else if (b.id === 'okm') { const i = $('#dlgIn').dataset.item, on = $('#dlgIn .chips .on'); if (acao({ tipo: 'falta', pessoa: cur, turno: tab, item: i, motivo: on ? on.dataset.m : 'Falta', obs: $('#obs').value.trim() })) { close(); list(); } }
  else if (b.id === 'clr') { if (acao({ tipo: 'falta', pessoa: cur, turno: tab, item: $('#dlgIn').dataset.item, motivo: null })) { close(); list(); } }
  else if (b.id === 'cn') close();
  else if (b.id === 'ronda') { if (acao({ tipo: 'ronda', pessoa: cur })) { vibra(20); list(); } }
  else if (b.id === 'back') { cur = null; go(''); }
  else if (b.id === 'sendBtn') {
    const s = st(cur, tab), all = items(cur, tab), hl = helps(cur, tab);
    const pend = [...hl.filter((x) => (AJ()[x.id] || {}).por !== cur).map((x) => ({ q: 'Ajudar: ' + x.q })), ...all.filter((i) => !s.done[i.id] && !s.miss[i.id])];
    dlg(pend.length ? `<h3>Faltam ${pend.length} ${pend.length > 1 ? 'tarefas' : 'tarefa'}</h3><p>${pend.map((i) => esc(i.q)).join(' · ')}</p><p>Se enviar assim, elas contam como não feitas.</p><div class="row"><button id="cn">Voltar</button><button class="pri" id="conf">Enviar assim</button></div>`
      : `<h3>Tudo certo!</h3><p>${all.length + hl.length} tarefas marcadas${Object.keys(s.miss).length ? ', ' + Object.keys(s.miss).length + ' com falta' : ''}.</p><div class="row"><button id="cn">Voltar</button><button class="pri" id="conf">Enviar</button></div>`);
  }
  else if (b.id === 'conf') { if (acao({ tipo: 'enviar', pessoa: cur, turno: tab })) { close(); list(); scrollTo({ top: 0, behavior: 'smooth' }); } }
  else if (Dd.k !== undefined) pinIn(Dd.k);
  else if (Dd.w) { week = +Dd.w; painel(); }
  else if (Dd.go) location.hash = Dd.go;
  else if (b.id === 'lojaBtn' && D) {
    dlg(`<h3>Qual loja?</h3><p>Cada loja tem sua equipe, tarefas, pendências e painel. A equipe não troca de loja: cada loja usa o próprio link.</p>${D.lojas.map((l) => `<button class="person" style="margin-bottom:8px" data-loja="${l.id}"><span class="av" style="background:${l.id === LOJA ? 'var(--red)' : '#555'}">${esc(l.nome[0])}</span><span><b>${esc(l.nome)}</b><span>${l.id === LOJA ? 'aberta agora' : 'abrir'}</span></span></button>`).join('')}<div class="row"><button id="cn">Fechar</button></div>`);
  }
  else if (Dd.loja) abrirLoja(Dd.loja);
  else if (b.id === 'novaP') novaP();
  else if (b.id === 'pSave') {
    const oq = $('#poq').value.trim(); if (!oq) { $('#poq').focus(); return; }
    await salvarNaRede(b, () => api('pend-nova', { tipo: $('#dlgIn .chips .on').dataset.m, cli: $('#pcli').value.trim(), tel: $('#ptel').value.trim(), oq, por: $('#ppor') ? $('#ppor').value : '' }), 'Pendência registrada');
  }
  else if (Dd.baixa) baixaDlg(Dd.baixa);
  else if (b.id === 'bSave') {
    await salvarNaRede(b, () => api('pend-baixa', { id: $('#dlgIn').dataset.pid, por: $('#bpor') ? $('#bpor').value : (D ? 'Dono/gestor' : ''), como: $('#dlgIn .chips .on').dataset.m, obs: $('#bobs').value.trim() }), 'Baixa registrada');
  }
  else if (Dd.dlido) { await donoAcao('dono-lido', { id: Dd.dlido, lido: Dd.on === '1' }); }
  else if (Dd.renova) { await donoAcao('dono-renova', { id: Dd.renova }, 'Renovada por mais ' + VAL() + ' dias'); }
  else if (b.id === 'sairGestao') sairGestao('Você saiu da gestão');
  else if (b.id === 'novoD') novoD();
  else if (b.id === 'dSave') {
    const t = $('#dtxt').value.trim(); if (!t) { $('#dtxt').focus(); return; }
    b.disabled = true;
    try {
      const r = await api('diario-novo', { tipo: $('#dtp .on').dataset.m, txt: t, por: $('#dpor') ? $('#dpor').value : '', para: $('#para .on').dataset.pa });
      dOk = (r.priv ? 'Enviado só para o dono/gestor às ' : 'Recado publicado para a equipe às ') + r.h;
      close(); await carregar(true); go();
    } catch (err) { toast(err.message, true); b.disabled = false; }
  }
  else aj(b, Dd);
});
async function salvarNaRede(b, fn, ok) {
  b.disabled = true;
  try { await fn(); close(); toast(ok); await carregar(true); if (D) await entrarDono(true); go(); }
  catch (err) { toast(err.message, true); b.disabled = false; }
}

// ---------- Pendências ----------
function pendCard(p, dono) {
  const k = age(p), rest = VAL() - k;
  return `<div class="pd"><div class="tp"><span class="tag ${p.tipo === 'Crédito de cliente' ? 'red' : 'blue'}">${esc(p.tipo)}</span><span class="meta">${dias(k)}</span></div>
 <h3>${esc(p.cli || 'Sem nome')}</h3><p>${esc(p.oq)}</p><div class="meta">Registrado por ${esc(p.por || '—')}${p.tel ? ' · ' + esc(p.tel) : ''}${dono ? ' · fora da tela da equipe' : ' · sai da tela ' + (rest <= 1 ? 'amanhã' : 'em ' + rest + ' dias')}</div>
 <div class="acts"><button data-baixa="${p.id}">Dar baixa</button>${dono ? `<button class="sec2" data-renova="${p.id}">Renovar ${VAL()} dias</button>` : ''}${p.tel ? `<a class="sec2" href="https://wa.me/55${esc(p.tel.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></div>`;
}
function filtroPend(q) { q = q.toLowerCase(); return PEND.filter((p) => !q || (p.cli + ' ' + p.tel + ' ' + p.oq).toLowerCase().includes(q)); }
function pendencias() {
  $('#vPend').innerHTML = `<div class="vtop"><h1>Pendências</h1><p>Créditos de clientes e coisas para resolver. Qualquer pessoa da equipe vê e pode dar baixa. Depois de ${VAL()} dias sem baixa, sai desta tela e vai para o dono decidir.</p></div>
 <button class="big" id="novaP">+ Nova pendência</button>
 <input type="text" class="srch" id="busca" placeholder="Buscar por nome ou telefone do cliente" value="${esc(busca)}">
 <div id="plist">${filtroPend(busca).map((p) => pendCard(p)).join('') || '<p class="demo">Nenhuma pendência aberta.</p>'}</div>
 ${RESOLV.length ? `<details><summary>Resolvidas recentemente (${RESOLV.length})</summary>${RESOLV.map((p) => `<div class="dz aj"><div class="meta">${esc(p.cli || '')} · baixa por ${esc(p.baixa.por || '—')} ${dias(Math.floor((Date.now() - p.baixa.em) / 864e5))}</div><p>${esc(p.oq)}<br><b>${esc(p.baixa.como)}</b>${p.baixa.obs ? ' · ' + esc(p.baixa.obs) : ''}</p></div>`).join('')}</details>` : ''}`;
}
const quemSel = (id) => (C.pessoas.length ? pessoasSel(id, cur) : '<p class="hint">Cadastre a equipe em Ajustes.</p>');
function novaP() {
  dlg(`<h3>Nova pendência</h3><div class="chips">${TIPOS_P.map((t, i) => `<button data-m="${t}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
 <label>Cliente</label><input type="text" id="pcli" placeholder="Nome, apelido ou mesa" maxlength="60">
 <label>Telefone (opcional)</label><input type="text" id="ptel" inputmode="tel" placeholder="(85) 9 0000-0000" maxlength="20">
 <label>O que aconteceu e o que ficou combinado</label><textarea id="poq" placeholder="Ex.: Pediu 1 Coca lata e não foi. Ficou como crédito." maxlength="500"></textarea>
 <label>Quem está registrando</label>${quemSel('ppor')}
 <div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" id="pSave">Salvar</button></div>`);
}
function baixaDlg(id) {
  const p = [...PEND, ...(D ? D.pend : [])].find((x) => x.id === id); if (!p) return;
  dlg(`<h3>Dar baixa</h3><p>${esc(p.cli)} · ${esc(p.oq)}</p><div class="chips">${COMO_BAIXA.map((t, i) => `<button data-m="${t}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
 <label>Observação (opcional)</label><input type="text" id="bobs" maxlength="200"><label>Quem está dando baixa</label>${D && location.hash === '#painel' ? '<p class="hint">Dono/gestor</p>' : quemSel('bpor')}
 <div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" id="bSave">Confirmar baixa</button></div>`);
  $('#dlgIn').dataset.pid = id;
}

// ---------- Diário do dia ----------
const dcls = { 'Intercorrência': 'int', 'Ajuda entre a equipe': 'aj', 'Desabafo': 'priv' };
function diario() {
  $('#vDiario').innerHTML = `<div class="vtop"><h1>Diário do dia</h1><p>${esc($('#hoje').textContent)}. Escreva para o dono/gestor (privado) ou um recado para toda a equipe.</p></div>
 <button class="big" id="novoD">+ Escrever no diário</button>
 ${dOk ? `<p class="sent">✓ ${esc(dOk)}</p>` : ''}
 <div class="sec">Recados para a equipe</div>
 ${DIARIO.slice().reverse().map((e) => `<div class="dz ${dcls[e.tipo] || ''}"><div class="meta">${e.h} · ${esc(e.por)} · ${esc(e.tipo)}</div><p>${esc(e.txt)}</p></div>`).join('') || '<p class="demo" style="text-align:left">Nenhum recado para a equipe hoje.</p>'}`;
}
function novoD() {
  dlg(`<h3>Escrever no diário</h3><label>Para quem</label><div class="chips" id="para"><button data-pa="dono" class="on">Só dono/gestor</button><button data-pa="equipe">Toda a equipe</button></div>
 <label>Tipo</label><div class="chips" id="dtp">${TIPOS_D.map((t, i) => `<button data-m="${t}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
 <label>O que aconteceu?</label><textarea id="dtxt" placeholder="Ex.: Faltou gelo às 20h, pedi à cozinha. A colega me ajudou com as mesas." maxlength="1000"></textarea>
 <label>Quem está escrevendo</label>${quemSel('dpor')}
 <div class="row"><button id="cn">Cancelar</button><button class="pri" id="dSave">Salvar</button></div>`);
}

// ---------- Sair da gestão ----------
function sairGestao(msg) {
  guardarPin(null); pin = ''; pinDig = ''; D = null; criandoPin = null; erroPin = ''; pinSondado = false;
  close(); cur = null;
  history.replaceState(null, '', '#equipe'); go('equipe');
  toast(msg || 'Você saiu da gestão');
}
// confere a cada 30 s e quando o celular volta para o app
function conferirValidade() { if (D && pinVencido(lerGuardado())) sairGestao('Saiu da gestão: 15 minutos sem uso'); }
setInterval(conferirValidade, 30e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') conferirValidade(); });
['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { conferirValidade(); marcarUso(); }, true));
const botaoSair = '<button class="btn2" id="sairGestao">Sair da gestão</button>';

// ---------- PIN (Painel e Ajustes) ----------
// Antes de mostrar o teclado, pergunta ao servidor se esta loja já tem PIN (primeiro acesso = criar o PIN).
let pinSondado = false;
async function sondarPin() {
  if (pinSondado || D) return; pinSondado = true;
  try { await api('dono', { pin: '' }); } catch (e) { if (e.codigo === 'sem_pin') { criandoPin = { etapa: 1 }; go(); } }
}
async function entrarDono(silencioso) {
  try { D = await api('dono', { pin }); guardarPin(pin); erroPin = ''; return true; }
  catch (e) {
    D = null;
    if (e.codigo === 'sem_pin') { criandoPin = criandoPin || { etapa: 1 }; return false; }
    pin = ''; guardarPin(null); if (!silencioso) erroPin = e.message; return false;
  }
}
async function pinIn(k) {
  if (k === 'x') pinDig = pinDig.slice(0, -1); else if (pinDig.length < 4) pinDig += k;
  if (pinDig.length === 4) {
    const dig = pinDig; pinDig = '';
    if (criandoPin && criandoPin.etapa === 1) { criandoPin = { etapa: 2, primeiro: dig }; go(); return; }
    if (criandoPin && criandoPin.etapa === 2) {
      if (dig !== criandoPin.primeiro) { criandoPin = { etapa: 1 }; erroPin = 'Os dois PINs não são iguais. Comece de novo.'; go(); return; }
      try { await api('dono-pin', { pin: dig }); criandoPin = null; } catch (e) { erroPin = e.message; criandoPin = { etapa: 1 }; go(); return; }
    }
    pin = dig; await entrarDono(); go(); return;
  }
  go();
}
const pinView = (t) => {
  const titulo = criandoPin ? (criandoPin.etapa === 1 ? 'Crie o PIN do dono' : 'Repita o PIN') : t;
  const txt = criandoPin ? 'Primeiro acesso: escolha 4 números. Só o dono e o gestor vão saber.' : DEMO ? 'Só para dono e gestor. Na demonstração o PIN é 1234.' : 'Só para dono e gestor.';
  return `<div class="pin"><h2>${titulo}</h2><p>${txt}</p><div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i < pinDig.length ? 'f' : ''}"></i>`).join('')}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'x'].map((k) => (k === '' ? '<span></span>' : `<button data-k="${k}">${k === 'x' ? '⌫' : k}</button>`)).join('')}</div><p class="erro">${esc(erroPin)}</p></div>`;
};
async function donoAcao(acaoNome, corpo, ok) {
  try { await api(acaoNome, { pin, ...corpo }); if (ok) toast(ok); await entrarDono(true); await carregar(true); go(); }
  catch (e) { toast(e.message, true); if (e.status === 401) { D = null; pin = ''; guardarPin(null); go(); } }
}
function abrirLoja(id) { close(); location.href = '?loja=' + encodeURIComponent(id) + (CLIENTE ? '&c=' + CLIENTE : '') + (location.hash === '#painel' ? '#painel' : '#ajustes'); }

// ---------- Painel ----------
function painel() {
  const v = $('#vPainel'); if (!D) { v.innerHTML = pinView('Painel do dono'); return; }
  const Cd = D.config, hoje = D.dia;
  const diasSemana = [...Array(7)].map((_, i) => somarDias(hoje, -6 - week * 7 + i));
  const nomes = [...new Set([...Cd.pessoas.map((p) => p.n), ...diasSemana.flatMap((d) => Object.keys((D.dias[d] || {}).p || {}))])];
  const pes = (n) => Cd.pessoas.find((p) => p.n === n) || { n, f: '(saiu)', c: '#888' };
  const fmt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const cards = nomes.map((n) => {
    const p = pes(n), X = diasSemana.map((d) => ({ d, r: resumoDoDia(D.dias[d] || {}, n) })).filter((x) => x.r);
    if (!X.length) return '';
    const nt = notaDaSemana(X.map((x) => x.r)), nota = nt.nota.toFixed(1);
    const funcs = {}; X.forEach((x) => (funcs[x.r.f] = (funcs[x.r.f] || 0) + 1));
    const barras = diasSemana.map((d) => {
      const x = X.find((y) => y.d === d);
      return `<div title="${x ? x.r.pc + '% · ' + esc(x.r.f) + (x.r.atrasos ? ' · atraso' : '') : 'folga'}"><i class="${!x ? '' : x.r.pc < 70 ? 'bad' : x.r.pc < 90 || x.r.atrasos ? 'lo' : ''}" style="height:${x ? Math.max(6, x.r.pc * 0.55) : 4}%;${x ? '' : 'background:var(--line)'}"></i><span>${DN[diaSemana(d)]}${x ? '<br>' + esc(x.r.f[0]) : ''}</span></div>`;
    }).join('');
    return `<div class="pc"><div class="hd">${av(p)}<div><b>${esc(p.n)}</b><span>${Object.entries(funcs).map(([f, k]) => esc(f) + (k > 1 ? ' ' + k + '×' : '')).join(' · ')} · ${X.length} ${X.length === 1 ? 'turno' : 'turnos'}</span></div><div class="nota"><strong style="color:${nt.nota >= 8 ? 'var(--ok)' : nt.nota >= 6 ? 'var(--warn)' : 'var(--red)'}">${nota.replace('.', ',')}</strong><small>nota da semana</small></div></div>
  <div class="kp"><div><b>${nt.avg}%</b><span>concluído</span></div><div><b style="color:${nt.atrasos ? 'var(--red)' : 'inherit'}">${nt.atrasos}</b><span>atrasos</span></div><div><b>${String(nt.rondas).replace('.', ',')}</b><span>rondas/dia</span></div></div><div class="days" style="height:84px">${barras}</div></div>`;
  }).join('');
  const cnt = {};
  diasSemana.forEach((d) => nomes.forEach((n) => { const r = resumoDoDia(D.dias[d] || {}, n); if (r) r.esquecidos.forEach((i) => { cnt[i] = cnt[i] || { n: 0, who: {} }; cnt[i].n++; cnt[i].who[n] = 1; }); }));
  const top = Object.entries(cnt).sort((a, b) => b[1].n - a[1].n).slice(0, 8), mx = top[0] ? top[0][1].n : 1;
  const Sh = D.dias[hoje] || {};
  const rows = Cd.pessoas.map((p) => {
    const P0 = (Sh.p || {})[p.n] || {};
    const tg = (t) => { const s = P0[t] || {}; return s.sent ? `<span class="tag ${s.snap && s.snap.atraso ? 'lt' : 'ok'}">${s.sent}</span>` : Object.keys(s.done || {}).length ? '<span class="tag lt">em andamento</span>' : '<span class="tag no">—</span>'; };
    return `<tr><td><b>${esc(p.n)}</b><br><small style="color:var(--mut)">${esc(funcaoDoDia(Cd, Sh, p.n) || 'sem função hoje')}</small></td><td>${tg('abertura')}</td><td>${(P0.rondas || []).length}</td><td>${tg('fechamento')}</td></tr>`;
  }).join('');
  const ajudas = diasSemana.slice().reverse().flatMap((d) => Object.entries((D.dias[d] || {}).ajuda || {}).map(([id, a]) => {
    const x = Cd.tarefas.find((t) => t.id === id); const dono = quemNaFuncao(Cd, D.dias[d] || {}, a.f || (x && x.f)).join(', ') || a.f || (x && x.f) || '';
    return `<div class="rk" style="grid-template-columns:minmax(0,1fr) auto"><div>${esc(a.por)} ajudou ${esc(dono)}<small>${esc(x ? x.q : 'tarefa apagada')} · ${d === hoje ? 'hoje' : DNL[diaSemana(d)] + ' ' + fmt(d)} ${a.h}</small></div><span class="tag ${a.conf === true ? 'ok' : a.conf === false ? 'lt' : 'no'}">${a.conf === true ? 'confirmado' : a.conf === false ? 'não confirmado' : 'aguardando'}</span></div>`;
  })).join('');
  const val = Cd.validade || 7, venc = D.pend.filter((p) => !p.baixa && (Date.now() - p.em) / 864e5 >= val);
  const diaN = (dia) => Math.round((Date.parse(hoje + 'T12:00:00Z') - Date.parse(dia + 'T12:00:00Z')) / 864e5);
  const dEntry = (e) => `<div class="dz ${e.priv ? 'priv' : dcls[e.tipo] || ''}"><div class="meta">${dias(diaN(e.dia))} ${e.h} · ${esc(e.por || '—')} · ${esc(e.tipo)} · ${e.priv ? '<b style="color:#7a3fb0">só para você</b>' : 'para a equipe'}</div><p>${esc(e.txt)}</p>
  ${e.lido ? `<div class="meta" style="color:var(--ok);font-weight:700">✓ Lido ${dias(Math.floor((Date.now() - e.lido) / 864e5))} · <button class="lnk" data-dlido="${e.id}" data-on="0">desfazer</button></div>` : `<button class="btn2" style="margin-top:8px;font-size:14px" data-dlido="${e.id}" data-on="1">Li e entendi · dar baixa</button>`}</div>`;
  const naoLidos = D.diario.filter((e) => !e.lido).reverse(), lidos = D.diario.filter((e) => e.lido).reverse();
  v.innerHTML = `<div class="ptop"><div><h1>Andamento da equipe</h1><p>${fmt(diasSemana[0])} a ${fmt(diasSemana[6])}</p></div><div class="seg"><button data-w="1" class="${week ? 'on' : ''}">Semana passada</button><button data-w="0" class="${week ? '' : 'on'}" style="grid-column:span 2">Esta semana</button></div>${botaoSair}</div>
 ${DEMO ? '<p class="demo">Demonstração: dados fictícios, apagados todo dia.</p>' : ''}
 <div class="cards">${cards || '<div class="pc"><p style="color:var(--mut);margin:0">Nenhum turno enviado nesta semana ainda.</p></div>'}</div>
 <div class="grid2"><div class="box"><h3>Itens mais esquecidos</h3>${top.map(([i, o]) => `<div class="rk"><div>${esc(i)}<small>${Object.keys(o.who).map(esc).join(', ')}</small></div><div class="b"><i style="width:${o.n / mx * 100}%"></i></div><b>${o.n}×</b></div>`).join('') || '<p>Nenhum item esquecido.</p>'}</div>
 <div class="box"><h3>Hoje, agora</h3><table><thead><tr><th>Pessoa</th><th>Abertura</th><th>Rondas</th><th>Fechamento</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Cadastre a equipe em Ajustes.</td></tr>'}</tbody></table><p class="demo" style="text-align:left">Nota = % médio concluído ÷ 10, menos 0,4 por atraso.</p></div>
 <div class="box"><h3>Diário · não lidos (${naoLidos.length})</h3>${naoLidos.map(dEntry).join('') || '<p style="color:var(--mut)">Tudo lido.</p>'}
 ${lidos.length ? `<details><summary>Lidos (${lidos.length})</summary>${lidos.map(dEntry).join('')}</details>` : ''}</div>
 <div class="box"><h3>Pendências vencidas (${venc.length})</h3><p style="color:var(--mut);font-size:14px;margin-top:-6px">Passaram de ${val} dias sem baixa e saíram da tela da equipe. Dê baixa ou renove.</p>${venc.map((p) => pendCard(p, 1)).join('') || '<p style="color:var(--mut)">Nenhuma.</p>'}</div>
 <div class="box"><h3>Trabalho em equipe na semana</h3>${ajudas || '<p class="hint" style="color:var(--mut)">Nenhuma ajuda registrada nesta semana.</p>'}</div></div>`;
}

// ---------- Ajustes ----------
let salvando = Promise.resolve();
function salvarC(redes = true) {
  const novo = JSON.parse(JSON.stringify(D.config)); delete novo.modelo;
  salvando = salvando.then(async () => {
    try { const r = await api('dono-config', { pin, config: novo }); D.config = r.config; C = r.config; toast('Salvo'); }
    catch (e) { toast(e.message, true); await entrarDono(true); }
    if (redes) ajustes();
  });
  return salvando;
}
const funOpts = (sel, folg) => [...D.config.funcoes.map((f) => f.n), ...(folg ? [FOLG] : [])].map((f) => `<option ${f === sel ? 'selected' : ''}>${esc(f)}</option>`).join('');
const donoLabel = (f) => { const q = quemNaFuncao(D.config, D.dias[D.dia] || {}, f); return f + (q.length ? ' · hoje: ' + q.join(', ') : ''); };
const linkLoja = (id) => location.origin + location.pathname + '?loja=' + id + (CLIENTE ? '&c=' + CLIENTE : '');
function ajustes() {
  const v = $('#vAjustes'); if (!D) { v.innerHTML = pinView('Ajustes'); return; }
  const Cd = D.config, tk = Cd.tarefas.filter((x) => x.turno === ajT);
  const semEquipe = !Cd.pessoas.length;
  v.innerHTML = `<div class="aj">
 <div class="ptop"><div><h1>Ajustes</h1><p>Pessoas, funções e quem faz cada tarefa. Tudo salva na hora e vale para todos os celulares.</p></div>${botaoSair}</div>
 ${Cd.modelo || semEquipe ? `<div class="note" style="margin:10px 0"><b>${esc(LOJAINFO.nome)}</b> ${Cd.modelo ? 'começou com as tarefas do Gabba como modelo. ' : ''}Cadastre a equipe${Cd.modelo ? ' e revise as tarefas e os prazos desta loja' : ''}.</div>` : ''}
 <h2>Lojas</h2><p class="hint">Você está ajustando: <b>${esc(LOJAINFO.nome)}</b>. Toque em Abrir para ajustar outra. A equipe não troca de loja: cada loja usa o próprio link.</p>
 ${D.lojas.map((l) => `<div class="rowp" style="flex-wrap:wrap"><span class="av" style="background:${l.id === LOJA ? 'var(--red)' : '#555'}">${esc(l.nome[0])}</span><b>${esc(l.nome)}</b><button class="btn2" data-lren="${l.id}">Renomear</button>${l.id === LOJA ? '' : `<button class="btn2" data-loja="${l.id}">Abrir</button>`}<span class="links" style="flex-basis:100%">${esc(linkLoja(l.id))}</span></div>`).join('')}
 ${DEMO ? '' : '<div class="add"><input type="text" id="novaLoja" placeholder="Nova loja" maxlength="40"><button id="addL">Adicionar loja</button></div>'}
 <p class="hint" style="margin-top:8px"><a class="lnk" href="qr.html" target="_blank" rel="noopener">QR code das lojas para imprimir</a></p>
 <h2>Pessoas</h2><p class="hint">Função fixa ou Folguista (escolhe a função no dia em que cobre a folga). Remover alguém não apaga o histórico.</p>
 ${Cd.pessoas.map((p, i) => `<div class="rowp">${av(p)}<b>${esc(p.n)}</b><select data-pf="${i}" aria-label="Função de ${esc(p.n)}">${funOpts(p.f, 1)}</select><button class="x" data-pdel="${i}" aria-label="Remover">×</button></div>`).join('')}
 <div class="add"><input type="text" id="novoNome" placeholder="Nome de quem entrou" maxlength="30"><select id="novaF">${funOpts('', 1)}</select><button id="addP">Adicionar</button></div>
 <h2>Funções e rondas</h2><p class="hint">Cada função pode ter uma ronda com botão de horário, como banheiro e salão.</p>
 ${Cd.funcoes.map((f, i) => `<div class="fun"><div><b>${esc(f.n)}</b><small style="display:block;color:var(--mut);font-size:13px">${f.ronda && f.ronda.min ? esc(f.ronda.t) : 'Sem ronda'}</small></div><button class="btn2" data-fed="${i}">Editar</button><button class="x" data-fdel="${i}" aria-label="Remover função">×</button></div>`).join('')}
 <div class="add"><input type="text" id="novaFun" placeholder="Nova função (ex.: Caixa)" maxlength="30"><button id="addF">Criar função</button></div>
 <h2>Tarefas</h2><p class="hint">Troque o dono no seletor. A tarefa vai para a função, e quem estiver nela no dia faz.</p>
 <div class="seg" style="margin-bottom:12px">${TURNOS.map(([k, l]) => `<button data-t="${k}" class="${k === ajT ? 'on' : ''}">${l}</button>`).join('')}</div>
 ${tk.map((x) => `<div class="task"><button class="q" data-ted="${x.id}">${esc(x.q)}<small>${esc(x.g)}${x.dias.length ? ' · só ' + x.dias.map((d) => DNL[d]).join(', ') : ''}${x.ajuda ? ' · com ajuda: ' + esc(x.ajuda) : ''} · toque para editar</small></button><button class="x" data-tdel="${x.id}" aria-label="Apagar tarefa">×</button><select data-tf="${x.id}" aria-label="Dono da tarefa">${Cd.funcoes.map((f) => `<option value="${esc(f.n)}" ${f.n === x.f ? 'selected' : ''}>${esc(donoLabel(f.n))}</option>`).join('')}</select></div>`).join('') || '<p class="hint">Nenhuma tarefa neste turno.</p>'}
 <button class="btn2" id="addT" style="width:100%;margin-top:4px">+ Nova tarefa</button>
 <h2>Prazos</h2><div class="rowp"><b>Abertura até</b><input type="time" data-pz="abertura" value="${Cd.prazo.abertura}" style="width:120px"></div><div class="rowp"><b>Fechamento até</b><input type="time" data-pz="fechamento" value="${Cd.prazo.fechamento}" style="width:120px"></div>
 <div class="rowp"><b>Pendência sai da tela da equipe após</b><input type="text" inputmode="numeric" data-val="1" value="${Cd.validade || 7}" style="width:60px"> dias</div>
 ${DEMO ? '' : '<h2>PIN</h2><p class="hint">O mesmo PIN vale para as lojas do Grupo Gabba.</p><button class="btn2" id="trocaPin">Trocar o PIN</button>'}
 <br><button class="reset" id="reset">Voltar para a configuração inicial</button></div>`;
}
function editTask(id) {
  const Cd = D.config;
  const x = id ? Cd.tarefas.find((t) => t.id === id) : { id: 't' + Date.now().toString(36), f: Cd.funcoes[0].n, turno: ajT, g: '', q: '', dias: [], ajuda: '', novo: 1 };
  const gs = [...new Set(Cd.tarefas.map((t) => t.g))];
  dlg(`<h3>${id ? 'Editar tarefa' : 'Nova tarefa'}</h3><label>Tarefa</label><input type="text" id="eq" value="${esc(x.q)}" placeholder="Ex.: Cortar limão" maxlength="120">
 <label>Grupo</label><input type="text" id="eg" list="gl" value="${esc(x.g)}" placeholder="Ex.: Abastecimento" maxlength="40"><datalist id="gl">${gs.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
 <label>Quem faz</label><select id="ef">${Cd.funcoes.map((f) => `<option value="${esc(f.n)}" ${f.n === x.f ? 'selected' : ''}>${esc(donoLabel(f.n))}</option>`).join('')}</select>
 <label>Tarefa em conjunto? Quem ajuda</label><select id="ea"><option value="">Ninguém (faz sozinho)</option>${Cd.funcoes.map((f) => `<option value="${esc(f.n)}" ${f.n === x.ajuda ? 'selected' : ''}>${esc(f.n)} ajuda</option>`).join('')}</select>
 <label>Turno</label><select id="et">${TURNOS.map(([k, l]) => `<option value="${k}" ${k === x.turno ? 'selected' : ''}>${l}</option>`).join('')}</select>
 <label>Dias (nenhum marcado = todo dia)</label><div class="days7">${DN.map((d, i) => `<button data-dd="${i}" class="${x.dias.includes(i) ? 'on' : ''}" aria-label="${DNL[i]}">${d}</button>`).join('')}</div>
 <div class="row"><button id="cn">Cancelar</button><button class="pri" id="tsave">Salvar</button></div>`);
  $('#dlgIn')._t = x;
}
function editFun(i) {
  const f = D.config.funcoes[i], r = f.ronda || { t: '', d: '', b: '', min: 0 };
  const rot = { 0: 'Sem ronda', 30: 'A cada 30 min', 60: 'A cada 1 hora', 90: 'A cada 1h30', 120: 'A cada 2 horas', 180: 'A cada 3 horas' };
  dlg(`<h3>${esc(f.n)}</h3><label>Nome da função</label><input type="text" id="fn" value="${esc(f.n)}" maxlength="30">
 <label>Ronda</label><select id="fm">${RONDA_MIN.map((m) => `<option value="${m}" ${m == r.min ? 'selected' : ''}>${rot[m]}</option>`).join('')}</select>
 <label>Nome da ronda</label><input type="text" id="ft" value="${esc(r.t)}" placeholder="Ex.: Vistoria do salão interno" maxlength="60">
 <label>O que conferir</label><input type="text" id="fd" value="${esc(r.d)}" placeholder="Ex.: chopeira, mesas e chão limpos" maxlength="160">
 <label>Texto do botão</label><input type="text" id="fb" value="${esc(r.b)}" placeholder="Ex.: Salão vistoriado agora" maxlength="40">
 <div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" id="fsave">Salvar</button></div>`);
  $('#dlgIn').dataset.fi = i;
}
async function aj(b, Dd) {
  if (!D) return; const Cd = D.config;
  if (Dd.t && b.closest('#vAjustes')) { ajT = Dd.t; ajustes(); }
  else if (b.id === 'addP') { const nm = $('#novoNome').value.trim(); if (!nm || Cd.pessoas.some((p) => p.n.toLowerCase() === nm.toLowerCase())) return; Cd.pessoas.push({ n: nm, f: $('#novaF').value, c: CORES[Cd.pessoas.length % CORES.length] }); salvarC(); }
  else if (Dd.pdel !== undefined) { const p = Cd.pessoas[+Dd.pdel]; dlg(`<h3>Remover ${esc(p.n)}?</h3><p>Some do app da equipe. O histórico no painel continua.</p><div class="row"><button id="cn">Cancelar</button><button class="pri" data-pdok="${Dd.pdel}">Remover</button></div>`); }
  else if (Dd.pdok !== undefined) { Cd.pessoas.splice(+Dd.pdok, 1); close(); salvarC(); }
  else if (b.id === 'addF') { const nm = $('#novaFun').value.trim(); if (!nm || Cd.funcoes.some((f) => f.n === nm) || nm === FOLG) return; Cd.funcoes.push({ n: nm, ronda: { t: '', d: '', b: '', min: 0 } }); salvarC(); }
  else if (Dd.fed !== undefined) editFun(+Dd.fed);
  else if (Dd.fdel !== undefined) {
    const f = Cd.funcoes[+Dd.fdel], k = Cd.tarefas.filter((t) => t.f === f.n).length;
    dlg(k || Cd.funcoes.length < 2 ? `<h3>Não dá para remover ${esc(f.n)}</h3><p>${k ? `Ela ainda tem ${k} tarefas. Passe as tarefas para outra função primeiro.` : 'Precisa existir pelo menos uma função.'}</p><div class="row"><button class="pri" id="cn">Entendi</button></div>`
      : `<h3>Remover ${esc(f.n)}?</h3><div class="row"><button id="cn">Cancelar</button><button class="pri" data-fdok="${Dd.fdel}">Remover</button></div>`);
  }
  else if (Dd.fdok !== undefined) { const f = Cd.funcoes.splice(+Dd.fdok, 1)[0]; Cd.tarefas.forEach((t) => { if (t.ajuda === f.n) t.ajuda = ''; }); Cd.pessoas.forEach((p) => { if (p.f === f.n) p.f = FOLG; }); close(); salvarC(); }
  else if (b.id === 'fsave') {
    const i = +$('#dlgIn').dataset.fi, f = Cd.funcoes[i], old = f.n, nn = $('#fn').value.trim() || old;
    if (nn !== old && (Cd.funcoes.some((x) => x.n === nn) || nn === FOLG)) { toast('Já existe uma função com esse nome.', true); return; }
    f.n = nn; f.ronda = { t: $('#ft').value.trim() || 'Ronda', d: $('#fd').value.trim(), b: $('#fb').value.trim() || 'Conferido agora', min: +$('#fm').value };
    if (nn !== old) { Cd.tarefas.forEach((t) => { if (t.f === old) t.f = nn; if (t.ajuda === old) t.ajuda = nn; }); Cd.pessoas.forEach((p) => { if (p.f === old) p.f = nn; }); }
    close(); salvarC();
  }
  else if (Dd.ted) editTask(Dd.ted);
  else if (b.id === 'addT') editTask(null);
  else if (Dd.dd !== undefined) b.classList.toggle('on');
  else if (b.id === 'tsave') {
    const x = $('#dlgIn')._t, q = $('#eq').value.trim(); if (!q) { $('#eq').focus(); return; }
    Object.assign(x, { q, g: $('#eg').value.trim() || 'Outras', f: $('#ef').value, ajuda: $('#ea').value === $('#ef').value ? '' : $('#ea').value, turno: $('#et').value, dias: [...$('#dlgIn').querySelectorAll('[data-dd].on')].map((e) => +e.dataset.dd) });
    if (x.novo) { delete x.novo; Cd.tarefas.push(x); }
    close(); salvarC();
  }
  else if (Dd.tdel) { const x = Cd.tarefas.find((t) => t.id === Dd.tdel); dlg(`<h3>Apagar tarefa?</h3><p>${esc(x.q)}</p><div class="row"><button id="cn">Cancelar</button><button class="pri" data-tdok="${x.id}">Apagar</button></div>`); }
  else if (Dd.tdok) { D.config.tarefas = Cd.tarefas.filter((t) => t.id !== Dd.tdok); close(); salvarC(); }
  else if (b.id === 'reset') dlg(`<h3>Voltar ao início?</h3><p>Funções, rondas, tarefas e prazos desta loja voltam para a configuração original. As pessoas cadastradas continuam.</p><div class="row"><button id="cn">Cancelar</button><button class="pri" id="resok">Voltar</button></div>`);
  else if (b.id === 'resok') { close(); await donoAcao('dono-reset', {}, 'Configuração inicial de volta'); }
  else if (b.id === 'addL') { const nm = $('#novaLoja').value.trim(); if (!nm) return; await donoAcao('dono-lojas', { op: 'nova', nome: nm }, 'Loja criada'); }
  else if (Dd.lren) { const l = D.lojas.find((x) => x.id === Dd.lren); dlg(`<h3>Renomear loja</h3><label>Nome</label><input type="text" id="lnome" value="${esc(l.nome)}" maxlength="40"><div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" data-lrok="${l.id}">Salvar</button></div>`); }
  else if (Dd.lrok) { const nm = $('#lnome').value.trim(); close(); if (nm) { await donoAcao('dono-lojas', { op: 'renomear', id: Dd.lrok, nome: nm }, 'Nome salvo'); } }
  else if (b.id === 'trocaPin') dlg(`<h3>Trocar o PIN</h3><label>PIN novo (4 números)</label><input type="text" id="pinNovo" inputmode="numeric" maxlength="4" autocomplete="off"><div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" id="pinOk">Salvar</button></div>`);
  else if (b.id === 'pinOk') {
    const novo = $('#pinNovo').value.trim(); if (!/^\d{4}$/.test(novo)) { toast('O PIN precisa ter 4 números.', true); return; }
    try { await api('dono-pin', { pin, novo }); pin = novo; guardarPin(novo); close(); toast('PIN trocado'); } catch (e) { toast(e.message, true); }
  }
}
document.addEventListener('change', (e) => {
  const Dd = e.target.dataset; if (!D || !e.target.closest('#vAjustes')) return; const Cd = D.config;
  if (Dd.pf !== undefined) { Cd.pessoas[+Dd.pf].f = e.target.value; salvarC(); }
  else if (Dd.tf) { Cd.tarefas.find((t) => t.id === Dd.tf).f = e.target.value; salvarC(); }
  else if (Dd.val) { const v = parseInt(e.target.value, 10); if (v > 0 && v <= 60) { Cd.validade = v; salvarC(false); } }
  else if (Dd.pz) { if (/^\d{2}:\d{2}$/.test(e.target.value)) { Cd.prazo[Dd.pz] = e.target.value; salvarC(false); } }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'busca') { busca = e.target.value; $('#plist').innerHTML = filtroPend(busca).map((p) => pendCard(p)).join('') || '<p class="demo">Nada encontrado.</p>'; }
});

// ---------- Navegação ----------
function go(v) {
  const r = v === 'lista' ? 'equipe' : (v !== undefined ? v : location.hash.slice(1)) || 'equipe';
  if (v !== undefined && v !== 'lista') { const alvo = '#' + (v || 'equipe'); if (location.hash !== alvo) { history.replaceState(null, '', alvo); } }
  const lista = v === 'lista' || (r === 'equipe' && cur && !$('#vList').hidden && v === undefined);
  $('#vHome').hidden = !(r === 'equipe' && !lista); $('#vList').hidden = !lista; $('#sendBar').hidden = !lista;
  $('#vPainel').hidden = r !== 'painel' || lista; $('#vAjustes').hidden = r !== 'ajustes' || lista; $('#vPend').hidden = r !== 'pendencias' || lista; $('#vDiario').hidden = r !== 'diario' || lista;
  $('#lojaBtn').classList.toggle('dono', !!D);
  $('#nEq').className = r === 'equipe' || r === 'pendencias' || r === 'diario' || lista ? 'on' : ''; $('#nPa').className = r === 'painel' && !lista ? 'on' : ''; $('#nAj').className = r === 'ajustes' && !lista ? 'on' : '';
  if ((r === 'painel' || r === 'ajustes') && !D) sondarPin();
  if (lista) list(); else if (r === 'painel') painel(); else if (r === 'ajustes') ajustes(); else if (r === 'pendencias') pendencias(); else if (r === 'diario') diario(); else home();
  if (v !== undefined) scrollTo(0, 0);
}
addEventListener('hashchange', () => { if (!['equipe', 'pendencias', 'diario'].includes(location.hash.slice(1))) cur = null; go(); });

// ---------- Começo ----------
(async () => {
  if (!LOJA) return erroTela('Link incompleto', 'Peça ao seu gestor o link da sua loja.');
  try {
    const lh = location.hostname;
    if (lh === 'localhost' || lh === '127.0.0.1') SRV = location.origin; // simulador no computador
    else { const r = await fetch('config.json?v=' + Date.now(), { cache: 'no-store' }); SRV = (await r.json()).servico.replace(/\/$/, ''); }
  } catch (e) { return erroTela('Não deu para abrir', 'Recarregue a página.'); }
  pin = lerPin();
  await carregar();
  if (pin && C) { await entrarDono(true); go(); }
  esvaziar();
})();
