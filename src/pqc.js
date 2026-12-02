/* Qualidade de processo PQC: painel independente. Cada filtro recalcula tudo a partir dos registros embutidos. */
(() => {
'use strict';

/* ================= constantes ================= */
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const LIM = { ALERTA: 15, CRITICO: 30, ESD_META: 0.5, ESD_CRIT: 0.25, AB_ALERTA: 2, AB_CRIT: 7, AD_BOM: 80, AD_ATEN: 60, PARETO: 0.8, ESTAVEL_PP: 1 };
const ST = { 'Aprovado': 'A', 'Reprovado': 'R', 'Em Andamento': 'E', 'Aguardando Atribuição': 'G', 'Não Finalizado': 'N' };
const ST_NOME = { A: 'Aprovado', E: 'Em andamento', G: 'Aguardando atribuição', N: 'Não finalizado', R: 'Reprovado' };
const G_PQC = 'PQC - Inspeção Intermediaria', G_RX = 'Validação Raio X', G_OQC = 'OQC - Decap List Carregador', G_SU = 'Start-Up de linha', G_ESD = 'ESD/EOS';

const nI = new Intl.NumberFormat('pt-BR');
const nD = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nP = (d) => new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: d, maximumFractionDigits: d });
const P0 = nP(0), P1 = nP(1), P2 = nP(2), P3 = nP(3);
const pct = (v, d = 1) => (v == null || !isFinite(v) ? '—' : [P0, P1, P2, P3][d].format(v));
const sgn = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '') + f(Math.abs(v));
const pp = (v) => sgn(v * 100, (x) => nD.format(x)) + ' p.p.';
const dBR = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
const dhBR = (s) => dBR(s) + ' ' + s.slice(11, 16);
const mesC = (m) => MES[Number(m.slice(5, 7)) - 1];
const mesL = (m) => MES_L[Number(m.slice(5, 7)) - 1];
const DAY = 864e5;
const utc = (dia) => Date.parse(dia + 'T00:00:00Z');
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const segunda = (dia) => { const t = utc(dia); return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY); };
const isoWeek = (dia) => {
  const d = new Date(utc(dia));
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - y) / DAY - 3 + ((y.getUTCDay() + 6) % 7)) / 7);
};

/* ================= derivações ================= */
function modeloSimples(modelo) {
  return modelo.toUpperCase().replace(/\s+/g, ' ').trim().slice(0, 28);
}

let ROWS = [], CORTE = '', CORTE_DIA = '', MESES = [], SEMANAS = [], GRUPOS = [], LINHAS = [], ESD_LINHAS = [];
function prepare(raw) {
  ROWS = raw.map((r) => {
    const t = r.data_hora, dia = t.slice(0, 10);
    const m = r.tipo.match(/^(\d+)\s+(.+)$/);
    return {
      ...r, dia, mes: t.slice(0, 7), sem: segunda(dia), wk: isoWeek(dia), hora: Number(t.slice(11, 13)), dow: new Date(utc(dia)).getUTCDay(),
      grupo: m ? m[2] : r.tipo, etapa: m ? Number(m[1]) : 1, st: ST[r.status] || 'N', tn: (r.turno.match(/^(\d)/) || [])[1] ? r.turno[0] + 'º' : r.turno,
      ms: modeloSimples(r.modelo),
    };
  });
  ROWS.sort((a, b) => a.data_hora.localeCompare(b.data_hora));
  CORTE = ROWS[ROWS.length - 1].data_hora;
  CORTE_DIA = CORTE.slice(0, 10);
  MESES = [...new Set(ROWS.map((r) => r.mes))].sort();
  const gt = d3.rollups(ROWS, (v) => v.length, (r) => r.grupo).sort((a, b) => b[1] - a[1]);
  GRUPOS = gt.map((g) => g[0]);
  LINHAS = [...new Set(ROWS.map((r) => r.linha))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  SEMANAS = [];
  for (let t = utc(segunda(ROWS[0].dia)); t <= utc(CORTE_DIA); t += 7 * DAY) SEMANAS.push(iso(t));
  ESD_LINHAS = [...new Set(ROWS.filter(esdSemanal).map((r) => r.linha))];
}
const esdSemanal = (r) => r.grupo === G_ESD && /semanal/i.test(r.auditoria);

/* ================= estado e filtros ================= */
const S = { periodo: 'todos', turnos: new Set(), tipos: new Set(), linha: '', gran: 'wk', expand: new Set(),
  sort: { modelos: ['pend', -1], operadores: ['total', -1], risco: ['pontos', -1] }, busca: { modelos: '', operadores: '', risco: '' },
  mais: { modelos: false, operadores: false, risco: false, pend: false } };
const LIMITE_LINHAS = 12;
const LIMITE_POR = { modelos: 7 };
function limitar(chave, rows, rotulo) {
  const b = document.querySelector(`[data-more="${chave}"]`);
  const n = rows.length;
  if (b) {
    b.hidden = n <= (LIMITE_POR[chave] || LIMITE_LINHAS);
    b.textContent = S.mais[chave] ? 'Mostrar menos' : `Ver todos (${nI.format(n)} ${rotulo})`;
    b.setAttribute('aria-expanded', String(S.mais[chave]));
  }
  return S.mais[chave] ? rows : rows.slice(0, LIMITE_POR[chave] || LIMITE_LINHAS);
}
const base = () => ROWS.filter((r) => (!S.turnos.size || S.turnos.has(r.tn)) && (!S.tipos.size || S.tipos.has(r.grupo)) && (!S.linha || r.linha === S.linha));
const noPeriodo = (rows, p = S.periodo) => (p === 'todos' ? rows : rows.filter((r) => r.mes === p));
const prevMes = (m) => { const i = MESES.indexOf(m); return i > 0 ? MESES[i - 1] : null; };
const parcial = (m) => m === MESES[MESES.length - 1];
const fimPeriodo = (p) => {
  if (p === 'todos') return CORTE_DIA;
  const u = iso(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0));
  return u < CORTE_DIA ? u : CORTE_DIA;
};
function contar(rows) {
  const c = { total: rows.length, A: 0, R: 0, E: 0, G: 0, N: 0 };
  for (const r of rows) c[r.st] += 1;
  c.pend = c.E + c.G + c.N;
  c.idx = c.total ? c.A / c.total : null;
  return c;
}
const diasAberto = (r) => Math.floor((Date.parse(CORTE + 'Z') - Date.parse(r.data_hora + 'Z')) / DAY);

/* ================= utilidades de DOM / SVG ================= */
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const $ = (id) => document.getElementById(id);
function svgIn(box, w, h) { box.replaceChildren(); return d3.select(box).append('svg').attr('class', 'vz').attr('width', '100%').attr('viewBox', `0 0 ${w} ${h}`).attr('role', 'img'); }
function textW(svg, arr, cls) { const t = svg.append('text').attr('class', cls || ''); let m = 0; for (const s of arr) { t.text(s); m = Math.max(m, t.node().getComputedTextLength()); } t.remove(); return m; }
function tipFor(box) {
  const tip = el('div', 'tip'); tip.hidden = true; box.append(tip);
  return {
    show(ev, head, rows) {
      tip.replaceChildren(el('div', 'h', head));
      rows.forEach(([k, v, cls]) => { const r = el('div', 'r'); const s = el('span', null, k); if (cls) s.prepend(el('i', 'sq ' + cls)); r.append(s, el('b', null, v)); tip.append(r); });
      tip.hidden = false;
      const b = box.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      let x = ev.clientX - b.left + 14, y = ev.clientY - b.top + 14;
      if (x + tw > b.width) x = ev.clientX - b.left - tw - 14;
      if (y + th > b.height) y = ev.clientY - b.top - th - 14;
      tip.style.left = Math.max(0, Math.min(x, b.width - tw)) + 'px';
      tip.style.top = Math.max(0, y) + 'px';
    },
    hide() { tip.hidden = true; },
  };
}
const animated = new Set();
function animate(box, name) { if (animated.has(name)) return; animated.add(name); box.classList.add('anim'); setTimeout(() => box.classList.remove('anim'), 1100); }
function mini(value, max, label, tone, big) {
  const m = el('div', 'mini' + (tone ? ' is-' + tone : '')); const t = el('div', 't'); const i = el('i');
  i.style.width = (max ? Math.min(1, Math.max(0, value / max)) * 100 : 0) + '%'; t.append(i);
  m.append(t, el('span', big ? 'big' : null, label)); return m;
}
function pn(v, n, cls) {
  const s = el('span', 'pn' + (cls ? ' ' + cls : ''));
  if (!n) return s;
  s.append(el('b', null, pct(v, v < 0.01 && v > 0 ? 2 : 1)), el('i', null, nI.format(n)));
  return s;
}
function arrow(cur, prev, goodUp = true) {
  if (cur == null || prev == null) return el('span', 'arw');
  const d = cur - prev;
  const a = el('span', 'arw');
  if (Math.abs(d) < 0.001) { a.textContent = '→'; a.classList.add('is-flat'); a.title = 'estável'; return a; }
  a.textContent = d > 0 ? '▲' : '▼';
  a.classList.add((d > 0) === goodUp ? 'is-good' : 'is-bad');
  a.title = (d > 0 ? '+' : '−') + nD.format(Math.abs(d) * 100) + ' p.p. contra o período anterior';
  return a;
}
function segbar(box, parts) {
  box.replaceChildren();
  const tot = parts.reduce((s, p) => s + p.n, 0);
  if (!tot) { const i = el('i', 'k-info', 'nenhum registro'); i.style.flex = '1'; box.append(i); return; }
  parts.filter((p) => p.n).forEach((p) => { const i = el('i', 'k-' + p.k, `${nI.format(p.n)} ${p.label}`); i.style.flex = String(p.n); i.title = `${p.label}: ${nI.format(p.n)}`; box.append(i); });
}
function sortable(table, key, cols, rerender) {
  const thead = el('thead'); const tr = el('tr');
  cols.forEach((c) => {
    const th = el('th', c.cls || null); th.scope = 'col';
    if (c.sort) {
      const [k, dir] = S.sort[key];
      th.setAttribute('aria-sort', k === c.sort ? (dir === 1 ? 'ascending' : 'descending') : 'none');
      const b = el('button', null, c.label); b.type = 'button';
      b.addEventListener('click', () => { const s = S.sort[key]; if (s[0] === c.sort) s[1] *= -1; else { s[0] = c.sort; s[1] = c.text ? 1 : -1; } rerender(); });
      th.append(b);
    } else th.textContent = c.label;
    tr.append(th);
  });
  thead.append(tr); table.append(thead);
}
const sorter = (key) => (a, b) => {
  const [k, dir] = S.sort[key]; const x = a[k], y = b[k];
  if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
  return (typeof x === 'string' ? x.localeCompare(y, 'pt-BR', { numeric: true }) : x - y) * dir || b.total - a.total;
};

/* ================= cálculos compartilhados ================= */
function semanasDo(p) { return p === 'todos' ? SEMANAS : SEMANAS.filter((s) => s.slice(0, 7) === p); }
function esdCobertura(B, p) {
  const sems = semanasDo(p);
  const feitas = new Map();
  for (const r of B) {
    if (!esdSemanal(r)) continue;
    if (p !== 'todos' && r.sem.slice(0, 7) !== p) continue;
    if (!feitas.has(r.linha)) feitas.set(r.linha, new Set());
    feitas.get(r.linha).add(r.sem);
  }
  const linhas = ESD_LINHAS.filter((l) => !S.linha || l === S.linha);
  return { sems: sems.length, linhas: linhas.map((l) => ({ linha: l, semanas: feitas.has(l) ? feitas.get(l).size : 0, cob: sems.length ? (feitas.has(l) ? feitas.get(l).size : 0) / sems.length : 0 })).sort((a, b) => a.cob - b.cob || a.linha.localeCompare(b.linha)) };
}
function aderencia(C, esd, comESD) {
  const n = (g, e) => C.filter((r) => r.grupo === g && r.etapa === e).length;
  const pil = (g, e) => { const i = n(g, 1), f = n(g, e); return { v: i ? Math.min(1, f / i) : null, ini: i, fim: f }; };
  const out = { pqc: pil(G_PQC, 3), raiox: pil(G_RX, 2), oqc: pil(G_OQC, 5) };
  const tot = esd.linhas.reduce((s, l) => s + l.semanas, 0), poss = esd.linhas.length * esd.sems;
  out.esd = { v: comESD && poss ? tot / poss : null, ini: poss, fim: tot, linhas: esd.linhas.length };
  const vals = ['pqc', 'raiox', 'oqc', 'esd'].map((k) => out[k].v).filter((v) => v != null);
  out.pilares = vals.length;
  out.indice = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) : null;
  return out;
}
function riscoLinhas(C, B, p) {
  const fim = fimPeriodo(p);
  const esd = new Map(esdCobertura(B, p).linhas.map((l) => [l.linha, l]));
  const sems = semanasDo(p).length;
  const g = d3.groups(C, (r) => r.linha);
  return g.map(([linha, rs]) => {
    const c = contar(rs);
    const ultima = d3.max(rs, (r) => r.dia);
    const dias = Math.round((utc(fim) - utc(ultima)) / DAY);
    const e = esd.get(linha);
    const cob = e ? e.cob : null;
    const pontos = (dias >= LIM.CRITICO ? 2 : dias >= LIM.ALERTA ? 1 : 0) + (cob == null ? 0 : cob < LIM.ESD_CRIT ? 2 : cob < LIM.ESD_META ? 1 : 0) + 2 * c.R + (c.pend ? 1 : 0);
    return { linha, total: c.total, ultima, dias, esd: cob, esdSem: e ? e.semanas : null, sems, reprov: c.R, pend: c.pend, pontos, nivel: pontos >= 3 ? 'crítico' : pontos >= 1 ? 'atenção' : 'em dia' };
  });
}
function projecao(B) {
  const ult = MESES[MESES.length - 1];
  const rs = B.filter((r) => r.mes === ult);
  const dias = new Set(rs.map((r) => r.dia)).size;
  if (!dias) return null;
  const y = Number(ult.slice(0, 4)), mo = Number(ult.slice(5, 7)), nd = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  let uteis = 0; for (let d = 1; d <= nd; d += 1) if (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() !== 0) uteis += 1;
  const ritmo = rs.length / dias;
  return { mes: ult, total: rs.length, dias, ritmo, uteis, proj: Math.round(ritmo * uteis) };
}

/* ================= tema ================= */
function initTema() {
  const root = document.documentElement, btn = $('pq-tema'), mq = matchMedia('(prefers-color-scheme: dark)');
  const eff = () => root.dataset.theme || (mq.matches ? 'dark' : 'light');
  const sync = () => { const dk = eff() === 'dark'; btn.setAttribute('aria-pressed', String(dk)); btn.querySelector('.theme-lbl').textContent = dk ? 'Modo claro' : 'Modo escuro'; };
  btn.addEventListener('click', () => { const nx = eff() === 'dark' ? 'light' : 'dark'; root.dataset.theme = nx; try { localStorage.setItem('painel-demonstracao-tema', nx); } catch (e) { /* sem armazenamento */ } sync(); });
  if (mq.addEventListener) mq.addEventListener('change', sync);
  sync();
}

/* ================= filtros ================= */
function fillFiltros() {
  $('f-periodo').replaceChildren(new Option(`Acumulado (${mesC(MESES[0])}/${MESES[0].slice(2, 4)}–${mesC(MESES[MESES.length - 1])}/${MESES[MESES.length - 1].slice(2, 4)})`, 'todos'),
    ...MESES.map((m) => new Option(`${mesL(m)} ${m.slice(0, 4)}${parcial(m) ? ' (parcial)' : ''}`, m)));
  $('f-linha').replaceChildren(new Option('Todas as linhas', ''), ...LINHAS.map((l) => new Option(l, l)));
  const fc = $('f-tipo'); fc.replaceChildren();
  GRUPOS.forEach((g) => {
    const b = el('button', 'chip-btn', g); b.type = 'button'; b.dataset.g = g;
    b.addEventListener('click', () => { if (S.tipos.has(g)) S.tipos.delete(g); else S.tipos.add(g); if (S.tipos.size === GRUPOS.length) S.tipos.clear(); render(); });
    fc.append(b);
  });
  $('reg-mes').replaceChildren(...MESES.slice().reverse().map((m) => new Option(`${mesL(m)} ${m.slice(0, 4)}${parcial(m) ? ' (parcial)' : ''}`, m)));
}
function initFiltros() {
  const sp = $('f-periodo');
  sp.addEventListener('change', () => { S.periodo = sp.value; render(); });
  const ft = $('f-turno');
  ['Todos', '1º', '2º', '3º'].forEach((t) => {
    const b = el('button', null, t === 'Todos' ? 'Todos' : t + ' turno'); b.type = 'button'; b.dataset.t = t;
    b.addEventListener('click', () => { if (t === 'Todos') S.turnos.clear(); else if (S.turnos.has(t)) S.turnos.delete(t); else S.turnos.add(t); if (S.turnos.size === 3) S.turnos.clear(); render(); });
    ft.append(b);
  });
  const sl = $('f-linha');
  sl.addEventListener('change', () => { S.linha = sl.value; render(); });
  $('f-limpar').addEventListener('click', () => { S.periodo = 'todos'; S.turnos.clear(); S.tipos.clear(); S.linha = ''; render(); });
  document.querySelectorAll('#f-gran [data-gran]').forEach((b) => b.addEventListener('click', () => { S.gran = b.dataset.gran; render(); }));
  document.querySelectorAll('[data-more]').forEach((b) => b.addEventListener('click', () => { S.mais[b.dataset.more] = !S.mais[b.dataset.more]; render(); }));
  [['s-modelo', 'modelos'], ['s-operador', 'operadores']].forEach(([id, k]) => $(id).addEventListener('input', (e) => { S.busca[k] = e.target.value.trim().toLowerCase(); render(); }));
  initRegistros();
}
function syncFiltros() {
  $('f-periodo').value = S.periodo;
  $('f-linha').value = S.linha;
  document.querySelectorAll('#f-turno button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === 'Todos' ? !S.turnos.size : S.turnos.has(b.dataset.t))));
  document.querySelectorAll('#f-tipo button').forEach((b) => b.setAttribute('aria-pressed', String(S.tipos.has(b.dataset.g))));
  document.querySelectorAll('#f-gran button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gran === S.gran)));
  const ativos = [];
  if (S.periodo !== 'todos') ativos.push(mesC(S.periodo) + '/' + S.periodo.slice(2, 4));
  if (S.turnos.size) ativos.push([...S.turnos].sort().join('+') + ' turno');
  if (S.linha) ativos.push(S.linha);
  if (S.tipos.size) ativos.push(S.tipos.size === 1 ? [...S.tipos][0] : S.tipos.size + ' tipos');
  $('f-limpar').hidden = !ativos.length;
  $('tb-filtros').textContent = ativos.length ? ativos.join(' · ') : 'nenhum';
}
const pick = (m) => { S.periodo = S.periodo === m ? 'todos' : m; render(); };

/* ================= seções ================= */
function heroKPIs(ctx) {
  const { C, B, cnt, prev, risco, proj } = ctx;
  $('tb-periodo').textContent = S.periodo === 'todos' ? `${mesC(MESES[0])} – ${mesC(MESES[MESES.length - 1])} ${MESES[0].slice(0, 4)}` : `${mesL(S.periodo)} ${S.periodo.slice(0, 4)}`;
  $('tb-registros').textContent = nI.format(C.length);
  $('tb-corte').textContent = dhBR(CORTE);
  const fech = MESES.filter((m) => !parcial(m));
  const mediaMes = fech.length ? fech.reduce((s, m) => s + B.filter((r) => r.mes === m).length, 0) / fech.length : null;
  const dias = new Set(C.map((r) => r.dia)).size;
  const ritmo = dias ? C.length / dias : null;
  const pDias = prev ? new Set(prev.rows.map((r) => r.dia)).size : 0;
  const pRitmo = pDias ? prev.rows.length / pDias : null;
  const emDia = risco.filter((r) => r.dias < LIM.ALERTA).length;
  const crit = risco.filter((r) => r.nivel === 'crítico').length;
  const abertas = C.filter((r) => r.st !== 'A' && r.st !== 'R');
  const velha = abertas.length ? d3.max(abertas, diasAberto) : null;
  const tone = (v, b, a) => (v == null ? 'info' : v >= b ? 'ok' : v >= a ? 'warn' : 'bad');
  const parc = S.periodo !== 'todos' && parcial(S.periodo);
  const varTot = prev && !parc ? C.length / prev.rows.length - 1 : null;
  const k = [
    { lbl: 'Auditorias', v: nI.format(cnt.total), sig: varTot == null ? 'info' : varTot < -0.1 ? 'bad' : varTot < 0 ? 'warn' : 'ok',
      ctx: S.periodo === 'todos' ? [['média de ', ''], [nI.format(Math.round(mediaMes || 0)), 'b'], [' por mês fechado', '']]
        : parc ? [['mês parcial · ', ''], [nI.format(dias), 'b'], [' dias com registro', '']]
        : prev ? [[sgn(varTot, (x) => P1.format(x)), 'b'], [' contra ' + mesC(prev.mes), '']] : [['primeiro mês da série', '']] },
    { lbl: 'Índice de aprovação', v: cnt.idx == null ? '—' : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cnt.idx * 100), small: '%', sig: cnt.idx == null ? 'info' : cnt.idx >= 0.98 ? 'ok' : cnt.idx >= 0.95 ? 'warn' : 'bad',
      ctx: prev ? [[pp(cnt.idx - prev.cnt.idx), 'b'], [' contra ' + mesC(prev.mes), '']] : [[nI.format(cnt.A), 'b'], [' aprovadas de ', ''], [nI.format(cnt.total), 'b']] },
    { lbl: 'Linhas em dia', v: nI.format(emDia), small: 'de ' + nI.format(risco.length), sig: tone(risco.length ? emDia / risco.length : null, 0.9, 0.7),
      ctx: [['auditadas há menos de ', ''], [String(LIM.ALERTA), 'b'], [' dias do fim do período', '']] },
    { lbl: 'Ritmo diário', v: ritmo == null ? '—' : nD.format(ritmo), small: '/dia', sig: pRitmo == null ? 'info' : ritmo / pRitmo - 1 < -0.1 ? 'bad' : ritmo < pRitmo ? 'warn' : 'ok',
      ctx: pRitmo != null ? [[sgn(ritmo / pRitmo - 1, (x) => P1.format(x)), 'b'], [' contra ' + mesC(prev.mes), '']] : [['em ', ''], [nI.format(dias), 'b'], [' dias com registro', '']] },
    { lbl: 'Pendências', v: nI.format(cnt.pend), sig: !cnt.pend ? 'ok' : velha >= LIM.AB_CRIT ? 'bad' : velha >= LIM.AB_ALERTA ? 'warn' : 'ok',
      ctx: cnt.pend ? [['mais antiga há ', ''], [nI.format(velha), 'b'], [' dias', '']] : [['nenhuma pendência no filtro', '']] },
  ];
  if (proj && (S.periodo === 'todos' || S.periodo === proj.mes)) k[0].ctx2 = `projeção ${mesC(proj.mes)}: ≈${nI.format(proj.proj)}`;
  const box = $('kpis'); box.replaceChildren();
  k.forEach((x) => {
    const a = el('article', 'kpi');
    const sig = el('i', 'sig s-' + x.sig); sig.title = { ok: 'Dentro do esperado', warn: 'Atenção', bad: 'Pede ação', info: 'Sem comparação' }[x.sig];
    const v = el('p', 'v', x.v); if (x.small) v.append(el('small', null, x.small));
    const c = el('p', 'ctx'); x.ctx.forEach(([t, b]) => c.append(b ? el('b', null, t) : document.createTextNode(t)));
    if (x.ctx2) { c.append(el('br')); c.append(document.createTextNode(x.ctx2)); }
    a.append(sig, el('p', 'lbl', x.lbl), v, c);
    box.append(a);
  });
}

function statusGrid(ctx) {
  const { cnt, C } = ctx;
  const box = $('sgrid'); box.replaceChildren();
  const tot = el('div', 'sc sc--total');
  tot.append(el('span', 'lbl', 'Total de auditorias'), el('b', 'n', nI.format(cnt.total)));
  box.append(tot);
  const ordem = ['A', 'E', 'G', 'N', 'R'];
  ordem.forEach((k) => {
    const c = el('div', 'sc');
    c.append(el('span', 'lbl', ST_NOME[k] === 'Aprovado' ? 'Aprovadas' : ST_NOME[k] === 'Reprovado' ? 'Reprovadas' : ST_NOME[k]), el('b', 'n', nI.format(cnt[k])));
    box.append(c);
  });
  // tendência: última semana contra a anterior
  const sems = [...new Set(C.map((r) => r.sem))].filter((s) => iso(utc(s) + 6 * DAY) <= CORTE_DIA).sort();
  const tr = el('div', 'sc sc--trend');
  if (sems.length >= 2) {
    const a = contar(C.filter((r) => r.sem === sems[sems.length - 1])), b = contar(C.filter((r) => r.sem === sems[sems.length - 2]));
    const d = a.idx - b.idx;
    const est = Math.abs(d * 100) < LIM.ESTAVEL_PP ? 'Estável' : d > 0 ? 'Melhorando' : 'Piorando';
    const tone = est === 'Estável' ? 'ok' : d > 0 ? 'good' : 'bad';
    const h = el('div', 'trend-h'); h.append(el('i', 'dot is-' + tone), el('span', null, est), el('span', 'arw ' + (d >= 0 ? 'is-good' : 'is-bad'), d >= 0 ? '▲' : '▼'));
    tr.append(el('span', 'lbl', 'Tendência do índice'), h, el('b', 'n n--sm', pp(d)), el('span', 'mut', `WK${String(isoWeek(sems[sems.length - 1])).padStart(2, '0')} contra WK${String(isoWeek(sems[sems.length - 2])).padStart(2, '0')}`));
  } else tr.append(el('span', 'lbl', 'Tendência do índice'), el('b', 'n n--sm', '—'), el('span', 'mut', 'menos de duas semanas completas no filtro'));
  box.append(tr);
  ordem.forEach((k) => {
    const c = el('div', 'sc sc--pct');
    const fr = cnt.total ? cnt[k] / cnt.total : null;
    c.append(el('span', 'lbl', '% ' + ST_NOME[k].toLowerCase()), el('b', 'n st-txt-' + k, fr == null ? '—' : pct(fr, fr > 0 && fr < 0.01 ? 3 : 2)));
    const bar = el('div', 'sbar'); const i = el('i', 'st-' + k); i.style.width = (cnt.total ? Math.max(cnt[k] ? 1.5 : 0, (cnt[k] / cnt.total) * 100) : 0) + '%'; bar.append(i);
    c.append(bar);
    box.append(c);
  });
}

function tabelaTipos(ctx) {
  const { C, prev } = ctx;
  const t = $('t-tipos'); t.replaceChildren();
  sortable(t, 'x', [{ label: 'Tipo de auditoria' }, { label: '% aprovado', cls: 'r' }, { label: '% reprov.', cls: 'r' }, { label: '% aguard.', cls: 'r' }, { label: '% andam.', cls: 'r' }, { label: '% não fin.', cls: 'r hide-sm' }, { label: 'Total', cls: 'r' }], () => {});
  const tb = el('tbody');
  const ref = prev ? prev.rows : (() => { const f = MESES.filter((m) => !parcial(m)); return f.length >= 2 ? ctx.B.filter((r) => r.mes === f[f.length - 2]) : null; })();
  const cur2 = prev ? null : (() => { const f = MESES.filter((m) => !parcial(m)); return f.length ? ctx.B.filter((r) => r.mes === f[f.length - 1]) : null; })();
  const gs = d3.groups(C, (r) => r.grupo).map(([g, rs]) => ({ g, c: contar(rs) })).sort((a, b) => b.c.total - a.c.total);
  gs.forEach(({ g, c }) => {
    const tr = el('tr', 'clk' + (S.tipos.has(g) ? ' is-sel' : ''));
    tr.addEventListener('click', () => { if (S.tipos.has(g) && S.tipos.size === 1) S.tipos.clear(); else { S.tipos.clear(); S.tipos.add(g); } render(); });
    const r0 = ref ? contar(ref.filter((r) => r.grupo === g)) : null;
    const r1 = prev ? c : cur2 ? contar(cur2.filter((r) => r.grupo === g)) : null;
    const ap = el('td', 'r'); ap.append(arrow(r1 && r1.total ? r1.idx : null, r0 && r0.total ? r0.idx : null, true), pn(c.A / c.total, c.A, 'is-good'));
    tr.append(el('td', 'name', g), ap, td(pn(c.R / c.total, c.R, 'is-red')), td(pn(c.G / c.total, c.G, 'is-navy')), td(pn(c.E / c.total, c.E, 'is-amber')), td(pn(c.N / c.total, c.N, 'is-amber'), 'hide-sm'), el('td', 'r big', nI.format(c.total)));
    tb.append(tr);
  });
  const all = contar(C);
  const sum = el('tr', 'sum');
  sum.append(el('td', null, 'Total'), td(pn(all.A / all.total, all.A, 'is-good')), td(pn(all.R / all.total, all.R, 'is-red')), td(pn(all.G / all.total, all.G, 'is-navy')), td(pn(all.E / all.total, all.E, 'is-amber')), td(pn(all.N / all.total, all.N, 'is-amber'), 'hide-sm'), el('td', 'r big', nI.format(all.total)));
  tb.append(sum);
  t.append(tb);
  function td(node, extra) { const c = el('td', 'r' + (extra ? ' ' + extra : '')); c.append(node); return c; }
}

function tabelaModelos(ctx) {
  const { C } = ctx;
  const t = $('t-modelos'); t.replaceChildren();
  const rerender = () => tabelaModelos(ctx);
  sortable(t, 'modelos', [
    { label: 'Modelo simplificado', sort: 'ms', text: true }, { label: '% andam.', cls: 'r', sort: 'pE' }, { label: '% reprov.', cls: 'r', sort: 'pR' },
    { label: '% aguard.', cls: 'r hide-sm', sort: 'pG' }, { label: '% aprovado', cls: 'r', sort: 'idx' }, { label: 'Total', cls: 'r', sort: 'total' }], rerender);
  const q = S.busca.modelos;
  const rows = d3.groups(C, (r) => r.ms).map(([ms, rs]) => { const c = contar(rs); return { ms, rs, c, total: c.total, pend: c.pend / c.total, pE: c.E / c.total, pR: c.R / c.total, pG: c.G / c.total, idx: c.idx, fam: rs[0].fam }; })
    .filter((r) => !q || r.ms.toLowerCase().includes(q) || r.fam.toLowerCase().includes(q)).sort(sorter('modelos'));
  const vis = limitar('modelos', rows, 'modelos');
  const tb = el('tbody');
  const td = (node, cls) => { const c = el('td', 'r' + (cls ? ' ' + cls : '')); c.append(node); return c; };
  vis.forEach((r) => {
    const tr = el('tr');
    const n = el('td', 'name');
    const bt = el('button', 'exp', S.expand.has(r.ms) ? '⊟' : '⊞'); bt.type = 'button'; bt.setAttribute('aria-label', 'Abrir linhas de ' + r.ms);
    bt.addEventListener('click', () => { if (S.expand.has(r.ms)) S.expand.delete(r.ms); else S.expand.add(r.ms); rerender(); });
    n.append(bt, document.createTextNode(r.ms)); n.append(el('small', null, r.fam));
    tr.append(n, td(pn(r.pE, r.c.E, 'is-amber')), td(pn(r.pR, r.c.R, 'is-red')), td(pn(r.pG, r.c.G, 'is-navy'), 'hide-sm'), td(pn(r.idx, r.c.A, 'is-good')), el('td', 'r big', nI.format(r.total)));
    tb.append(tr);
    if (S.expand.has(r.ms)) {
      d3.groups(r.rs, (x) => x.linha).map(([l, ls]) => ({ l, c: contar(ls) })).sort((a, b) => b.c.total - a.c.total).forEach(({ l, c }) => {
        const s = el('tr', 'sub');
        s.append(el('td', 'subname', '↳ ' + l), td(pn(c.E / c.total, c.E, 'is-amber')), td(pn(c.R / c.total, c.R, 'is-red')), td(pn(c.G / c.total, c.G, 'is-navy'), 'hide-sm'), td(pn(c.idx, c.A, 'is-good')), el('td', 'r', nI.format(c.total)));
        tb.append(s);
      });
    }
  });
  t.append(tb);
}

function evolucao(ctx) {
  const { B } = ctx;
  const box = $('c-evo'), sc = $('evo-scroll');
  const key = S.gran === 'mes' ? (r) => r.mes : S.gran === 'dia' ? (r) => r.dia : (r) => r.sem;
  const lab = S.gran === 'mes' ? (k) => mesC(k) + '/' + k.slice(2, 4) : S.gran === 'dia' ? (k) => k.slice(8, 10) + '/' + k.slice(5, 7) : (k) => 'WK' + String(isoWeek(k)).padStart(2, '0');
  $('evo-titulo').textContent = S.gran === 'mes' ? 'Por mês' : S.gran === 'dia' ? 'Por dia' : 'Por semana (WK)';
  const g = d3.groups(B, key).map(([k, rs]) => ({ k, c: contar(rs), mes: rs[0].mes })).sort((a, b) => a.k.localeCompare(b.k));
  if (!g.length) { box.replaceChildren(el('p', 'empty', 'Nenhum registro no filtro.')); return; }
  const avail = Math.max(320, sc.clientWidth || 900);
  const ml = 46, mr = 50, mt = 30, mb = 34;
  const w = avail, h = 330;
  box.style.width = '';
  const bw = (w - ml - mr) / g.length;
  const svg = svgIn(box, w, h).attr('aria-label', 'Evolução do índice de aprovação');
  const maxBar = d3.max(g, (d) => d.c.A) || 1;
  const y = d3.scaleLinear([0, maxBar / 0.62], [h - mb, mt]);
  const yR = d3.scaleLinear([0, 1], [h - mb, mt]);
  const x = d3.scaleBand(g.map((d) => d.k), [ml, w - mr]).paddingInner(bw < 8 ? 0.1 : 0.2).paddingOuter(0.1);
  const sub = x.bandwidth();
  y.ticks(4).filter((t) => t <= maxBar * 1.1).forEach((t) => {
    svg.append('line').attr('class', t === 0 ? 'base' : 'grid').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t));
    svg.append('text').attr('x', ml - 8).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(nI.format(t));
  });
  [0, 0.2, 0.4, 0.6, 0.8, 1].forEach((t) => svg.append('text').attr('x', w - mr + 8).attr('y', yR(t)).attr('dy', '0.32em').text(P0.format(t)));
  const sel = S.periodo;
  const dimmed = (d) => sel !== 'todos' && d.mes !== sel;
  const gB = svg.append('g').attr('class', 'grow');
  const wA = sub * 0.58, wO = sub * 0.34, gap = sub * 0.08;
  g.forEach((d) => {
    const x0 = x(d.k);
    const op = dimmed(d) ? 0.25 : 1;
    gB.append('rect').attr('class', 'bar').attr('x', x0).attr('width', wA).attr('y', y(d.c.A)).attr('height', y(0) - y(d.c.A)).style('opacity', op);
    let acc = 0;
    ['E', 'G', 'N', 'R'].forEach((k) => {
      if (!d.c[k]) return;
      gB.append('rect').attr('class', 'st-f-' + k).attr('x', x0 + wA + gap).attr('width', wO).attr('y', y(acc + d.c[k])).attr('height', Math.max(1.5, y(acc) - y(acc + d.c[k]))).style('opacity', op);
      acc += d.c[k];
    });
    if (bw >= 26) {
      svg.append('text').attr('class', 'val' + (bw < 40 ? ' val--xs' : '')).attr('text-anchor', 'middle').attr('x', x0 + wA / 2).attr('y', y(d.c.A) - 6).style('opacity', op).text(nI.format(d.c.A));
      if (acc && bw >= 40) svg.append('text').attr('class', 'val val--sm').attr('text-anchor', 'middle').attr('x', x0 + wA + gap + wO / 2).attr('y', y(acc) - 6).style('opacity', op).text(nI.format(acc));
    }
  });
  const cx = (d) => x(d.k) + sub / 2;
  svg.append('path').datum(g).attr('class', 'line line--good').attr('d', d3.line().x(cx).y((d) => yR(d.c.idx)));
  svg.selectAll('circle.pt').data(g).join('circle').attr('class', 'pt pt--good').attr('cx', cx).attr('cy', (d) => yR(d.c.idx)).attr('r', bw < 10 ? 1.8 : 4).style('opacity', (d) => (dimmed(d) ? 0.3 : 1));
  const passoIx = Math.max(1, Math.ceil(44 / bw));
  const minIx = d3.least(g, (d) => d.c.idx);
  if (bw >= 3) {
    svg.selectAll('text.ix').data(g.filter((d, i) => i % passoIx === 0 || d === minIx || i === g.length - 1)).join('text').attr('class', 'val val--good').attr('text-anchor', 'middle').attr('x', cx)
      .attr('y', (d) => yR(d.c.idx) - 10).style('opacity', (d) => (dimmed(d) ? 0.3 : 1)).text((d) => pct(d.c.idx, 1));
  }
  const every = Math.max(1, Math.ceil(38 / bw));
  svg.selectAll('text.xl').data(g.filter((d, i) => i % every === 0)).join('text').attr('class', (d) => (d.mes === sel ? 'strong' : null)).attr('text-anchor', 'middle').attr('x', cx).attr('y', h - 10).text((d) => lab(d.k));
  const tip = tipFor(sc.parentElement);
  svg.selectAll('rect.hit').data(g).join('rect').attr('class', 'hit').attr('x', (d) => x(d.k) - (x.step() - sub) / 2).attr('width', x.step()).attr('y', 0).attr('height', h - mb)
    .on('mousemove', (ev, d) => tip.show(ev, S.gran === 'dia' ? DOW[new Date(utc(d.k)).getUTCDay()] + ', ' + dBR(d.k) : S.gran === 'wk' ? lab(d.k) + ' · semana de ' + dBR(d.k) : mesL(d.k) + ' ' + d.k.slice(0, 4), [
      ['Índice de aprovação', pct(d.c.idx, 2)], ['Aprovado', nI.format(d.c.A), 'st-A'], ['Em andamento', nI.format(d.c.E), 'st-E'], ['Aguardando', nI.format(d.c.G), 'st-G'],
      ['Não finalizado', nI.format(d.c.N), 'st-N'], ['Reprovado', nI.format(d.c.R), 'st-R'], ['Total', nI.format(d.c.total)]]))
    .on('mouseleave', () => tip.hide())
    .on('click', (ev, d) => pick(d.mes));
  animate(box, 'evo');
}

function projecaoMensal(ctx) {
  const { B, proj } = ctx;
  const meses = MESES.map((m) => ({ m, c: contar(B.filter((r) => r.mes === m)) }));
  const fech = meses.filter((d) => !parcial(d.m) && d.c.total);
  const pico = fech.length ? fech.reduce((a, b) => (b.c.total > a.c.total ? b : a)) : null;
  const ult = fech[fech.length - 1];
  const media = fech.length ? d3.mean(fech, (d) => d.c.total) : null;
  const stats = $('stats'); stats.replaceChildren();
  const st = (lbl, v, em, cls) => { const d = el('div', cls || null); d.append(el('span', 'lbl', lbl), el('b', null, v), el('em', null, em)); stats.append(d); };
  st('Pico', pico ? nI.format(pico.c.total) : '—', pico ? mesL(pico.m) : '');
  st('Último mês fechado', ult ? nI.format(ult.c.total) : '—', ult && pico ? sgn(ult.c.total / pico.c.total - 1, (x) => P1.format(x)) + ' contra o pico' : '');
  st('Projeção ' + (proj ? mesC(proj.mes) + '/' + proj.mes.slice(2, 4) : ''), proj ? '≈' + nI.format(proj.proj) : '—', proj ? `${nD.format(proj.ritmo)}/dia × ${proj.uteis} dias úteis` : 'sem registros no mês', 'hl');
  st('Média mensal', media != null ? nI.format(Math.round(media)) : '—', 'meses fechados');
  st('Pendências no ano', nI.format(meses.reduce((s, d) => s + d.c.pend, 0)), 'sem resultado final');

  const box = $('c-proj');
  const w = Math.max(320, box.clientWidth), h = 360, mt = 40, mb = 70;
  const svg = svgIn(box, w, h).attr('aria-label', 'Auditorias por mês');
  const maxV = Math.max(d3.max(meses, (d) => d.c.total) || 1, proj ? proj.proj : 0);
  const y = d3.scaleLinear([0, maxV * 1.06], [h - mb, mt]).nice();
  const tl = y.ticks(4);
  const ml = textW(svg, tl.map((t) => nI.format(t))) + 12, mr = 8;
  const x = d3.scaleBand(MESES, [ml, w - mr]).paddingInner(0.32).paddingOuter(0.15);
  const bw = x.bandwidth(), cx = (m) => x(m) + bw / 2;
  tl.forEach((t) => { svg.append('line').attr('class', t === 0 ? 'base' : 'grid').attr('x1', ml - 4).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)); svg.append('text').attr('x', ml - 10).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(nI.format(t)); });
  const sel = S.periodo;
  const dim = (m) => sel !== 'todos' && m !== sel;
  // projeção: parte que falta para fechar o mês corrente
  const pm = proj ? proj.mes : null;
  if (proj && proj.proj > proj.total) {
    svg.append('rect').attr('class', 'proj').attr('x', x(pm)).attr('width', bw).attr('y', y(proj.proj)).attr('height', y(proj.total) - y(proj.proj)).style('opacity', dim(pm) ? 0.3 : 1);
    svg.append('text').attr('class', 'val val--proj').attr('text-anchor', 'middle').attr('x', cx(pm)).attr('y', y(proj.proj) - 22).text('≈' + nI.format(proj.proj));
    svg.append('text').attr('class', 'val val--xs').attr('text-anchor', 'middle').attr('x', cx(pm)).attr('y', y(proj.proj) - 8).text('projeção');
  }
  svg.append('g').attr('class', 'grow').selectAll('rect').data(meses).join('rect').attr('class', (d) => 'bar' + (dim(d.m) ? ' dim' : ''))
    .attr('x', (d) => x(d.m)).attr('width', bw).attr('y', (d) => y(d.c.total)).attr('height', (d) => y(0) - y(d.c.total));
  // média dos meses fechados
  if (media != null) {
    svg.append('line').attr('class', 'ref').attr('x1', ml).attr('x2', w - mr).attr('y1', y(media)).attr('y2', y(media));
    const lbl = 'média ' + nI.format(Math.round(media));
    const lw = textW(svg, [lbl], 'call');
    svg.append('rect').attr('class', 'lblbg').attr('x', ml + 2).attr('y', y(media) - 9).attr('width', lw + 10).attr('height', 18);
    svg.append('text').attr('class', 'call').attr('x', ml + 7).attr('y', y(media)).attr('dy', '0.34em').text(lbl);
  }
  // rótulos: valor, variação contra o mês anterior
  meses.forEach((d, i) => {
    const o = dim(d.m) ? 0.35 : 1;
    const topo = d.m === pm && proj && proj.proj > proj.total ? y(d.c.total) - 6 : y(d.c.total) - 8;
    svg.append('text').attr('class', 'val val--lg').attr('text-anchor', 'middle').attr('x', cx(d.m)).attr('y', topo).style('opacity', o).text(nI.format(d.c.total));
    const ant = meses[i - 1];
    if (ant && ant.c.total && !parcial(d.m) && bw >= 30) {
      const v = d.c.total / ant.c.total - 1;
      svg.append('text').attr('class', 'val val--xs ' + (v >= 0 ? 'is-up' : 'is-down')).attr('text-anchor', 'middle').attr('x', cx(d.m)).attr('y', topo - 16).style('opacity', o).text((v >= 0 ? '▲ ' : '▼ ') + (Math.abs(v) < 0.01 ? P1 : P0).format(Math.abs(v)));
    }
  });
  // faixa abaixo do eixo: mês, índice de aprovação, pendências/reprovações
  const y0 = h - mb;
  meses.forEach((d) => {
    const o = dim(d.m) ? 0.4 : 1;
    svg.append('text').attr('class', d.m === sel ? 'strong' : null).attr('text-anchor', 'middle').attr('x', cx(d.m)).attr('y', y0 + 16).style('opacity', o).text(mesC(d.m) + (parcial(d.m) ? '*' : ''));
    svg.append('text').attr('class', 'val val--good val--xs').attr('text-anchor', 'middle').attr('x', cx(d.m)).attr('y', y0 + 34).style('opacity', o).text(d.c.total ? pct(d.c.idx, 1) : '—');
    const extra = [];
    if (d.c.R) extra.push(d.c.R + ' rep');
    if (d.c.pend) extra.push(d.c.pend + ' pend');
    svg.append('text').attr('class', 'val--xs ' + (d.c.R ? 'is-down' : d.c.pend ? 'is-warn' : 'muted-t')).attr('text-anchor', 'middle').attr('x', cx(d.m)).attr('y', y0 + 50).style('opacity', o).text(extra.length ? extra.join(' · ') : '—');
  });
  svg.append('text').attr('class', 'axis-note').attr('x', ml - 10).attr('y', y0 + 34).attr('text-anchor', 'end').text('aprov.');
  svg.append('text').attr('class', 'axis-note').attr('x', ml - 10).attr('y', y0 + 50).attr('text-anchor', 'end').text('abertas');
  const tip = tipFor(box);
  svg.selectAll('rect.hit').data(meses).join('rect').attr('class', 'hit').attr('x', (d) => x(d.m) - (x.step() - bw) / 2).attr('width', x.step()).attr('y', 0).attr('height', h)
    .on('mousemove', (ev, d) => {
      const c = d.c, i = MESES.indexOf(d.m), ant = i > 0 ? meses[i - 1] : null;
      const r = [['Auditorias', nI.format(c.total)]];
      if (ant && ant.c.total) r.push(['Contra ' + mesC(ant.m), sgn(c.total / ant.c.total - 1, (x2) => P1.format(x2))]);
      r.push(['Índice de aprovação', pct(c.idx, 2)], ['Em andamento', nI.format(c.E), 'st-E'], ['Aguardando', nI.format(c.G), 'st-G'], ['Não finalizado', nI.format(c.N), 'st-N'], ['Reprovado', nI.format(c.R), 'st-R']);
      if (d.m === pm && proj) r.push(['Projeção do mês', '≈' + nI.format(proj.proj)]);
      tip.show(ev, mesL(d.m) + ' ' + d.m.slice(0, 4) + (parcial(d.m) ? ' · parcial' : ''), r);
    })
    .on('mouseleave', () => tip.hide()).on('click', (ev, d) => pick(d.m));
  animate(box, 'proj');

  // matriz
  const t = $('t-matriz'); t.replaceChildren();
  const thead = el('thead'), hr = el('tr');
  hr.append(el('th', null, 'Tipo de auditoria'));
  MESES.forEach((m) => hr.append(el('th', m === sel ? 'is-sel' : null, mesC(m) + (parcial(m) ? '*' : ''))));
  hr.append(el('th', null, 'Total'), el('th', null, 'vs pico'));
  thead.append(hr);
  const tb = el('tbody');
  const v = d3.rollup(B, (rs) => rs.length, (r) => r.grupo, (r) => r.mes);
  const ultF = MESES.filter((m) => !parcial(m)).slice(-1)[0];
  const cell = (n, max, m) => {
    const c = el('td', n ? null : 'zero'); if (sel !== 'todos' && m !== sel) c.classList.add('dim');
    const p = n && max ? Math.round(10 + 78 * Math.min(1, n / max)) : 0;
    if (n) c.style.background = `color-mix(in srgb, var(--brand) ${p}%, var(--surface))`;
    const s = el('span', 'c', nI.format(n)); if (p > 55) s.style.color = 'var(--on-brand)'; c.append(s);
    c.title = `${mesL(m)}: ${nI.format(n)}`; c.addEventListener('click', () => pick(m)); return c;
  };
  const linha = (nome, vals, cls) => {
    const tr = el('tr', cls || null); tr.append(el('td', null, nome));
    const max = Math.max(1, ...vals.filter((_, i) => !parcial(MESES[i])));
    vals.forEach((n, i) => tr.append(cell(n, max, MESES[i])));
    const tt = el('td', 'tot'); tt.append(el('span', 'c', nI.format(vals.reduce((a, b) => a + b, 0)))); tr.append(tt);
    const u = ultF ? vals[MESES.indexOf(ultF)] : 0; const vs = max ? u / max - 1 : null;
    tr.append(el('td', 'vs' + (vs != null && vs <= -0.3 ? ' is-bad' : ''), vs == null ? '—' : sgn(vs, (x) => P1.format(x))));
    tb.append(tr);
  };
  GRUPOS.filter((g) => v.has(g)).forEach((g) => linha(g, MESES.map((m) => v.get(g).get(m) || 0)));
  linha('Total', MESES.map((m) => B.filter((r) => r.mes === m).length), 'sum');
  t.append(thead, tb);
}

function secAderencia(ctx) {
  const { ad, C, B } = ctx;
  const box = $('pilares'); box.replaceChildren();
  const lvl = ad.indice == null ? 'info' : ad.indice >= LIM.AD_BOM ? 'ok' : ad.indice >= LIM.AD_ATEN ? 'warn' : 'bad';
  const hero = el('div', 'st-hero' + (lvl === 'ok' ? ' is-ok' : ''));
  const big = el('div', 'big', ad.indice == null ? '—' : String(ad.indice)); big.append(el('small', null, '/100'));
  const top = el('div'); top.append(el('span', 'lbl', 'Índice de aderência'), big);
  const bot = el('div'); bot.append(el('p', 'lvl', { ok: 'No plano', warn: 'Atenção', bad: 'Crítico', info: 'Sem dados' }[lvl]), el('p', null, `média de ${ad.pilares} pilares · ${S.periodo === 'todos' ? 'acumulado do ano' : mesL(S.periodo) + ' ' + S.periodo.slice(0, 4)}`));
  hero.append(top, bot); box.append(hero);
  [['pqc', 'Ciclo PQC completo', 'fim ÷ início de turno'], ['raiox', 'Raio X após refeição', 'após refeição ÷ início'], ['oqc', 'Decap list completo', 'amostra 5 ÷ amostra 1'], ['esd', 'ESD/EOS semanal', 'semanas cobertas ÷ previstas']].forEach(([k, nome, regra]) => {
    const p = ad[k]; const v = p.v;
    const t = v == null ? 'info' : v * 100 >= LIM.AD_BOM ? 'ok' : v * 100 >= LIM.AD_ATEN ? 'warn' : 'bad';
    const c = el('div', 'st-cell is-' + t);
    const tr = el('div', 'top-row'); const n = el('span', 'n', v == null ? '—' : String(Math.round(v * 100))); if (v != null) n.append(el('small', null, '%')); tr.append(n);
    const bar = el('div', 'bar'); const i = el('i'); i.style.width = (v == null ? 0 : v * 100) + '%'; bar.append(i);
    const det = el('div', 'det');
    if (v == null) det.textContent = 'sem auditorias no filtro';
    else { det.append(el('b', null, nI.format(p.fim))); det.append(document.createTextNode(` de ${nI.format(p.ini)} · ${regra}`)); }
    c.append(tr, el('div', 'name', nome), bar, det); box.append(c);
  });

  // índice mês a mês
  const cad = $('c-ad');
  const rows = MESES.map((m) => { const a = aderencia(B.filter((r) => r.mes === m), esdCobertura(B, m), !S.tipos.size || S.tipos.has(G_ESD)); return { m, ...a }; }).filter((r) => r.indice != null);
  if (!rows.length) { cad.replaceChildren(el('p', 'empty', 'Sem auditorias dos ciclos no filtro.')); }
  else {
    const w = Math.max(300, cad.clientWidth), h = 300, mt = 26, mb = 28, ml = 30, mr = 30;
    const svg = svgIn(cad, w, h).attr('aria-label', 'Índice de aderência por mês');
    const x = d3.scalePoint(rows.map((r) => r.m), [ml + 12, w - mr - 12]);
    const y = d3.scaleLinear([0, 100], [h - mb, mt]);
    svg.append('rect').attr('class', 'band').attr('x', ml).attr('width', w - ml - mr).attr('y', y(LIM.AD_ATEN)).attr('height', y(0) - y(LIM.AD_ATEN));
    [0, 20, 40, 60, 80, 100].forEach((t) => { svg.append('line').attr('class', t === 0 ? 'base' : 'grid').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)); svg.append('text').attr('x', ml - 8).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(t); });
    [LIM.AD_ATEN, LIM.AD_BOM].forEach((t) => svg.append('line').attr('class', 'ref').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)));
    svg.append('path').datum(rows).attr('class', 'area').attr('d', d3.area().x((r) => x(r.m)).y0(y(0)).y1((r) => y(r.indice)));
    svg.append('path').datum(rows).attr('class', 'line').attr('d', d3.line().x((r) => x(r.m)).y((r) => y(r.indice)));
    svg.selectAll('circle.pt').data(rows).join('circle').attr('class', (r) => 'pt' + (r.indice < LIM.AD_ATEN ? ' is-bad' : '')).attr('cx', (r) => x(r.m)).attr('cy', (r) => y(r.indice)).attr('r', (r) => (r.m === S.periodo ? 6.5 : 4.5));
    svg.selectAll('text.v').data(rows).join('text').attr('class', 'val').attr('text-anchor', 'middle').attr('x', (r) => x(r.m)).attr('y', (r) => y(r.indice) - 11).text((r) => r.indice);
    svg.selectAll('text.xl').data(rows).join('text').attr('class', (r) => (r.m === S.periodo ? 'strong' : null)).attr('text-anchor', 'middle').attr('x', (r) => x(r.m)).attr('y', h - 8).text((r) => mesC(r.m) + (parcial(r.m) ? '*' : ''));
    const tip = tipFor(cad);
    const step = rows.length > 1 ? x(rows[1].m) - x(rows[0].m) : w;
    svg.selectAll('rect.hit').data(rows).join('rect').attr('class', 'hit').attr('x', (r) => x(r.m) - step / 2).attr('width', step).attr('y', mt - 10).attr('height', h - mb - mt + 10)
      .on('mousemove', (ev, r) => tip.show(ev, mesL(r.m) + ' ' + r.m.slice(0, 4), [['Índice', String(r.indice)], ['Ciclo PQC', pct(r.pqc.v, 0)], ['Raio X', pct(r.raiox.v, 0)], ['Decap list', pct(r.oqc.v, 0)], ['ESD/EOS', pct(r.esd.v, 0)]]))
      .on('mouseleave', () => tip.hide()).on('click', (ev, r) => pick(r.m));
  }

  // ciclos
  const cc = $('c-ciclos'); cc.replaceChildren();
  [[G_PQC, 'PQC · inspeção intermediária', ['Início do turno', 'Meio do turno', 'Fim do turno']], [G_RX, 'Validação de raio X', ['Início do turno', 'Após refeição']], [G_SU, 'Start-up de linha', ['Start-up', 'Auditoria de processo']], [G_OQC, 'OQC · decap list carregador', ['Amostra 1', 'Amostra 2', 'Amostra 3', 'Amostra 4', 'Amostra 5']]].forEach(([g, nome, et]) => {
    const ns = et.map((_, i) => C.filter((r) => r.grupo === g && r.etapa === i + 1).length);
    if (!ns[0] && !ns.some(Boolean)) return;
    let pior = -1, pm = 0; ns.forEach((n, i) => { if (i && ns[i - 1]) { const p = 1 - n / ns[i - 1]; if (p > pm) { pm = p; pior = i; } } });
    const f = el('div', 'fun'); f.append(el('h4', null, nome));
    et.forEach((rot, i) => {
      const r = el('div', 'fun-row' + (i === pior && pm >= 0.05 ? ' is-worst' : ''));
      const t = el('div', 't grow-x'); const fi = el('i'); fi.style.width = (ns[0] ? Math.min(1, ns[i] / ns[0]) * 100 : 0) + '%'; t.append(fi);
      r.append(el('span', 'l', rot), t, el('span', 'n', nI.format(ns[i])), el('span', 'p', ns[0] ? P0.format(ns[i] / ns[0]) : '—'), el('span', 'd', i && ns[i - 1] ? sgn(ns[i] / ns[i - 1] - 1, (x) => P1.format(x)) : ''));
      f.append(r);
    });
    cc.append(f);
  });
  if (!cc.children.length) cc.append(el('p', 'empty', 'Nenhum ciclo numerado no filtro.'));
  animate(cc, 'ciclos');

  // ESD
  const ce = $('c-esd');
  const esd = ctx.esd;
  if (!esd.linhas.length || (S.tipos.size && !S.tipos.has(G_ESD))) { ce.replaceChildren(el('p', 'empty', 'Sem ESD/EOS semanal no filtro.')); return; }
  const rowsE = esd.linhas;
  const w = Math.max(280, ce.clientWidth), rowH = 21, mt = 22, mb = 4, h = mt + rowsE.length * rowH + mb;
  const svg = svgIn(ce, w, h).attr('aria-label', 'Cobertura semanal ESD/EOS');
  const labels = rowsE.map((r) => r.semanas + '/' + esd.sems);
  const ml = textW(svg, rowsE.map((r) => r.linha.toUpperCase())) + 12, mr = textW(svg, labels) + 12;
  const x = d3.scaleLinear([0, 1], [ml, w - mr]);
  [0, 0.25, 0.5, 0.75, 1].forEach((t) => { svg.append('line').attr('class', 'grid').attr('x1', x(t)).attr('x2', x(t)).attr('y1', mt - 4).attr('y2', h - mb); svg.append('text').attr('x', x(t)).attr('y', mt - 9).attr('text-anchor', t === 0 ? 'start' : t === 1 ? 'end' : 'middle').text(P0.format(t)); });
  const g = svg.append('g').selectAll('g').data(rowsE).join('g').attr('transform', (r, i) => `translate(0,${mt + i * rowH})`);
  g.append('text').attr('class', 'strong').attr('x', ml - 10).attr('y', rowH / 2).attr('dy', '0.32em').attr('text-anchor', 'end').text((r) => r.linha.toUpperCase());
  g.append('rect').attr('class', 'track').attr('x', x(0)).attr('y', 4).attr('width', x(1) - x(0)).attr('height', rowH - 8);
  g.append('rect').attr('class', (r) => 'grow-x bar ' + (r.cob < LIM.ESD_META ? '' : 'graph')).attr('x', x(0)).attr('y', 4).attr('width', (r) => Math.max(0, x(r.cob) - x(0))).attr('height', rowH - 8);
  g.append('text').attr('x', w - mr + 8).attr('y', rowH / 2).attr('dy', '0.32em').text((r, i) => labels[i]);
  svg.append('line').attr('class', 'ref').attr('x1', x(LIM.ESD_META)).attr('x2', x(LIM.ESD_META)).attr('y1', mt - 4).attr('y2', h - mb);
  animate(ce, 'esd');
}

function secOperadores(ctx) {
  const { C } = ctx;
  const ops = d3.groups(C, (r) => r.auditor).map(([nome, rs]) => { const c = contar(rs); const dias = new Set(rs.map((r) => r.dia)).size; return { nome, c, total: c.total, pend: c.pend, pE: c.E / c.total, pR: c.R / c.total, pG: c.G / c.total, pN: c.N / c.total, dias, ritmo: c.total / dias, linhas: new Set(rs.map((r) => r.linha)).size }; })
    .sort((a, b) => b.total - a.total);
  const tot = C.length; let acc = 0;
  ops.forEach((o, i) => { acc += o.total; o.rank = i + 1; o.mix = o.total / tot; o.acum = acc / tot; });
  const nLim = (ops.findIndex((o) => o.acum >= LIM.PARETO - 1e-9) + 1) || ops.length;
  const top3 = ops.slice(0, 3).reduce((s, o) => s + o.mix, 0);
  const res = $('op-resumo'); res.replaceChildren();
  if (ops.length) res.append(el('b', null, nI.format(nLim)), document.createTextNode(' de '), el('b', null, nI.format(ops.length)), document.createTextNode(' operadores fazem 80% das auditorias do filtro; os 3 primeiros somam '), el('b', null, P1.format(top3)), document.createTextNode('.'));
  const t = $('t-operadores'); t.replaceChildren();
  const rerender = () => secOperadores(ctx);
  sortable(t, 'operadores', [{ label: '#', cls: 'r', sort: 'rank' }, { label: 'Operador', sort: 'nome', text: true }, { label: 'Em andamento', cls: 'r', sort: 'pE' }, { label: 'Reprovado', cls: 'r', sort: 'pR' }, { label: 'Aguardando', cls: 'r hide-sm', sort: 'pG' }, { label: 'Não finalizado', cls: 'r hide-sm', sort: 'pN' },
    { label: 'Pendências', cls: 'c', sort: 'pend' }, { label: 'Total', sort: 'total' }, { label: '% do total', cls: 'r hide-sm', sort: 'mix' }, { label: 'Média/dia', cls: 'r hide-sm', sort: 'ritmo' }], rerender);
  const q = S.busca.operadores;
  const max = d3.max(ops, (o) => o.total) || 1;
  const tb = el('tbody');
  const td = (node, cls) => { const c = el('td', cls || 'r'); c.append(node); return c; };
  limitar('operadores', ops.filter((o) => !q || o.nome.toLowerCase().includes(q)).sort(sorter('operadores')), 'operadores').forEach((o) => {
    const tr = el('tr');
    const ic = el('span', 'pend-ic ' + (o.pend >= 3 ? 'is-bad' : o.pend >= 1 ? 'is-warn' : 'is-ok'), o.pend >= 3 ? '✕' : o.pend >= 1 ? '!' : '✓');
    const pc = el('span', 'pend-cell'); pc.append(ic, el('b', null, o.pend ? nI.format(o.pend) : ''));
    tr.append(el('td', 'r muted', nI.format(o.rank)), el('td', 'name', o.nome), td(pn(o.pE, o.c.E, 'is-amber')), td(pn(o.pR, o.c.R, 'is-red')), td(pn(o.pG, o.c.G, 'is-navy'), 'r hide-sm'), td(pn(o.pN, o.c.N, 'is-amber'), 'r hide-sm'),
      td(pc, 'c'), td(mini(o.total, max, nI.format(o.total), o.rank <= nLim ? 'bad' : null, true), ''), el('td', 'r hide-sm', P1.format(o.mix)), el('td', 'r hide-sm', nD.format(o.ritmo)));
    tb.append(tr);
  });
  t.append(tb);

  const box = $('c-pareto');
  if (!ops.length) { box.replaceChildren(el('p', 'empty', 'Nenhum registro no filtro.')); return; }
  const w = Math.max(300, box.clientWidth), h = 300, mt = 32, mb = 26;
  const svg = svgIn(box, w, h).attr('aria-label', 'Concentração da carga');
  const yL = d3.scaleLinear([0, max], [h - mb, mt]).nice(), yR = d3.scaleLinear([0, 1], [h - mb, mt]);
  const tl = yL.ticks(4), trr = [0, 0.25, 0.5, 0.75, 1];
  const ml = textW(svg, tl.map((t) => nI.format(t))) + 12, mr = textW(svg, trr.map((t) => P0.format(t))) + 12;
  const x = d3.scaleBand(ops.map((o) => o.rank), [ml, w - mr]).paddingInner(0.22);
  tl.forEach((t) => { svg.append('line').attr('class', t === 0 ? 'base' : 'grid').attr('x1', ml - 4).attr('x2', w - mr + 4).attr('y1', yL(t)).attr('y2', yL(t)); svg.append('text').attr('x', ml - 10).attr('y', yL(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(nI.format(t)); });
  trr.forEach((t) => svg.append('text').attr('x', w - mr + 10).attr('y', yR(t)).attr('dy', '0.32em').text(P0.format(t)));
  svg.append('g').attr('class', 'grow').selectAll('rect').data(ops).join('rect').attr('class', (o) => 'bar' + (o.rank <= nLim ? '' : ' steel')).attr('x', (o) => x(o.rank)).attr('width', x.bandwidth()).attr('y', (o) => yL(o.total)).attr('height', (o) => yL(0) - yL(o.total));
  svg.append('line').attr('class', 'ref').attr('x1', ml).attr('x2', w - mr).attr('y1', yR(LIM.PARETO)).attr('y2', yR(LIM.PARETO));
  const cx = (o) => x(o.rank) + x.bandwidth() / 2;
  svg.append('path').datum(ops).attr('class', 'line').attr('d', d3.line().x(cx).y((o) => yR(o.acum)));
  const corte = ops[nLim - 1];
  if (corte) {
    const xc = cx(corte);
    svg.append('line').attr('class', 'ref').attr('x1', xc).attr('x2', xc).attr('y1', yR(corte.acum)).attr('y2', h - mb);
    svg.append('circle').attr('class', 'pt is-bad').attr('cx', xc).attr('cy', yR(corte.acum)).attr('r', 5);
    const label = `${nLim} operadores = ${P0.format(corte.acum)}`; const lw = textW(svg, [label], 'call');
    svg.append('text').attr('class', 'call').attr('x', Math.min(Math.max(xc + 12, ml), w - mr - lw)).attr('y', Math.min(h - mb - 8, yR(corte.acum) + 22)).text(label);
  }
  const every = x.step() < 12 ? 10 : 5;
  svg.selectAll('text.xr').data(ops.filter((o) => o.rank === 1 || o.rank % every === 0)).join('text').attr('text-anchor', 'middle').attr('x', cx).attr('y', h - 8).text((o) => o.rank + 'º');
  const tip = tipFor(box);
  svg.selectAll('rect.hit').data(ops).join('rect').attr('class', 'hit').attr('x', (o) => x(o.rank) - (x.step() - x.bandwidth()) / 2).attr('width', x.step()).attr('y', 0).attr('height', h - mb)
    .on('mousemove', (ev, o) => tip.show(ev, o.rank + 'º · ' + o.nome, [['Auditorias', nI.format(o.total)], ['% do total', P1.format(o.mix)], ['% acumulado', P1.format(o.acum)], ['Pendências', nI.format(o.pend)]]))
    .on('mouseleave', () => tip.hide());
  animate(box, 'pareto');
}

function secTurnos(ctx) {
  const { C } = ctx;
  const ct = $('c-turnos'); ct.replaceChildren();
  const ts = d3.groups(C, (r) => r.turno).map(([turno, rs]) => ({ turno, c: contar(rs), dias: new Set(rs.map((r) => r.dia)).size })).sort((a, b) => a.turno.localeCompare(b.turno));
  const mx = d3.max(ts, (d) => d.c.total) || 1;
  ts.forEach((d) => {
    const r = el('div', 'hb is-graph'); const tr = el('div', 't'); const i = el('i', 'grow-x'); i.style.width = (d.c.total / mx) * 100 + '%'; tr.append(i);
    const v = el('div', 'v'); v.append(el('b', null, nI.format(d.c.total)), el('em', null, P1.format(d.c.total / C.length)));
    r.append(el('span', 'l', d.turno), tr, v, el('span', 'sub', `índice de aprovação ${pct(d.c.idx, 2)} · ${nD.format(d.c.total / d.dias)} por dia · ${nI.format(d.c.pend)} pendências`));
    ct.append(r);
  });
  animate(ct, 'turnos');

}

function secPendencias(ctx) {
  const { C, cnt } = ctx;
  segbar($('pend-bar'), [{ n: cnt.N, k: 'bad', label: 'não finalizado' }, { n: cnt.E, k: 'warn', label: 'em andamento' }, { n: cnt.G, k: 'info', label: 'aguardando' }]);
  const pend = C.filter((r) => r.st !== 'A' && r.st !== 'R').map((r) => ({ ...r, dias: diasAberto(r) })).sort((a, b) => b.dias - a.dias || a.codigo.localeCompare(b.codigo));
  const t = $('t-pend'); t.replaceChildren();
  sortable(t, 'x', [{ label: 'Cód. auditoria' }, { label: 'Operador' }, { label: 'Mês', cls: 'hide-sm' }, { label: 'Data' }, { label: 'Modelo simplificado', cls: 'hide-sm' }, { label: 'Linha' }, { label: 'Turno', cls: 'hide-sm' }, { label: 'Tipo de auditoria' }, { label: 'Status' }, { label: 'WK', cls: 'r hide-sm' }, { label: 'Dias em aberto', cls: 'r' }], () => {});
  const tb = el('tbody');
  if (!pend.length) { const tr = el('tr'); const c = el('td', 'empty-row', 'Nenhuma pendência no filtro.'); c.colSpan = 11; tr.append(c); tb.append(tr); }
  limitar('pend', pend, 'pendências').forEach((r) => {
    const tr = el('tr');
    const st = el('td'); const chip = el('span', 'chip'); chip.append(el('i', 'st-' + r.st), document.createTextNode(r.status)); st.append(chip);
    tr.append(el('td', 'code-td', r.codigo), el('td', null, r.auditor), el('td', 'hide-sm', mesL(r.mes)), el('td', 'nw', dBR(r.dia)), el('td', 'hide-sm', r.ms), el('td', 'nw', r.linha), el('td', 'hide-sm', r.tn + ' turno'), el('td', null, r.grupo), st,
      el('td', 'r hide-sm', 'WK' + String(r.wk).padStart(2, '0')), el('td', 'r big' + (r.dias >= LIM.AB_CRIT ? ' is-bad-txt' : r.dias >= LIM.AB_ALERTA ? ' is-warn-txt' : ''), nI.format(r.dias) + ' d'));
    tb.append(tr);
  });
  if (pend.length) { const s = el('tr', 'sum'); const c = el('td', null, 'Total'); c.colSpan = 10; s.append(c, el('td', 'r big', nI.format(pend.length))); tb.append(s); }
  t.append(tb);

  const rp = C.filter((r) => r.st === 'R').sort((a, b) => b.data_hora.localeCompare(a.data_hora));
  const t2 = $('t-reprov'); t2.replaceChildren();
  sortable(t2, 'x', [{ label: 'Cód. auditoria' }, { label: 'Data' }, { label: 'Tipo de auditoria' }, { label: 'Auditoria' }, { label: 'Modelo simplificado', cls: 'hide-sm' }, { label: 'Linha' }, { label: 'Turno', cls: 'hide-sm' }, { label: 'Operador', cls: 'hide-sm' }], () => {});
  const tb2 = el('tbody');
  if (!rp.length) { const tr = el('tr'); const c = el('td', 'empty-row', 'Nenhuma reprovação no filtro.'); c.colSpan = 8; tr.append(c); tb2.append(tr); }
  rp.forEach((r) => {
    const tr = el('tr');
    tr.append(el('td', 'code-td', r.codigo), el('td', 'nw', dhBR(r.data_hora)), el('td', null, r.grupo), el('td', null, r.auditoria), el('td', 'hide-sm', r.ms), el('td', 'nw', r.linha), el('td', 'hide-sm', r.turno), el('td', 'hide-sm', r.auditor));
    tb2.append(tr);
  });
  t2.append(tb2);
}

/* ================= registros ================= */
const REG = { q: '', st: 'todos', page: 0, size: 25, mes: null, dia: null, assin: '', perAnt: 'todos' };
const REG_COLS = [
  { label: 'Data · hora', sort: 'data_hora', text: true }, { label: 'Código', sort: 'codigo', text: true }, { label: 'Turno', cls: 'hide-sm', sort: 'turno', text: true },
  { label: 'Linha', sort: 'linha', text: true }, { label: 'Tipo de auditoria', sort: 'grupo', text: true }, { label: 'Auditoria', cls: 'hide-md', sort: 'auditoria', text: true },
  { label: 'Modelo', cls: 'hide-sm', sort: 'ms', text: true }, { label: 'Operador', cls: 'hide-sm', sort: 'auditor', text: true }, { label: 'Status', sort: 'status', text: true }];
S.sort.reg = ['data_hora', 1];
const ehPend = (r) => r.st === 'E' || r.st === 'G' || r.st === 'N';
function regBusca(rows) {
  const q = REG.q;
  if (REG.st === 'P') rows = rows.filter(ehPend);
  else if (REG.st !== 'todos') rows = rows.filter((r) => r.st === REG.st);
  if (q) rows = rows.filter((r) => (r.codigo + ' ' + r.linha + ' ' + r.auditor + ' ' + r.ms + ' ' + r.grupo + ' ' + r.auditoria + ' ' + r.modelo).toLowerCase().includes(q));
  return rows;
}
let REG_ATUAL = [];
function initRegistros() {
  const sm = $('reg-mes');
  sm.addEventListener('change', () => { REG.mes = sm.value; REG.dia = null; REG.page = 0; render(); });
  $('s-reg').addEventListener('input', (e) => { REG.q = e.target.value.trim().toLowerCase(); REG.page = 0; render(); });
  $('reg-size').addEventListener('change', (e) => { REG.size = Number(e.target.value); REG.page = 0; render(); });
  $('reg-prev').addEventListener('click', () => { REG.page = Math.max(0, REG.page - 1); render(); });
  $('reg-next').addEventListener('click', () => { REG.page += 1; render(); });
  $('reg-csv').addEventListener('click', () => {
    const cab = ['codigo', 'data_hora', 'status', 'tipo', 'auditoria', 'modelo', 'modelo_simplificado', 'linha', 'turno', 'operador'];
    const esc = PainelLocal.campoCSV;
    const linhas = REG_ATUAL.map((r) => [r.codigo, r.data_hora.replace('T', ' '), r.status, r.tipo, r.auditoria, r.modelo, r.ms, r.linha, r.turno, r.auditor].map(esc).join(';'));
    const blob = new Blob(['﻿' + cab.join(';') + '\n' + linhas.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'registros_pqc_' + (REG.dia || REG.mes) + '.csv';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
}
function secRegistros(ctx) {
  const { B } = ctx;
  // o mês da seção acompanha o filtro de período quando ele aponta um mês
  if (S.periodo !== REG.perAnt) { if (S.periodo !== 'todos') { REG.mes = S.periodo; REG.dia = null; } REG.perAnt = S.periodo; }
  const assin = [REG.mes, REG.dia, [...S.turnos].join(), [...S.tipos].join(), S.linha, REG.st, REG.q].join('|');
  if (assin !== REG.assin) { REG.assin = assin; REG.page = 0; }
  $('reg-mes').value = REG.mes;
  const doMes = B.filter((r) => r.mes === REG.mes);
  if (REG.dia && !doMes.some((r) => r.dia === REG.dia)) REG.dia = null;

  // dias do mês
  const porDia = d3.group(doMes, (r) => r.dia);
  const y = Number(REG.mes.slice(0, 4)), mo = Number(REG.mes.slice(5, 7)), nd = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const days = $('reg-dias'); days.replaceChildren();
  const todos = el('button', 'day day--all'); todos.type = 'button'; todos.setAttribute('aria-pressed', String(!REG.dia));
  todos.append(el('span', 'day__w', 'mês'), el('b', 'day__n', 'Todos'), el('span', 'day__c', nI.format(doMes.length)));
  todos.addEventListener('click', () => { REG.dia = null; render(); });
  days.append(todos);
  for (let d = 1; d <= nd; d += 1) {
    const dia = `${REG.mes}-${String(d).padStart(2, '0')}`;
    const rs = porDia.get(dia) || [];
    const c = contar(rs);
    const b = el('button', 'day' + (rs.length ? '' : ' is-off') + (c.R ? ' has-R' : c.pend ? ' has-P' : '')); b.type = 'button';
    b.disabled = !rs.length || dia > CORTE_DIA;
    b.setAttribute('aria-pressed', String(REG.dia === dia));
    b.title = rs.length ? `${dBR(dia)}: ${nI.format(c.total)} auditorias · ${nI.format(c.pend)} pendentes · ${nI.format(c.R)} reprovadas` : `${dBR(dia)}: sem auditorias`;
    b.append(el('span', 'day__w', DOW[new Date(utc(dia)).getUTCDay()]), el('b', 'day__n', String(d)), el('span', 'day__c', rs.length ? nI.format(rs.length) : '—'));
    b.addEventListener('click', () => { REG.dia = REG.dia === dia ? null : dia; render(); });
    days.append(b);
  }

  // resumo
  const escopo = REG.dia ? (porDia.get(REG.dia) || []) : doMes;
  const c = contar(escopo);
  const sum = $('reg-resumo'); sum.replaceChildren();
  const cel = (lbl, v, em, cls) => { const d = el('div', 'ds' + (cls ? ' ' + cls : '')); d.append(el('span', 'lbl', lbl), el('b', null, v)); if (em) d.append(el('em', null, em)); sum.append(d); };
  const horas = escopo.map((r) => r.data_hora.slice(11, 16)).sort();
  cel(REG.dia ? DOW[new Date(utc(REG.dia)).getUTCDay()] + ', ' + dBR(REG.dia) : mesL(REG.mes) + ' ' + REG.mes.slice(0, 4), nI.format(c.total), 'auditorias', 'ds--head');
  cel('Índice de aprovação', pct(c.idx, 2), `${nI.format(c.A)} aprovadas`, 'ds--good');
  cel('Pendentes', nI.format(c.pend), c.pend ? `${c.E} andamento · ${c.G} aguard. · ${c.N} não fin.` : 'nenhuma', c.pend ? 'ds--warn' : '');
  cel('Reprovadas', nI.format(c.R), c.R ? 'ver na lista' : 'nenhuma', c.R ? 'ds--bad' : '');
  cel('Linhas · operadores', `${nI.format(new Set(escopo.map((r) => r.linha)).size)} · ${nI.format(new Set(escopo.map((r) => r.auditor)).size)}`, 'atendidas · ativos');
  cel(REG.dia ? 'Primeira · última' : 'Dias com registro', REG.dia ? (horas.length ? `${horas[0]} · ${horas[horas.length - 1]}` : '—') : nI.format(porDia.size), REG.dia ? 'horário de registro' : `média ${nD.format(porDia.size ? doMes.length / porDia.size : 0)}/dia`);
  const tn = d3.rollup(escopo, (v) => v.length, (r) => r.tn);
  cel('Por turno', ['1º', '2º', '3º'].map((t) => `${t} ${nI.format(tn.get(t) || 0)}`).join(' · '), 'auditorias', 'ds--wide');

  // gráfico: horas do dia ou dias do mês
  const box = $('c-dia');
  $('reg-graf-tit').textContent = REG.dia ? 'Auditorias por hora · ' + dBR(REG.dia) : 'Auditorias por dia · ' + mesL(REG.mes);
  const buckets = REG.dia ? d3.range(24).map((hr) => ({ k: hr, lab: String(hr).padStart(2, '0') + 'h', rs: escopo.filter((r) => r.hora === hr) }))
    : d3.range(1, nd + 1).map((d) => { const dia = `${REG.mes}-${String(d).padStart(2, '0')}`; return { k: dia, lab: String(d), rs: porDia.get(dia) || [] }; });
  const w = Math.max(300, box.clientWidth), h = 200, ml = 34, mr = 8, mt = 18, mb = 24;
  const svg = svgIn(box, w, h).attr('aria-label', REG.dia ? 'Auditorias por hora' : 'Auditorias por dia');
  const max = d3.max(buckets, (b) => b.rs.length) || 1;
  const yy = d3.scaleLinear([0, max], [h - mb, mt]).nice();
  const x = d3.scaleBand(buckets.map((b) => b.k), [ml, w - mr]).paddingInner(0.22);
  yy.ticks(3).forEach((t) => { svg.append('line').attr('class', t === 0 ? 'base' : 'grid').attr('x1', ml).attr('x2', w - mr).attr('y1', yy(t)).attr('y2', yy(t)); svg.append('text').attr('x', ml - 6).attr('y', yy(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(nI.format(t)); });
  const tip = tipFor(box);
  buckets.forEach((b) => {
    const cc = contar(b.rs);
    let acc = 0;
    [['A', 'bar'], ['P', 'st-f-N'], ['R', 'st-f-R']].forEach(([k, cls]) => {
      const n = k === 'P' ? cc.pend : cc[k];
      if (!n) return;
      svg.append('rect').attr('class', cls).attr('x', x(b.k)).attr('width', x.bandwidth()).attr('y', yy(acc + n)).attr('height', Math.max(1.5, yy(acc) - yy(acc + n)));
      acc += n;
    });
    if (acc && x.bandwidth() >= 16) svg.append('text').attr('class', 'val val--xs').attr('text-anchor', 'middle').attr('x', x(b.k) + x.bandwidth() / 2).attr('y', yy(acc) - 5).text(acc);
  });
  const passo = x.bandwidth() < 14 ? 2 : 1;
  svg.selectAll('text.xl').data(buckets.filter((b, i) => i % passo === 0)).join('text').attr('class', (b) => (b.k === REG.dia ? 'strong' : null)).attr('text-anchor', 'middle').attr('x', (b) => x(b.k) + x.bandwidth() / 2).attr('y', h - 7).text((b) => b.lab);
  svg.selectAll('rect.hit').data(buckets).join('rect').attr('class', 'hit').attr('x', (b) => x(b.k) - (x.step() - x.bandwidth()) / 2).attr('width', x.step()).attr('y', 0).attr('height', h)
    .on('mousemove', (ev, b) => { const cc = contar(b.rs); tip.show(ev, REG.dia ? `${b.lab} às ${String(b.k).padStart(2, '0')}h59` : dBR(b.k), [['Auditorias', nI.format(cc.total)], ['Aprovadas', nI.format(cc.A), 'st-A'], ['Pendentes', nI.format(cc.pend), 'st-N'], ['Reprovadas', nI.format(cc.R), 'st-R']]); })
    .on('mouseleave', () => tip.hide())
    .on('click', (ev, b) => { if (!REG.dia && b.rs.length) { REG.dia = b.k; render(); } });

  // status (contagem do escopo) e tabela
  const opts = [['todos', 'Todos', escopo.length], ['A', 'Aprovado', c.A], ['P', 'Pendente', c.pend], ['R', 'Reprovado', c.R]];
  const seg = $('reg-st'); seg.replaceChildren();
  opts.forEach(([k, nome, n]) => {
    const b = el('button', null, `${nome} · ${nI.format(n)}`); b.type = 'button'; b.setAttribute('aria-pressed', String(REG.st === k));
    b.addEventListener('click', () => { REG.st = k; render(); });
    seg.append(b);
  });
  const [k, dir] = S.sort.reg;
  const rows = regBusca(escopo).slice().sort((a, b) => String(a[k]).localeCompare(String(b[k]), 'pt-BR', { numeric: true }) * dir || a.data_hora.localeCompare(b.data_hora));
  REG_ATUAL = rows;
  const pages = Math.max(1, Math.ceil(rows.length / REG.size));
  REG.page = Math.min(REG.page, pages - 1);
  const ini = REG.page * REG.size, fim = Math.min(rows.length, ini + REG.size);
  const t = $('t-reg'); t.replaceChildren();
  sortable(t, 'reg', REG_COLS, () => { REG.page = 0; render(); });
  const tb = el('tbody');
  if (!rows.length) { const tr = el('tr'); const cc = el('td', 'empty-row', 'Nenhum registro com esses filtros.'); cc.colSpan = REG_COLS.length; tr.append(cc); tb.append(tr); }
  rows.slice(ini, fim).forEach((r) => {
    const tr = el('tr', r.st === 'R' ? 'row-R' : ehPend(r) ? 'row-P' : null);
    const st = el('td', 'nw'); const ch = el('span', 'st-dot'); ch.append(el('i', 'st-' + r.st), document.createTextNode(ST_NOME[r.st])); st.append(ch);
    const dt = el('td', 'nw mono-td'); dt.append(el('b', null, r.data_hora.slice(11, 16)), document.createTextNode(' ' + r.data_hora.slice(8, 10) + '/' + r.data_hora.slice(5, 7)));
    const aud = el('td', 'ell hide-md', r.auditoria); aud.title = r.auditoria;
    const mod = el('td', 'ell hide-sm', r.ms); mod.title = r.modelo;
    tr.append(dt, el('td', 'code-td', r.codigo), el('td', 'hide-sm nw', r.turno.replace(' TURNO ', ' ').toLowerCase()), el('td', 'nw', r.linha), el('td', 'ell', r.grupo), aud, mod, el('td', 'ell hide-sm', r.auditor), st);
    tb.append(tr);
  });
  t.append(tb);
  $('reg-info').textContent = rows.length ? `${nI.format(ini + 1)}–${nI.format(fim)} de ${nI.format(rows.length)} registros · página ${REG.page + 1} de ${pages}` : '0 registros';
  $('reg-prev').disabled = REG.page === 0;
  $('reg-next').disabled = REG.page >= pages - 1;
  $('reg-size').value = String(REG.size);
}

/* ================= base de dados: atualizar e salvar ================= */
let BASE_META, EMBUTIDA;
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const limpa = (s) => String(s ?? '').replace(/ /g, ' ').replace(/\t/g, ' ').replace(/\s+/g, ' ').trim();
async function abrirXLSX(buf) {
  const zip = await JSZip.loadAsync(buf);
  const txt = async (p) => { const f = zip.file(p.replace(/^\//, '')); return f ? f.async('string') : null; };
  const dp = new DOMParser();
  const xml = (s) => dp.parseFromString(s, 'application/xml');
  const wb = xml(await txt('xl/workbook.xml'));
  const relsTxt = await txt('xl/_rels/workbook.xml.rels');
  const rels = {}; if (relsTxt) for (const r of xml(relsTxt).getElementsByTagName('Relationship')) rels[r.getAttribute('Id')] = r.getAttribute('Target');
  const sheets = [...wb.getElementsByTagName('sheet')].map((s) => ({ nome: s.getAttribute('name'), rid: s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') }));
  const sst = []; const sstTxt = await txt('xl/sharedStrings.xml');
  if (sstTxt) for (const si of xml(sstTxt).getElementsByTagName('si')) sst.push([...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
  const col = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const lerAba = async (sh) => {
    let alvo = rels[sh.rid] || 'worksheets/sheet1.xml';
    alvo = alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, '');
    const doc = xml(await txt(alvo));
    const linhas = [];
    for (const row of doc.getElementsByTagName('row')) {
      const r = [];
      for (const c of row.getElementsByTagName('c')) {
        const t = c.getAttribute('t'); const vEl = c.getElementsByTagName('v')[0];
        let v = vEl ? vEl.textContent : null;
        if (t === 's') v = sst[Number(v)];
        else if (t === 'inlineStr') v = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
        else if (t !== 'str' && v != null && v !== '' && !isNaN(v)) v = Number(v);
        r[col(c.getAttribute('r'))] = v;
      }
      linhas[Number(row.getAttribute('r')) - 1] = r;
    }
    return linhas;
  };
  return { abas: sheets.map((sh) => ({ nome: sh.nome, ler: () => lerAba(sh) })) };
}
function aviso(msg, tipo, acao) {
  const b = $('pq-aviso'); b.hidden = false; b.className = 'aviso aviso--' + (tipo || 'ok');
  const t = $('pq-aviso-txt'); t.textContent = msg;
  const btn = $('pq-aviso-acao'); btn.hidden = !acao;
  if (acao) { btn.textContent = acao.rotulo; btn.onclick = acao.fn; }
}
function carregar(raw, meta) {
  prepare(raw);
  BASE_META = meta;
  S.periodo = 'todos'; S.turnos.clear(); S.tipos.clear(); S.linha = ''; S.expand.clear();
  REG.mes = MESES[MESES.length - 1]; REG.dia = null; REG.page = 0; REG.perAnt = 'todos';
  fillFiltros();
  $('tb-base').textContent = meta.nome;
  $('foot-base').textContent = meta.nome + (meta.origem === 'carregada' ? ` (lido em ${dhBR(meta.em)}${meta.modificado ? ', arquivo salvo em ' + dhBR(meta.modificado) : ''})` : '');
  render();
}
function compactar(rows) {
  const k = ['status', 'tipo', 'auditoria', 'modelo', 'linha', 'turno', 'auditor'];
  const dict = Object.fromEntries(k.map((c) => [c, [...new Set(rows.map((r) => r[c]))].sort()]));
  const idx = Object.fromEntries(k.map((c) => [c, new Map(dict[c].map((v, i) => [v, i]))]));
  return { dict, rows: rows.map((r) => [r.codigo, r.data_hora, ...k.map((c) => idx[c].get(r[c]))]) };
}
const agoraLocal = (t = Date.now()) => new Date(t - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
function bindBase() {
  const input = $('pq-arquivo');
  input.addEventListener('change', async () => {
    const arquivo = input.files[0];
    input.value = '';
    if (!arquivo) return;
    aviso('Lendo ' + arquivo.name + '…', 'info');
    try {
      const base = await PainelLocal.importarAuditorias(arquivo);
      carregar(base.rows, { nome: arquivo.name, origem: 'carregada', em: agoraLocal() });
      const detalhes = [arquivo.name, nI.format(base.rows.length) + ' registros'];
      if (base.ignoradas) detalhes.push(nI.format(base.ignoradas) + ' linhas inválidas ignoradas');
      if (base.desconhecidos) detalhes.push(nI.format(base.desconhecidos) + ' status tratados como Não finalizado');
      aviso(detalhes.join(' · '), 'ok', {
        rotulo: 'Restaurar base inicial',
        fn: () => {
          carregar(EMBUTIDA, { nome: $('pq-base-nome').textContent, origem: 'embutida' });
          aviso('Base inicial de PQC restaurada.', 'info');
        }
      });
    } catch (erro) {
      aviso('Não foi possível ler ' + arquivo.name + '. ' + erro.message, 'erro');
    }
  });
  $('pq-aviso-fechar').addEventListener('click', () => { $('pq-aviso').hidden = true; });
}


/* ================= render ================= */
let VISIVEL = false;
function render() {
  if (!VISIVEL) return;
  syncFiltros();
  const B = base();
  const C = noPeriodo(B);
  const cnt = contar(C);
  const pm = S.periodo !== 'todos' ? prevMes(S.periodo) : null;
  const prev = pm ? (() => { const rows = B.filter((r) => r.mes === pm); return rows.length ? { mes: pm, rows, cnt: contar(rows) } : null; })() : null;
  const esd = esdCobertura(B, S.periodo);
  const risco = riscoLinhas(C, B, S.periodo);
  const proj = projecao(B);
  const ctx = { B, C, cnt, prev, esd, risco, proj };
  const steps = [heroKPIs, statusGrid, tabelaTipos, tabelaModelos, evolucao, projecaoMensal, secOperadores, secTurnos, secPendencias, secRegistros];
  steps.forEach((f) => { try { f(ctx); } catch (e) { console.error(f.name, e); } });
}

window.PQC = {
  boot(raw) {
    EMBUTIDA = raw;
    initTema(); initFiltros(); bindBase();
    carregar(raw, { nome: $('pq-base-nome').textContent, origem: 'embutida' });
  },
  mostrar(v) { VISIVEL = v; if (v) render(); },
  render,
  dadosSalvar: () => ({ base: compactar(ROWS), nome: BASE_META.nome }),
  resumo: () => { const c = contar(ROWS); return { registros: c.total, idx: c.idx, corte: CORTE, pend: c.pend }; },
};
window.QU = { el, $, svgIn, textW, tipFor, animate, mini, segbar, nI, nD, P0, P1, P2, P3, pct, sgn, pp, dBR, dhBR, mesC, mesL, DOW, MES, MES_L, DAY, utc, iso, segunda, isoWeek, aviso, abrirXLSX, norm, limpa, agoraLocal };
})();
