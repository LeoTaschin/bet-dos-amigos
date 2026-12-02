{
'use strict';
// ===== Config =====
const SB = 'https://jirslsjllmlvlgnljxst.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImppcnNsc2psbG1sdmxnbmxqeHN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDE0NTQsImV4cCI6MjExMTcxNzQ1NH0.hV2a_pKV1L4-HK8osp3y4_Uy8Qf2ij7RZURRDkBdkBU';
const HDR = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const CATS = ['Resultado', 'Gols', 'Tempo', 'Cartões', 'Eventos', 'Jogadores'];
const POSITIONS = ['Goleiro', 'Zagueiro', 'Volante', 'Meia', 'Ala', 'Atacante'];
const PROFILES = [
  { k: 'Artilheiro', d: 'Faz boa parte dos gols', g: .45, a: .15, c: .08 },
  { k: 'Decisivo', d: 'Um dos que resolvem', g: .22, a: .12, c: .08 },
  { k: 'Garçom', d: 'Muita assistência', g: .10, a: .35, c: .08 },
  { k: 'Motorzinho', d: 'Ataca e defende', g: .11, a: .13, c: .10 },
  { k: 'Fominha', d: 'Chuta tudo, passa pouco', g: .16, a: .08, c: .08 },
  { k: 'Defensor', d: 'Quase não ataca', g: .05, a: .10, c: .10 },
  { k: 'Bagre', d: 'A bola não para no pé', g: .05, a: .05, c: .12 },
  { k: 'Esquentado', d: 'Costuma levar cartão', g: .06, a: .07, c: .30 },
  { k: 'Goleiro', d: 'Fica no gol', g: .03, a: .04, c: .04 },
  { k: 'Reserva', d: 'Começa no banco', g: .03, a: .03, c: .06 },
];
const IMG = { A: 'papa.png', B: 'tropa.png' };
const CASHOUT_FEE = 0.10;
const COLOR = { A: '#0F6B3A', B: '#C8102E' };

// ===== Estado =====
const S = {
  me: load('bet_me'), adminPin: loadS('bet_admin'),
  teams: {}, players: [], markets: [], sels: [], conflicts: [], events: [], match: { status: 'open' }, params: null,
  slip: load('bet_slip') || [], mode: 'multi', stake: 10, cat: 'Resultado', myBets: null, board: null, results: null,
  authTab: 'login', busy: false, tapConfirm: null,
  ev: { type: 'goal', half: 1, team: 'A', player: '', assist: '', own: false, color: 'yellow' },
  elencoTeam: 'A', pe: { a: 2, b: 1 }, sl: { TG: 5, A3: 2, G1T: 2, TC: 1, TC1T: 0 }, wx: null, allBets: null, openUser: null, live: null, editing: null, oddEdits: {}, oddCat: 'Resultado', oddQ: '',
};
function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function loadS(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
function saveS(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} }

// ===== API =====
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: HDR, body: JSON.stringify(args || {}) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
  if (!r.ok) throw new Error((j && (j.message || j.hint)) || 'Erro de conexão');
  return j;
}
async function get(path) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { headers: HDR });
  if (!r.ok) throw new Error('Erro de conexão');
  return r.json();
}
async function loadPublic(full) {
  const jobs = [get('match_state?select=*'), get('events?select=*&order=half.asc,minute.asc.nullslast,id.asc'), get('selections?select=*&order=sort.asc'), get('players?select=*&order=team_id.asc,sort.asc')];
  if (full) jobs.push(get('teams?select=*'), get('markets?select=*&order=sort.asc'), get('market_conflicts?select=*'), rpc('get_odds_params'));
  const r = await Promise.all(jobs);
  S.match = r[0][0] || S.match; S.events = r[1]; S.sels = r[2]; S.players = r[3];
  if (full) { r[4].forEach(t => S.teams[t.id] = t); S.markets = r[5]; S.conflicts = r[6]; S.params = r[7]; }
}

// ===== Utils =====
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fo = n => Number(n).toFixed(2).replace('.', ',');
const fm = n => { const v = Math.round(Number(n) * 100) / 100; return (Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',')); };
const mkt = id => S.markets.find(m => m.id === id) || {};
const sel = id => S.sels.find(s => s.id === id);
const ply = id => S.players.find(p => p.id === id);
const pname = p => p ? (p.name || p.slot) : '';
const tshort = id => id === 'A' ? "Papa John's" : 'Tropa do K';
function selLabel(s) {
  if (!s) return '';
  if (s.player_id) { const p = ply(s.player_id); return `${tshort(p.team_id)} – ${pname(p)}`; }
  return s.label;
}
function score() {
  const g = S.events.filter(e => e.type === 'goal');
  const c = (t, h) => g.filter(e => e.team_id === t && (!h || e.half === h)).length;
  return { a: c('A'), b: c('B'), ha: c('A', 1), hb: c('B', 1) };
}
function toast(msg, bad) {
  const t = document.getElementById('toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.className = '', 2800);
}
const ICON = {
  coin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#E9B949" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.5h4.5a2 2 0 0 1 0 4H10a2 2 0 0 0 0 4h4.5"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8FA3C7" stroke-width="2" style="flex:none;margin-top:1px" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/></svg>',
  warn: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF5A66" stroke-width="2.2" style="flex:none" aria-hidden="true"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17v.5"/></svg>',
  lock: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FF8A94" stroke-width="2" style="flex:none" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  mk: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/></svg>',
  bets: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  cup: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/></svg>',
  crown: '<svg width="30" height="22" viewBox="0 0 30 22" fill="#E9B949" aria-hidden="true"><path d="M2 20h26L26 6l-6 6-5-10-5 10-6-6z"/></svg>',
};

// ===== Regras de combinação (espelham o banco) =====
function slipError(ids) {
  const ss = ids.map(sel).filter(Boolean);
  if (S.mode === 'multi' && ss.length > 1) {
    const cnt = {};
    for (const s of ss) { if (mkt(s.market_id).exclusive) { cnt[s.market_id] = (cnt[s.market_id] || 0) + 1; if (cnt[s.market_id] > 1) return { bad: [s.id], msg: `Duas opções de <b>${esc(mkt(s.market_id).name)}</b> não vão na mesma múltipla.` }; } }
    for (const x of ss) for (const y of ss) {
      if (x.market_id !== y.market_id && S.conflicts.some(c => c.a === x.market_id && c.b === y.market_id))
        return { bad: [y.id], msg: `<b>${esc(mkt(x.market_id).name)}</b> não combina com <b>${esc(mkt(y.market_id).name)}</b> na mesma múltipla. Remova uma das duas.` };
    }
    if ((ids.includes('PG-A') && ids.includes('RES-A')) || (ids.includes('PG-B') && ids.includes('RES-B')))
      return { bad: [ids.includes('PG-A') ? 'PG-A' : 'PG-B'], msg: 'Primeiro gol e vitória do <b>mesmo time</b> não vão na mesma múltipla.' };
    if (ss.length > (S.params ? S.params.max_legs : 5)) return { bad: [], msg: `Máximo de <b>${S.params.max_legs}</b> seleções na múltipla.` };
  }
  if (ids.includes('BRIGA-S') && Number(String(S.stake).replace(',', '.')) > 10) return { bad: ['BRIGA-S'], msg: 'Aposta no <b>Sim da briga</b>: no máximo <b>10 moedas</b>.' };
  return null;
}
function slipOdd(ids) {
  const p = ids.map(sel).filter(Boolean).reduce((a, s) => a * Number(s.odd), 1);
  return Math.round(p * 100) / 100;
}
function slipReturn(ids, stake) {
  if (S.mode === 'single') return ids.map(sel).filter(Boolean).reduce((a, s) => a + stake * Number(s.odd), 0);
  const o = slipOdd(ids), cap = ids.length > 1 && S.params ? Math.min(o, S.params.max_multi_mult) : o;
  return stake * cap;
}

// ===== Componentes =====
function topbar() {
  return `<header class="top"><div><h1>BET DOS AMIGOS</h1><small>Olá, ${esc(S.me.name)}</small></div>
  <div style="display:flex;gap:8px;align-items:center"><a href="#regras" class="iconbtn round" aria-label="Como funciona">?</a>
  <span class="coins">${ICON.coin}<b>${fm(S.me.balance)}</b><span>moedas</span></span></div></header>`;
}
function pagehead(title, back, sub) {
  return `<header class="pagehead"><a href="#${back}" class="iconbtn" aria-label="Voltar">${ICON.back}</a><h1>${title}${sub ? `<small>${sub}</small>` : ''}</h1></header>`;
}
function hero(withScore) {
  const sc = score(), st = S.match.status;
  const mid = withScore ? `<span class="score">${sc.a}<i> : </i>${sc.b}</span>` : `<span class="v">VS</span><small>Qua 02/12<br>19h00</small>`;
  const lt = liveTag();
  const status = lt && st === 'locked' ? `<span class="live">${lt}</span>` : S.match.cancelled ? '<span class="dot" style="color:#7FB8E8">Cancelado (chuva)</span>' : st === 'open' ? '<span class="dot" style="color:var(--ok)">Apostas abertas</span>' : st === 'locked' ? '<span class="live">AO VIVO</span>' : '<span class="dot" style="color:var(--mut2)">Encerrado</span>';
  return `<section class="hero"><div class="stripe"><i></i><i></i></div>
   <div class="vs"><div class="team"><img src="papa.png" alt="Escudo Papa John's Autopeças"><span>PAPA JOHN'S</span></div>
   <div class="mid">${mid}</div>
   <div class="team"><img src="tropa.png" alt="Escudo Tropa do K"><span>TROPA DO K</span></div></div>
   <div class="herofoot"><span>${withScore ? `Intervalo ${sc.ha} : ${sc.hb}` : 'Campo perto da Rádio'}</span>${status}</div></section>`;
}
function dock(active, showSlip) {
  const n = S.slip.length;
  const bar = showSlip && n && S.match.status === 'open' ? `<button class="slipbar" data-act="openslip" aria-haspopup="dialog"><span style="display:flex;align-items:center;gap:10px"><span class="n">${n}</span><span style="display:flex;flex-direction:column;line-height:1.15;text-align:left"><b style="font-size:15px">Boletim</b><span style="font-size:12px;font-weight:600">${n > 1 ? 'Múltipla · odd ' + fo(slipOdd(S.slip)) : 'Simples · odd ' + fo(slipOdd(S.slip))}</span></span></span><b style="font-size:14px">Abrir ↑</b></button>` : '';
  const a = (h, ic, t) => `<a href="#${h}" class="${active === h ? 'on' : ''}">${ic}${t}</a>`;
  return `<div class="dock">${bar}<nav class="nav" aria-label="Navegação">${a('mercados', ICON.mk, 'Mercados')}${a('apostas', ICON.bets, 'Minhas apostas')}${a('ranking', ICON.cup, 'Ranking')}</nav></div>`;
}
function oddBtn(s, cls) {
  const on = S.slip.includes(s.id) ? ' on' : '', dis = S.match.status !== 'open' ? ' disabled' : '';
  return `<button class="${cls || 'odd'}${on}" data-act="pick" data-id="${esc(s.id)}"${dis} aria-pressed="${!!on}"><small>${esc(s.label)}</small><b>${fo(s.odd)}</b></button>`;
}

// ===== Telas =====
function vLogin() {
  const t = S.authTab;
  return `<div class="stripe"><i></i><i></i></div>
  <section style="display:flex;flex-direction:column;align-items:center;padding:40px 24px 8px;gap:14px;text-align:center">
    <div style="display:flex;align-items:center;gap:6px"><img src="papa.png" alt="Escudo Papa John's" style="width:110px;height:110px;object-fit:contain"><span class="anton" style="font-size:32px;color:var(--gold)">×</span><img src="tropa.png" alt="Escudo Tropa do K" style="width:110px;height:110px;object-fit:contain"></div>
    <h1 class="anton" style="margin:6px 0 0;font-size:44px;line-height:1">BET DOS AMIGOS</h1>
    <p style="margin:0;font-size:14px;color:var(--mut)">Papa John's Autopeças × Tropa do K<br>Quarta, 02/12 · 19h00 · Campo perto da Rádio</p>
  </section>
  <form id="auth" style="display:flex;flex-direction:column;gap:16px;padding:24px">
    <div class="seg" role="tablist"><button type="button" class="${t === 'login' ? 'on' : ''}" data-act="authtab" data-v="login">Entrar</button><button type="button" class="${t === 'new' ? 'on' : ''}" data-act="authtab" data-v="new">Criar conta</button></div>
    <label class="field"><span class="lb">SEU NOME</span><input class="in" name="name" autocomplete="username" maxlength="20" required></label>
    <label class="field"><span class="lb">PIN (4 A 6 NÚMEROS)</span><input class="in" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="current-password" required style="letter-spacing:6px"></label>
    <button class="btn" ${S.busy ? 'disabled' : ''}>${t === 'login' ? 'Entrar na bet' : 'Criar e entrar'}</button>
  </form>
  <div class="gold" style="margin:0 24px">${ICON.coin.replace('16', '28').replace('16', '28')}<span>Todo mundo começa com <b style="color:var(--gold)">100 moedas</b>. Apostas só até o apito inicial.</span></div>
  <p class="note" style="text-align:center;margin-top:24px">Moedas fictícias, só pela resenha.</p>`;
}

function vMercados() {
  loadWeather();
  if (S.match.status === 'settled') return vResultado();
  if (S.match.status === 'locked') return vAoVivo();
  const chips = CATS.map(c => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="cat" data-v="${c}">${c}</button>`).join('');
  let body;
  if (S.cat === 'Jogadores') {
    body = `<p class="note">Gol contra não conta. Dá para combinar jogadores diferentes na mesma múltipla.</p>` + ['A', 'B'].map(t => playerTable(t)).join('');
  } else {
    body = '<div class="list">' + (S.cat === 'Eventos' ? eventsCard() : '') + S.markets.filter(m => m.category === S.cat && !(S.cat === 'Eventos' && (EVENT_MARKETS[m.id] || m.id === 'BRIGA'))).map(m => {
      if (m.id === 'JOGO') return rainCard() + fightCard();
      if (m.id === 'PE') return scoreBuilder(m);
      if (SLIDERS[m.id]) return sliderMarket(m);
      if (m.id === 'CV') return `<div class="card"><div class="mk"><h3>Cartão vermelho</h3><span>Direto ou 2º amarelo, de qualquer time</span></div>${lineHead(['SIM', '', 'NÃO'])}${lineRow(sel('CV-S'), sel('CV-N'), 'Vermelho', 'vai ter?')}</div>`;
      if (LINE_MARKETS[m.id]) return lineMarket(m);
      if (m.id === 'IF') return htftMatrix(m);
      if (m.id === 'MV') return marginMarket(m);
      const ss = S.sels.filter(s => s.market_id === m.id);
      const cols = ss.length === 2 || ss.length === 4 || ss.length === 8 ? 'g2' : 'g3';
      return `<div class="card"><div class="mk"><h3>${esc(m.name)}</h3><span>${esc(m.rule || '')}</span></div><div class="${cols}">${ss.map(s => oddBtn(s)).join('')}</div></div>`;
    }).join('') + '</div>';
  }
  return topbar() + hero(false) + `<nav class="chips" aria-label="Categorias">${chips}</nav>` + body + dock('mercados', true);
}
const ouRows = ss => groupBy(ss, s => s.id.split('-')[1].slice(1), s => s.id.split('-')[1][0] === 'O');
const lineMid = unit => k => [(Number(k) / 10).toFixed(1).replace('.', ','), unit];
const LINE_MARKETS = {
  TG: { cols: ['MAIS DE', 'GOLS', 'MENOS DE'], rows: ouRows, mid: lineMid('gols') },
  G1T: { cols: ['MAIS DE', '1º TEMPO', 'MENOS DE'], rows: ouRows, mid: lineMid('gols no 1º tempo') },
  TC: { cols: ['MAIS DE', 'CARTÕES', 'MENOS DE'], rows: ouRows, mid: lineMid('cartões') },
  A3: { cols: ['SIM', '', 'NÃO'], rows: ss => groupBy(ss, s => s.id.split('-')[0].slice(1), s => s.id.endsWith('-S')), mid: k => [k === '1' ? 'Ambos marcam' : `Ambos ${k}+`, k === '1' ? '1+ gol cada' : `${k}+ gols cada`] },
  PG: { cols: ["PAPA JOHN'S", '', 'TROPA DO K'], rows: ss => [{ k: '1', l: ss.find(s => s.id === 'PG-A'), r: ss.find(s => s.id === 'PG-B') }], mid: () => ['1º gol', 'quem abre o placar'] },
};
const EVENT_MARKETS = { PEN: ['Pênalti', 'convertido ou não'], GC: ['Gol contra', 'pelo menos 1'] };
function groupBy(ss, keyOf, isLeft) {
  const g = {};
  for (const s of ss) { const k = keyOf(s); (g[k] = g[k] || {})[isLeft(s) ? 'l' : 'r'] = s; }
  return Object.keys(g).sort((a, b) => a - b).map(k => ({ k, ...g[k] }));
}
function lineRow(l, r, big, small) {
  const dis = S.match.status !== 'open';
  const btn = s => s ? `<button class="odd ${S.slip.includes(s.id) ? 'on' : ''}" data-act="pick" data-id="${s.id}" ${dis ? 'disabled' : ''} aria-pressed="${S.slip.includes(s.id)}" aria-label="${esc(s.label)}"><b>${fo(s.odd)}</b></button>` : '<span></span>';
  const short = big.length < 5;
  return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 112px minmax(0,1fr);gap:8px;align-items:center">${btn(l)}<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:54px;border-radius:12px;background:#121215;border:1px dashed var(--line2);text-align:center;padding:4px"><span class="${short ? 'anton' : ''}" style="${short ? 'font-size:22px;line-height:1' : 'font-size:13px;font-weight:800;line-height:1.15'}">${esc(big)}</span><span style="font-size:10px;color:var(--mut2);margin-top:2px;line-height:1.2">${esc(small)}</span></div>${btn(r)}</div>`;
}
function lineHead(cols) {
  return `<div style="display:grid;grid-template-columns:minmax(0,1fr) 112px minmax(0,1fr);gap:8px;font:700 10px Inter,sans-serif;color:var(--mut2);letter-spacing:.5px;text-align:center"><span>${cols[0]}</span><span>${cols[1]}</span><span>${cols[2]}</span></div>`;
}
function lineMarket(m) {
  const cfg = LINE_MARKETS[m.id], ss = S.sels.filter(s => s.market_id === m.id);
  const rows = cfg.rows(ss).map(r => { const [big, small] = cfg.mid(r.k); return lineRow(r.l, r.r, big, small); }).join('');
  return `<div class="card"><div class="mk"><h3>${esc(m.name)}</h3><span>${esc(m.rule || '')}</span></div>${lineHead(cfg.cols)}${rows}</div>`;
}
function fightCard() {
  const dis = S.match.status !== 'open', m = mkt('BRIGA');
  if (!m.id) return '';
  const btn = (id, word) => { const s = sel(id); if (!s) return ''; const on = S.slip.includes(id); return `<button class="odd ${on ? 'on' : ''}" data-act="pick" data-id="${id}" ${dis ? 'disabled' : ''} aria-pressed="${on}"><small>${word}</small><b>${fo(s.odd)}</b></button>`; };
  const fight = S.events.some(e => e.type === 'fight');
  return `<div class="card" style="border:1.5px solid #6B2128;background:linear-gradient(180deg,#1C1012,#16161A 60%)">
    <div class="mk"><h3>Vai ter briga?</h3><span style="color:#FF8A94;font-weight:700">Clima quente em campo</span></div>
    <div style="display:flex;align-items:center;gap:12px">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#FF6B5A" stroke-width="2" aria-hidden="true"><path d="M12 2c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/></svg>
      <div style="flex:1;display:flex;flex-direction:column;gap:6px"><span style="font-size:13px;color:var(--mut);line-height:1.4">Tem história mal resolvida entre os times. Vale confusão ou empurra-empurra que faça o juiz parar o jogo.</span>
        <div style="display:flex;align-items:center;gap:8px"><span style="font-size:11px;color:var(--mut2);font-weight:700">TENSÃO</span><div style="flex:1;height:8px;border-radius:99px;background:#26262C;overflow:hidden"><div style="width:${fight ? 100 : 72}%;height:100%;border-radius:99px;background:linear-gradient(90deg,#E9B949,#FF5A3D)"></div></div><span style="font-size:11px;color:#FF8A94;font-weight:800">${fight ? 'ROLOU' : 'ALTA'}</span></div></div>
    </div>
    <div class="g2">${btn('BRIGA-S', 'Sim, vai ter briga')}${btn('BRIGA-N', 'Não, jogo tranquilo')}</div>
    <p style="margin:0;font-size:11px;color:var(--dim);line-height:1.4">Aposta no Sim: no máximo 10 moedas, para ninguém arrumar confusão por aposta. Quem decide se teve briga é o admin.</p></div>`;
}
function eventsCard() {
  const rows = Object.entries(EVENT_MARKETS).map(([id, [big, small]]) => lineRow(sel(id + '-S'), sel(id + '-N'), big, small)).join('');
  return `<div class="card"><div class="mk"><h3>Vai ter no jogo?</h3><span>Pênalti e gol contra, de qualquer time</span></div>${lineHead(['SIM', '', 'NÃO'])}${rows}</div>`;
}
function marginMarket(m) {
  const rows = [['1', 'por 1', 'gol de diferença'], ['2', 'por 2', 'gols de diferença'], ['3', 'por 3+', 'gols ou mais']]
    .map(([k, big, small]) => lineRow(sel('MV-A' + k), sel('MV-B' + k), big, small)).join('');
  const x = sel('MV-X'), on = x && S.slip.includes(x.id), dis = S.match.status !== 'open';
  const head = `<div style="display:grid;grid-template-columns:minmax(0,1fr) 112px minmax(0,1fr);gap:8px;align-items:center;text-align:center">
    <span style="display:flex;align-items:center;justify-content:center;gap:6px;font:700 10px Inter,sans-serif;color:var(--mut2);letter-spacing:.5px"><img src="papa.png" alt="" style="width:22px;height:22px;object-fit:contain">VENCE</span>
    <span style="font:700 10px Inter,sans-serif;color:var(--mut2);letter-spacing:.5px">DIFERENÇA</span>
    <span style="display:flex;align-items:center;justify-content:center;gap:6px;font:700 10px Inter,sans-serif;color:var(--mut2);letter-spacing:.5px">VENCE<img src="tropa.png" alt="" style="width:22px;height:22px;object-fit:contain"></span></div>`;
  return `<div class="card"><div class="mk"><h3>Margem de vitória</h3><span>Quem vence e por quanto</span></div>${head}${rows}
    ${x ? `<button class="odd ${on ? 'on' : ''}" data-act="pick" data-id="${x.id}" ${dis ? 'disabled' : ''} aria-pressed="${on}" style="flex-direction:row;justify-content:space-between;padding:0 16px;min-height:48px"><small style="font-size:13px;font-weight:700;color:inherit">Empate</small><b>${fo(x.odd)}</b></button>` : ''}</div>`;
}
function htftMatrix(m) {
  const dis = S.match.status !== 'open';
  const lab = k => k === 'X' ? '<span class="anton" style="font-size:15px;color:var(--mut)">EMP</span>' : `<img src="${IMG[k]}" alt="${tshort(k)}" style="width:30px;height:30px;object-fit:contain">`;
  const name = k => k === 'X' ? 'Empate' : tshort(k);
  const head = ['A', 'X', 'B'].map(k => `<div style="display:flex;justify-content:center">${lab(k)}</div>`).join('');
  const rows = ['A', 'X', 'B'].map(h => `<div style="display:flex;align-items:center;justify-content:center">${lab(h)}</div>` + ['A', 'X', 'B'].map(f => {
    const s = sel(`IF-${h}-${f}`); if (!s) return '<span></span>';
    const on = S.slip.includes(s.id);
    return `<button class="o ${on ? 'on' : ''}" style="height:48px;font-size:15px;${h === f ? '' : 'opacity:.92'}" data-act="pick" data-id="${s.id}" ${dis ? 'disabled' : ''} aria-pressed="${on}" aria-label="Intervalo ${name(h)}, final ${name(f)}">${fo(s.odd)}</button>`;
  }).join('')).join('');
  return `<div class="card"><div class="mk"><h3>Intervalo / Final</h3><span>Acerte os dois</span></div>
    <div style="display:grid;grid-template-columns:56px repeat(3,minmax(0,1fr));gap:8px;align-items:center">
      <span></span><span style="grid-column:span 3;text-align:center;font:700 10px Inter,sans-serif;color:var(--mut2);letter-spacing:.5px">RESULTADO FINAL</span>
      <span style="font:700 10px Inter,sans-serif;color:var(--mut2);letter-spacing:.5px;line-height:1.2;text-align:center">INTER-<br>VALO</span>${head}
      ${rows}
    </div></div>`;
}
const SLIDERS = {
  TG: { min: 0, max: 11, id: (i, l) => `TG-${l ? 'O' : 'U'}${i}5`, of: id => +id.slice(4, -1), big: i => `${i},5`, small: () => 'gols no jogo', bl: i => `Mais de ${i},5`, br: i => `Menos de ${i},5`, ends: ['0,5', '11,5'] },
  G1T: { min: 0, max: 6, id: (i, l) => `G1T-${l ? 'O' : 'U'}${i}5`, of: id => +id.slice(5, -1), big: i => `${i},5`, small: () => 'gols no 1º tempo', bl: i => `Mais de ${i},5`, br: i => `Menos de ${i},5`, ends: ['0,5', '6,5'] },
  TC: { min: 0, max: 6, id: (i, l) => `TC-${l ? 'O' : 'U'}${i}5`, of: id => +id.slice(4, -1), big: i => `${i},5`, small: () => 'cartões no jogo', bl: i => `Mais de ${i},5`, br: i => `Menos de ${i},5`, ends: ['0,5', '6,5'] },
  TC1T: { min: 0, max: 4, id: (i, l) => `TC1T-${l ? 'O' : 'U'}${i}5`, of: id => +id.slice(6, -1), big: i => `${i},5`, small: () => 'cartões no 1º tempo', bl: i => `Mais de ${i},5`, br: i => `Menos de ${i},5`, ends: ['0,5', '4,5'] },
  A3: { min: 1, max: 5, id: (i, l) => `A${i}-${l ? 'S' : 'N'}`, of: id => +id.split('-')[0].slice(1), big: i => `${i}+`, small: i => i === 1 ? 'gol de cada time' : 'gols de cada time', bl: i => i === 1 ? 'Sim, os dois marcam' : `Sim, os dois fazem ${i}+`, br: () => 'Não', ends: ['1+', '5+'] },
};
function sliderMarket(m) {
  const c = SLIDERS[m.id], inSlip = S.slip.find(x => sel(x) && sel(x).market_id === m.id);
  if (inSlip) S.sl[m.id] = c.of(inSlip);
  const i = S.sl[m.id], dis = S.match.status !== 'open';
  const btn = (left) => { const s = sel(c.id(i, left)); const on = s && S.slip.includes(s.id);
    return `<button class="odd ${on ? 'on' : ''}" data-act="pick" data-id="${s ? s.id : ''}" data-side="${left ? 'l' : 'r'}" ${dis || !s ? 'disabled' : ''} aria-pressed="${!!on}"><small>${esc(left ? c.bl(i) : c.br(i))}</small><b>${s ? fo(s.odd) : '—'}</b></button>`; };
  return `<div class="card" data-slider="${m.id}"><div class="mk"><h3>${esc(m.name)}</h3><span>${esc(m.rule || '')}</span></div>
    <div style="display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 0 2px"><span class="anton" data-slv style="font-size:44px;line-height:1">${c.big(i)}</span><span data-sls style="font-size:12px;color:var(--mut2)">${c.small(i)}</span></div>
    <div style="display:flex;align-items:center;gap:10px">
      <button class="qk" style="flex:none;width:44px;font-size:22px" data-act="slstep" data-m="${m.id}" data-d="-1" aria-label="Diminuir">−</button>
      <div style="flex:1;display:flex;flex-direction:column"><input type="range" min="${c.min}" max="${c.max}" step="1" value="${i}" data-sl="${m.id}" aria-label="${esc(m.name)}"><div style="display:flex;justify-content:space-between;font-size:10px;color:var(--dim)"><span>${c.ends[0]}</span><span>${c.ends[1]}</span></div></div>
      <button class="qk" style="flex:none;width:44px;font-size:22px" data-act="slstep" data-m="${m.id}" data-d="1" aria-label="Aumentar">+</button>
    </div>
    <div class="g2">${btn(true)}${btn(false)}</div></div>`;
}
function setSlider(mid, v, full) {
  const c = SLIDERS[mid]; v = Math.max(c.min, Math.min(c.max, v));
  const had = S.slip.find(x => sel(x) && sel(x).market_id === mid);
  let side = null; if (had) side = had === c.id(c.of(had), true);
  S.sl[mid] = v;
  if (had) { S.slip = S.slip.filter(x => x !== had); S.slip.push(c.id(v, side)); save('bet_slip', S.slip); }
  if (full) return render();
  // atualiza só o card, sem recriar o slider que está sendo arrastado
  const card = document.querySelector(`[data-slider="${mid}"]`); if (!card) return;
  card.querySelector('[data-slv]').textContent = c.big(v); card.querySelector('[data-sls]').textContent = c.small(v);
  card.querySelectorAll('button[data-side]').forEach(b => { const l = b.dataset.side === 'l', s = sel(c.id(v, l)), on = s && S.slip.includes(s.id);
    b.dataset.id = s ? s.id : ''; b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', !!on); b.querySelector('small').textContent = l ? c.bl(v) : c.br(v); b.querySelector('b').textContent = s ? fo(s.odd) : '—'; });
  clearTimeout(setSlider.t); setSlider.t = setTimeout(() => { const bar = document.querySelector('.slipbar'); if (bar && had) render(); }, 400);
}
// ===== Clima em Birigui (Open-Meteo, sem chave) =====
const WX_URL = 'https://api.open-meteo.com/v1/forecast?latitude=-21.2886&longitude=-50.3400&current=temperature_2m,weather_code,precipitation&hourly=precipitation_probability,precipitation,weather_code,temperature_2m&timezone=America%2FSao_Paulo&forecast_days=2';
const WX_TXT = c => c === 0 ? 'Céu limpo' : c <= 2 ? 'Poucas nuvens' : c === 3 ? 'Nublado' : c <= 48 ? 'Neblina' : c <= 57 ? 'Garoa' : c <= 67 ? 'Chuva' : c <= 77 ? 'Neve' : c <= 82 ? 'Pancadas de chuva' : 'Tempestade';
const WX_ICON = c => c >= 51 ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#7FB8E8" stroke-width="2" aria-hidden="true"><path d="M7 15a4 4 0 0 1-.6-8 5.5 5.5 0 0 1 10.6 1.5A3.5 3.5 0 0 1 17 15z"/><path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2"/></svg>' : c >= 3 ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#B8BFCC" stroke-width="2" aria-hidden="true"><path d="M7 18a4 4 0 0 1-.6-8 5.5 5.5 0 0 1 10.6 1.5A3.5 3.5 0 0 1 17 18z"/></svg>' : '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#E9B949" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
async function loadWeather() {
  if (S.wx && Date.now() - S.wx.at < 10 * 60 * 1000) return;
  try {
    const d = await (await fetch(WX_URL)).json();
    const day = '2026-12-02', hrs = [17, 18, 19, 20, 21].map(h => { const i = d.hourly.time.indexOf(`${day}T${String(h).padStart(2, '0')}:00`); return i < 0 ? null : { h, p: d.hourly.precipitation_probability[i], mm: d.hourly.precipitation[i], c: d.hourly.weather_code[i], t: d.hourly.temperature_2m[i] }; }).filter(Boolean);
    S.wx = { at: Date.now(), now: d.current, hrs };
    if (route() === 'mercados' && S.cat === 'Resultado' && !(document.activeElement && document.activeElement.tagName === 'INPUT')) render();
  } catch (e) { S.wx = { at: Date.now(), err: true }; }
}
function rainCard() {
  const W = S.wx, dis = S.match.status !== 'open';
  let wx = '<p style="margin:0;font-size:12px;color:var(--mut2)">Carregando a previsão…</p>';
  if (W && W.err) wx = '<p style="margin:0;font-size:12px;color:var(--mut2)">Não deu para carregar a previsão agora.</p>';
  else if (W && W.now) {
    const at19 = W.hrs.find(x => x.h === 19), maxP = Math.max(0, ...W.hrs.map(x => x.p || 0));
    wx = `<div style="display:flex;align-items:center;gap:12px">${WX_ICON(W.now.weather_code)}<div style="flex:1;display:flex;flex-direction:column"><b style="font-size:15px">${Math.round(W.now.temperature_2m)}° · ${WX_TXT(W.now.weather_code)}</b><span style="font-size:12px;color:var(--mut2)">Agora em Birigui</span></div>
      <div style="text-align:right;display:flex;flex-direction:column"><b style="font-size:15px;color:${maxP >= 50 ? '#7FB8E8' : 'var(--ink)'}">${maxP}%</b><span style="font-size:11px;color:var(--mut2)">chuva 17h–21h</span></div></div>
      <div style="display:grid;grid-template-columns:repeat(${W.hrs.length},minmax(0,1fr));gap:6px">${W.hrs.map(x => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 2px;border-radius:12px;background:${x.h === 19 ? 'var(--goldbg)' : '#121215'};border:1px solid ${x.h === 19 ? 'var(--goldln)' : 'var(--line)'}"><span style="font-size:11px;font-weight:700;color:${x.h === 19 ? 'var(--gold)' : 'var(--mut2)'}">${x.h}h</span><div style="width:100%;height:32px;display:flex;align-items:flex-end;justify-content:center"><div style="width:10px;height:${Math.max(3, x.p * .32)}px;border-radius:3px;background:#7FB8E8"></div></div><span style="font-size:12px;font-weight:700">${x.p}%</span><span style="font-size:10px;color:var(--mut2)">${Math.round(x.t)}°</span></div>`).join('')}</div>
      ${at19 ? `<p style="margin:0;font-size:12px;color:var(--mut)">No apito (19h): <b style="color:var(--ink)">${WX_TXT(at19.c).toLowerCase()}</b>, ${at19.p}% de chance de chuva${at19.mm ? `, ${String(at19.mm).replace('.', ',')} mm` : ''}.</p>` : ''}`;
  }
  const btn = (id, word) => { const s = sel(id); if (!s) return ''; const on = S.slip.includes(id); return `<button class="odd ${on ? 'on' : ''}" data-act="pick" data-id="${id}" ${dis ? 'disabled' : ''} aria-pressed="${on}"><small>${word}</small><b>${fo(s.odd)}</b></button>`; };
  return `<div class="card" style="border:1.5px solid var(--goldln);background:linear-gradient(180deg,#17150E,#16161A 60%)">
    <div class="mk"><h3>Vai ter jogo?</h3><span>Previsão em Birigui</span></div>
    ${wx}
    <div class="g2">${btn('JOGO-S', 'Sim, vai ter jogo')}${btn('JOGO-N', 'Não, cancela pela chuva')}</div>
    <p style="margin:0;font-size:11px;color:var(--dim);line-height:1.4">Se cancelar, o "Não" paga e as outras apostas são devolvidas. Fonte: Open-Meteo.</p></div>`;
}
function scoreBuilder(m) {
  const inSlip = S.slip.find(id => id.startsWith('PE-'));
  if (inSlip) { const [, a, b] = inSlip.split('-'); S.pe = { a: +a, b: +b }; }
  const id = `PE-${S.pe.a}-${S.pe.b}`, s = sel(id), on = S.slip.includes(id), dis = S.match.status !== 'open';
  const ctl = (t, n) => `<div style="display:flex;align-items:center;gap:8px">
    <button class="qk" style="flex:none;width:44px;font-size:22px" data-act="pe" data-t="${t}" data-d="-1" ${n <= 0 || dis ? 'disabled' : ''} aria-label="Menos um gol ${tshort(t)}">−</button>
    <span class="anton" style="width:40px;text-align:center;font-size:40px;line-height:1">${n}</span>
    <button class="qk" style="flex:none;width:44px;font-size:22px" data-act="pe" data-t="${t}" data-d="1" ${n >= 9 || dis ? 'disabled' : ''} aria-label="Mais um gol ${tshort(t)}">+</button></div>`;
  const top = S.sels.filter(x => x.market_id === 'PE').sort((x, y) => x.odd - y.odd).slice(0, 6);
  return `<div class="card"><div class="mk"><h3>${esc(m.name)}</h3><span>Monte o placar com + e −</span></div>
    <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px">
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px"><img src="papa.png" alt="" style="width:44px;height:44px;object-fit:contain"><span style="font-size:11px;font-weight:700;color:var(--mut)">PAPA JOHN'S</span>${ctl('a', S.pe.a)}</div>
      <span class="anton" style="font-size:22px;color:#5F5D66">x</span>
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px"><img src="tropa.png" alt="" style="width:44px;height:44px;object-fit:contain"><span style="font-size:11px;font-weight:700;color:var(--mut)">TROPA DO K</span>${ctl('b', S.pe.b)}</div>
    </div>
    <button class="odd ${on ? 'on' : ''}" data-act="pick" data-id="${id}" ${dis || !s ? 'disabled' : ''} style="flex-direction:row;justify-content:space-between;padding:0 16px;min-height:56px" aria-pressed="${on}">
      <small style="font-size:14px;font-weight:700;color:inherit">${on ? '✓ No boletim · ' : ''}${S.pe.a} x ${S.pe.b}</small><b style="font-size:20px">${s ? fo(s.odd) : '—'}</b></button>
    <div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:11px;color:var(--mut2);font-weight:600">MAIS PROVÁVEIS</span>
      <div style="display:flex;gap:6px;overflow-x:auto;scrollbar-width:none">${top.map(x => { const [, a, b] = x.id.split('-'); return `<button class="chip" style="height:34px;padding:0 10px;font-size:12px" data-act="peset" data-a="${a}" data-b="${b}">${a} x ${b} · <b style="color:var(--gold)">${fo(x.odd)}</b></button>`; }).join('')}</div></div>
  </div>`;
}
function playerTable(t) {
  const rows = S.players.filter(p => p.team_id === t).map(p => {
    const b = k => { const s = sel(`${k}-${p.id}`); return s ? `<button class="o ${S.slip.includes(s.id) ? 'on' : ''}" data-act="pick" data-id="${s.id}" ${S.match.status !== 'open' ? 'disabled' : ''} aria-label="${esc(pname(p))} ${k === 'MG' ? 'marca gol' : k === 'AS' ? 'dá assistência' : 'leva cartão'}">${fo(s.odd)}</button>` : '<span></span>'; };
    const n = p.shirt || (p.position === 'Goleiro' ? 'GK' : p.sort + 1);
    return `<div class="pr"><div class="nm"><span class="nb" style="background:${COLOR[t]}">${esc(n)}</span><span class="tt"><b>${esc(pname(p))}</b><span>${esc(p.name ? p.slot + ' · ' + (p.position || '') : p.position || '')}</span></span></div>${b('MG')}${b('AS')}${b('CT')}</div>`;
  }).join('');
  return `<section class="ptab"><div class="th"><img src="${IMG[t]}" alt=""><h3>${t === 'A' ? "PAPA JOHN'S" : 'TROPA DO K'}</h3></div><div class="pr hd"><span>JOGADOR</span><span>GOL</span><span>ASSIST.</span><span>CARTÃO</span></div>${rows}</section>`;
}
function evLine(e) {
  const p = ply(e.player_id), a = ply(e.assist_player_id);
  let icon, txt;
  if (e.type === 'goal') { icon = `<span class="ball" style="background:${COLOR[e.team_id]}"></span>`; txt = e.own_goal ? `<b>Gol ${e.team_id === 'A' ? 'PJ' : 'TK'}</b> · gol contra de ${esc(pname(p))}` : `<b>Gol ${e.team_id === 'A' ? 'PJ' : 'TK'}</b> · ${esc(pname(p) || '—')}${a ? ` <span style="color:var(--mut2)">(ass. ${esc(pname(a))})</span>` : ''}`; }
  else if (e.type === 'card') { icon = `<span class="${e.card_color === 'red' ? 'rc' : 'yc'}"></span>`; txt = `<b>${e.card_color === 'red' ? 'Vermelho' : 'Amarelo'}</b> · ${e.team_id === 'A' ? 'PJ' : 'TK'} ${esc(pname(p))}`; }
  else if (e.type === 'fight') { icon = '<span class="ball" style="background:#FF5A3D"></span>'; txt = `<b>Briga</b>${e.team_id ? ' · começou ' + tshort(e.team_id) : ''}`; }
  else { icon = '<span class="ball" style="background:#fff"></span>'; txt = `<b>Pênalti</b> para ${tshort(e.team_id)}`; }
  return `<span class="h" style="width:auto;min-width:26px">${e.minute != null ? minLabel(e.minute) : e.half + 'º'}</span>${icon}<span style="flex:1">${txt}</span>`;
}
function vAoVivo() {
  const evs = [...S.events].reverse();
  const pend = S.myBets ? S.myBets.bets.filter(b => b.status === 'pending') : [];
  return topbar() + hero(true) + `
  <div class="err" style="margin:12px 14px 0;background:#1A1416;border-color:#3A2226">${ICON.lock}<span><b>Apostas encerradas.</b> Fecharam no apito inicial. Agora é torcer.</span></div>
  <div class="list">
    <div class="card"><h3>Lances</h3>${evs.length ? evs.map(e => `<div class="ev">${evLine(e)}</div>`).join('') : '<p class="note" style="margin:0">Nenhum lance ainda.</p>'}</div>
    <div class="card"><div class="mk"><h3>Suas apostas em jogo</h3><a href="#apostas" style="font-size:12px;font-weight:600;text-decoration:none">Ver todas</a></div>
      ${pend.length ? pend.map(b => `<div class="ln"><span>${b.legs.map(l => esc(sel(l.selection_id) ? selLabel(sel(l.selection_id)) : l.label)).join(' + ')} <span style="color:var(--mut2)">· ${fm(b.stake)}</span></span><span class="tag t-pend">ODD ${fo(b.total_odd)}</span></div>`).join('') : '<p class="note" style="margin:0">Você não tem apostas em jogo.</p>'}
    </div>
  </div>` + dock('mercados', false);
}

function slipBody() {
  const ids = S.slip, n = ids.length;
  const headr = `<div class="shead"><div><h2 class="anton" style="margin:0;font-size:24px;letter-spacing:.5px">BOLETIM</h2><span style="font-size:12px;color:var(--mut2)">${n} seleç${n === 1 ? 'ão' : 'ões'}${n ? ' · saldo ' + fm(S.me.balance) : ''}</span></div><button class="x" data-act="closeslip" aria-label="Fechar boletim">${ICON.x}</button></div>`;
  if (S.match.status !== 'open') return headr + '<p class="empty">As apostas estão fechadas.</p>';
  if (!n) return headr + `<p class="empty">Seu boletim está vazio.<br>Toque numa odd para adicionar.</p>`;
  if (n === 1) S.mode = 'multi';
  const err = slipError(ids), stake = Number(S.stake) || 0;
  const total = S.mode === 'single' ? stake * n : stake;
  const ret = err ? null : slipReturn(ids, stake);
  const legs = ids.map(id => { const s = sel(id); if (!s) return ''; const m = mkt(s.market_id); const bad = err && err.bad.includes(id);
    return `<div class="leg ${bad ? 'bad' : ''}"><div class="bar" style="${bad ? '' : `background:${s.player_id ? COLOR[ply(s.player_id).team_id] : 'var(--gold)'}`}"></div><div class="t"><span>${esc(m.name)}</span><b>${esc(selLabel(s))}</b></div><span class="od">${fo(s.odd)}</span><button class="x" data-act="unpick" data-id="${s.id}" aria-label="Remover seleção">${ICON.x}</button></div>`; }).join('');
  const over = total > Number(S.me.balance);
  const canBet = !err && stake >= 1 && !over && !S.busy;
  return headr + `
  ${n > 1 ? `<div class="seg" style="margin:0 14px"><button class="${S.mode === 'single' ? 'on' : ''}" data-act="mode" data-v="single">Simples (${n})</button><button class="${S.mode === 'multi' ? 'on' : ''}" data-act="mode" data-v="multi">Múltipla (${n})</button></div>` : ''}
  <section style="display:flex;flex-direction:column;gap:10px;padding:4px 14px 14px">${legs}
    ${err ? `<div class="err" role="alert">${ICON.warn}<span>${err.msg.includes('10 moedas') ? '' : '<b>Combinação não permitida.</b> '}${err.msg}</span></div>` : ''}
    <button class="btn ghost" data-act="clear" style="min-height:40px;font-size:13px">Limpar boletim</button>
  </section>
  <section class="sheet" style="margin-top:0;border-radius:0;border-top:1px solid var(--line);padding-bottom:calc(22px + env(safe-area-inset-bottom))">
    <label class="field"><span class="lb">${S.mode === 'single' && n > 1 ? 'VALOR POR APOSTA' : 'VALOR DA APOSTA'}</span>
      <div class="stake"><input id="stake" type="text" inputmode="decimal" value="${esc(S.stake)}" aria-label="Valor em moedas"><span style="font-size:13px;color:#C9B47A;font-weight:600">moedas</span></div></label>
    <div style="display:flex;gap:8px"><button class="qk" data-act="qk" data-v="5">5</button><button class="qk" data-act="qk" data-v="10">10</button><button class="qk" data-act="qk" data-v="25">25</button><button class="qk" data-act="qk" data-v="all">Tudo</button></div>
    <div style="display:flex;flex-direction:column;gap:8px;padding:4px 2px">
      ${S.mode === 'multi' ? `<div class="row"><span style="color:var(--mut)">Odd total</span><b>${err ? '—' : fo(slipOdd(ids))}</b></div>` : `<div class="row"><span style="color:var(--mut)">Total apostado</span><b>${fm(total)}</b></div>`}
      <div class="row"><span style="color:var(--mut)">Saldo depois</span><span style="${over ? 'color:var(--bad)' : ''}">${fm(Number(S.me.balance) - total)} moedas</span></div>
      <div class="row" style="font-size:16px"><span style="font-weight:700">Retorno possível</span><b style="color:${ret == null ? '#5F5D66' : 'var(--ok)'};font-size:20px">${ret == null ? '—' : fm(ret)}</b></div>
    </div>
    <button class="btn" data-act="bet" ${canBet ? '' : 'disabled'}>${err ? (err.msg.includes('10 moedas') ? 'Diminua o valor para 10' : 'Remova uma seleção para continuar') : over ? 'Saldo insuficiente' : S.busy ? 'Enviando…' : 'Confirmar aposta'}</button>
    <span style="font-size:11px;color:var(--dim);text-align:center">Até ${S.params ? S.params.max_legs : 5} seleções · retorno máximo de ${S.params ? fm(S.params.max_multi_mult) : 50}x na múltipla</span>
  </section>`;
}

function betCard(b) {
  const tags = { pending: ['t-pend', 'PENDENTE'], won: ['t-won', 'GANHOU'], lost: ['t-lost', 'PERDEU'], void: ['t-void', 'DEVOLVIDA'], cashout: ['t-void', 'CASH OUT'] }[b.status];
  const kind = b.legs.length > 1 ? 'MÚLTIPLA' : 'SIMPLES';
  const mark = r => r === 'won' ? '<span style="color:var(--ok)">✓</span> ' : r === 'lost' ? '<span style="color:var(--bad)">✕</span> ' : r === 'void' ? '<span style="color:#B8BFCC">↺</span> ' : '';
  const legs = b.legs.map(l => { const s = sel(l.selection_id); return `<div class="ln"><span>${mark(l.result)}${esc(l.market)} · <b>${esc(s ? selLabel(s) : l.label)}</b></span><b style="color:var(--gold)">${fo(l.odd)}</b></div>`; }).join('');
  const t = new Date(b.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const st = b.status === 'won' ? 'border-color:#1F5A3A;background:#111A15' : b.status === 'lost' ? 'opacity:.75' : '';
  return `<article class="card" style="${st}"><div class="ln"><span class="tag ${tags[0]}">${b.status === 'pending' ? kind + ' · ' : ''}${tags[1]}</span><span style="font-size:12px;color:var(--mut2)">${t}</span></div>${legs}
  <div class="ft"><span>Apostou <b style="color:var(--ink)">${fm(b.stake)}</b>${b.legs.length > 1 ? ' · odd ' + fo(b.total_odd) : ''}</span><span>${b.status === 'pending' ? `Retorno <b style="color:var(--ok)">${fm(b.potential_return)}</b>` : `Recebeu <b style="color:${b.payout > 0 ? 'var(--ok)' : 'var(--mut)'}">${fm(b.payout)}</b>`}</span></div>
  ${b.status === 'pending' && S.match.status === 'open' ? (() => { const back = Math.round(b.stake * (1 - CASHOUT_FEE) * 100) / 100;
    return `<div style="display:flex;align-items:center;gap:10px;background:rgba(233,185,73,.08);border:1px solid rgba(233,185,73,.35);border-radius:12px;padding:8px 8px 8px 12px">
      <span style="flex:1;display:flex;flex-direction:column;line-height:1.25"><span style="font-size:11px;color:#C9B47A;font-weight:700;letter-spacing:.4px">CASH OUT DISPONÍVEL</span><span style="font-size:13px;color:var(--mut)">Recebe <b style="color:var(--ink)">${fm(back)}</b> agora · taxa de 10%</span></span>
      <button class="btn" data-act="cashout" data-id="${b.id}" ${S.busy ? 'disabled' : ''} style="width:auto;min-height:44px;padding:0 16px;font-size:14px;font-weight:800;color:var(--dark);background:var(--gold)">Encerrar</button></div>`; })() : ''}</article>`;
}
function vApostas() {
  const d = S.myBets;
  if (!d) return `<header class="pagehead"><h1>MINHAS APOSTAS</h1></header><p class="empty">Carregando…</p>` + dock('apostas');
  const pend = d.bets.filter(b => b.status === 'pending'), done = d.bets.filter(b => b.status !== 'pending');
  const inPlay = pend.reduce((a, b) => a + Number(b.stake), 0), canWin = pend.reduce((a, b) => a + Number(b.potential_return), 0);
  return `<header class="pagehead"><h1>MINHAS APOSTAS</h1></header>
  <div class="stats"><div class="st"><span>SALDO</span><b style="color:var(--gold)">${fm(d.balance)}</b></div><div class="st"><span>EM JOGO</span><b>${fm(inPlay)}</b></div><div class="st"><span>PODE GANHAR</span><b style="color:var(--ok)">${fm(canWin)}</b></div></div>
  ${d.bets.length ? '' : `<p class="empty">Você ainda não apostou.${S.match.status === 'open' ? '<br><a href="#mercados">Ver mercados</a>' : ''}</p>`}
  ${pend.length ? `<h2 class="sec">PENDENTES</h2><div class="list" style="padding-top:0">${pend.map(betCard).join('')}</div>` : ''}
  ${done.length ? `<h2 class="sec">ENCERRADAS</h2><div class="list" style="padding-top:0">${done.map(betCard).join('')}</div>` : ''}` + dock('apostas');
}

// nomes com estilo especial no ranking (pedido do próprio jogador)
const RAINBOW_ON = ['#FF5A5A', '#FF8C00', '#FFED00', '#2FBF5B', '#5B8DFF', '#B45CD6'];
const FANCY = ['bada sanches'];
function nameHTML(n) {
  if (!FANCY.includes(String(n).trim().toLowerCase())) return esc(n);
  let i = 0;
  return [...String(n)].map(ch => ch === ' ' ? ' ' : `<span style="color:${RAINBOW_ON[i++ % 6]};text-shadow:0 0 1px rgba(0,0,0,.6)">${esc(ch)}</span>`).join('');
}
function vRanking() {
  const r = S.board;
  if (!r) return `<header class="pagehead"><h1>RANKING</h1></header><p class="empty">Carregando…</p>` + dock('ranking');
  const tot = x => Number(x.balance) + Number(x.pending);
  const p = (i, h, bg, big) => r[i] ? `<div class="pd">${big ? ICON.crown : ''}<div class="av" style="width:${big ? 68 : 56}px;height:${big ? 68 : 56}px;background:${bg}">${i + 1}</div><span style="font-weight:${big ? 800 : 700};font-size:13px">${nameHTML(r[i].name)}</span><div class="blk" style="height:${h}px;${big ? 'background:#2A2414;border-color:var(--goldln)' : ''}"><b style="font-size:${big ? 22 : 18}px;${big ? 'color:var(--gold)' : ''}">${fm(tot(r[i]))}</b><span style="font-size:11px;color:var(--mut2)">moedas</span></div></div>` : '<div class="pd"></div>';
  const rest = r.slice(3).map((x, i) => `<div class="r ${S.me && x.name.toLowerCase() === S.me.name.toLowerCase() ? 'me' : ''}"><b style="width:22px;color:var(--mut2);font-size:13px">${i + 4}</b><span style="flex:1;font-weight:600">${nameHTML(x.name)}</span><span style="font-size:12px;color:var(--mut2)">${x.bets_count} aposta${x.bets_count === 1 ? '' : 's'}</span><b style="width:56px;text-align:right">${fm(tot(x))}</b></div>`).join('');
  return `<header class="top"><h1 style="font-size:28px">RANKING</h1>${S.match.status === 'settled' ? '<span class="dot" style="color:var(--mut2);font-size:12px">Final</span>' : '<span class="dot" style="color:var(--ok);font-size:12px">Ao vivo</span>'}</header>
  <p class="note" style="margin-top:0">Saldo + apostas em jogo. Quem tiver mais moedas no fim leva.</p>
  ${r.length ? `<section class="podium">${p(1, 78, '#C9CCD3')}${p(0, 110, '#E9B949', true)}${p(2, 60, '#C98A5A')}</section>${rest ? `<section class="rk">${rest}</section>` : '<div class="rk" style="height:1px;border-top:0"></div>'}` : '<p class="empty">Ninguém entrou ainda.</p>'}` + dock('ranking');
}

function vResultado() {
  const sc = score(), r = S.board || [], R = S.results;
  const win = S.match.cancelled ? 'Jogo cancelado pela chuva · apostas devolvidas' : sc.a > sc.b ? "Papa John's venceu" : sc.b > sc.a ? 'Tropa do K venceu' : 'Empate';
  const champ = r[0];
  const mine = S.myBets ? S.myBets.bets : [];
  const won = mine.filter(b => b.status === 'won').length, decided = mine.filter(b => b.status === 'won' || b.status === 'lost').length;
  const pos = S.me ? r.findIndex(x => x.name.toLowerCase() === S.me.name.toLowerCase()) : -1;
  const delta = S.me ? Number(S.me.balance) - (S.params ? Number(S.params.initial_balance) : 100) : 0;
  return `<section style="background:#141417;border-bottom:1px solid var(--line);padding:calc(22px + env(safe-area-inset-top)) 16px 18px;display:flex;flex-direction:column;align-items:center;gap:10px">
    <span style="font:800 11px Inter,sans-serif;letter-spacing:1.4px;color:var(--mut2)">${S.match.cancelled ? 'JOGO CANCELADO' : 'FIM DE JOGO'}</span>
    <div class="vs" style="width:100%;padding:0"><div class="team" style="${sc.a < sc.b ? 'opacity:.6' : ''}"><img src="papa.png" alt="Papa John's"><span>PAPA JOHN'S</span></div><span class="score" style="font-size:60px">${sc.a}<i> : </i>${sc.b}</span><div class="team" style="${sc.b < sc.a ? 'opacity:.6' : ''}"><img src="tropa.png" alt="Tropa do K"><span>TROPA DO K</span></div></div>
    <span style="font-size:13px;color:#7FD1A0;font-weight:700;background:#0F1F16;border:1px solid #1F5A3A;border-radius:999px;padding:6px 12px">${win} · intervalo ${sc.ha} : ${sc.hb}</span>
  </section>
  <section class="list" style="padding-top:14px">
    ${champ ? `<div style="border-radius:20px;background:var(--goldbg);border:1px solid var(--goldln);padding:20px 16px 16px;display:flex;align-items:center;gap:14px">
      <div style="position:relative;flex:none"><span style="position:absolute;top:-18px;left:17px">${ICON.crown}</span><div class="av" style="width:64px;height:64px;background:var(--gold);font-size:28px">${esc(champ.name.charAt(0).toUpperCase())}</div></div>
      <div style="display:flex;flex-direction:column;gap:2px"><span style="font:800 11px Inter,sans-serif;letter-spacing:1px;color:#C9B47A">CAMPEÃO DA BET</span><span class="anton" style="font-size:30px;line-height:1">${nameHTML(champ.name.toUpperCase())}</span><span style="font-size:13px"><b style="color:var(--gold)">${fm(champ.balance)} moedas</b></span></div></div>` : ''}
    ${r.length > 1 ? `<div class="card" style="gap:2px">${r.slice(1, 3).map((x, i) => `<div class="ln" style="padding:6px 0"><span><b style="color:${i ? '#C98A5A' : '#C9CCD3'};margin-right:10px">${i + 2}</b>${nameHTML(x.name)}</span><b>${fm(x.balance)}</b></div>`).join('')}<a href="#ranking" style="margin-top:6px;font-size:13px;font-weight:600;text-decoration:none">Ver ranking completo →</a></div>` : ''}
    ${R && R.top_wins.length ? `<div class="card"><h3>Zebras que pagaram</h3>${R.top_wins.map(z => `<div style="display:flex;align-items:center;gap:12px;font-size:13px"><span style="min-width:58px;height:40px;border-radius:10px;background:#2A2414;color:var(--gold);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px">${fo(z.total_odd)}</span><span style="flex:1;line-height:1.35"><b>${nameHTML(z.name)}</b> · ${esc(z.legs)}<br><span style="color:var(--mut2)">${fm(z.stake)} → ${fm(z.payout)} moedas</span></span></div>`).join('')}</div>` : ''}
    ${S.me ? `<div class="card"><h3>Seu jogo</h3><div class="g3" style="text-align:center">
      <div style="display:flex;flex-direction:column;gap:2px;background:#121215;border-radius:12px;padding:10px 4px"><b style="font-size:20px;color:${delta >= 0 ? 'var(--ok)' : 'var(--bad)'}">${delta >= 0 ? '+' : ''}${fm(delta)}</b><span style="font-size:11px;color:var(--mut2)">moedas</span></div>
      <div style="display:flex;flex-direction:column;gap:2px;background:#121215;border-radius:12px;padding:10px 4px"><b style="font-size:20px">${won} de ${decided}</b><span style="font-size:11px;color:var(--mut2)">apostas certas</span></div>
      <div style="display:flex;flex-direction:column;gap:2px;background:#121215;border-radius:12px;padding:10px 4px"><b style="font-size:20px;color:var(--gold)">${pos >= 0 ? pos + 1 + 'º' : '—'}</b><span style="font-size:11px;color:var(--mut2)">no ranking</span></div></div></div>` : ''}
    <button class="btn" data-act="share">Copiar resumo pro grupo</button>
  </section>` + dock('mercados');
}

function vBilhetes() {
  const d = S.allBets;
  if (!d) return pagehead('BILHETES', 'admin', 'Apostas de todos') + '<p class="empty">Carregando…</p>';
  const allB = d.flatMap(u => u.bets);
  const tot = allB.reduce((a, b) => a + Number(b.stake), 0);
  const order = ['Múltiplas', ...CATS];
  const tags = { pending: ['t-pend', 'PENDENTE'], won: ['t-won', 'GANHOU'], lost: ['t-lost', 'PERDEU'], void: ['t-void', 'DEVOLVIDA'], cashout: ['t-void', 'CASH OUT'] };
  const mark = r => r === 'won' ? '<span style="color:var(--ok)">✓</span> ' : r === 'lost' ? '<span style="color:var(--bad)">✕</span> ' : r === 'void' ? '<span style="color:#B8BFCC">↺</span> ' : '';
  const legTxt = l => { const s = sel(l.selection_id); return `${mark(l.result)}${esc(l.market)} · <b>${esc(s ? selLabel(s) : l.label)}</b>`; };
  const people = d.map(u => {
    const open = S.openAll || S.openUser === u.name, pend = u.bets.filter(b => b.status === 'pending');
    const staked = u.bets.reduce((a, b) => a + Number(b.stake), 0), canWin = pend.reduce((a, b) => a + Number(b.potential_return), 0);
    const groups = {};
    for (const b of u.bets) { const k = b.legs.length > 1 ? 'Múltiplas' : (b.legs[0] && b.legs[0].category) || 'Outros'; (groups[k] = groups[k] || []).push(b); }
    const body = !open ? '' : (u.bets.length ? order.filter(k => groups[k]).map(k => `<div style="display:flex;flex-direction:column;gap:8px"><span class="lb">${k.toUpperCase()} · ${groups[k].length}</span>${groups[k].map(b => {
      const t = tags[b.status];
      return `<div style="background:#121215;border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px">${b.legs.map(l => `<div class="ln" style="font-size:13px"><span>${legTxt(l)}</span><b style="color:var(--gold)">${fo(l.odd)}</b></div>`).join('')}
        <div class="ln" style="font-size:12px;color:var(--mut)"><span>${fm(b.stake)} moedas${b.legs.length > 1 ? ' · odd ' + fo(b.total_odd) : ''}</span><span style="display:flex;gap:8px;align-items:center">${b.status === 'pending' ? `→ <b style="color:var(--ok)">${fm(b.potential_return)}</b>` : `<b style="color:${b.payout > 0 ? 'var(--ok)' : 'var(--mut)'}">${fm(b.payout)}</b>`}<span class="tag ${t[0]}">${t[1]}</span></span></div></div>`; }).join('')}</div>`).join('') : '<p class="note" style="margin:0">Ainda não apostou.</p>');
    return `<div class="card" style="gap:${open ? 12 : 0}px;padding:0;overflow:hidden">
      <button data-act="openuser" data-v="${esc(u.name)}" aria-expanded="${open}" style="display:flex;align-items:center;gap:12px;padding:14px;background:none;border:0;color:var(--ink);text-align:left;width:100%">
        <span class="av" style="width:40px;height:40px;background:var(--gold);font-size:17px;flex:none">${esc(u.name.charAt(0).toUpperCase())}</span>
        <span style="flex:1;display:flex;flex-direction:column;gap:2px"><b style="font-size:15px">${nameHTML(u.name)}</b><span style="font-size:12px;color:var(--mut2)">${u.bets.length} aposta${u.bets.length === 1 ? '' : 's'} · apostou ${fm(staked)} · saldo ${fm(u.balance)}${pend.length ? ' · pode ganhar ' + fm(canWin) : ''}</span></span>
        <span style="color:var(--mut2);font-size:18px;transform:rotate(${open ? 90 : 0}deg);transition:transform .2s">›</span></button>
      ${open ? `<div style="display:flex;flex-direction:column;gap:14px;padding:0 14px 14px">${body}</div>` : ''}</div>`;
  }).join('');
  return pagehead('BILHETES', 'admin', `${d.length} participantes · ${allB.length} apostas · ${fm(tot)} moedas em jogo`) + `<div class="list" style="padding-top:4px">
    <div class="g2"><button class="btn ghost" data-act="openall" style="min-height:42px;font-size:13px">Abrir todos</button><button class="btn ghost" data-act="closeall" style="min-height:42px;font-size:13px">Fechar todos</button></div>
    ${people || '<p class="empty">Ninguém entrou ainda.</p>'}</div>`;
}
// ===== Relógio da partida =====
function clockSec() { const m = S.match; return (m.clock_elapsed || 0) + (m.clock_started_at ? Math.max(0, (Date.now() - Date.parse(m.clock_started_at)) / 1000) : 0); }
function clockHalf() { return ['second', 'ended'].includes(S.match.clock_phase) ? 2 : 1; }
function clockMin() { return Math.floor(clockSec() / 60) + 1; }
function fmtClock(sec) { const t = Math.floor(sec); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }
function minLabel(min, half) { const len = S.match.half_minutes || 30; return min > len ? `${len}+${min - len}'` : `${min}'`; }
const PHASE_TXT = { pre: 'Antes do jogo', first: '1º tempo', break: 'Intervalo', second: '2º tempo', ended: 'Fim de jogo' };
function liveTag() { const p = S.match.clock_phase; if (!p || p === 'pre') return ''; if (p === 'break' || p === 'ended') return PHASE_TXT[p]; return `<span data-clockmin>${minLabel(clockMin())}</span> · ${PHASE_TXT[p]}`; }
setInterval(() => {
  const sec = clockSec(), len = (S.match.half_minutes || 30) * 60;
  document.querySelectorAll('[data-clock]').forEach(el => el.textContent = fmtClock(sec));
  document.querySelectorAll('[data-clockmin]').forEach(el => el.textContent = minLabel(clockMin()));
  document.querySelectorAll('[data-clockbar]').forEach(el => el.style.width = Math.min(100, sec / len * 100) + '%');
  document.querySelectorAll('[data-livemin]').forEach(el => { if (S.live && S.live.minute == null) el.textContent = minLabel(clockMin()); });
}, 1000);

// ===== Modo jogo (admin) =====
function vJogo() {
  const m = S.match, sc = score(), ph = m.clock_phase || 'pre', run = !!m.clock_started_at, len = (m.half_minutes || 30) * 60;
  const ctl = (act, label, style) => `<button class="btn ${style || ''}" data-act="clock" data-v="${act}" ${S.busy ? 'disabled' : ''} style="min-height:52px">${label}</button>`;
  let ctrls = '';
  if (m.status === 'settled') ctrls = `<a class="btn ghost" href="#admin">Jogo liquidado · voltar ao admin</a>`;
  else if (ph === 'pre') ctrls = ctl('start', 'Iniciar 1º tempo · trava as apostas');
  else if (ph === 'first' || ph === 'second') ctrls = `<div class="g2">${run ? ctl('pause', 'Pausar', 'ghost') : ctl('start', 'Continuar')}${ctl('end_half', ph === 'first' ? 'Fim do 1º tempo' : 'Encerrar jogo', 'warn')}</div>`;
  else if (ph === 'break') ctrls = ctl('start', 'Iniciar 2º tempo');
  else if (ph === 'ended') ctrls = `<a class="btn" href="#admin">Conferir e liquidar apostas</a>`;
  const big = (act, v, label, sub, bg, fg) => `<button data-act="${act}" data-v="${v}" ${m.status === 'settled' ? 'disabled' : ''} style="min-height:92px;border-radius:18px;border:0;background:${bg};color:${fg};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:8px"><span class="anton" style="font-size:24px;line-height:1">${label}</span><span style="font-size:12px;font-weight:700;opacity:.85">${sub}</span></button>`;
  const evs = [...S.events].sort((a, b) => (b.half - a.half) || ((b.minute ?? -1) - (a.minute ?? -1)) || (b.id - a.id));
  const tc = S.tapConfirm;
  return pagehead('MODO JOGO', 'admin', `2 tempos de ${m.half_minutes || 30} min · deixe a tela aberta`) + `<div class="list" style="padding-top:0">
    <div class="card" style="padding:0;overflow:hidden;gap:0"><div class="stripe" style="height:5px"><i></i><i></i></div>
      <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:14px 12px 6px">
        <div class="team"><img src="papa.png" alt="Papa John's" style="width:52px;height:52px"><span style="font-size:13px">PAPA JOHN'S</span></div>
        <span class="score" style="font-size:56px">${sc.a}<i> : </i>${sc.b}</span>
        <div class="team"><img src="tropa.png" alt="Tropa do K" style="width:52px;height:52px"><span style="font-size:13px">TROPA DO K</span></div></div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 14px 14px">
        <span class="anton" data-clock style="font-size:46px;line-height:1;color:${run ? 'var(--ink)' : 'var(--mut2)'}">${fmtClock(clockSec())}</span>
        <span style="font-size:12px;font-weight:700;color:${run ? 'var(--red)' : 'var(--mut2)'}">${run ? '● ' : ''}${PHASE_TXT[ph]}${!run && (ph === 'first' || ph === 'second') ? ' · pausado' : ''} · intervalo ${sc.ha}:${sc.hb}</span>
        <div style="width:100%;height:6px;border-radius:99px;background:#26262C;overflow:hidden"><div data-clockbar style="width:${Math.min(100, clockSec() / len * 100)}%;height:100%;background:var(--gold)"></div></div>
        ${ph === 'first' || ph === 'second' ? `<div style="display:flex;gap:8px"><button class="chip" data-act="clock" data-v="adjust" data-s="-60">−1 min</button><button class="chip" data-act="clock" data-v="adjust" data-s="60">+1 min</button></div>` : ''}
      </div></div>
    ${ctrls}
    <div class="g2">
      ${big('livego', 'goal:A', "GOL PJ", "Papa John's", 'var(--pj)', '#fff')}
      ${big('livego', 'goal:B', 'GOL TK', 'Tropa do K', 'var(--tk)', '#fff')}
      ${big('livego', 'card:yellow', 'AMARELO', 'cartão', '#F2C230', '#141210')}
      ${big('livego', 'card:red', 'VERMELHO', 'cartão', '#8E1B1B', '#fff')}
      ${big('livego', 'penalty:', 'PÊNALTI', 'marcado', 'var(--card2)', 'var(--ink)')}
      ${big('livego', 'fight:', 'BRIGA', 'confusão', '#3A1A14', '#FF8A6A')}
    </div>
    <div class="card"><h2>Linha do tempo</h2>${evs.length ? evs.map(e => `<div class="ev">${evLine(e)}${m.status !== 'settled' ? `<button class="x" data-act="delev" data-id="${e.id}" aria-label="Apagar evento">${tc === 'del' + e.id ? '<b style="font-size:10px;color:var(--bad)">OK?</b>' : ICON.trash}</button>` : ''}</div>`).join('') : '<p class="note" style="margin:0">Nada ainda. Toque nos botões acima quando acontecer.</p>'}</div>
    ${ph !== 'pre' && m.status !== 'settled' ? `<button class="btn ghost" data-act="clock" data-v="reset" style="min-height:40px;font-size:12px;color:var(--mut2)">${tc === 'clockreset' ? 'Toque de novo para zerar o relógio' : 'Zerar relógio'}</button>` : ''}
  </div>` + liveSheet();
}
function liveSheet() {
  const L = S.live; if (!L) return '';
  const tName = t => t === 'A' ? "Papa John's" : 'Tropa do K';
  const pBtn = (p, act) => `<button data-act="${act}" data-id="${p.id}" style="min-height:64px;border-radius:14px;border:1px solid var(--line2);background:var(--card2);color:var(--ink);display:flex;align-items:center;gap:10px;padding:8px 10px;text-align:left"><span class="nb" style="width:34px;height:34px;background:${COLOR[p.team_id]};font-size:14px">${esc(p.shirt || (p.position === 'Goleiro' ? 'GK' : p.sort + 1))}</span><span style="display:flex;flex-direction:column;min-width:0"><b style="font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(pname(p))}</b><span style="font-size:11px;color:var(--mut2)">${esc(p.name ? p.slot : p.position || '')}</span></span></button>`;
  const teamBtns = (none) => `<div class="g2">${['A', 'B'].map(t => `<button data-act="liveteam" data-v="${t}" style="min-height:96px;border-radius:16px;border:0;background:${COLOR[t]};color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px"><img src="${IMG[t]}" alt="" style="width:44px;height:44px;object-fit:contain"><b>${tName(t)}</b></button>`).join('')}</div>${none ? `<button class="btn ghost" data-act="liveteam" data-v="">${none}</button>` : ''}`;
  const titles = { goal: `Gol ${L.team ? 'do ' + tName(L.team) : ''}`, card: `Cartão ${L.color === 'red' ? 'vermelho' : 'amarelo'}`, penalty: 'Pênalti', fight: 'Briga' };
  let q = '', body = '';
  if (L.step === 'team') { q = L.type === 'penalty' ? 'Pênalti para qual time?' : L.type === 'fight' ? 'Quem começou?' : 'De qual time é o jogador?'; body = teamBtns(L.type === 'fight' ? 'Não dá para dizer / os dois' : ''); }
  else if (L.step === 'player') {
    const t = L.own ? (L.team === 'A' ? 'B' : 'A') : L.team;
    q = L.type === 'goal' ? (L.own ? `Quem fez contra? (jogador do ${tName(t)})` : 'Quem fez o gol?') : 'Quem levou o cartão?';
    body = `<div class="g2">${S.players.filter(p => p.team_id === t).map(p => pBtn(p, 'liveplayer')).join('')}</div>` + (L.type === 'goal' ? `<button class="btn ghost" data-act="liveown">${L.own ? 'Não foi contra: voltar' : 'Foi gol contra'}</button><button class="btn ghost" data-act="liveplayer" data-id="">Não sei quem fez</button>` : '');
  } else if (L.step === 'assist') {
    q = 'Quem deu a assistência?';
    body = `<button class="btn" data-act="liveassist" data-id="" style="min-height:52px">Sem assistência</button><div class="g2">${S.players.filter(p => p.team_id === L.team && p.id !== L.player).map(p => pBtn(p, 'liveassist')).join('')}</div>`;
  }
  const mn = L.minute != null ? L.minute : clockMin();
  return `<div style="position:fixed;inset:0;z-index:35;background:rgba(0,0,0,.6)" data-act="livecancel"></div>
  <div role="dialog" aria-modal="true" aria-label="${esc(titles[L.type])}" style="position:fixed;left:0;right:0;bottom:0;z-index:36;max-width:480px;margin:0 auto;max-height:88vh;overflow-y:auto;background:var(--bg);border:1px solid var(--line);border-bottom:0;border-radius:24px 24px 0 0;padding:14px 14px calc(18px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px">
    <div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><h2 class="anton" style="margin:0;font-size:24px;letter-spacing:.5px">${esc(titles[L.type].toUpperCase())}</h2><span style="font-size:13px;color:var(--mut)">${q}</span></div><button class="x" data-act="livecancel" aria-label="Cancelar">${ICON.x}</button></div>
    <div style="display:flex;align-items:center;justify-content:space-between;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:6px 8px 6px 12px"><span style="font-size:12px;color:var(--mut2);font-weight:700">MINUTO · ${clockHalf()}º TEMPO</span><span style="display:flex;align-items:center;gap:6px"><button class="x" data-act="livemin" data-d="-1" aria-label="Menos um minuto">−</button><b data-livemin style="min-width:52px;text-align:center;font-size:18px">${minLabel(mn)}</b><button class="x" data-act="livemin" data-d="1" aria-label="Mais um minuto">+</button></span></div>
    ${body}
  </div>`;
}
async function liveSave() {
  const L = S.live; if (!L) return;
  const minute = L.minute != null ? L.minute : clockMin(), half = clockHalf();
  S.live = null;
  await act(() => rpc('admin_add_event', { p_pin: S.adminPin, p_type: L.type, p_half: half, p_team: L.team || null, p_player: L.player || null, p_assist: L.assist || null, p_own_goal: !!L.own, p_card_color: L.type === 'card' ? L.color : null, p_minute: minute }),
    { goal: 'Gol registrado', card: 'Cartão registrado', penalty: 'Pênalti registrado', fight: 'Briga registrada' }[L.type] + ` aos ${minLabel(minute)}`);
}
let wakeLock = null;
async function keepAwake(on) { try { if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && route() === 'jogo') keepAwake(true); });

function vRegras() {
  const it = (n, t, b) => `<article class="card" style="flex-direction:row;gap:12px"><span class="anton" style="width:32px;height:32px;border-radius:50%;background:#2A2414;color:var(--gold);display:flex;align-items:center;justify-content:center;font-size:16px;flex:none">${n}</span><div style="display:flex;flex-direction:column;gap:6px;flex:1"><h2>${t}</h2>${b}</div></article>`;
  const p = t => `<p style="margin:0;font-size:13px;color:#C9C6CF;line-height:1.5">${t}</p>`;
  const ul = xs => `<ul style="margin:0;padding-left:18px;font-size:13px;color:#C9C6CF;line-height:1.55">${xs.map(x => `<li>${x}</li>`).join('')}</ul>`;
  return pagehead('COMO FUNCIONA', 'mercados') + `<p class="note" style="margin-top:0">Regras da bet do Papa John's × Tropa do K. Leu, apostou, não reclama.</p><div class="list">
  ${it(1, 'Moedas', p('Todo mundo começa com <b style="color:var(--gold)">100 moedas</b> fictícias. Aposta mínima de 1 moeda. Quem terminar com mais leva.'))}
  ${it(2, 'Simples ou múltipla', p('Na <b>simples</b> você aposta em cada seleção separado. Na <b>múltipla</b> junta até <b>5</b>: as odds se multiplicam, mas precisa acertar todas. O retorno máximo da múltipla é <b>50x</b> o valor apostado.'))}
  ${it(3, 'O que não combina', ul(['Duas opções do mesmo mercado, inclusive linhas diferentes de total de gols ou de ambos marcam (menos nos de jogador)', 'Placar exato (monte qualquer placar de 0 a 9) com resultado, dupla chance, margem, total de gols ou ambos marcam', 'Margem de vitória com resultado ou dupla chance', 'Dupla chance com resultado final', 'Intervalo/Final com resultado final ou do intervalo', 'Primeiro gol com a vitória do mesmo time']))}
  ${it(4, 'Até quando dá pra apostar', p('Até o <b>apito inicial</b>. Depois disso as apostas travam e o site mostra o placar ao vivo.'))}
  ${it(5, 'Regras dos mercados', ul(['Gol contra entra no placar, mas não conta para quem marcou nem para a assistência', 'Assistência é decidida pelo admin na hora', 'Vermelho vale direto ou 2º amarelo', 'Pênalti conta se for marcado, convertido ou não', 'Primeiro gol: se terminar 0 x 0, a aposta é devolvida']))}
  ${it(6, 'Cash out', p('Antes do apito dá para encerrar uma aposta pendente em <b>Minhas apostas</b> e receber de volta o valor apostado, <b>menos 10%</b>. Depois que o jogo começa, não dá mais.'))}
  ${it(7, 'Briga', p('Vale confusão ou empurra-empurra que faça o juiz parar o jogo, e quem decide é o admin. No <b>Sim</b> dá para apostar no máximo <b>10 moedas</b>.'))}
  ${it(8, 'Chuva', p('Se o jogo for cancelado pela chuva, o <b>Não</b> do mercado "Vai ter jogo?" paga e <b>todas as outras apostas são devolvidas</b>.'))}
  ${it(9, 'Ranking', p('Conta o saldo mais o que está em jogo. No fim, o admin liquida tudo e o ranking fecha.'))}
  <a class="btn" href="#mercados">Entendi, bora apostar</a></div>`;
}

// ===== Admin =====
function vAdminGate() {
  return pagehead('ADMIN', 'mercados') + `<form id="admingate" style="display:flex;flex-direction:column;gap:16px;padding:14px">
  <label class="field"><span class="lb">PIN DE ADMIN</span><input class="in" name="pin" type="password" inputmode="numeric" autocomplete="off" required style="letter-spacing:6px"></label>
  <button class="btn" ${S.busy ? 'disabled' : ''}>Entrar no admin</button></form>`;
}
function vAdmin() {
  const st = S.match.status, sc = score(), E = S.ev;
  const teamPl = t => S.players.filter(p => p.team_id === t);
  const opts = (list, v, none) => (none ? `<option value="">${none}</option>` : '') + list.map(p => `<option value="${p.id}" ${v === p.id ? 'selected' : ''}>${esc(pname(p))}${p.name ? ` (${esc(p.slot)})` : ''}</option>`).join('');
  const other = E.team === 'A' ? 'B' : 'A';
  let form = `<div class="seg" role="group" aria-label="Tipo">${[['goal', 'Gol'], ['card', 'Cartão'], ['penalty', 'Pênalti'], ['fight', 'Briga']].map(([v, t]) => `<button type="button" class="${E.type === v ? 'on' : ''}" data-act="ev" data-k="type" data-v="${v}">${t}</button>`).join('')}</div>
  <div class="g2"><div class="field"><span class="lb">TEMPO</span><div class="seg"><button type="button" class="${E.half === 1 ? 'on' : ''}" data-act="ev" data-k="half" data-v="1">1º</button><button type="button" class="${E.half === 2 ? 'on' : ''}" data-act="ev" data-k="half" data-v="2">2º</button></div></div>
  <div class="field"><span class="lb">${E.type === 'goal' ? 'GOL PARA' : E.type === 'card' ? 'TIME DO JOGADOR' : E.type === 'fight' ? 'QUEM COMEÇOU' : 'PÊNALTI PARA'}</span><div class="seg"><button type="button" class="${E.team === 'A' ? 'on' : ''}" data-act="ev" data-k="team" data-v="A">PJ</button><button type="button" class="${E.team === 'B' ? 'on' : ''}" data-act="ev" data-k="team" data-v="B">TK</button></div></div></div>`;
  if (E.type === 'goal') {
    form += `<label style="display:flex;align-items:center;gap:10px;font-size:14px;color:#C9C6CF;min-height:44px"><input type="checkbox" data-act="evown" ${E.own ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--gold)">Gol contra (jogador do outro time)</label>
    <label class="field"><span class="lb">${E.own ? 'QUEM FEZ CONTRA (' + (other === 'A' ? 'PJ' : 'TK') + ')' : 'QUEM FEZ'}</span><select class="in" data-evsel="player">${opts(teamPl(E.own ? other : E.team), E.player, 'Escolha o jogador')}</select></label>
    ${E.own ? '' : `<label class="field"><span class="lb">ASSISTÊNCIA</span><select class="in" data-evsel="assist">${opts(teamPl(E.team).filter(p => p.id !== E.player), E.assist, 'Sem assistência')}</select></label>`}`;
  } else if (E.type === 'card') {
    form += `<div class="field"><span class="lb">COR</span><div class="seg"><button type="button" class="${E.color === 'yellow' ? 'on' : ''}" data-act="ev" data-k="color" data-v="yellow">Amarelo</button><button type="button" class="${E.color === 'red' ? 'on' : ''}" data-act="ev" data-k="color" data-v="red">Vermelho</button></div></div>
    <label class="field"><span class="lb">JOGADOR</span><select class="in" data-evsel="player">${opts(teamPl(E.team), E.player, 'Escolha o jogador')}</select></label>`;
  }
  const label = { goal: 'Adicionar gol', card: 'Adicionar cartão', penalty: 'Adicionar pênalti', fight: 'Registrar briga' }[E.type];
  const named = S.players.filter(p => p.name).length;
  const tc = S.tapConfirm;
  return pagehead('ADMIN', 'mercados', 'Juiz da bet') + `<div class="list" style="padding-top:0">
  <div class="card" style="flex-direction:row;align-items:center;justify-content:space-between"><div style="display:flex;flex-direction:column;gap:3px"><span class="lb">APOSTAS</span>
   ${st === 'open' ? '<span class="dot" style="color:var(--ok)">Abertas</span>' : st === 'locked' ? '<span class="dot" style="color:var(--bad)">Travadas</span>' : '<span class="dot" style="color:var(--mut2)">Liquidadas</span>'}</div>
   ${st === 'open' ? '<button class="btn warn" style="width:auto;min-height:44px;font-size:13px" data-act="setstatus" data-v="locked">Travar (apito)</button>' : st === 'locked' ? '<button class="btn ghost" style="width:auto;min-height:44px;font-size:13px" data-act="setstatus" data-v="open">Reabrir apostas</button>' : ''}</div>
  <a href="#jogo" class="btn" style="min-height:60px;font-size:16px">Abrir Modo jogo · relógio e lances</a>
  <div class="g2"><a href="#elenco" class="card" style="text-decoration:none;color:var(--ink);gap:4px"><b>Elenco</b><span style="font-size:12px;color:var(--mut2)">Nomes e perfis · ${named}/16</span></a><a href="#odds" class="card" style="text-decoration:none;color:var(--ink);gap:4px"><b>Editar odds</b><span style="font-size:12px;color:var(--mut2)">${S.sels.length} seleções</span></a></div>
  <a href="#bilhetes" class="card" style="text-decoration:none;color:var(--ink);gap:4px;flex-direction:row;align-items:center;justify-content:space-between"><span style="display:flex;flex-direction:column;gap:4px"><b>Bilhetes de todos</b><span style="font-size:12px;color:var(--mut2)">Ver as apostas de cada participante</span></span><span style="color:var(--mut2);font-size:20px">›</span></a>
  <div class="card" style="padding:0;overflow:hidden"><div class="stripe" style="height:5px"><i></i><i></i></div>
    <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:12px 14px 4px"><div style="display:flex;align-items:center;gap:8px"><img src="papa.png" alt="Papa John's" style="width:40px;height:40px;object-fit:contain"><span class="anton" style="font-size:15px">PJ</span></div><span class="score" style="font-size:40px">${sc.a}<i> : </i>${sc.b}</span><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end"><span class="anton" style="font-size:15px">TK</span><img src="tropa.png" alt="Tropa do K" style="width:40px;height:40px;object-fit:contain"></div></div>
    <p class="note" style="text-align:center;margin:0 0 12px">Intervalo ${sc.ha} : ${sc.hb} · calculado pelos eventos</p></div>
  ${st !== 'settled' ? `<div class="card"><h2>Lançar evento</h2>${form}<button class="btn" data-act="addev" ${S.busy ? 'disabled' : ''}>${label}</button></div>` : ''}
  <div class="card"><h2>Eventos do jogo</h2>${S.events.length ? S.events.map(e => `<div class="ev">${evLine(e)}${st !== 'settled' ? `<button class="x" data-act="delev" data-id="${e.id}" aria-label="Apagar evento">${tc === 'del' + e.id ? '<b style="font-size:10px;color:var(--bad)">OK?</b>' : ICON.trash}</button>` : ''}</div>`).join('') : '<p class="note" style="margin:0">Nenhum evento lançado.</p>'}</div>
  <div class="card" style="border-color:var(--goldln);background:#17140C"><h2>Fim de jogo</h2>
   ${st === 'settled' ? '<p style="margin:0;font-size:13px;color:#C9C6CF">Apostas pagas e ranking fechado. Errou algo? Desfaça, corrija os eventos e liquide de novo.</p><button class="btn ghost" data-act="unsettle">' + (tc === 'unsettle' ? 'Toque de novo para desfazer' : 'Desfazer liquidação') + '</button>'
   : `<p style="margin:0;font-size:13px;color:#C9C6CF;line-height:1.45">Confira o placar e os eventos. Ao liquidar, todas as apostas são pagas e o ranking fecha.</p><button class="btn" data-act="settle" ${st !== 'locked' ? 'disabled' : ''}>${tc === 'settle' ? `Confirmar: ${sc.a} x ${sc.b}?` : 'Liquidar apostas'}</button>${st === 'open' ? '<span style="font-size:12px;color:var(--mut2)">Trave as apostas antes de liquidar.</span>' : ''}
   <button class="btn ghost" data-act="cancelmatch" style="color:#7FB8E8;border-color:#2A3A4A">${tc === 'cancelmatch' ? 'Toque de novo: cancelar e devolver apostas' : 'Jogo cancelado pela chuva'}</button>`}</div>
  <button class="btn ghost" data-act="adminout">Sair do admin</button></div>`;
}
function oddFor(kind, share, team) {
  const P = S.params; if (!P || !share) return null;
  const lam = team === 'A' ? Number(P.lambda_a) : Number(P.lambda_b), m = Number(P.margin);
  const prob = kind === 'MG' ? 1 - Math.exp(-lam * share) : kind === 'AS' ? 1 - Math.exp(-lam * Number(P.assist_rate) * share) : share;
  return Math.max(1.05, Math.min(30, Math.round((1 - m) / prob * 100) / 100));
}
function vElenco() {
  if (S.editing) return vJogador();
  const t = S.elencoTeam, list = S.players.filter(p => p.team_id === t), named = list.filter(p => p.name).length;
  const main = p => { const prof = PROFILES.find(x => p.slot.startsWith(x.k)); if (prof && prof.k === 'Garçom') return ['assist.', oddFor('AS', Number(p.assist_share), t)]; if (prof && prof.k === 'Esquentado') return ['cartão', oddFor('CT', Number(p.card_prob), t)]; return ['gol', oddFor('MG', Number(p.goal_share), t)]; };
  const sum = list.reduce((a, p) => a + Number(p.goal_share), 0);
  return pagehead('JOGADORES', 'admin', 'Cadastre o elenco antes do jogo') + `
  <div class="g2" style="margin:4px 14px 0">${['A', 'B'].map(x => `<button data-act="elteam" data-v="${x}" style="display:flex;align-items:center;gap:8px;min-height:56px;border-radius:14px;border:${t === x ? `2px solid ${COLOR[x]}` : '1px solid var(--line2)'};background:${t === x ? (x === 'A' ? '#0F1F16' : '#1F0F12') : 'var(--card)'};color:${t === x ? 'var(--ink)' : 'var(--mut)'};padding:0 10px;font-weight:700;font-size:14px"><img src="${IMG[x]}" alt="" style="width:34px;height:34px;object-fit:contain">${tshort(x)}</button>`).join('')}</div>
  <div style="margin:14px 14px 4px;display:flex;flex-direction:column;gap:8px"><div class="row" style="font-size:12px"><span style="color:var(--mut);font-weight:600">Nomes preenchidos</span><b>${named} de ${list.length}</b></div><div style="height:8px;border-radius:99px;background:var(--card2);overflow:hidden"><div style="width:${named / list.length * 100}%;height:100%;background:${COLOR[t]};border-radius:99px"></div></div></div>
  <div class="list">${list.map(p => { const [k, o] = main(p); return `<button class="pl ${p.name ? '' : 'empty'}" data-act="editp" data-id="${p.id}"><span class="nb" style="width:38px;height:38px;font-size:15px;background:${p.name ? COLOR[t] : 'var(--card2)'};color:${p.name ? '#fff' : 'var(--mut2)'}">${esc(p.shirt || (p.position === 'Goleiro' ? 'GK' : p.sort + 1))}</span><span style="flex:1;display:flex;flex-direction:column;gap:4px"><span style="${p.name ? 'font-weight:700;font-size:15px' : 'font-size:14px;color:var(--mut2);font-style:italic'}">${esc(p.name || 'Sem nome ainda')}</span><span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span class="pf">${esc(p.slot)}</span><span style="font-size:11px;color:var(--mut2)">${esc(p.position || '')} · ${k} <b style="color:var(--gold)">${o ? fo(o) : '—'}</b></span></span></span><span style="color:var(--mut2)">›</span></button>`; }).join('')}
  <button class="btn ghost" data-act="addp" data-v="${t}" ${S.busy ? 'disabled' : ''} style="border-style:dashed">+ Adicionar jogador (reserva) em ${tshort(t)}</button>
  ${Math.abs(sum - 1) > 0.005 ? `<div class="err">${ICON.warn}<span>Os % de gols de ${tshort(t)} somam <b>${Math.round(sum * 100)}%</b>. O ideal é 100%: ajuste os jogadores.</span></div>` : `<p class="note" style="margin:0">O perfil de cada um define as odds de gol, assistência e cartão. Reservas entram nos mercados e nos eventos do jogo.</p>`}
  ${S.match.status !== 'open' ? `<div class="info">${ICON.info}<span>Com as apostas travadas, dá para trocar nomes, mas as odds não mudam mais.</span></div>` : ''}</div>`;
}
function vJogador() {
  const e = S.editing, p = ply(e.id), t = p.team_id, others = S.players.filter(x => x.team_id === t && x.id !== e.id).reduce((a, x) => a + Number(x.goal_share), 0);
  const sum = others + e.g;
  const r = (k, lbl, v, max, kind) => `<div class="rng"><div class="row" style="font-size:13px"><span>${lbl}</span><span><b>${Math.round(v * 100)}%</b> · odd <b style="color:var(--gold)">${(oddFor(kind, v, t) && v) ? fo(oddFor(kind, v, t)) : '—'}</b></span></div><input type="range" min="0" max="${max}" step="1" value="${Math.round(v * 100)}" data-rng="${k}" aria-label="${lbl}"></div>`;
  return `<header class="pagehead"><button class="iconbtn" data-act="canceledit" aria-label="Voltar">${ICON.back}</button><h1>${esc((e.slot || 'JOGADOR').toUpperCase())}</h1><span class="pf" style="background:${t === 'A' ? '#0F1F16' : '#1F0F12'};color:${t === 'A' ? '#7FD1A0' : '#FF8A94'}">${tshort(t)}</span></header>
  <form id="pform" style="display:flex;flex-direction:column;gap:20px;padding:12px 14px">
    <div style="display:grid;grid-template-columns:1fr 92px;gap:10px"><label class="field"><span class="lb">NOME OU APELIDO</span><input class="in" name="name" maxlength="24" value="${esc(e.name)}" placeholder="Como a galera chama ele"></label><label class="field"><span class="lb">CAMISA</span><input class="in" name="shirt" maxlength="3" inputmode="numeric" value="${esc(e.shirt)}" placeholder="10" style="text-align:center"></label></div>
    <div class="field"><span class="lb">POSIÇÃO</span><div style="display:flex;flex-wrap:wrap;gap:8px">${POSITIONS.map(x => `<button type="button" class="chip ${e.position === x ? 'on' : ''}" data-act="ppos" data-v="${x}">${x}</button>`).join('')}</div></div>
    <div class="field"><span class="lb">PERFIL</span><div class="g2">${PROFILES.map(x => `<button type="button" class="prof ${e.prof === x.k ? 'on' : ''}" data-act="pprof" data-v="${x.k}">${x.k}<small>${x.d}</small></button>`).join('')}</div></div>
    <section style="background:#141417;border:1px solid var(--line);border-radius:16px;padding:6px 14px 4px"><div class="row" style="padding:8px 0 2px;align-items:center"><h2 style="margin:0;font-size:14px">Ajuste fino</h2><span style="font-size:11px;color:var(--mut2)">o perfil preenche sozinho</span></div>
      ${r('g', '% dos gols do time', e.g, 70, 'MG')}${r('a', '% das assistências', e.a, 60, 'AS')}${r('c', 'Chance de cartão', e.c, 60, 'CT')}</section>
    ${Math.abs(sum - 1) > 0.005 ? `<div class="err">${ICON.warn}<span>Com esse valor, os % de gols do time somam <b>${Math.round(sum * 100)}%</b>. O ideal é 100%.</span></div>` : `<div class="info">${ICON.info}<span>Os % de gols do time somam <b style="color:var(--ink)">100%</b>.</span></div>`}
    <div class="g2"><button type="button" class="btn ghost" data-act="canceledit">Cancelar</button><button class="btn" ${S.busy ? 'disabled' : ''}>Salvar jogador</button></div>
    ${Number(e.id.slice(1)) > 8 ? `<button type="button" class="btn ghost" data-act="rmp" style="color:var(--bad);border-color:#5C2A1E">${S.tapConfirm === 'rmp' ? 'Toque de novo para remover' : 'Remover jogador'}</button>` : ''}
  </form>`;
}
function vOdds() {
  const q = S.oddQ.trim().toLowerCase();
  const ms = S.markets.filter(m => q ? true : m.category === S.oddCat);
  const changed = Object.keys(S.oddEdits).length;
  const blocks = ms.map(m => { const ss = S.sels.filter(s => s.market_id === m.id && (!q || (m.name + ' ' + selLabel(s)).toLowerCase().includes(q))); if (!ss.length) return '';
    return `<div class="card" style="padding:0;gap:0;overflow:hidden"><h3 style="padding:12px 14px;border-bottom:1px solid var(--line)">${esc(m.name)}</h3>${ss.map(s => { const v = S.oddEdits[s.id]; return `<label class="orow" ${v != null ? 'style="background:#1A170E"' : ''}><span style="flex:1;display:flex;flex-direction:column;gap:2px"><span>${esc(selLabel(s))}</span>${v != null ? `<span style="font-size:11px;color:#C9B47A">antes ${fo(s.odd)}</span>` : ''}</span><input class="oi ${v != null ? 'ch' : ''}" inputmode="decimal" data-odd="${s.id}" value="${esc(v != null ? v : fo(s.odd))}"></label>`; }).join('')}</div>`; }).join('');
  return pagehead('EDITAR ODDS', 'admin', `${S.sels.length} seleções · ${changed} alterada${changed === 1 ? '' : 's'}`) + `
  <div style="margin:4px 14px 0;display:flex;align-items:center;gap:10px;height:48px;border-radius:14px;border:1px solid var(--line2);background:var(--card);padding:0 14px"><input id="oddq" type="search" placeholder="Buscar mercado ou jogador" aria-label="Buscar" value="${esc(S.oddQ)}" style="flex:1;background:transparent;border:0;font-size:16px;outline:0"></div>
  ${q ? '' : `<nav class="chips">${CATS.map(c => `<button class="chip ${S.oddCat === c ? 'on' : ''}" data-act="oddcat" data-v="${c}">${c}</button>`).join('')}</nav>`}
  <div class="list">${blocks || '<p class="empty">Nada encontrado.</p>'}<div class="info">${ICON.info}<span>Quem já apostou fica com a odd da hora da aposta. A mudança vale só para apostas novas.</span></div></div>
  <div class="dock" style="padding:12px 14px calc(18px + env(safe-area-inset-bottom));background:#121215;border-top:1px solid var(--line);display:flex;gap:10px"><button class="btn ghost" data-act="odddiscard" style="flex:1">Descartar</button><button class="btn" data-act="oddsave" style="flex:1.4" ${changed && !S.busy ? '' : 'disabled'}>Salvar ${changed || ''} alteraç${changed === 1 ? 'ão' : 'ões'}</button></div>`;
}

// ===== Roteamento e render =====
const PUBLIC = ['mercados', 'boletim', 'apostas', 'ranking', 'regras'];
function route() { const h = location.hash.slice(1); return h || 'mercados'; }
function renderDialog() {
  const w = document.getElementById('dlg'), box = document.getElementById('dlgbody');
  const b = S.coBet && S.myBets ? S.myBets.bets.find(x => x.id === S.coBet) : null;
  if (b) {
    const back = Math.round(b.stake * (1 - CASHOUT_FEE) * 100) / 100, fee = Math.round((b.stake - back) * 100) / 100;
    const legs = b.legs.map(l => { const s = sel(l.selection_id); return `<div class="ln" style="font-size:13px"><span>${esc(l.market)} · <b>${esc(s ? selLabel(s) : l.label)}</b></span><b style="color:var(--gold)">${fo(l.odd)}</b></div>`; }).join('');
    box.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center">
        <span style="width:48px;height:48px;border-radius:50%;background:rgba(233,185,73,.15);display:flex;align-items:center;justify-content:center">${ICON.coin.replace(/16/g, '26')}</span>
        <h2 id="dlgtitle" class="anton" style="margin:4px 0 0;font-size:24px;letter-spacing:.5px">ENCERRAR APOSTA?</h2>
        <p style="margin:0;font-size:13px;color:var(--mut)">Você recebe agora e a aposta sai do jogo.</p></div>
      <div style="background:#121215;border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px">${legs}</div>
      <div style="display:flex;flex-direction:column;gap:8px;font-size:14px">
        <div class="row"><span style="color:var(--mut)">Valor apostado</span><span>${fm(b.stake)}</span></div>
        <div class="row"><span style="color:var(--mut)">Taxa de cash out (10%)</span><span style="color:var(--bad)">− ${fm(fee)}</span></div>
        <div class="row" style="border-top:1px solid var(--line);padding-top:8px"><b>Você recebe</b><b style="color:var(--ok);font-size:20px">${fm(back)}</b></div>
        <div class="row" style="font-size:12px"><span style="color:var(--dim)">Deixa de concorrer a</span><span style="color:var(--dim)">${fm(b.potential_return)}</span></div>
      </div>
      <div class="g2"><button class="btn ghost" data-act="cocancel">Manter aposta</button><button class="btn" data-act="coconfirm" style="background:var(--gold)">Encerrar</button></div>`;
    if (w.hidden) { w.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('open'))); setTimeout(() => { const c = w.querySelector('[data-act=cocancel]'); if (c) c.focus({ preventScroll: true }); }, 220); }
  } else if (!w.hidden) { w.classList.remove('open'); setTimeout(() => { if (!S.coBet) w.hidden = true; }, 200); }
}
function renderSheet() {
  const w = document.getElementById('sheet'), bodyEl = document.getElementById('sheetbody');
  const want = S.slipOpen && S.me && !['admin', 'elenco', 'odds', 'bilhetes', 'jogo'].includes(route());
  if (want) {
    bodyEl.innerHTML = slipBody();
    if (w.hidden) { w.hidden = false; document.body.style.overflow = 'hidden'; requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('open'))); }
  } else if (!w.hidden && !w.classList.contains('closing')) {
    w.classList.remove('open'); w.classList.add('closing'); document.body.style.overflow = '';
    setTimeout(() => { w.hidden = true; w.classList.remove('closing'); w.querySelector('.panel').style.transform = ''; }, 280);
  }
}
function openSlip() { S.slipOpen = true; renderSheet(); setTimeout(() => { const x = document.querySelector('#sheet .x'); if (x) x.focus({ preventScroll: true }); }, 300); }
function closeSlip() { S.slipOpen = false; renderSheet(); }
function render() {
  const r = route(), app = document.getElementById('app');
  const y = window.scrollY, same = render.last === r + (S.editing ? S.editing.id : '');
  let html;
  keepAwake(r === 'jogo' && !!S.adminPin);
  if (['admin', 'elenco', 'odds', 'bilhetes', 'jogo'].includes(r)) html = !S.adminPin ? vAdminGate() : r === 'admin' ? vAdmin() : r === 'elenco' ? vElenco() : r === 'bilhetes' ? vBilhetes() : r === 'jogo' ? vJogo() : vOdds();
  else if (!S.me) html = vLogin();
  else html = ({ mercados: vMercados, apostas: vApostas, ranking: vRanking, regras: vRegras }[r] || vMercados)();
  const active = document.activeElement, aid = active && (active.id || active.dataset.odd);
  app.innerHTML = html;
  renderSheet();
  if (aid) { const el = document.getElementById(aid) || document.querySelector(`[data-odd="${aid}"]`); if (el) { el.focus(); if (el.setSelectionRange && el.type !== 'range') { const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) {} } } }
  window.scrollTo(0, same ? y : 0); render.last = r + (S.editing ? S.editing.id : '');
}
async function refreshUser() {
  if (!S.me) return;
  try { const d = await rpc('get_my_bets', { p_name: S.me.name, p_pin: S.me.pin }); S.myBets = d; S.me.balance = d.balance; save('bet_me', S.me); }
  catch (e) { if (/PIN/.test(e.message)) { S.me = null; save('bet_me', null); } }
}
async function refresh(full) {
  try {
    await loadPublic(full);
    S.slip = S.slip.filter(id => { const s = sel(id); return s && !s.result; }); save('bet_slip', S.slip);
    const r = route();
    const jobs = [refreshUser()];
    if (r === 'ranking' || S.match.status === 'settled') jobs.push(rpc('get_leaderboard').then(d => S.board = d));
    if (r === 'bilhetes' && S.adminPin) jobs.push(rpc('admin_list_bets', { p_pin: S.adminPin }).then(d => S.allBets = d));
    if (S.match.status === 'settled') jobs.push(rpc('get_results_summary').then(d => S.results = d));
    await Promise.all(jobs);
  } catch (e) { if (full) toast('Sem conexão com o servidor', true); }
  const a = document.activeElement;
  const typing = a && (a.tagName === 'INPUT' || a.tagName === 'SELECT') && !full;
  if (!typing && !S.editing) render();
}

// ===== Ações =====
async function act(fn, okMsg) {
  if (S.busy) return; S.busy = true; render();
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(e.message, true); }
  finally { S.busy = false; await refresh(); render(); }
}
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, id = b.dataset.id;
  if (a !== 'settle' && a !== 'unsettle' && a !== 'delev' && a !== 'rmp' && a !== 'cancelmatch' && !(a === 'clock' && v === 'reset')) S.tapConfirm = null;
  switch (a) {
    case 'authtab': S.authTab = v; render(); break;
    case 'cat': S.cat = v; render(); break;
    case 'pick': {
      const s = sel(id); if (!s || S.match.status !== 'open') return;
      if (S.slip.includes(id)) S.slip = S.slip.filter(x => x !== id);
      else {
        if (SLIDERS[s.market_id] || s.market_id === 'PE') S.slip = S.slip.filter(x => !(sel(x) && sel(x).market_id === s.market_id));
        if (S.slip.length >= (S.params ? S.params.max_legs : 5)) { toast('Máximo de 5 seleções no boletim', true); return; } S.slip.push(id);
      }
      save('bet_slip', S.slip); render(); break;
    }
    case 'pe': {
      const k = b.dataset.t, n = Math.max(0, Math.min(9, S.pe[k] + Number(b.dataset.d)));
      const had = S.slip.find(x => x.startsWith('PE-'));
      S.pe[k] = n;
      if (had) { S.slip = S.slip.filter(x => x !== had); S.slip.push(`PE-${S.pe.a}-${S.pe.b}`); save('bet_slip', S.slip); }
      render(); break;
    }
    case 'slstep': setSlider(b.dataset.m, S.sl[b.dataset.m] + Number(b.dataset.d), true); break;
    case 'peset': {
      const had = S.slip.find(x => x.startsWith('PE-'));
      S.pe = { a: +b.dataset.a, b: +b.dataset.b };
      if (had) { S.slip = S.slip.filter(x => x !== had); S.slip.push(`PE-${S.pe.a}-${S.pe.b}`); save('bet_slip', S.slip); }
      render(); break;
    }
    case 'unpick': S.slip = S.slip.filter(x => x !== id); save('bet_slip', S.slip); if (!S.slip.length) S.slipOpen = false; render(); break;
    case 'clear': S.slip = []; save('bet_slip', S.slip); closeSlip(); render(); break;
    case 'openslip': openSlip(); break;
    case 'closeslip': closeSlip(); break;
    case 'mode': S.mode = v; render(); break;
    case 'qk': { const n = S.slip.length, bal = Number(S.me.balance); S.stake = v === 'all' ? Math.floor((S.mode === 'single' ? bal / n : bal) * 100) / 100 : Number(v); render(); break; }
    case 'bet': {
      const stake = Number(String(S.stake).replace(',', '.'));
      const ids = [...S.slip];
      await act(async () => {
        if (S.mode === 'single' && ids.length > 1) { for (const x of ids) await rpc('place_bet', { p_name: S.me.name, p_pin: S.me.pin, p_stake: stake, p_selection_ids: [x] }); }
        else await rpc('place_bet', { p_name: S.me.name, p_pin: S.me.pin, p_stake: stake, p_selection_ids: ids });
        S.slip = []; save('bet_slip', S.slip); S.slipOpen = false;
      }, 'Aposta feita! Veja em Minhas apostas.');
      break;
    }
    case 'share': {
      const sc = score(), r = S.board || [];
      const txt = `🏁 Fim de jogo: Papa John's ${sc.a} x ${sc.b} Tropa do K\n🏆 Campeão da bet: ${r[0] ? r[0].name + ' (' + fm(r[0].balance) + ' moedas)' : '—'}\n` + r.slice(1, 3).map((x, i) => `${i + 2}º ${x.name} (${fm(x.balance)})`).join('\n') + `\n${location.href.split('#')[0]}`;
      try { await navigator.clipboard.writeText(txt); toast('Resumo copiado! Cola no grupo.'); } catch (e) { toast('Não deu para copiar aqui', true); }
      break;
    }
    case 'ev': S.ev[b.dataset.k] = b.dataset.k === 'half' ? Number(v) : v; if (b.dataset.k === 'team' || b.dataset.k === 'type') { S.ev.player = ''; S.ev.assist = ''; } render(); break;
    case 'evown': S.ev.own = b.checked; S.ev.player = ''; S.ev.assist = ''; render(); break;
    case 'addev': {
      const E = S.ev;
      if (E.type === 'card' && !E.player) { toast('Escolha o jogador do cartão', true); return; }
      if (E.type === 'goal' && E.own && !E.player) { toast('Escolha quem fez o gol contra', true); return; }
      await act(() => rpc('admin_add_event', { p_pin: S.adminPin, p_type: E.type, p_half: E.half, p_team: E.team, p_player: E.player || null, p_assist: E.type === 'goal' && !E.own ? (E.assist || null) : null, p_own_goal: E.type === 'goal' && E.own, p_card_color: E.type === 'card' ? E.color : null }), 'Evento lançado');
      S.ev.player = ''; S.ev.assist = ''; S.ev.own = false; render(); break;
    }
    case 'delev': if (S.tapConfirm !== 'del' + id) { S.tapConfirm = 'del' + id; render(); return; } S.tapConfirm = null; await act(() => rpc('admin_delete_event', { p_pin: S.adminPin, p_id: Number(id) }), 'Evento apagado'); break;
    case 'setstatus': await act(() => rpc('admin_set_status', { p_pin: S.adminPin, p_status: v }), v === 'locked' ? 'Apostas travadas. Bom jogo!' : 'Apostas reabertas'); break;
    case 'settle': if (S.tapConfirm !== 'settle') { S.tapConfirm = 'settle'; render(); return; } S.tapConfirm = null; await act(async () => { const r = await rpc('admin_settle', { p_pin: S.adminPin }); toast(`Liquidado: ${r.placar} · ${r.apostas_liquidadas} apostas`); }); break;
    case 'cancelmatch': if (S.tapConfirm !== 'cancelmatch') { S.tapConfirm = 'cancelmatch'; render(); return; } S.tapConfirm = null; await act(() => rpc('admin_cancel_match', { p_pin: S.adminPin }), 'Jogo cancelado: Não pagou, resto devolvido'); break;
    case 'cashout': S.coBet = id; renderDialog(); break;
    case 'cocancel': S.coBet = null; renderDialog(); break;
    case 'coconfirm': {
      const bid = S.coBet; S.coBet = null; renderDialog();
      await act(async () => { const r = await rpc('cash_out', { p_name: S.me.name, p_pin: S.me.pin, p_bet: bid }); toast(`Cash out feito: +${fm(r.payout)} moedas no saldo`); });
      break;
    }
    case 'clock': {
      if (v === 'reset' && S.tapConfirm !== 'clockreset') { S.tapConfirm = 'clockreset'; render(); return; }
      if (v === 'reset') S.tapConfirm = null;
      const msg = { start: S.match.clock_phase === 'pre' ? 'Bola rolando! Apostas travadas' : 'Relógio rodando', pause: 'Relógio pausado', end_half: S.match.clock_phase === 'first' ? 'Fim do 1º tempo' : 'Fim de jogo', adjust: 'Relógio ajustado', reset: 'Relógio zerado' }[v];
      await act(async () => { const m = await rpc('admin_clock', { p_pin: S.adminPin, p_action: v, p_seconds: Number(b.dataset.s || 0) }); Object.assign(S.match, m); }, msg);
      break;
    }
    case 'livego': { const [type, x] = v.split(':'); S.live = { type, team: type === 'goal' ? x : null, color: type === 'card' ? x : null, own: false, player: null, assist: null, minute: null, step: type === 'goal' ? 'player' : 'team' }; render(); break; }
    case 'livecancel': S.live = null; render(); break;
    case 'livemin': { const L = S.live; L.minute = Math.max(1, (L.minute != null ? L.minute : clockMin()) + Number(b.dataset.d)); render(); break; }
    case 'liveteam': { const L = S.live; L.team = v || null; if (L.type === 'card') { L.step = 'player'; render(); } else await liveSave(); break; }
    case 'liveown': S.live.own = !S.live.own; render(); break;
    case 'liveplayer': { const L = S.live; L.player = id || null; if (L.type === 'goal' && !L.own && id) { L.step = 'assist'; render(); } else await liveSave(); break; }
    case 'liveassist': S.live.assist = id || null; await liveSave(); break;
    case 'unsettle': if (S.tapConfirm !== 'unsettle') { S.tapConfirm = 'unsettle'; render(); return; } S.tapConfirm = null; await act(() => rpc('admin_unsettle', { p_pin: S.adminPin }), 'Liquidação desfeita'); break;
    case 'adminout': S.adminPin = null; saveS('bet_admin', null); location.hash = 'mercados'; break;
    case 'openuser': S.openUser = S.openUser === v ? null : v; S.openAll = false; render(); break;
    case 'openall': S.openAll = true; render(); break;
    case 'closeall': S.openAll = false; S.openUser = null; render(); break;
    case 'elteam': S.elencoTeam = v; render(); break;
    case 'addp': await act(async () => { const pid = await rpc('admin_add_player', { p_pin: S.adminPin, p_team: v }); await loadPublic(); const p = ply(pid); if (p) S.editing = { id: pid, name: '', shirt: '', position: p.position, prof: 'Reserva', slot: p.slot, profile: p.profile, g: Number(p.goal_share), a: Number(p.assist_share), c: Number(p.card_prob) }; }, 'Jogador adicionado: coloque o nome'); break;
    case 'rmp': if (S.tapConfirm !== 'rmp') { S.tapConfirm = 'rmp'; render(); return; } S.tapConfirm = null; { const pid = S.editing.id; await act(async () => { await rpc('admin_remove_player', { p_pin: S.adminPin, p_player: pid }); S.editing = null; S.slip = S.slip.filter(x => !x.endsWith('-' + pid)); save('bet_slip', S.slip); }, 'Jogador removido'); } break;
    case 'editp': { const p = ply(id), prof = PROFILES.find(x => p.slot.startsWith(x.k)); S.editing = { id, name: p.name || '', shirt: p.shirt || '', position: p.position, prof: prof ? prof.k : '', slot: p.slot, profile: p.profile, g: Number(p.goal_share), a: Number(p.assist_share), c: Number(p.card_prob) }; render(); break; }
    case 'canceledit': S.editing = null; render(); break;
    case 'ppos': S.editing.position = v; render(); break;
    case 'pprof': { const x = PROFILES.find(y => y.k === v), e = S.editing; e.prof = v; e.g = x.g; e.a = x.a; e.c = x.c; e.profile = x.d; e.slot = v + (/\d+$/.test(ply(e.id).slot) && ply(e.id).slot.startsWith(v) ? ' ' + ply(e.id).slot.match(/\d+$/)[0] : ''); if (v === 'Goleiro') e.position = 'Goleiro'; render(); break; }
    case 'oddcat': S.oddCat = v; render(); break;
    case 'odddiscard': S.oddEdits = {}; render(); break;
    case 'oddsave': {
      const ed = { ...S.oddEdits };
      await act(async () => { for (const [sid, val] of Object.entries(ed)) { const n = Number(String(val).replace(',', '.')); if (!(n >= 1.01)) throw new Error('Odd inválida em ' + selLabel(sel(sid))); await rpc('admin_set_odd', { p_pin: S.adminPin, p_selection: sid, p_odd: n }); } S.oddEdits = {}; }, 'Odds salvas');
      break;
    }
  }
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'stake') { S.stake = t.value.replace(/[^0-9.,]/g, ''); clearTimeout(render.st); render.st = setTimeout(() => { const pos = t.selectionStart; renderSheet(); const el = document.getElementById('stake'); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(pos, pos); } catch (e) {} } }, 300); }
  if (t.dataset.sl) { setSlider(t.dataset.sl, Number(t.value), false); return; }
  if (t.dataset.rng) { S.editing[t.dataset.rng] = Number(t.value) / 100; clearTimeout(render.rg); render.rg = setTimeout(render, 60); }
  if (t.dataset.odd) { const s = sel(t.dataset.odd); const n = Number(t.value.replace(',', '.')); if (s && n === Number(s.odd)) delete S.oddEdits[s.id]; else S.oddEdits[t.dataset.odd] = t.value; clearTimeout(render.od); render.od = setTimeout(render, 500); }
  if (t.id === 'oddq') { S.oddQ = t.value; clearTimeout(render.q); render.q = setTimeout(render, 250); }
  if (t.name && S.editing && t.form && t.form.id === 'pform') S.editing[t.name] = t.value;
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset.evsel) { S.ev[t.dataset.evsel] = t.value; if (t.dataset.evsel === 'player' && S.ev.assist === t.value) S.ev.assist = ''; render(); }
});
document.addEventListener('submit', async ev => {
  ev.preventDefault(); const f = ev.target;
  if (f.id === 'auth') {
    const name = f.name.value.trim(), pin = f.pin.value.trim();
    if (!/^[0-9]{4,6}$/.test(pin)) { toast('O PIN precisa ter de 4 a 6 números', true); return; }
    await act(async () => { const d = await rpc(S.authTab === 'login' ? 'login_user' : 'register_user', { p_name: name, p_pin: pin }); S.me = { name: d.name, pin, balance: d.balance }; save('bet_me', S.me); }, S.authTab === 'login' ? 'Bem-vindo de volta!' : 'Conta criada: 100 moedas na mão');
  }
  if (f.id === 'admingate') {
    const pin = f.pin.value.trim();
    await act(async () => { await rpc('admin_check', { p_pin: pin }); S.adminPin = pin; saveS('bet_admin', pin); }, 'Admin liberado');
  }
  if (f.id === 'pform') {
    const e = S.editing;
    await act(async () => { await rpc('admin_update_player', { p_pin: S.adminPin, p_player: e.id, p_name: e.name, p_shirt: e.shirt, p_position: e.position, p_profile: e.profile, p_slot: e.slot, p_goal_share: e.g, p_assist_share: e.a, p_card_prob: e.c }); S.editing = null; }, 'Jogador salvo');
  }
});
window.addEventListener('hashchange', () => { S.editing = null; S.tapConfirm = null; if (route() === 'boletim') { history.replaceState(null, '', '#mercados'); S.slipOpen = true; } refresh(); render(); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (S.coBet) { S.coBet = null; renderDialog(); } else if (S.slipOpen) closeSlip(); });
{ // arrastar o boletim para baixo fecha
  let y0 = null, dy = 0; const panel = () => document.querySelector('#sheet .panel');
  document.addEventListener('touchstart', e => { const h = e.target.closest('#sheet .grab, #sheet .shead'); if (h) { y0 = e.touches[0].clientY; dy = 0; panel().style.transition = 'none'; } }, { passive: true });
  document.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); panel().style.transform = `translateY(${dy}px)`; }, { passive: true });
  document.addEventListener('touchend', () => { if (y0 == null) return; const p = panel(); p.style.transition = ''; y0 = null; if (dy > 90) closeSlip(); else p.style.transform = ''; });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

// ===== Início =====
if (route() === 'boletim') { history.replaceState(null, '', '#mercados'); S.slipOpen = true; }
refresh(true).then(render);
setInterval(() => { if (!document.hidden) refresh(); }, 8000);
}
