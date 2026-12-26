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
  turnoDe, diaSemana, somarDias, minutosNoDia, minutosDe, minPrazo, prazoDo, setorDe, resumoDoDia, notaDaSemana, pcSnap, contaSnap, faltaJusta } from '../assistente/salao-regras.js?v=20261226c'; // ?v= força o celular a baixar a versão nova (mude junto com o index.html)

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
let C = null, S = {}, DIA = '', DOW = 0, PEND = [], RESOLV = [], DIARIO = [], MINHA = {}, PPINS = [], LOJAINFO = null, DEMO = false;
let D = null; // dados do dono (painel e ajustes), só depois do PIN
let cur = null, tab = 'abertura', busca = '', dOk = '', ajT = 'abertura';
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
  if (!r.ok) { const er = new Error(d.erro || 'Algo deu errado. Tente de novo.'); er.status = r.status; er.codigo = d.erro; er.dados = d; throw er; }
  return d;
}
function toast(msg, erro) { const t = $('#toast'); t.textContent = msg || 'Salvo'; t.classList.toggle('err', !!erro); t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => (t.hidden = true), erro ? 3200 : 1300); }

// ---------- Fila de ações (funciona sem internet) ----------
const chaveFila = 'salao-fila-' + LOJA;
let fila = ld(chaveFila, []), enviando = false;
let VER = false; // dono olhando a tela de alguém: só leitura
function acao(op) {
  if (VER) { toast('Modo só de ver: você não marca no nome de ' + cur + '.', true); return false; }
  const ts = Date.now();
  const erro = aplicar(C, S, op, DIA, ts);
  if (erro) { toast(erro, true); return false; }
  fila.push({ op, ts, ppin: PPIN[op.pessoa] }); sv(chaveFila, fila);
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
        if (e.dados && e.dados.ppin) { const n = a.op.pessoa; esquecerPPin(n); pedirPPin(n, () => { fila.forEach((x) => { if (x.op.pessoa === n) x.ppin = PPIN[n]; }); sv(chaveFila, fila); esvaziar(); }); break; }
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

// ---------- PIN de cada pessoa ----------
// Lembrado neste celular (localStorage) ou só enquanto o app está aberto (sessionStorage).
const chavePP = 'salao-ppin-' + LOJA;
const PPIN = Object.assign({}, (() => { try { return JSON.parse(sessionStorage.getItem(chavePP)) || {}; } catch (e) { return {}; } })(), ld(chavePP, {}));
function guardarPPin(n, p, lembrar) {
  PPIN[n] = p;
  try { const ss = JSON.parse(sessionStorage.getItem(chavePP) || '{}'); ss[n] = p; sessionStorage.setItem(chavePP, JSON.stringify(ss)); } catch (e) { /* ok */ }
  const L = ld(chavePP, {}); if (lembrar) L[n] = p; else delete L[n]; sv(chavePP, L);
}
function esquecerPPin(n) {
  delete PPIN[n];
  try { const ss = JSON.parse(sessionStorage.getItem(chavePP) || '{}'); delete ss[n]; sessionStorage.setItem(chavePP, JSON.stringify(ss)); } catch (e) { /* ok */ }
  const L = ld(chavePP, {}); delete L[n]; sv(chavePP, L);
}
function comPPin(n, depois) {
  if (PPINS.includes(n) && !PPIN[n]) return pedirPPin(n, depois);
  if (!PPINS.includes(n)) return criarPPin(n, depois);
  depois();
}
const lembrarHtml = '<label class="lembrar"><input type="checkbox" id="ppLem" checked> Lembrar neste celular</label>';
function pedirPPin(n, depois) {
  dlg(`<div class="ppd"><h3>Oi, ${esc(n)}</h3><p>Digite o seu PIN de 4 números.</p><input id="ppIn" class="pinbig" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="PIN">${lembrarHtml}<p class="erro" id="ppErr"></p><p class="ppesq">Esqueceu? Peça ao gestor para zerar o seu PIN em Ajustes.</p><div class="row"><button id="cn">Cancelar</button></div></div>`);
  const el = $('#ppIn'); setTimeout(() => el.focus(), 80);
  el.oninput = async () => {
    el.value = el.value.replace(/\D/g, '').slice(0, 4); if (el.value.length < 4) return;
    const p = el.value; el.disabled = true;
    try { await api('ppin', { pessoa: n, op: 'conferir', ppin: p }); guardarPPin(n, p, $('#ppLem').checked); close(); depois(); }
    catch (e) { el.disabled = false; el.value = ''; el.focus(); $('#ppErr').textContent = e.message; el.classList.remove('treme'); void el.offsetWidth; el.classList.add('treme'); }
  };
}
function criarPPin(n, depois) {
  dlg(`<div class="ppd"><h3>${esc(n)}, crie o seu PIN</h3><p>4 números só seus. Ele protege o seu checklist: ninguém marca no seu nome.</p>
    <input id="ppIn" class="pinbig" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="PIN novo">
    <input id="ppIn2" class="pinbig" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="Repita o PIN" placeholder="repita">
    ${lembrarHtml}<p class="erro" id="ppErr"></p><div class="row"><button id="cn">Cancelar</button><button class="pri" id="ppOk">Criar PIN</button></div></div>`);
  setTimeout(() => $('#ppIn').focus(), 80);
  $('#ppIn').oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); if (e.target.value.length === 4) $('#ppIn2').focus(); };
  $('#ppIn2').oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); };
  $('#ppOk').onclick = async () => {
    const a = $('#ppIn').value, b2 = $('#ppIn2').value;
    if (!/^\d{4}$/.test(a)) { $('#ppErr').textContent = 'O PIN precisa ter 4 números.'; return; }
    if (a !== b2) { $('#ppErr').textContent = 'Os dois PINs não são iguais.'; $('#ppIn2').value = ''; $('#ppIn2').focus(); return; }
    try { await api('ppin', { pessoa: n, op: 'criar', novo: a }); PPINS.push(n); guardarPPin(n, a, $('#ppLem').checked); close(); toast('PIN criado'); depois(); }
    catch (e) { $('#ppErr').textContent = e.message; }
  };
}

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
  LOJAINFO = r.loja; DEMO = r.demo; C = r.config; DIA = r.dia; DOW = diaSemana(DIA); PEND = r.pend; RESOLV = r.resolvidas; DIARIO = r.diario; MINHA = r.minha || {}; PPINS = r.ppins || [];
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
  $('#lojaNome').textContent = LOJAINFO.nome;
  const lg = $('#logo'); lg.classList.toggle('img', !!LOJAINFO.logo);
  if (LOJAINFO.logo) lg.innerHTML = `<img src="${LOJAINFO.logo}" alt="">`; else lg.textContent = LOJAINFO.nome[0].toUpperCase();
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
const st = (p, t) => { const P0 = ((S.p || {})[p] || {})[t]; return P0 ? { done: P0.done || {}, miss: P0.miss || {}, obs: P0.obs || {}, sent: P0.sent } : { done: {}, miss: {} }; };
const av = (p, cls = '') => `<span class="av ${cls}" style="background:${p.c}">${esc(p.n[0].toUpperCase())}</span>`;
const VAL = () => C.validade || 7;
const age = (p) => Math.floor((Date.now() - p.em) / 864e5);
const pessoasSel = (id, sel) => `<select id="${id}"><optgroup label="Equipe">${C.pessoas.map((p) => `<option ${p.n === sel ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</optgroup>${(C.gestao || []).length ? `<optgroup label="Gestão">${C.gestao.map((n) => `<option ${n === sel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>` : ''}</select>`;
const hora = () => { const h = Number(hm(Date.now()).slice(0, 2)); return h < 5 ? h + 24 : h; };

const IC_PEND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/></svg>';
const IC_DIARIO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><path d="M9 8h6"/></svg>';
function quick() {
  const a = PEND.length, d = DIARIO.length, velha = a ? Math.max(...PEND.map(age)) : 0;
  return `<button class="qc qp ${a ? 'tem' : ''}" data-go="pendencias"><i class="qi">${IC_PEND}${a ? '<em></em>' : ''}</i><b>${a}</b><span>${a === 1 ? 'Pendência aberta' : 'Pendências abertas'}</span><small>${a ? (velha ? `a mais antiga tem ${velha} ${velha === 1 ? 'dia' : 'dias'}` : 'aberta hoje') : 'tudo em dia'}</small></button>`
    + `<button class="qc lt qd ${d ? 'tem' : ''}" data-go="diario"><i class="qi">${IC_DIARIO}</i><b>${d}</b><span>Diário do dia</span><small>${d ? (d === 1 ? '1 recado hoje' : d + ' recados hoje') : 'nenhum recado'}</small></button>`;
}
// anel em volta do avatar: quanto do dia a pessoa já marcou
function anelAv(p) {
  const f = role(p.n); let tot = 0, feitas = 0, enviados = 0, comTarefa = 0, mexeu = false, atual = -1;
  TURNOS.forEach(([t], i) => {
    const ids = tarefasDe(C, f, t, DOW).map((x) => x.id), s = st(p.n, t);
    tot += ids.filter((id) => !faltaJusta(s.miss[id])).length; feitas += ids.filter((id) => s.done[id]).length; // falta avisada sai da conta
    if (Object.keys(s.done).length + Object.keys(s.miss).length || s.sent) mexeu = true;
    if (ids.length) { comTarefa++; if (s.sent) enviados++; else if (atual < 0) atual = i; }
  });
  const pc = tot ? Math.round(feitas / tot * 100) : 0, completo = comTarefa > 0 && enviados === comTarefa;
  const R = 31, c = 2 * Math.PI * R, cor = completo || pc === 100 ? '#22e58a' : pc >= 50 ? '#ffc53d' : '#ff3b5c';
  return { pc, completo, atual: mexeu && !completo ? atual : -1,
    html: `<span class="avr ${completo ? 'ok' : ''}" style="--cor:${cor}"><svg viewBox="0 0 70 70" aria-hidden="true"><circle cx="35" cy="35" r="${R}" class="tr"/><circle cx="35" cy="35" r="${R}" class="ar" style="stroke-dasharray:${c};--off:${c * (1 - pc / 100)}"/></svg>${av(p)}${completo ? '<i class="ck">✓</i>' : ''}</span>` };
}
function home() {
  const h = hora();
  $('#saud').textContent = h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!';
  $('#quick').innerHTML = quick();
  $('#people').innerHTML = C.pessoas.map((p, i) => {
    const A = anelAv(p);
    const dots = TURNOS.map(([t], k) => { const s = st(p.n, t), n = Object.keys(s.done).length + Object.keys(s.miss).length; return `<span class="dot ${s.sent ? 'ok' : n ? 'mid' : ''} ${k === A.atual ? 'pulsa' : ''}"></span>`; }).join('');
    return `<button class="person cascata" style="--i:${i}" data-p="${esc(p.n)}" aria-label="${esc(p.n)}, ${A.pc}% do dia">${A.html}<span><b>${esc(p.n)}</b><span>${esc(role(p.n) || p.f)}${A.completo ? ' · <em class="dia-ok">dia completo</em>' : ''}</span></span><span class="st">${dots}</span></button>`;
  }).join('') || '<div class="aviso"><b>Nenhuma pessoa cadastrada.</b> O dono ou gestor cadastra a equipe em <b>Ajustes</b> (com PIN).</div>';
}
// cartão "Minha semana": a pessoa comparada com ela mesma (sem ranking)
function minhaSemana(nome) {
  const m = MINHA[nome]; if (!m) return '';
  const cor = (n) => (n == null ? '' : n >= 8 ? 'ok' : n >= 6 ? 'lo' : 'bad');
  const dif = m.nota != null && m.notaAnt != null ? Math.round((m.nota - m.notaAnt) * 10) / 10 : null;
  const seta = dif == null ? '<small class="ms-sub">primeira semana</small>' : dif > 0 ? `<small class="ms-sub up">▲ +${num(dif, 1)} vs semana passada</small>` : dif < 0 ? `<small class="ms-sub down">▼ ${num(dif, 1)} vs semana passada</small>` : '<small class="ms-sub">igual à semana passada</small>';
  const DL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const bol = m.dias.map((x) => `<i class="${x.pc == null ? (x.t ? 'bad' : 'nd') : x.pc >= 90 && !x.at ? 'ok' : x.pc >= 70 ? 'lo' : 'bad'} ${x.d === DIA ? 'hj' : ''}" title="${x.pc == null ? (x.t ? 'sem envio' : 'sem registro') : x.pc + '%'}"><span>${DL[diaSemana(x.d)]}</span></i>`).join('');
  const frase = m.seq >= 5 ? 'Sequência forte. Não deixa cair!' : m.seq >= 1 ? 'Envie no prazo hoje para somar mais um.' : 'Envie abertura e fechamento no prazo para começar.';
  return `<div class="ms"><div class="ms-top"><div class="ms-nota"><small>Minha semana</small><b class="mono ${cor(m.nota)}">${m.nota == null ? '—' : num(m.nota, 1)}</b>${seta}</div>
    <div class="ms-seq ${m.seq ? 'on' : ''}"><span class="ms-fogo" aria-hidden="true">🔥</span><b class="mono">${m.seq}</b><small>${m.seq === 1 ? 'dia seguido' : 'dias seguidos'}<br>no prazo</small></div></div>
    <div class="ms-bol">${bol}</div><p class="ms-frase">${frase}</p></div>`;
}
function ring(pc) { const r = 42, c = 2 * Math.PI * r; return `<div class="ring"><svg width="96" height="96"><circle cx="48" cy="48" r="${r}" stroke="#ffffff22" stroke-width="9" fill="none"/><circle cx="48" cy="48" r="${r}" stroke="${pc == 100 ? '#3ecf7a' : '#f5f2dc'}" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pc / 100)}" style="transition:stroke-dashoffset .3s"/></svg><b>${pc}%</b></div>`; }
// contagem até a próxima ronda (só mostra; não grava nada)
function contagem() {
  document.querySelectorAll('.ronda .cd').forEach((el) => {
    const falta = +el.dataset.pm * 60 - Math.floor((Date.now() - Date.parse(DIA + 'T00:00:00Z') - 3 * 3600e3) / 1000);
    const mm = (x) => String(x).padStart(2, '0');
    if (falta > 0) { const h = Math.floor(falta / 3600), m = Math.floor(falta % 3600 / 60); el.textContent = 'em ' + (h ? h + ':' + mm(m) : m) + ':' + mm(falta % 60); el.classList.add('ok'); }
    else { el.textContent = 'atrasada ' + Math.floor(-falta / 60) + ' min'; el.classList.remove('ok'); }
  });
}
setInterval(contagem, 1000);
function list() {
  const p = P(cur); if (!p) { cur = null; go('equipe'); return; }
  const r = role(cur); if (!r) { askRole(); return; }
  const s = st(cur, tab), F = FN(r);
  $('#verComo').hidden = !VER; if (VER) $('#verComo').innerHTML = `<b>Visualizando como ${esc(p.n)}</b><span>Só leitura · o que ela marcou, a hora e os avisos de falta</span>`;
  $('#sendBar').classList.toggle('ver', VER);
  $('#who').innerHTML = `${av(p)}<div><h2>${esc(p.n)}</h2><span>${esc(r)}${p.f === FOLG ? ' · <button class="lnk" id="troca">trocar função</button>' : ''}</span></div>`;
  $('#pendBar').innerHTML = quick();
  $('#minha').innerHTML = minhaSemana(cur);
  $('#seg').innerHTML = TURNOS.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
  const hl = helps(cur, tab), all = items(cur, tab), tot = all.length + hl.length;
  const k = all.filter((i) => s.done[i.id] || s.miss[i.id]).length + hl.filter((x) => (AJ()[x.id] || {}).por === cur).length, pc = tot ? Math.round(k / tot * 100) : 100;
  let sub; const pz = prazoDo(C, DIA, tab, r);
  if (pz) {
    const m = minPrazo(pz) - minutosNoDia(Date.now(), DIA);
    sub = s.sent ? `Enviado às ${s.sent}` : m >= 0 ? `Prazo ${pz} · faltam ${m > 59 ? Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0') : m + ' min'}` : `<span class="late">Prazo ${pz} passou há ${-m > 59 ? Math.floor(-m / 60) + 'h' + String(-m % 60).padStart(2, '0') : -m + ' min'}</span>`;
  } else sub = s.sent ? `Enviado às ${s.sent}` : 'Marque ao longo do turno';
  $('#hero').innerHTML = `<div class="hero">${ring(pc)}<div><h3>${k} de ${tot} tarefas</h3><p>${sub}</p></div></div>`;
  let html = '';
  if (tab === 'turno' && F && F.ronda && F.ronda.min) {
    const R = ((S.p || {})[cur] || {}).rondas || [], RD = F.ronda;
    let prox = null;
    if (R.length) { const m = minutosDe(R[R.length - 1]) + RD.min; prox = String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
    const iv = RD.min % 60 ? (RD.min > 60 ? Math.floor(RD.min / 60) + 'h' + RD.min % 60 : RD.min + ' minutos') : RD.min === 60 ? '1 hora' : RD.min / 60 + ' horas';
    const pm = R.length ? (() => { let m = minutosDe(R[R.length - 1]); if (m < 300) m += 1440; return m + RD.min; })() : null;
    html += `<div class="ronda"><h3>${esc(RD.t)}${pm != null ? `<span class="cd" data-pm="${pm}"></span>` : ''}</h3><p>${esc(RD.d)} A cada ${iv}. ${prox ? 'Próxima até <b>' + prox + '</b>.' : 'Nenhuma ainda hoje.'}</p><button class="rbtn" id="ronda">${esc(RD.b)}</button><div class="times">${R.map((t) => `<span>✓ ${t}</span>`).join('')}</div></div>`;
  }
  if (hl.length) html += `<div class="sec">Ajudar o colega</div>` + hl.map((x) => {
    const a = AJ()[x.id], d = a && a.por === cur, q = quemNaFuncao(C, S, x.f).join(', ') || x.f;
    return `<div class="item help ${d ? 'done' : ''}"><button class="tap" data-h="${x.id}"><span class="chk"></span><span><span class="t">${esc(x.q)}</span><small>Ajudar ${esc(q)} (${esc(x.f)})${d ? ' · você ajudou às ' + a.h : ''}${d && a.conf === true ? ' · confirmado ✓' : d && a.conf === false ? ' · não confirmado' : ''}</small></span></button><button class="fb hb" data-h="${x.id}">${d ? 'Ajudei ✓' : 'Ajudei'}</button></div>`;
  }).join('');
  html += grupos(all).map(([g, its]) => `<div class="sec">${esc(g)}</div>` + its.map((i) => {
    const d = s.done[i.id], m = s.miss[i.id], ob = (s.obs || {})[i.id], a = i.ajuda && AJ()[i.id];
    const quemAjuda = i.ajuda ? (quemNaFuncao(C, S, i.ajuda).join(', ') || i.ajuda) : '';
    const cf = !i.ajuda ? '' : !a ? `<div class="conf">Com ajuda de ${esc(quemAjuda)} · aguardando marcar "Ajudei"</div>`
      : a.conf === undefined ? `<div class="conf ask"><span>${esc(a.por)} disse que ajudou às ${a.h}. Teve ajuda?</span><button data-cy="${i.id}">Sim, tive ajuda</button><button data-cno="${i.id}">Não</button></div>`
        : `<div class="conf ${a.conf ? 'yes' : 'no'}">${a.conf ? '✓ Ajuda de ' + esc(a.por) + ' confirmada' : '✗ Você disse que ' + esc(a.por) + ' não ajudou'} · <button class="lnk" data-cr="${i.id}">mudar</button></div>`;
    return `<div class="item ${d ? 'done' : m ? 'miss' : ''}"><button class="tap" data-i="${i.id}"><span class="chk"></span><span><span class="t">${esc(i.q)}</span>${d ? `<small>Feito às ${d}${ob ? ` · <span class="obs">${esc(ob)}</span>` : ''}</small>` : m ? `<small>Falta: ${esc(m)}</small>` : ''}</span></button><button class="fb" data-f="${i.id}">${m ? 'Falta' : ob ? 'Aviso' : 'Avisar'}</button>${cf}</div>`;
  }).join('')).join('');
  if (!tot && !html) html = '<p class="demo">Nenhuma tarefa neste turno.</p>';
  if (s.sent) html += `<p class="sent">✓ ${TURNOS.find((t) => t[0] === tab)[1]} enviada às ${s.sent}</p>`;
  $('#list').innerHTML = html; contagem();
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
  if (Dd.p && D) { const nm = Dd.p; VER = true; cur = nm; const h = hora(); tab = h < 17 ? 'abertura' : h < 22 ? 'turno' : 'fechamento'; if (!role(cur)) { VER = false; cur = null; toast(nm + ' ainda não escolheu a função de hoje.', true); } else go('lista'); }
  else if (Dd.p) { const nm = Dd.p; VER = false; comPPin(nm, () => { cur = nm; const h = hora(); tab = h < 17 ? 'abertura' : h < 22 ? 'turno' : 'fechamento'; if (!role(cur)) askRole(); else go('lista'); }); }
  else if (b.id === 'troca') askRole();
  else if (Dd.r) { if (acao({ tipo: 'role', pessoa: cur, funcao: Dd.r })) { close(); go('lista'); } }
  else if (Dd.t && !b.closest('#vAjustes')) { tab = Dd.t; list(); }
  else if (Dd.h) { const mine = (AJ()[Dd.h] || {}).por === cur; if (acao({ tipo: 'ajudei', pessoa: cur, item: Dd.h, ajudou: !mine })) { vibra(15); list(); } }
  else if (Dd.cy || Dd.cno) { if (acao({ tipo: 'conf', pessoa: cur, item: Dd.cy || Dd.cno, valor: !!Dd.cy })) list(); }
  else if (Dd.cr) { if (acao({ tipo: 'conf', pessoa: cur, item: Dd.cr, valor: null })) list(); }
  else if (Dd.i) { const s = st(cur, tab); if (acao({ tipo: 'marcar', pessoa: cur, turno: tab, item: Dd.i, feito: !s.done[Dd.i] })) { vibra(12); list(); } }
  else if (Dd.f) {
    const i = Dd.f, s = st(cur, tab), sel = (s.miss[i] || '').split(' · ')[0], ob = (s.obs || {})[i] || '', modo = s.miss[i] ? 'falta' : 'fiz';
    dlg(`<h3>${esc(tq(i).q)}</h3>
    <div class="modoAv" role="tablist"><button data-modo="fiz" class="${modo === 'fiz' ? 'on' : ''}">✓ Fiz, mas…</button><button data-modo="falta" class="${modo === 'falta' ? 'on' : ''}">Não deu para fazer</button></div>
    <div id="avFiz" ${modo === 'fiz' ? '' : 'hidden'}><p>A tarefa conta como <b>feita</b>. Justifique a ocorrência.</p><textarea id="obsF" placeholder="Justifique a ocorrência" maxlength="200">${esc(ob)}</textarea>
      <div class="row">${ob ? '<button id="clrF">Tirar aviso</button>' : '<button id="cn">Cancelar</button>'}<button class="pri" id="okF">Marcar feito com aviso</button></div></div>
    <div id="avFalta" ${modo === 'falta' ? '' : 'hidden'}><p>Por que não deu para fazer? <b>Estoque, pedido ou quebrado</b> não baixam a sua nota. <b>Não deu tempo</b> e <b>Outro</b> contam como não feito.</p><div class="chips">${MOTIVOS.map((m) => `<button data-m="${m}" class="${sel === m ? 'on' : ''}">${m}</button>`).join('')}</div><textarea id="obs" placeholder="Justificativa (obrigatória em Outro)" maxlength="200"></textarea>
      <div class="row">${s.miss[i] ? '<button id="clr">Tirar falta</button>' : '<button id="cn">Cancelar</button>'}<button class="pri" id="okm">Marcar falta</button></div></div>`);
    $('#dlgIn').dataset.item = i;
  }
  else if (Dd.m) { $('#dlgIn').querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); if (Dd.m === 'Desabafo') $('#dlgIn').querySelectorAll('[data-pa]').forEach((x) => x.classList.toggle('on', x.dataset.pa === 'dono')); }
  else if (Dd.pa) { $('#dlgIn').querySelectorAll('[data-pa]').forEach((x) => x.classList.toggle('on', x === b)); }
  else if (b.id === 'okm') { const i = $('#dlgIn').dataset.item, on = $('#dlgIn .chips .on'); if (on && on.dataset.m === 'Outro' && !$('#obs').value.trim()) { $('#obs').focus(); toast('Em "Outro", escreva a justificativa.', true); return; } if (acao({ tipo: 'falta', pessoa: cur, turno: tab, item: i, motivo: on ? on.dataset.m : 'Falta', obs: $('#obs').value.trim() })) { close(); list(); } }
  else if (Dd.modo) { $('#dlgIn').querySelectorAll('[data-modo]').forEach((x) => x.classList.toggle('on', x === b)); $('#avFiz').hidden = Dd.modo !== 'fiz'; $('#avFalta').hidden = Dd.modo !== 'falta'; }
  else if (b.id === 'okF') { const o = $('#obsF').value.trim(); if (!o) { $('#obsF').focus(); toast('Escreva o que você encontrou.', true); return; } if (acao({ tipo: 'marcar', pessoa: cur, turno: tab, item: $('#dlgIn').dataset.item, obs: o })) { close(); list(); } }
  else if (b.id === 'clrF') { if (acao({ tipo: 'marcar', pessoa: cur, turno: tab, item: $('#dlgIn').dataset.item })) { close(); list(); } }
  else if (b.id === 'clr') { if (acao({ tipo: 'falta', pessoa: cur, turno: tab, item: $('#dlgIn').dataset.item, motivo: null })) { close(); list(); } }
  else if (b.id === 'cn') close();
  else if (b.id === 'ronda') { if (acao({ tipo: 'ronda', pessoa: cur })) { vibra(20); list(); } }
  else if (b.id === 'back') { cur = null; VER = false; go(''); }
  else if (b.id === 'sendBtn') {
    const s = st(cur, tab), all = items(cur, tab), hl = helps(cur, tab);
    const pend = [...hl.filter((x) => (AJ()[x.id] || {}).por !== cur).map((x) => ({ q: 'Ajudar: ' + x.q })), ...all.filter((i) => !s.done[i.id] && !s.miss[i.id])];
    const tot = all.length + hl.length, feitas = tot - pend.length, pc = tot ? Math.round(feitas / tot * 100) : 100, nada = feitas === 0 && tot > 0;
    dlg(pend.length ? `<div class="avisoEnv ${nada ? 'grave' : ''}"><i class="ae-ic" aria-hidden="true">!</i>
      <h3>${nada ? 'Você não marcou nenhuma tarefa' : `${pend.length} ${pend.length > 1 ? 'tarefas estão' : 'tarefa está'} sem marcar`}</h3>
      <p>Se enviar agora, ${pend.length > 1 ? 'elas contam' : 'ela conta'} como <b>não ${pend.length > 1 ? 'feitas' : 'feita'}</b> e o gestor vê no Painel.</p>
      <div class="ae-pc"><div class="ae-bar"><i style="width:${pc}%"></i></div><span><b>${feitas} de ${tot}</b> marcadas · este envio vale <b>${pc}%</b></span></div>
      <ul class="ae-lista">${pend.slice(0, 5).map((i) => `<li>${esc(i.q)}</li>`).join('')}${pend.length > 5 ? `<li class="mais">e mais ${pend.length - 5}</li>` : ''}</ul>
      <p class="ae-dica">Não deu para fazer, ou fez mas encontrou um problema? Volte e toque em <b>Avisar</b> no item.</p>
      <button class="ae-voltar" id="cn">Voltar e marcar</button><button class="ae-enviar" id="conf">Enviar mesmo assim</button></div>`
      : `<h3>Tudo certo!</h3><p>${all.length + hl.length} tarefas marcadas${Object.keys(s.miss).length ? ', ' + Object.keys(s.miss).length + ' com falta' : ''}.</p><div class="row"><button id="cn">Voltar</button><button class="pri" id="conf">Enviar</button></div>`);
  }
  else if (b.id === 'conf') { if (acao({ tipo: 'enviar', pessoa: cur, turno: tab })) { close(); list(); scrollTo({ top: 0, behavior: 'smooth' }); } }
  else if (Dd.k !== undefined) pinIn(Dd.k);
  else if (Dd.per) { per = Dd.per; try { sessionStorage.setItem('salao-periodo', per); } catch (er) { /* ok */ } if (D && diasDoPeriodo(D.dia).some((d) => !(d in D.dias))) { b.classList.add('carrega'); await entrarDono(true); } painel(); }
  else if (Dd.setor !== undefined) { setorSel = Dd.setor; try { sessionStorage.setItem('salao-setor', setorSel); } catch (er) { /* ok */ } painel(); }
  else if (Dd.xs) fecharFolha();
  else if (Dd.x) folha(Dd.x);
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
  else if (Dd.cien) dlg(`<h3>Ciente</h3><p>Marque que você viu esta pendência. Ela continua aberta até alguém dar baixa.</p><label>Quem viu</label>${quemSel('cpor')}<div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" data-cienok="${Dd.cien}">Estou ciente</button></div>`);
  else if (Dd.cienok) { await salvarNaRede(b, () => api('pend-ciente', { id: Dd.cienok, por: $('#cpor') ? $('#cpor').value : '' }), 'Ciente registrado'); }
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
  const k = age(p), rest = VAL() - k, vis = Object.keys(p.vistos || {}), falta = C.pessoas.map((x) => x.n).filter((n) => !vis.includes(n));
  const cien = `<div class="cien">${vis.length ? `<span class="ok">✓ Ciente: ${vis.map(esc).join(', ')}</span>` : ''}${falta.length ? `<span class="nao">Ainda não viu: ${falta.map(esc).join(', ')}</span>` : '<span class="ok">Toda a equipe viu</span>'}</div>`;
  return `<div class="pd"><div class="tp"><span class="tag ${p.tipo === 'Crédito de cliente' ? 'red' : p.tipo === 'Aguardando estoque' ? 'amb' : 'blue'}">${esc(p.tipo)}</span><span class="meta desde">pendente desde <small>${new Date(p.em).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Fortaleza' }).replace('.', '')}</small></span></div>
 <h3>${esc(p.cli || 'Sem nome')}</h3><p>${esc(p.oq)}</p><div class="meta">Registrado por ${esc(p.por || '—')}${p.tel ? ' · ' + esc(p.tel) : ''}${dono ? ' · fora da tela da equipe' : ' · sai da tela ' + (rest <= 1 ? 'amanhã' : 'em ' + rest + ' dias')}</div>
 ${cien}<div class="acts"><button data-baixa="${p.id}">Dar baixa</button><button class="sec2" data-cien="${p.id}">Ciente</button>${dono ? `<button class="sec2" data-renova="${p.id}">Renovar ${VAL()} dias</button>` : ''}${p.tel ? `<a class="sec2" href="https://wa.me/55${esc(p.tel.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></div>`;
}
function filtroPend(q) { q = q.toLowerCase(); return PEND.filter((p) => !q || (p.cli + ' ' + p.tel + ' ' + p.oq).toLowerCase().includes(q)); }
function pendencias() {
  $('#vPend').innerHTML = `<div class="vtop"><h1>Pendências</h1><p>Créditos de clientes e coisas para resolver. Qualquer pessoa da equipe vê e pode dar baixa. Depois de ${VAL()} dias sem baixa, sai desta tela e vai para o dono decidir.</p></div>
 <button class="big" id="novaP">+ Nova pendência</button>
 <input type="text" class="srch" id="busca" placeholder="Buscar por nome ou telefone do cliente" value="${esc(busca)}">
 <div id="plist">${filtroPend(busca).map((p) => pendCard(p)).join('') || '<p class="demo">Nenhuma pendência aberta.</p>'}</div>
 ${RESOLV.length ? `<details open class="resolv"><summary>Resolvidas recentemente (${RESOLV.length})</summary>${RESOLV.map((p) => `<div class="dz aj"><div class="meta">${esc(p.cli || '')} · baixa por ${esc(p.baixa.por || '—')} ${dias(Math.floor((Date.now() - p.baixa.em) / 864e5))}</div><p>${esc(p.oq)}<br><b>${esc(p.baixa.como)}</b>${p.baixa.obs ? ' · ' + esc(p.baixa.obs) : ''}</p></div>`).join('')}</details>` : ''}`;
}
const quemSel = (id) => (C.pessoas.length || (C.gestao || []).length ? pessoasSel(id, cur) : '<p class="hint">Cadastre a equipe em Ajustes.</p>');
function novaP() {
  dlg(`<h3>Nova pendência</h3><div class="chips">${TIPOS_P.map((t, i) => `<button data-m="${t}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
 <label>Cliente ou assunto</label><input type="text" id="pcli" placeholder="Nome, mesa ou assunto" maxlength="60">
 <label>Telefone (opcional)</label><input type="text" id="ptel" inputmode="tel" placeholder="(85) 9 0000-0000" maxlength="20">
 <label>O que aconteceu e o que ficou combinado</label><textarea id="poq" placeholder="Ex.: Pediu 1 Coca lata e não foi. Ficou como crédito." maxlength="500"></textarea>
 <label>Quem está registrando</label>${quemSel('ppor')}
 <div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" id="pSave">Salvar</button></div>`);
}
function baixaDlg(id) {
  const p = [...PEND, ...(D ? D.pend : [])].find((x) => x.id === id); if (!p) return;
  dlg(`<h3>Dar baixa</h3><p>${esc(p.cli)} · ${esc(p.oq)}</p><div class="chips">${COMO_BAIXA.map((t, i) => `<button data-m="${t}" class="${(p.tipo === 'Aguardando estoque' ? t === 'Chegou do estoque' : !i) ? 'on' : ''}">${t}</button>`).join('')}</div>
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
  try { D = await api('dono', { pin, dias: diasPedidos() }); guardarPin(pin); erroPin = ''; return true; }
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
  return `<div class="pin"><h2>${titulo}</h2><p>${txt}</p><div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i < pinDig.length ? 'f' : ''}"></i>`).join('')}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'x'].map((k) => (k === '' ? '<span></span>' : `<button data-k="${k}">${k === 'x' ? '⌫' : k}</button>`)).join('')}</div><p class="erro">${esc(erroPin)}</p>${criandoPin || DEMO ? '' : '<button class="lnk" id="esqueciPin" style="margin-top:10px">Esqueci o PIN</button>'}</div>`;
};
async function donoAcao(acaoNome, corpo, ok) {
  try { await api(acaoNome, { pin, ...corpo }); if (ok) toast(ok); await entrarDono(true); await carregar(true); go(); }
  catch (e) { toast(e.message, true); if (e.status === 401) { D = null; pin = ''; guardarPin(null); go(); } }
}
function abrirLoja(id) { close(); location.href = '?loja=' + encodeURIComponent(id) + (CLIENTE ? '&c=' + CLIENTE : '') + (location.hash === '#painel' ? '#painel' : '#ajustes'); }

// ---------- Painel (dashboard) ----------
// Usa só o que o app já registra: envios (snap) de abertura/fechamento, rondas, tarefas marcadas, ajudas.
// Não registra a escala: quem não marcou nada no dia aparece como "Sem registro".
const MOVE = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const faixa = (pc) => (pc == null ? 'nd' : pc >= 90 ? 'ok' : pc >= 70 ? 'lo' : 'bad');
const num = (v, dec = 0) => (v == null ? '—' : v.toFixed(dec).replace('.', ','));
function anel(pc, tam, rot, sub, centro) {
  const r = tam / 2 - 9, c = 2 * Math.PI * r, v = pc == null ? 0 : Math.max(0, Math.min(100, pc));
  const ticks = [...Array(40)].map((_, i) => { const a = i / 40 * 2 * Math.PI; return `<line x1="${tam / 2 + Math.cos(a) * (r + 6)}" y1="${tam / 2 + Math.sin(a) * (r + 6)}" x2="${tam / 2 + Math.cos(a) * (r + 3)}" y2="${tam / 2 + Math.sin(a) * (r + 3)}"/>`; }).join('');
  return `<div class="anel ${faixa(pc)}"><svg viewBox="0 0 ${tam} ${tam}" width="${tam}" height="${tam}" aria-hidden="true"><g class="tk">${ticks}</g>
  <circle class="fundo" cx="${tam / 2}" cy="${tam / 2}" r="${r}"/><circle class="arco" cx="${tam / 2}" cy="${tam / 2}" r="${r}" stroke-dasharray="${c}" style="--c:${c};--o:${c * (1 - v / 100)}" stroke-dashoffset="${c * (1 - v / 100)}" transform="rotate(-90 ${tam / 2} ${tam / 2})"/></svg>
  <b class="mono" ${pc == null || centro ? '' : `data-cnt="${v}" data-suf="%"`}>${centro || (pc == null ? '—' : v + '%')}</b>${rot ? `<span>${rot}</span>` : ''}${sub ? `<small>${sub}</small>` : ''}</div>`;
}
function barra(pc, meta, txt) {
  const v = pc == null ? 0 : Math.max(0, Math.min(100, pc));
  return `<div class="br"><div class="brt"><span>${txt}</span><b class="mono">${pc == null ? '—' : Math.round(pc) + '%'}</b></div><div class="trilho"><i class="${faixa(pc)}" style="--w:${v}%;width:${v}%"></i>${meta != null ? `<em style="left:${meta}%" title="meta"></em>` : ''}</div></div>`;
}
const selo = (k, t) => `<span class="selo ${k}">${t}</span>`;
function statusTurno(P, t, hoje, ehHoje, prazo, rot) {
  const s = (P || {})[t] || {}, pre = rot ? rot + ' · ' : '';
  const selo2 = (k, txt) => selo(k, pre + txt);
  if (s.sent) return s.snap && s.snap.atraso ? selo2('lo', 'Atrasado ' + s.sent) : selo2('ok', 'Feito ' + s.sent);
  const apareceu = P && ['abertura', 'turno', 'fechamento'].some((x) => (P[x] && (Object.keys(P[x].done || {}).length || P[x].sent))) || (P && (P.rondas || []).length);
  if (!apareceu) return selo2('nd', 'Sem registro');
  if (ehHoje && prazo && agoraMin() < minPrazo(prazo)) return selo2('nd', Object.keys(((P || {})[t] || {}).done || {}).length ? 'Em andamento' : 'Pendente');
  return selo2('bad', 'Não feito');
}
const agoraMin = () => minutosNoDia(Date.now(), DIA); // minutos do dia de trabalho (madrugada passa de 24h)
function apareceu(P) { return !!P && (['abertura', 'turno', 'fechamento'].some((x) => P[x] && (P[x].sent || Object.keys(P[x].done || {}).length)) || (P.rondas || []).length > 0); }
function metaRondas(Cd, f, dia) { const F = (Cd.funcoes || []).find((x) => x.n === f); const min = F && F.ronda && F.ronda.min; if (!min) return null; const ini = minPrazo(prazoDo(Cd, dia, 'abertura', f) || '17:00'), fim = minPrazo(prazoDo(Cd, dia, 'fechamento', f) || '23:00'); return Math.max(1, Math.floor((fim - ini) / min)); }
function hojeProgresso(Cd, Sh, n, hoje) {
  const f = funcaoDoDia(Cd, Sh, n); const P = (Sh.p || {})[n]; if (!f || !apareceu(P)) return null;
  const dow = diaSemana(hoje); let tot = 0, feitas = 0;
  ['abertura', 'turno', 'fechamento'].forEach((t) => {
    const s = (P || {})[t] || {};
    if (t === 'fechamento' && !s.sent && agoraMin() < minPrazo(prazoDo(Cd, hoje, 'fechamento', f) || '23:00')) return; // fechamento só conta depois de enviado ou do prazo
    const l = tarefasDe(Cd, f, t, dow), hl = ajudasDe(Cd, f, t, dow);
    tot += l.length + hl.length; feitas += l.filter((x) => (s.done || {})[x.id]).length + hl.filter((x) => ((Sh.ajuda || {})[x.id] || {}).por === n).length;
  });
  return tot ? { tot, feitas } : null;
}
let relogioT = 0;
function relogio() { const el = $('#relogio'); if (!el) { clearInterval(relogioT); relogioT = 0; return; } el.textContent = new Date().toLocaleTimeString('pt-BR', { hour12: false }); }
function animar(raiz) {
  if (!MOVE) return;
  raiz.querySelectorAll('.anel .arco').forEach((a) => { a.style.strokeDashoffset = a.style.getPropertyValue('--c'); requestAnimationFrame(() => requestAnimationFrame(() => (a.style.strokeDashoffset = a.style.getPropertyValue('--o')))); });
  raiz.querySelectorAll('.trilho i').forEach((i) => { const w = i.style.width; i.style.width = '0'; requestAnimationFrame(() => requestAnimationFrame(() => (i.style.width = w))); });
  raiz.querySelectorAll('[data-cnt]').forEach((el) => {
    const alvo = +el.dataset.cnt, dec = +(el.dataset.dec || 0), suf = el.dataset.suf || '', t0 = performance.now(), dur = 900;
    const passo = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = (alvo * e).toFixed(dec).replace('.', ',') + suf; if (k < 1) requestAnimationFrame(passo); };
    requestAnimationFrame(passo);
  });
}
// Períodos do filtro. O servidor manda os últimos 15 dias.
const PERIODOS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', '7 dias'], ['passada', 'Semana passada'], ['14d', '14 dias'], ['mes', 'Este mês'], ['mesp', 'Mês passado']];
const diasPedidos = () => (per === 'mes' || per === 'mesp' ? 62 : 15);
let per = (() => { try { const v = sessionStorage.getItem('salao-periodo'); return PERIODOS.some((p) => p[0] === v) ? v : '7d'; } catch (e) { return '7d'; } })();
function diasDoPeriodo(hoje) {
  const faixaD = (de, ate) => [...Array(ate - de + 1)].map((_, i) => somarDias(hoje, de + i));
  if (per === 'mes' || per === 'mesp') {
    const dia1 = hoje.slice(0, 8) + '01', ini = per === 'mes' ? dia1 : somarDias(dia1, -1).slice(0, 8) + '01', fim = per === 'mes' ? hoje : somarDias(dia1, -1);
    const out = []; for (let d = ini; d <= fim; d = somarDias(d, 1)) out.push(d); return out;
  }
  return { hoje: [hoje], ontem: [somarDias(hoje, -1)], '7d': faixaD(-6, 0), passada: faixaD(-13, -7), '14d': faixaD(-13, 0) }[per];
}
let EXPL = {};
let setorSel = (() => { try { return sessionStorage.getItem('salao-setor') || ''; } catch (e) { return ''; } })();
const corNota = (n) => (n == null ? '' : n >= 8 ? 'c-ok' : n >= 6 ? 'c-lo' : 'c-bad');
const TNOME = { abertura: 'Abertura', fechamento: 'Fechamento' };
function folha(chave) {
  const x = EXPL[chave]; if (!x) return;
  let s = $('#folha');
  if (!s) { s = document.createElement('div'); s.id = 'folha'; s.innerHTML = '<button class="fbk" data-xs="1" aria-label="Fechar" tabindex="-1"></button><div class="fsh" role="dialog" aria-modal="true"><div class="fcab"><button class="fpega" data-xs="1" aria-label="Fechar" tabindex="-1"><i></i></button><button class="fx" data-xs="1" aria-label="Fechar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="fin"></div></div>'; document.body.appendChild(s); arrastarFolha(s); }
  s.querySelector('.fin').innerHTML = `<h3>${x.t}</h3>${x.h}`;
  s.hidden = false; s.classList.remove('on'); requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('on')));
  s.querySelector('.fin').scrollTop = 0;
}
// puxar a folha para baixo também fecha
function arrastarFolha(s) {
  const sh = s.querySelector('.fsh'), cab = s.querySelector('.fcab'); let y0 = null, dy = 0;
  cab.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; dy = 0; sh.style.transition = 'none'; }, { passive: true });
  cab.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
  cab.addEventListener('touchend', () => { sh.style.transition = ''; sh.style.transform = ''; if (dy > 70) fecharFolha(); y0 = null; });
}
function fecharFolha() { const s = $('#folha'); if (!s || s.hidden) return; s.classList.remove('on'); setTimeout(() => { s.hidden = true; }, MOVE ? 260 : 0); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharFolha(); });

// "Dia da pessoa": tarefa por tarefa, como ficou em cada turno (só leitura)
function diaDaPessoa(Cd, n, d, S) {
  const P = (S.p || {})[n] || {}, f = funcaoDoDia(Cd, S, n), dow = diaSemana(d);
  const data = new Date(d + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  if (!f) return { t: `${esc(n)} · ${data}`, h: `<p class="xp">Sem registro neste dia (folga ou não abriu o app).</p><button class="lnk" data-x="p:${esc(n)}">‹ Voltar para a nota</button>` };
  const blocos = TURNOS.map(([t, rot]) => {
    const s = P[t] || {}, done = s.done || {}, miss = s.miss || {}, obs = s.obs || {}, sp = s.snap;
    const lista = tarefasDe(Cd, f, t, dow), hl = ajudasDe(Cd, f, t, dow);
    if (!lista.length && !hl.length) return '';
    const li = lista.map((x) => done[x.id] ? `<li class="ok"><b>✓</b>${esc(x.q)}<small>${obs[x.id] ? 'feito ' + done[x.id] + ' · aviso: ' + esc(obs[x.id]) : 'feito ' + done[x.id]}</small></li>`
      : miss[x.id] ? `<li class="falta ${faltaJusta(miss[x.id]) ? 'justa' : ''}"><b>!</b>${esc(x.q)}<small>Falta: ${esc(miss[x.id])}${faltaJusta(miss[x.id]) ? ' (não baixa a nota)' : ''}</small></li>`
      : `<li class="vazio"><b>○</b>${esc(x.q)}<small>em branco</small></li>`).join('')
      + hl.map((x) => { const a = (S.ajuda || {})[x.id]; return a && a.por === n ? `<li class="ok"><b>✓</b>Ajudar: ${esc(x.q)}<small>ajudou ${a.h}</small></li>` : `<li class="vazio"><b>○</b>Ajudar: ${esc(x.q)}<small>não marcou ajuda</small></li>`; }).join('');
    const feitas = lista.filter((x) => done[x.id]).length, branco = lista.filter((x) => !done[x.id] && !miss[x.id]).length;
    const cab = s.sent ? `Enviado ${s.sent}${sp && sp.atraso ? ` · <span class="c-lo">${sp.atraso} min atrasado</span>` : ''}` : (Object.keys(done).length + Object.keys(miss).length ? '<span class="c-bad">Começou, mas não enviou</span>' : '<span class="c-bad">Não enviado</span>');
    return `<div class="dpt"><h4>${rot}<small>${cab} · ${feitas}/${lista.length} feitas${branco ? ` · <span class="c-bad">${branco} em branco</span>` : ''}</small></h4><ul class="dpl">${li}</ul></div>`;
  }).join('');
  const r = (P.rondas || []);
  return { t: `${esc(n)} · ${data}`, h: `<p class="xp">Função no dia: <b>${esc(f)}</b>. Assim ficou cada turno:</p>${blocos}
    ${r.length ? `<p class="xp"><b>Rondas:</b> ${r.map(esc).join(' · ')}</p>` : ''}
    <p class="xp mut">✓ feito · ! falta avisada · ○ em branco (conta como esquecido quando o turno é enviado).</p>
    <button class="lnk" data-x="p:${esc(n)}">‹ Voltar para a nota</button>` };
}
function painel() {
  const v = $('#vPainel'); v.classList.add('dash'); if (!D) { v.classList.remove('dash'); v.innerHTML = pinView('Painel do dono'); return; }
  const Cd = D.config, hoje = D.dia, diasP = diasDoPeriodo(hoje), temHoje = diasP.includes(hoje), umDia = diasP.length === 1;
  // setor (Salão, Cozinha…): filtro só aparece quando existe mais de um
  const setores = [...new Set((Cd.funcoes || []).map((f) => setorDe(Cd, f.n)))];
  if (!setores.includes(setorSel)) setorSel = '';
  const noSetor = (n) => {
    if (!setorSel) return true;
    const fs = diasP.map((d) => funcaoDoDia(Cd, D.dias[d] || {}, n)).filter(Boolean), p = Cd.pessoas.find((x) => x.n === n);
    if (p && p.f !== FOLG) fs.push(p.f);
    return fs.some((f) => setorDe(Cd, f) === setorSel);
  };
  const nomes = [...new Set([...Cd.pessoas.map((p) => p.n), ...diasP.flatMap((d) => Object.keys((D.dias[d] || {}).p || {}))])].filter(noSetor);
  const pessoasS = Cd.pessoas.filter((p) => noSetor(p.n));
  const pes = (n) => Cd.pessoas.find((p) => p.n === n) || { n, f: '(saiu)', c: '#888' };
  const fmt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const diaTxt = (d) => (d === hoje ? 'Hoje' : d === somarDias(hoje, -1) ? 'Ontem' : DNL[diaSemana(d)] + ' ' + fmt(d));
  const prazoDe = (t, d = hoje, f) => prazoDo(Cd, d, t, f);
  const passouPrazo = (d, t, f) => d !== hoje || agoraMin() >= minPrazo(prazoDe(t, d, f) || '23:59');
  const tabela = (cab, linhas) => `<table class="xt"><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.join('') || `<tr><td colspan="${cab.length}" class="vz">Nada no período.</td></tr>`}</tbody></table>`;
  EXPL = {};
  // ---- contas do período ----
  let snaps = 0, noPrazo = 0, esperados = 0, rondasTot = 0, rondasMeta = 0, metaEstim = false;
  const lTurnos = [], lPont = [], lRondas = [], rAtr = [], rNao = [];
  const porPessoa = nomes.map((n) => {
    const p = pes(n), dd = diasP.map((d) => { const S = D.dias[d] || {}, P = (S.p || {})[n]; return { d, S, P, r: resumoDoDia(S, n), ap: apareceu(P) }; });
    const X = dd.filter((x) => x.r), nt = notaDaSemana(X.map((x) => x.r));
    const sn = { abertura: [], fechamento: [] }; let feitas = 0, tot = 0, rd = 0, rm = 0; const lDias = [], lAtr = [];
    dd.forEach((x) => {
      if (!x.ap) return;
      const f = funcaoDoDia(Cd, x.S, n), celulas = [];
      ['abertura', 'fechamento'].forEach((t) => {
        const s = (x.P || {})[t] || {}, sp = s.snap;
        if (sp) {
          sn[t].push(pcSnap(sp)); snaps++; esperados++; feitas += sp.feitas; tot += contaSnap(sp);
          if (!sp.atraso) noPrazo++; else rAtr.push({ d: x.d, n, t, min: sp.atraso }), lAtr.push(`${diaTxt(x.d)} · ${TNOME[t]} ${s.sent} (prazo ${sp.prazo}, ${sp.atraso} min depois)`);
          lTurnos.push(`<tr><td>${diaTxt(x.d)}</td><td>${esc(n)}</td><td>${TNOME[t]}</td><td>${selo(sp.atraso ? 'lo' : 'ok', 'Enviado ' + s.sent)}</td></tr>`);
          lPont.push(`<tr><td>${diaTxt(x.d)}</td><td>${esc(n)}</td><td>${TNOME[t]} ${s.sent}</td><td>${sp.atraso ? selo('lo', sp.atraso + ' min atrasado') : selo('ok', 'No prazo ' + (sp.prazo || ''))}</td></tr>`);
          { const fj = (sp.faltas || []).filter((y) => faltaJusta(y.m)).length; celulas.push(`${sp.feitas}/${contaSnap(sp)}${fj ? ` <small class="c-lo">+${fj} justificada</small>` : ''}`); }
        } else if (passouPrazo(x.d, t, f)) {
          esperados++; celulas.push('não enviou'); rNao.push({ d: x.d, n, t });
          lTurnos.push(`<tr><td>${diaTxt(x.d)}</td><td>${esc(n)}</td><td>${TNOME[t]}</td><td>${selo('bad', 'Não enviado')}</td></tr>`);
        } else { celulas.push('ainda no prazo'); lTurnos.push(`<tr><td>${diaTxt(x.d)}</td><td>${esc(n)}</td><td>${TNOME[t]}</td><td>${selo('nd', 'No prazo até ' + prazoDe(t, x.d, f))}</td></tr>`); }
      });
      EXPL['d:' + n + '|' + x.d] = diaDaPessoa(Cd, n, x.d, D.dias[x.d] || {});
      const dl = `<button class="lnk dlink" data-x="d:${esc(n)}|${x.d}">${diaTxt(x.d)} ›</button>`;
      if (x.r) lDias.push(`<tr><td>${dl}</td><td class="mono">${celulas[0]}</td><td class="mono">${celulas[1]}</td><td class="mono"><b class="c-${faixa(x.r.pc)}">${x.r.pc}%</b></td></tr>`);
      else lDias.push(`<tr><td>${dl}</td><td class="mono">${celulas[0]}</td><td class="mono">${celulas[1]}</td><td>—</td></tr>`);
      const m = metaRondas(Cd, f, x.d), hs = ((x.P || {}).rondas || []);
      rd += hs.length; rondasTot += hs.length; if (m) { rm += m; rondasMeta += m; metaEstim = true; }
      if (m || hs.length) lRondas.push(`<tr><td>${diaTxt(x.d)}</td><td>${esc(n)}</td><td class="mono">${hs.length}${m ? ' / ' + m : ''}</td><td><small>${hs.map(esc).join(' · ') || '—'}</small></td></tr>`);
    });
    const med = (a) => (a.length ? a.reduce((s, y) => s + y, 0) / a.length : null);
    // explicação da nota desta pessoa
    EXPL['p:' + n] = { t: `Nota de ${esc(n)}`, h: nt ? `<p class="xp">A nota mostra quanto do checklist a pessoa marcou como feito nos turnos que <b>enviou</b>.</p>
      ${tabela(['Dia', 'Abertura', 'Fechamento', '% do dia'], lDias)}
      <div class="xc"><div><span>Média dos dias</span><b class="mono">${nt.avg}%</b></div><div><span>÷ 10</span><b class="mono">${num(nt.avg / 10, 1)}</b></div>
      <div><span>Atrasos (−0,4 cada)</span><b class="mono ${nt.atrasos ? 'c-bad' : ''}">${nt.atrasos ? '−' + num(nt.atrasos * 0.4, 1) : '0'}</b></div><div class="tot"><span>Nota</span><b class="mono ${corNota(nt.nota)}">${num(nt.nota, 1)}</b></div></div>
      ${lAtr.length ? `<p class="xp"><b>Atrasos:</b><br>${lAtr.map(esc).join('<br>')}</p>` : ''}
      <p class="xp mut">Toque num dia para ver tarefa por tarefa o que foi marcado.</p><p class="xp mut">“% do dia” = tarefas feitas ÷ total, somando abertura e fechamento. Falta por <b>estoque, pedido ou quebrado</b> sai da conta. <b>Sem marcar</b>, <b>Não deu tempo</b> e <b>Outro</b> contam como não feito. Turno não enviado não entra na média; aparece em “Turnos enviados”. Verde ≥ 8 · amarelo 6 a 8 · vermelho abaixo de 6.</p>`
      : `<p class="xp">Sem nota no período: ${esc(n)} não enviou abertura nem fechamento.</p>${lDias.length ? tabela(['Dia', 'Abertura', 'Fechamento', '% do dia'], lDias) : ''}` };
    return { n, p, nt, dd, ab: med(sn.abertura), fe: med(sn.fechamento), rd, rm, feitas, tot, trab: dd.filter((x) => x.ap).length };
  }).filter((x) => x.trab);
  const comNota = porPessoa.filter((x) => x.nt), notaMed = comNota.length ? comNota.reduce((a, x) => a + x.nt.nota, 0) / comNota.length : null;
  const todosPc = porPessoa.flatMap((x) => x.dd.filter((y) => y.r).map((y) => y.r.pc));
  const perPc = todosPc.length ? Math.round(todosPc.reduce((a, b) => a + b, 0) / todosPc.length) : null;
  const Sh = D.dias[hoje] || {};
  const hp = pessoasS.map((p) => ({ n: p.n, x: hojeProgresso(Cd, Sh, p.n, hoje) })).filter((y) => y.x);
  const hojePc = hp.length ? Math.round(hp.reduce((a, y) => a + y.x.feitas, 0) / hp.reduce((a, y) => a + y.x.tot, 0) * 100) : null;
  const pont = snaps ? Math.round(noPrazo / snaps * 100) : null;
  const vazio = !porPessoa.length;
  const rotPer = PERIODOS.find((p) => p[0] === per)[1];
  // ---- explicações dos cartões ----
  EXPL.nota = { t: 'Nota média da equipe', h: comNota.length ? `<p class="xp">É a média das notas de cada pessoa no período. Toque numa pessoa abaixo para ver a conta dela.</p>
    ${comNota.map((x) => `<button class="xrow" data-x="p:${esc(x.n)}"><span>${av(x.p)}<b>${esc(x.n)}</b></span><span class="mono">${x.nt.avg}% ÷ 10${x.nt.atrasos ? ` − ${num(x.nt.atrasos * 0.4, 1)}` : ''} = <b class="${corNota(x.nt.nota)}">${num(x.nt.nota, 1)}</b></span></button>`).join('')}
    <div class="xc"><div class="tot"><span>Média da equipe</span><b class="mono ${corNota(notaMed)}">${num(notaMed, 1)}</b></div></div>
    <p class="xp mut"><b>Regra da nota:</b> % de tarefas feitas nos turnos enviados ÷ 10, menos 0,4 para cada envio depois do prazo. Ex.: 92% com 1 atraso = 9,2 − 0,4 = 8,8.</p>` : '<p class="xp">Ninguém enviou turno no período ainda.</p>' };
  EXPL.turnos = { t: 'Turnos enviados', h: `<p class="xp">Cada pessoa que trabalhou deve enviar <b>2 checklists por dia</b>: abertura e fechamento. Hoje, um turno só passa a contar como “esperado” depois do prazo dele.</p>
    <div class="xc"><div><span>Enviados</span><b class="mono">${snaps}</b></div><div><span>Esperados</span><b class="mono">${esperados || '—'}</b></div></div>${tabela(['Dia', 'Pessoa', 'Turno', 'Situação'], lTurnos.reverse())}
    <p class="xp mut">O app ainda não tem a escala: “trabalhou” = marcou alguma coisa no dia. Quem faltou e não marcou nada não aparece aqui.</p>` };
  const fR = (Cd.funcoes || []).filter((f) => f.ronda && f.ronda.min);
  EXPL.rondas = { t: 'Rondas feitas', h: `<p class="xp">Cada toque no botão de ronda (banheiro, salão) conta 1.</p>${tabela(['Dia', 'Pessoa', 'Feitas', 'Horários'], lRondas.reverse())}
    <p class="xp mut"><b>Meta estimada:</b> ${fR.length ? fR.map((f) => `${esc(f.n)} a cada ${f.ronda.min} min`).join(', ') : 'nenhuma função com ronda'}, entre o prazo da abertura (${esc(prazoDe('abertura') || '—')}) e o do fechamento (${esc(prazoDe('fechamento') || '—')}). É estimativa: o app não sabe o horário real de cada pessoa.</p>` };
  EXPL.pont = { t: 'Pontualidade', h: `<p class="xp">Dos checklists enviados, quantos chegaram até o prazo. Prazos: abertura até <b>${esc(Cd.prazo.abertura)}</b>, fechamento até <b>${esc(Cd.prazo.fechamento)}</b>${Cd.prazoFds ? `; ${Cd.prazoFds.dias.map((d) => DNL[d]).join(', ')}: abertura até <b>${esc(Cd.prazoFds.abertura)}</b>, fechamento até <b>${esc(Cd.prazoFds.fechamento)}</b>` : ''}.</p>
    <div class="xc"><div><span>No prazo</span><b class="mono c-ok">${noPrazo}</b></div><div><span>Atrasados</span><b class="mono ${snaps - noPrazo ? 'c-bad' : ''}">${snaps - noPrazo}</b></div><div class="tot"><span>${noPrazo} ÷ ${snaps || 0}</span><b class="mono c-${faixa(pont)}">${pont == null ? '—' : pont + '%'}</b></div></div>${tabela(['Dia', 'Pessoa', 'Envio', 'Situação'], lPont.reverse())}
    <p class="xp mut">Cada atraso também tira 0,4 da nota de quem enviou.</p>` };
  EXPL.per = { t: `Checklist · ${rotPer}`, h: perPc == null ? '<p class="xp">Nenhum turno enviado no período.</p>' : `<p class="xp">Média do “% do dia” de todo mundo, só com turnos enviados.</p>
    ${porPessoa.filter((x) => x.nt).map((x) => `<button class="xrow" data-x="p:${esc(x.n)}"><span>${av(x.p)}<b>${esc(x.n)}</b></span><span class="mono"><b class="c-${faixa(x.nt.avg)}">${x.nt.avg}%</b> ›</span></button>`).join('')}` };
  EXPL.hoje = { t: 'Hoje, até agora', h: hp.length ? `<p class="xp">Tarefas marcadas hoje (abertura e durante). O fechamento só entra depois de enviado ou do prazo (${esc(prazoDe('fechamento') || '—')}), para não puxar a % para baixo antes da hora.</p>
    ${hp.map((y) => `<div class="xrow"><span>${av(pes(y.n))}<b>${esc(y.n)}</b></span><span class="mono">${y.x.feitas} / ${y.x.tot} · <b class="c-${faixa(y.x.feitas / y.x.tot * 100)}">${Math.round(y.x.feitas / y.x.tot * 100)}%</b></span></div>`).join('')}` : '<p class="xp">Ninguém marcou nada hoje ainda.</p>' };
  // ---- pessoas ----
  const cards = porPessoa.map((x, k) => {
    const fHoje = funcaoDoDia(Cd, Sh, x.n), pcS = x.nt ? x.nt.avg : null, rondPc = x.rm ? Math.min(100, x.rd / x.rm * 100) : null;
    const longo = x.dd.length > 14;
    const tira = umDia ? '' : `<div class="tira ${longo ? 'fina' : ''}" style="grid-template-columns:repeat(${x.dd.length},1fr)">${x.dd.map((y) => `<i class="${y.r ? faixa(y.r.pc) : y.ap ? 'bad' : 'nd'}" title="${DNL[diaSemana(y.d)]} ${fmt(y.d)}: ${y.r ? y.r.pc + '%' : y.ap ? 'sem envio' : 'sem registro'}">${longo ? '' : `<span>${DN[diaSemana(y.d)]}</span>`}</i>`).join('')}</div>`;
    const funcTxt = temHoje && fHoje ? fHoje : (x.dd.map((y) => funcaoDoDia(Cd, y.S, x.n)).filter(Boolean)[0] || x.p.f);
    const selosHoje = temHoje ? `<div class="selos">${apareceu((Sh.p || {})[x.n]) ? statusTurno((Sh.p || {})[x.n], 'abertura', hoje, true, prazoDe('abertura', hoje, fHoje), 'Abertura') + statusTurno((Sh.p || {})[x.n], 'fechamento', hoje, true, prazoDe('fechamento', hoje, fHoje), 'Fechamento') : selo('nd', 'Sem registro hoje')}</div>` : '';
    const E = EXPL['p:' + x.n];
    E.h = `<div class="xdet">${barra(x.ab, 90, 'Abertura')}${barra(rondPc, x.rm ? 100 : null, `Rondas <small class="mono">${x.rd}${x.rm ? ' / ' + x.rm + ' estim.' : ''}</small>`)}${barra(x.fe, 90, 'Fechamento')}${tira}</div>` + E.h;
    const v2 = pcS == null ? 0 : pcS;
    return `<button class="dc pp flut" style="--i:${k + 6}" data-x="p:${esc(x.n)}"><div class="pph">${av(x.p)}<div class="ppn"><b>${esc(x.n)}</b><span>${esc(funcTxt)} · nota <b class="mono ${corNota(x.nt && x.nt.nota)}">${x.nt ? num(x.nt.nota, 1) : '—'}</b></span></div>
    <b class="mono pcp c-${faixa(pcS)}" ${pcS == null ? '' : `data-cnt="${pcS}" data-suf="%"`}>${pcS == null ? '—' : pcS + '%'}</b></div>
    <div class="trilho neon"><i class="${faixa(pcS)}" style="--w:${v2}%;width:${v2}%"></i></div>
    <div class="ppf"><span class="mono">${x.feitas}/${x.tot} tarefas · ${x.trab} ${x.trab === 1 ? 'dia' : 'dias'}</span><span class="ver">Ver cálculo ›</span></div>${selosHoje}</button>`;
  }).join('');
  // ---- itens não feitos (esqueceu × avisou falta) ----
  const cnt = {};
  diasP.forEach((d) => nomes.forEach((n) => ['abertura', 'fechamento'].forEach((t) => {
    const s = ((((D.dias[d] || {}).p || {})[n] || {})[t]) || {}, sp = s.snap; if (!sp) return;
    const add = (q, tipo, mot) => { const o = cnt[q] = cnt[q] || { esq: 0, falta: 0, oc: [] }; o[tipo]++; o.oc.push({ d, n, t, h: s.sent, tipo, mot }); };
    (sp.nao || []).forEach((q) => add(q, 'esq'));
    (sp.faltas || []).forEach((y) => add(y.q, 'falta', y.m));
  })));
  const top = Object.entries(cnt).sort((a, b) => (b[1].esq + b[1].falta) - (a[1].esq + a[1].falta)).slice(0, 10), mx = top[0] ? top[0][1].esq + top[0][1].falta : 1;
  top.forEach(([q, o], k) => {
    EXPL['e:' + k] = { t: esc(q), h: `<div class="xc"><div><span>Esqueceu de marcar</span><b class="mono c-bad">${o.esq}</b></div><div><span>Avisou falta</span><b class="mono c-lo">${o.falta}</b></div></div>
      <p class="xp"><b>Esqueceu</b> = enviou o checklist com este item sem marcar nada (nem feito, nem falta).<br><b>Avisou falta</b> = tocou em “Falta?” e escolheu o motivo. Não é esquecimento: é um aviso de que não deu para fazer.</p>
      ${o.oc.slice().reverse().map((y) => `<div class="xoc ${y.tipo}"><div><button class="lnk dlink" data-x="d:${esc(y.n)}|${y.d}">${diaTxt(y.d)} ›</button> · ${TNOME[y.t]} · ${esc(y.n)}</div><small>${y.tipo === 'esq' ? `Enviou às ${esc(y.h)} sem marcar este item` : `Avisou falta: ${esc(y.mot)}`}</small></div>`).join('')}
      <p class="xp mut">Baixa a nota: <b>esqueceu</b>, <b>Não deu tempo</b> e <b>Outro</b>. Não baixa: estoque, pedido e quebrado.</p>` };
  });
  // ---- avisos (feito, mas…) ----
  const avisosEq = diasP.slice().reverse().flatMap((d) => nomes.flatMap((n) => ['abertura', 'turno', 'fechamento'].flatMap((t) => {
    const s = ((((D.dias[d] || {}).p || {})[n] || {})[t]) || {};
    return Object.entries(s.obs || {}).map(([id, o]) => `<div class="xoc aviso"><div><b>${esc((Cd.tarefas.find((x) => x.id === id) || { q: 'tarefa apagada' }).q)}</b></div><small>${esc(o)}</small><small class="quem">${esc(n)} · ${TNOME[t] || 'Durante'} · ${diaTxt(d)}${s.done && s.done[id] ? ' ' + s.done[id] : ''}</small></div>`);
  }))).join('');
  // ---- hoje, agora ----
  const rows = pessoasS.map((p) => {
    const P0 = (Sh.p || {})[p.n], f = funcaoDoDia(Cd, Sh, p.n), m = metaRondas(Cd, f, hoje), k = ((P0 || {}).rondas || []);
    const nome = `<td><b>${esc(p.n)}</b><br><small>${esc(f || 'sem função hoje')}</small></td>`;
    if (!apareceu(P0)) return `<tr>${nome}<td colspan="3">${selo('nd', 'Sem registro hoje')}</td></tr>`;
    return `<tr>${nome}<td>${statusTurno(P0, 'abertura', hoje, true, prazoDe('abertura', hoje, f))}</td>
    <td><span class="mono">${k.length}${m ? '/' + m : ''}</span>${k.length ? `<br><small>últ. ${esc(k[k.length - 1])}</small>` : ''}</td><td>${statusTurno(P0, 'fechamento', hoje, true, prazoDe('fechamento', hoje, f))}</td></tr>`;
  }).join('');
  // ---- blocos que já existiam (diário, pendências, ajudas) ----
  const ajudas = diasP.slice().reverse().flatMap((d) => Object.entries((D.dias[d] || {}).ajuda || {}).filter(([, a]) => nomes.includes(a.por)).map(([id, a]) => {
    const x = Cd.tarefas.find((t) => t.id === id); const dono = quemNaFuncao(Cd, D.dias[d] || {}, a.f || (x && x.f)).join(', ') || a.f || (x && x.f) || '';
    return `<div class="rk" style="grid-template-columns:minmax(0,1fr) auto"><div>${esc(a.por)} ajudou ${esc(dono)}<small>${esc(x ? x.q : 'tarefa apagada')} · ${d === hoje ? 'hoje' : DNL[diaSemana(d)] + ' ' + fmt(d)} ${a.h}</small></div>${selo(a.conf === true ? 'ok' : a.conf === false ? 'lo' : 'nd', a.conf === true ? 'Confirmado' : a.conf === false ? 'Não confirmado' : 'Aguardando')}</div>`;
  })).join('');
  const val = Cd.validade || 7, venc = D.pend.filter((p) => !p.baixa && (Date.now() - p.em) / 864e5 >= val);
  const abertasP = D.pend.filter((p) => !p.baixa && (Date.now() - p.em) / 864e5 < val);
  const diaDe = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);
  const resolvP = D.pend.filter((p) => p.baixa && diasP.includes(diaDe(p.baixa.em))).sort((a, b) => b.baixa.em - a.baixa.em);
  const diaN = (dia) => Math.round((Date.parse(hoje + 'T12:00:00Z') - Date.parse(dia + 'T12:00:00Z')) / 864e5);
  const dEntry = (e) => `<div class="dz ${e.priv ? 'priv' : dcls[e.tipo] || ''}"><div class="meta">${dias(diaN(e.dia))} ${e.h} · ${esc(e.por || '—')} · ${esc(e.tipo)} · ${e.priv ? '<b style="color:#b48ae0">só para você</b>' : 'para a equipe'}</div><p>${esc(e.txt)}</p>
  ${e.lido ? `<div class="meta" style="color:var(--ok);font-weight:700">✓ Lido ${dias(Math.floor((Date.now() - e.lido) / 864e5))} · <button class="lnk" data-dlido="${e.id}" data-on="0">desfazer</button></div>` : `<button class="btn2" style="margin-top:8px;font-size:14px" data-dlido="${e.id}" data-on="1">Li e entendi · dar baixa</button>`}</div>`;
  const naoLidos = D.diario.filter((e) => !e.lido).reverse(), lidos = D.diario.filter((e) => e.lido).reverse();
  const kpi = (i, x, rot, valor, sub) => `<button class="dc flut" style="--i:${i}" data-x="${x}"><small>${rot}</small>${valor}<span>${sub}</span><em class="tq" aria-hidden="true">?</em></button>`;
  const rondPcT = rondasMeta ? Math.min(100, Math.round(rondasTot / rondasMeta * 100)) : null;
  const dial = (i, x, pc, rot, centro) => `<button class="dial flut" style="--i:${i}" data-x="${x}">${anel(pc, 104, '', '', centro)}<span>${rot}</span></button>`;
  const dials = `<div class="dials">${temHoje && umDia ? dial(0, 'hoje', hojePc, 'Checklist') : dial(0, 'per', perPc, 'Checklist')}${dial(1, 'rondas', rondPcT, 'Rondas', rondasMeta ? `${rondasTot}/${rondasMeta}` : String(rondasTot || '—'))}${dial(2, 'pont', pont, 'No prazo')}</div>`;
  // resumo em frases, só com o que foi registrado
  const frases = [];
  rAtr.slice(-2).reverse().forEach((y) => frases.push(`<b>${esc(y.n)}</b> enviou a ${TNOME[y.t].toLowerCase()} <b class="c-lo">${y.min} min atrasada</b> (${diaTxt(y.d).toLowerCase()}).`));
  if (rNao.length) frases.push(`<b class="c-bad">${rNao.length} ${rNao.length === 1 ? 'turno não foi enviado' : 'turnos não foram enviados'}</b>: ${[...new Set(rNao.map((y) => y.n))].map(esc).join(', ')}.`);
  if (top[0] && top[0][1].esq) frases.push(`“${esc(top[0][0])}” ficou sem marcar <b class="c-bad">${top[0][1].esq}×</b>.`);
  if (rondasMeta && rondPcT < 80) frases.push(`Rondas abaixo da meta estimada: <b class="c-lo">${rondasTot} de ${rondasMeta}</b>.`);
  if (!frases.length) frases.push(snaps ? '<b class="c-ok">Tudo em dia:</b> turnos enviados no prazo e nada esquecido.' : temHoje && umDia ? 'Ninguém enviou checklist hoje ainda.' : 'Nenhum envio no período.');
  v.innerHTML = `<div class="dtop"><div class="dtl"><h1>${umDia && temHoje ? 'Hoje no salão' : 'Andamento da equipe'}</h1><p>${umDia ? diaTxt(diasP[0]) + ' · ' + fmt(diasP[0]) : fmt(diasP[0]) + ' a ' + fmt(diasP[diasP.length - 1])}</p>
  <span class="vivo"><i></i>AO VIVO <span class="mono" id="relogio">${new Date().toLocaleTimeString('pt-BR', { hour12: false })}</span></span></div>
  <button class="sair" id="sairGestao" aria-label="Sair da gestão" title="Sair da gestão"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg></button></div>
  ${dials}
  <div class="per" role="tablist" aria-label="Período">${PERIODOS.map(([k, l]) => `<button role="tab" data-per="${k}" class="${k === per ? 'on' : ''}" aria-selected="${k === per}">${l}</button>`).join('')}</div>
  ${setores.length > 1 ? `<div class="per setor" role="tablist" aria-label="Setor">${['', ...setores].map((k) => `<button role="tab" data-setor="${esc(k)}" class="${k === setorSel ? 'on' : ''}">${k ? esc(k) : 'Todos os setores'}</button>`).join('')}</div>` : ''}
  ${DEMO ? '<p class="demo">Demonstração: dados fictícios, apagados todo dia.</p>' : ''}
  <div class="dc resumo flut" style="--i:3"><small>Resumo</small>${frases.slice(0, 4).map((f) => `<p>${f}</p>`).join('')}</div>
  <div class="g2 kpi">
   ${kpi(4, 'turnos', 'Turnos enviados', `<b class="mono"><span ${snaps ? `data-cnt="${snaps}"` : ''}>${snaps}</span><i> / ${esperados || '—'}</i></b>`, 'abertura + fechamento')}
   ${kpi(5, 'nota', 'Nota média', `<b class="mono ${corNota(notaMed)}" ${notaMed == null ? '' : `data-cnt="${notaMed.toFixed(1)}" data-dec="1"`}>${num(notaMed, 1)}</b>`, 'de 0 a 10 · ver a conta')}
  </div>
  <h2 class="sec">Desempenho por pessoa</h2>
  <div class="pps">${cards || `<div class="dc vz">Nenhum registro ${umDia ? 'neste dia' : 'no período'}. Quando a equipe marcar o checklist, os cartões aparecem aqui.</div>`}</div>
  <div class="cols">
  ${temHoje ? `<div><h2 class="sec">Hoje, agora</h2><div class="dc"><table class="tb"><thead><tr><th>Pessoa</th><th>Abertura</th><th>Rondas</th><th>Fechamento</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Cadastre a equipe em Ajustes.</td></tr>'}</tbody></table></div></div>` : ''}
  <div><h2 class="sec">Itens não feitos <small>toque para ver quando e quem</small></h2><div class="dc">${top.map(([q, o], k) => `<button class="rk2" data-x="e:${k}"><span class="pos mono">${k + 1}</span><div class="rkt"><div>${esc(q)}<small>${[...new Set(o.oc.map((y) => y.n))].map(esc).join(', ')} · ${o.esq ? `<span class="c-bad">${o.esq} esqueceu</span>` : ''}${o.esq && o.falta ? ' · ' : ''}${o.falta ? `<span class="c-lo">${o.falta} avisou falta</span>` : ''}</small></div><div class="trilho dupla"><i class="bad" style="--w:${o.esq / mx * 100}%;width:${o.esq / mx * 100}%"></i><i class="lo" style="--w:${o.falta / mx * 100}%;width:${o.falta / mx * 100}%"></i></div></div><b class="mono">${o.esq + o.falta}×</b></button>`).join('') || `<p class="vz">Nada ficou para trás ${umDia ? 'neste dia' : 'no período'}.</p>`}</div></div>
  </div>
  <h2 class="sec">Avisos da equipe <small>tarefas feitas com observação</small></h2><div class="dc">${avisosEq || `<p class="vz">Nenhum aviso ${umDia ? 'neste dia' : 'no período'}.</p>`}</div>
  <h2 class="sec">Diário · não lidos (${naoLidos.length})</h2><div class="dc">${naoLidos.map(dEntry).join('') || '<p class="vz">Tudo lido.</p>'}${lidos.length ? `<details><summary>Lidos (${lidos.length})</summary>${lidos.map(dEntry).join('')}</details>` : ''}</div>
  <h2 class="sec">Pendências abertas (${abertasP.length}) <small>quem já viu e quem ainda não</small></h2><div class="dc">${abertasP.map((p) => pendCard(p)).join('') || '<p class="vz">Nenhuma pendência aberta.</p>'}</div>
  <h2 class="sec">Pendências resolvidas <small>${umDia ? 'neste dia' : 'no período'}</small></h2><div class="dc">${resolvP.map((p) => `<div class="xoc res"><div><b>${esc(p.cli || p.tipo)}</b> · ${esc(p.oq)}</div><small>${esc(p.baixa.como)}${p.baixa.obs ? ' · ' + esc(p.baixa.obs) : ''}</small><small class="quem">baixa por ${esc(p.baixa.por || '—')} · ${new Date(p.baixa.em).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Fortaleza' })} · aberta ${Math.max(0, Math.round((p.baixa.em - p.em) / 864e5))} dia(s) antes</small></div>`).join('') || `<p class="vz">Nenhuma baixa ${umDia ? 'neste dia' : 'no período'}.</p>`}</div>
  <h2 class="sec">Pendências vencidas (${venc.length})</h2><div class="dc"><p class="vz" style="margin-top:0">Passaram de ${val} dias sem baixa e saíram da tela da equipe.</p>${venc.map((p) => pendCard(p, 1)).join('') || ''}</div>
  <h2 class="sec">Trabalho em equipe ${umDia ? 'no dia' : 'no período'}</h2><div class="dc">${ajudas || `<p class="vz">Nenhuma ajuda registrada ${umDia ? 'neste dia' : 'no período'}.</p>`}</div>`;
  animar(v);
  if (!relogioT) relogioT = setInterval(relogio, 1000);
}

// Recorta a logo: tira a margem da cor de fundo, deixa quadrada e, se for redonda, apaga os cantos (fundo transparente).
function logoRecortada(img) {
  const M = 512, k0 = Math.min(1, M / Math.max(img.width, img.height));
  const w0 = Math.round(img.width * k0), h0 = Math.round(img.height * k0);
  const c0 = document.createElement('canvas'); c0.width = w0; c0.height = h0; const g0 = c0.getContext('2d'); g0.drawImage(img, 0, 0, w0, h0);
  const px = g0.getImageData(0, 0, w0, h0).data, at = (x, y) => (y * w0 + x) * 4;
  const f = at(0, 0), fundo = [px[f], px[f + 1], px[f + 2], px[f + 3]];
  const ehFundo = (i) => px[i + 3] < 25 || (fundo[3] > 200 && Math.abs(px[i] - fundo[0]) + Math.abs(px[i + 1] - fundo[1]) + Math.abs(px[i + 2] - fundo[2]) < 60);
  let x0 = w0, y0 = h0, x1 = -1, y1 = -1;
  for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) if (!ehFundo(at(x, y))) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = w0 - 1; y1 = h0 - 1; }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, lado = Math.max(cw, ch);
  // redonda? os 4 cantos do recorte são fundo, e o meio das bordas não é
  const cantos = [at(x0, y0), at(x1, y0), at(x0, y1), at(x1, y1)].every(ehFundo);
  const meio = [at(x0 + (cw >> 1), y0), at(x0, y0 + (ch >> 1))].some((i) => !ehFundo(i));
  const redonda = cantos && meio && Math.abs(cw - ch) < lado * 0.12;
  const L = 192, cv = document.createElement('canvas'); cv.width = L; cv.height = L; const g = cv.getContext('2d');
  const esc2 = L / lado; g.drawImage(c0, x0, y0, cw, ch, (L - cw * esc2) / 2, (L - ch * esc2) / 2, cw * esc2, ch * esc2);
  if (redonda) { g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(L / 2, L / 2, L / 2 - 0.5, 0, Math.PI * 2); g.fill(); }
  let dado = cv.toDataURL('image/webp', 0.92); if (!dado.startsWith('data:image/webp')) dado = cv.toDataURL('image/png');
  return dado;
}

// Esqueci o PIN: código de recuperação (entregue ao dono) + PIN novo
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'esqueciPin') dlg(`<h3>Esqueci o PIN</h3><p>Digite o <b>código de recuperação</b> que você recebeu e escolha um PIN novo. Cada código vale uma vez.</p>
    <label>Código de recuperação</label><input type="text" id="rcCod" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" maxlength="20">
    <label>PIN novo (4 números)</label><input type="password" id="rcPin" inputmode="numeric" maxlength="4" autocomplete="new-password">
    <label>Repita o PIN novo</label><input type="password" id="rcPin2" inputmode="numeric" maxlength="4" autocomplete="new-password">
    <div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri" id="rcOk">Trocar PIN</button></div>`);
  else if (b.id === 'rcOk') {
    const cod = $('#rcCod').value, p1 = $('#rcPin').value, p2 = $('#rcPin2').value;
    if (!/^\d{4}$/.test(p1)) { toast('O PIN precisa ter 4 números.', true); return; }
    if (p1 !== p2) { toast('Os dois PINs não são iguais.', true); return; }
    try { await api('pin-recupera', { codigo: cod, novo: p1 }); close(); toast('PIN trocado'); pin = p1; erroPin = ''; await entrarDono(); go(); }
    catch (er) { toast(er.message, true); }
  }
});
// Logo da loja: reduz no celular para 192 px antes de enviar (fica leve para a equipe baixar).
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'logoArq' || !e.target.files[0]) return;
  const id = e.target.dataset.lojaId, arq = e.target.files[0];
  try {
    const url = URL.createObjectURL(arq), img = new Image();
    await new Promise((ok, erro) => { img.onload = ok; img.onerror = erro; img.src = url; });
    const dado = logoRecortada(img); URL.revokeObjectURL(url);
    close(); await donoAcao('dono-logo', { id, logo: dado }, 'Logo salva'); location.reload();
  } catch (er) { toast('Não consegui ler essa imagem. Tente outra.', true); }
});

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
 ${D.lojas.map((l) => `<div class="rowp lj" style="flex-wrap:wrap">${l.logo ? `<span class="av lg"><img src="${l.logo}" alt=""></span>` : `<span class="av" style="background:${l.id === LOJA ? 'var(--red)' : '#555'}">${esc(l.nome[0])}</span>`}<b>${esc(l.nome)}</b><button class="btn2" data-llogo="${l.id}">Logo</button><button class="btn2" data-lren="${l.id}">Renomear</button>${l.id === LOJA ? '' : `<button class="btn2" data-loja="${l.id}">Abrir</button>`}<span class="links" style="flex-basis:100%">${esc(linkLoja(l.id))}</span></div>`).join('')}
 ${DEMO ? '' : '<div class="add"><input type="text" id="novaLoja" placeholder="Nova loja" maxlength="40"><button id="addL">Adicionar loja</button></div>'}
 <p class="hint" style="margin-top:8px"><a class="lnk" href="qr.html" target="_blank" rel="noopener">QR code das lojas para imprimir</a></p>
 <h2>Pessoas</h2><p class="hint">Função fixa ou Folguista (escolhe a função no dia em que cobre a folga). Remover alguém não apaga o histórico.</p>
 ${Cd.pessoas.map((p, i) => `<div class="rowp">${av(p)}<b>${esc(p.n)}</b><select data-pf="${i}" aria-label="Função de ${esc(p.n)}">${funOpts(p.f, 1)}</select>${PPINS.includes(p.n) ? `<button class="btn2 ppz" data-ppz="${esc(p.n)}" title="Zerar o PIN de ${esc(p.n)}">PIN</button>` : ''}<button class="x" data-pdel="${i}" aria-label="Remover">×</button></div>`).join('')}
 <div class="add"><input type="text" id="novoNome" placeholder="Nome de quem entrou" maxlength="30"><select id="novaF">${funOpts('', 1)}</select><button id="addP">Adicionar</button></div>
 <h2>Gestão <small style="font-weight:500;color:var(--mut)">(sem checklist)</small></h2><p class="hint">Quem registra pendências, escreve no diário ou dá baixa, mas não tem checklist (ex.: dono, sócia, gerente). Não aparece na lista da equipe nem no Painel.</p>
 <div class="chips gest">${(Cd.gestao || []).map((n, i) => `<span class="gchip">${esc(n)}<button class="x" data-gdel="${i}" aria-label="Tirar ${esc(n)}">×</button></span>`).join('') || '<span class="hint">Ninguém ainda.</span>'}</div>
 <div class="add"><input type="text" id="novoG" placeholder="Nome (ex.: Karlo)" maxlength="30"><button id="addG">Adicionar</button></div>
 <h2>Funções e rondas</h2><p class="hint">Cada função pode ter uma ronda com botão de horário, como banheiro e salão.</p>
 ${Cd.funcoes.map((f, i) => `<div class="fun"><div><b>${esc(f.n)}</b><small style="display:block;color:var(--mut);font-size:13px">${esc(f.s || 'Salão')} · ${f.ronda && f.ronda.min ? esc(f.ronda.t) : 'sem ronda'}${f.prazo && (f.prazo.abertura || f.prazo.fechamento) ? ' · prazo próprio' : ''}</small></div><button class="btn2" data-fed="${i}">Editar</button><button class="x" data-fdel="${i}" aria-label="Remover função">×</button></div>`).join('')}
 <div class="add"><input type="text" id="novaFun" placeholder="Nova função (ex.: Caixa)" maxlength="30"><button id="addF">Criar função</button></div>
 <h2>Tarefas</h2><p class="hint">Troque o dono no seletor. A tarefa vai para a função, e quem estiver nela no dia faz.</p>
 <div class="seg" style="margin-bottom:12px">${TURNOS.map(([k, l]) => `<button data-t="${k}" class="${k === ajT ? 'on' : ''}">${l}</button>`).join('')}</div>
 ${tk.map((x) => `<div class="task"><button class="q" data-ted="${x.id}">${esc(x.q)}<small>${esc(x.g)}${x.dias.length ? ' · só ' + x.dias.map((d) => DNL[d]).join(', ') : ''}${x.ajuda ? ' · com ajuda: ' + esc(x.ajuda) : ''} · toque para editar</small></button><button class="x" data-tdel="${x.id}" aria-label="Apagar tarefa">×</button><select data-tf="${x.id}" aria-label="Dono da tarefa">${Cd.funcoes.map((f) => `<option value="${esc(f.n)}" ${f.n === x.f ? 'selected' : ''}>${esc(donoLabel(f.n))}</option>`).join('')}</select></div>`).join('') || '<p class="hint">Nenhuma tarefa neste turno.</p>'}
 <button class="btn2" id="addT" style="width:100%;margin-top:4px">+ Nova tarefa</button>
 ${Cd.tarefas.length ? `<button class="lnk" id="esvaziar" style="display:block;margin:12px auto 0">Começar com a lista vazia (apaga as ${Cd.tarefas.length} tarefas desta loja)</button>` : ''}
 <h2>Prazos</h2><p class="hint">Fechamento depois da meia-noite (ex.: 00:30) conta como madrugada do mesmo dia de trabalho.</p>
 <div class="pzbloco"><small>Dias de semana</small><div class="rowp"><b>Abertura até</b><input type="time" data-pz="abertura" value="${Cd.prazo.abertura}" style="width:120px"></div><div class="rowp"><b>Fechamento até</b><input type="time" data-pz="fechamento" value="${Cd.prazo.fechamento}" style="width:120px"></div></div>
 <div class="pzbloco"><small>Fim de semana</small>${Cd.prazoFds ? `<p class="hint" style="margin:4px 0 8px">Toque nos dias que usam este horário:</p><div class="chips dfds">${[5, 6, 0, 1, 2, 3, 4].map((d) => `<button data-fdsd="${d}" class="${Cd.prazoFds.dias.includes(d) ? 'on' : ''}">${DNL[d]}</button>`).join('')}</div>
 <div class="rowp"><b>Abertura até</b><input type="time" data-pzf="abertura" value="${Cd.prazoFds.abertura}" style="width:120px"></div><div class="rowp"><b>Fechamento até</b><input type="time" data-pzf="fechamento" value="${Cd.prazoFds.fechamento}" style="width:120px"></div>
 <button class="lnk" id="fdsOff" style="margin-top:4px">Usar o mesmo horário todos os dias</button>` : '<button class="btn2" id="fdsOn" style="width:100%">+ Horário diferente no fim de semana</button>'}</div>
 <div class="rowp"><b>Pendência sai da tela da equipe após</b><input type="text" inputmode="numeric" data-val="1" value="${Cd.validade || 7}" style="width:60px"> dias</div>
 ${DEMO ? '' : '<h2>PIN</h2><p class="hint">O mesmo PIN vale para as lojas do Grupo Gabba.</p><button class="btn2" id="trocaPin">Trocar o PIN</button>'}
 <h2>Zerar registros</h2><p class="hint">Apaga tudo o que a equipe marcou nesta loja: checklists, rondas, envios, pendências e diário. Equipe, tarefas, prazos e PIN continuam. Bom para começar do zero depois dos testes.</p>
 <button class="zerar" id="zerar">Zerar todos os registros</button>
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
 <label>Setor</label><input type="text" id="fs" list="setl" value="${esc(f.s || 'Salão')}" placeholder="Salão, Cozinha…" maxlength="20"><datalist id="setl">${[...new Set(['Salão', 'Cozinha', ...D.config.funcoes.map((x) => x.s).filter(Boolean)])].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
 <small class="hint" style="display:block;margin:2px 0 6px">O Painel filtra por setor.</small>
 <label>Prazo próprio desta função <small>(vazio = usa o da loja: ${esc(D.config.prazo.abertura)} e ${esc(D.config.prazo.fechamento)})</small></label>
 <div class="pzf"><span>Abertura até</span><input type="time" id="fpa" value="${esc((f.prazo || {}).abertura || '')}"><span>Fechamento até</span><input type="time" id="fpf" value="${esc((f.prazo || {}).fechamento || '')}"></div>
 ${D.config.prazoFds ? `<label>Fim de semana <small>(${D.config.prazoFds.dias.map((d) => DNL[d]).join(', ')}; vazio = ${esc(D.config.prazoFds.abertura)} e ${esc(D.config.prazoFds.fechamento)})</small></label>
 <div class="pzf"><span>Abertura até</span><input type="time" id="fpa2" value="${esc((f.prazoFds || {}).abertura || '')}"><span>Fechamento até</span><input type="time" id="fpf2" value="${esc((f.prazoFds || {}).fechamento || '')}"></div>` : ''}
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
    f.s = $('#fs').value.trim() || 'Salão';
    f.prazo = { abertura: $('#fpa').value, fechamento: $('#fpf').value };
    if ($('#fpa2')) f.prazoFds = { abertura: $('#fpa2').value, fechamento: $('#fpf2').value };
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
  else if (b.id === 'fdsOn') { D.config.prazoFds = { dias: [5, 6, 0], abertura: D.config.prazo.abertura, fechamento: D.config.prazo.fechamento }; salvarC(); }
  else if (b.id === 'fdsOff') { delete D.config.prazoFds; salvarC(); }
  else if (Dd.fdsd !== undefined) { const f = D.config.prazoFds, d = +Dd.fdsd; if (!f) return; f.dias = f.dias.includes(d) ? f.dias.filter((x) => x !== d) : [...f.dias, d]; if (!f.dias.length) delete D.config.prazoFds; salvarC(); }
  else if (b.id === 'esvaziar') dlg(`<h3>Apagar todas as tarefas?</h3><p>Apaga as <b>${D.config.tarefas.length} tarefas</b> de abertura, durante e fechamento de <b>${esc(LOJAINFO.nome)}</b>, para você criar as desta loja do zero. As outras lojas não mudam. Pessoas, funções, rondas e prazos continuam.</p><div class="row"><button id="cn">Cancelar</button><button class="pri perigo" id="esvaziarOk">Apagar tarefas</button></div>`);
  else if (b.id === 'esvaziarOk') { D.config.tarefas = []; close(); salvarC(); }
  else if (Dd.ppz) dlg(`<h3>Zerar o PIN de ${esc(Dd.ppz)}?</h3><p>Use quando a pessoa esqueceu. No próximo toque no nome, ela cria um PIN novo. Nada do que ela marcou muda.</p><div class="row"><button id="cn">Cancelar</button><button class="pri" data-ppzok="${esc(Dd.ppz)}">Zerar PIN</button></div>`);
  else if (Dd.ppzok) { close(); await donoAcao('dono-ppin-zerar', { nome: Dd.ppzok }, 'PIN zerado'); }
  else if (b.id === 'addG') { const n = $('#novoG').value.trim(); if (!n) { $('#novoG').focus(); return; } const g = D.config.gestao = D.config.gestao || []; if (g.includes(n) || D.config.pessoas.some((p) => p.n === n)) { toast('Esse nome já existe.', true); return; } g.push(n); salvarC(); }
  else if (Dd.gdel !== undefined) { D.config.gestao.splice(+Dd.gdel, 1); salvarC(); }
  else if (b.id === 'zerar') dlg(`<h3>Zerar todos os registros?</h3><p>Apaga checklists, rondas, envios, pendências e diário de <b>${esc(D.loja ? D.loja.nome : 'esta loja')}</b>. <b>Não dá para desfazer.</b> Equipe, tarefas, prazos e PIN continuam.</p><label>Para confirmar, escreva ZERAR</label><input type="text" id="zerarTxt" autocomplete="off" autocapitalize="characters" maxlength="10"><div class="row" style="margin-top:14px"><button id="cn">Cancelar</button><button class="pri perigo" id="zerarOk">Zerar</button></div>`);
  else if (b.id === 'zerarOk') {
    const t = $('#zerarTxt').value.trim().toUpperCase(); if (t !== 'ZERAR') { toast('Escreva ZERAR para confirmar.', true); $('#zerarTxt').focus(); return; }
    close(); await donoAcao('dono-zerar', { confirma: t }, 'Registros zerados');
  }
  else if (b.id === 'reset') dlg(`<h3>Voltar ao início?</h3><p>Funções, rondas, tarefas e prazos desta loja voltam para a configuração original. As pessoas cadastradas continuam.</p><div class="row"><button id="cn">Cancelar</button><button class="pri" id="resok">Voltar</button></div>`);
  else if (b.id === 'resok') { close(); await donoAcao('dono-reset', {}, 'Configuração inicial de volta'); }
  else if (b.id === 'addL') { const nm = $('#novaLoja').value.trim(); if (!nm) return; await donoAcao('dono-lojas', { op: 'nova', nome: nm }, 'Loja criada'); }
  else if (Dd.llogo) {
    const l = D.lojas.find((x) => x.id === Dd.llogo);
    dlg(`<h3>Logo · ${esc(l.nome)}</h3><p>Aparece no lugar da letra, no topo do app desta loja. O app tira a margem e o fundo dos cantos sozinho. PNG ou JPG.</p>
    <div class="logoprev">${l.logo ? `<img src="${l.logo}" alt="">` : `<span>${esc(l.nome[0])}</span>`}</div>
    <input type="file" id="logoArq" accept="image/png,image/jpeg,image/webp" hidden data-loja-id="${l.id}">
    <div class="row" style="margin-top:14px">${l.logo ? `<button data-logodel="${l.id}">Tirar logo</button>` : '<button id="cn">Cancelar</button>'}<button class="pri" id="logoEsc">Escolher imagem</button></div>`);
  }
  else if (b.id === 'logoEsc') $('#logoArq').click();
  else if (Dd.logodel) { close(); await donoAcao('dono-logo', { id: Dd.logodel, logo: null }, 'Logo removida'); location.reload(); }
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
  else if (Dd.pzf) { if (/^\d{2}:\d{2}$/.test(e.target.value) && Cd.prazoFds) { Cd.prazoFds[Dd.pzf] = e.target.value; salvarC(false); } }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'busca') { busca = e.target.value; $('#plist').innerHTML = filtroPend(busca).map((p) => pendCard(p)).join('') || '<p class="demo">Nada encontrado.</p>'; }
});

// ---------- Navegação ----------
function go(v) {
  const r = v === 'lista' ? 'equipe' : (v !== undefined ? v : location.hash.slice(1)) || 'equipe';
  if (v !== undefined && v !== 'lista') { const alvo = '#' + (v || 'equipe'); if (location.hash !== alvo) { history.replaceState(null, '', alvo); } }
  const lista = v === 'lista' || (r === 'equipe' && cur && !$('#vList').hidden && v === undefined);
  if (!lista) VER = false;
  $('#vHome').hidden = !(r === 'equipe' && !lista); $('#vList').hidden = !lista; $('#sendBar').hidden = !lista;
  $('#vPainel').hidden = r !== 'painel' || lista; $('#vAjustes').hidden = r !== 'ajustes' || lista; $('#vPend').hidden = r !== 'pendencias' || lista; $('#vDiario').hidden = r !== 'diario' || lista;
  $('#lojaBtn').classList.toggle('dono', !!D);
  $('#nEq').className = r === 'equipe' || r === 'pendencias' || r === 'diario' || lista ? 'on' : ''; $('#nPa').className = r === 'painel' && !lista ? 'on' : ''; $('#nAj').className = r === 'ajustes' && !lista ? 'on' : '';
  const nv = $('#nav'); nv.style.setProperty('--i', r === 'painel' && !lista ? 1 : r === 'ajustes' && !lista ? 2 : 0); nv.classList.toggle('some', lista && !VER); // barra some dentro do checklist (o botão Enviar fica no lugar)
  if ((r === 'painel' || r === 'ajustes') && !D) sondarPin();
  if (lista) list(); else if (r === 'painel') painel(); else if (r === 'ajustes') ajustes(); else if (r === 'pendencias') pendencias(); else if (r === 'diario') diario(); else home();
  if (v !== undefined) scrollTo(0, 0);
}
addEventListener('hashchange', () => { if (!['equipe', 'pendencias', 'diario'].includes(location.hash.slice(1))) cur = null; go(); });

// altura da barra superior → as abas grudam logo abaixo dela
const medirTopo = () => document.documentElement.style.setProperty('--hh', document.querySelector('header').offsetHeight + 'px');
addEventListener('resize', medirTopo); requestAnimationFrame(medirTopo);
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
