/* First Pass Yield (FPY): lê os BD_<família>_<ano>.xlsm (abas BD_DEFECT FPY e BD_QTD. PRODUZ). FPY = 1 − Σ defeitos ÷ Σ produzido. */
(() => {
'use strict';
const U = window.QU;
const { el, $, svgIn, textW, tipFor, animate, nI, nD, P0, P1, pct, sgn, pp, dBR, dhBR, mesC, mesL, DOW, DAY, utc, iso } = U;
const nC = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const nC3 = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumSignificantDigits: 3 });
const P2f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FAM = { SMT: 'SMT', BATERIA: 'Bateria', ADAPTADOR: 'Adaptador', MODEM: 'Modem', TP_LINK: 'TP-Link', TRAFO: 'Trafo' };
const ORDEM = ['SMT', 'Bateria', 'Adaptador', 'Led Driver', 'Modem', 'TP-Link', 'Trafo'];
const LED = 'Led Driver';
const LIMITE = { cat: 8, modelos: 7, linhas: 8, mx: 10, dtipo: 10 };

/* ================= dados ================= */
let D = [], P = [], FORA = 0, INV = 0, CORTE = '', ANO = '', MESES = [], SEMANAS = [], SEGS = [], LINHAS = [], CATS = [], ITENS = new Map(), TOUCH_FAMS = new Set();
/* o que cada família (segmento) tem no banco de dados: categorias COMPLEMENTAÇÃO e estação Touch Up (Wave Soldering conta como Touch Up) */
let SEG_COMP = new Map(), SEG_TOUCH = new Map();
let RAW = null, EMBUTIDA = null, META = { nome: '6 bancos de dados FPY', origem: 'embutida' };
const hojeISO = () => U.agoraLocal().slice(0, 10);
const turnoN = (t) => { const m = String(t || '').match(/(\d)/); return m ? m[1] + 'º' : 'N/I'; };
const weeknum = (dia) => { const y = Number(dia.slice(0, 4)), j1 = Date.UTC(y, 0, 1); return Math.floor(((utc(dia) - j1) / DAY + new Date(j1).getUTCDay()) / 7) + 1; };
const wkKey = (dia) => dia.slice(0, 4) + '-' + String(weeknum(dia)).padStart(2, '0');
const wkLab = (k) => 'WK' + k.slice(5);
const wkIni = (k) => { const y = Number(k.slice(0, 4)), n = Number(k.slice(5)), j1 = Date.UTC(y, 0, 1); return iso(Math.max(j1, j1 - new Date(j1).getUTCDay() * DAY + (n - 1) * 7 * DAY)); };
const wkFim = (k) => { const y = Number(k.slice(0, 4)); return iso(Math.min(Date.UTC(y, 11, 31), utc(wkIni(k)) + (6 - new Date(utc(wkIni(k))).getUTCDay()) * DAY)); };
const ordFam = (a, b) => { const i = ORDEM.indexOf(a), j = ORDEM.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b); };
const RX_TOUCH = /^(touch ?up|wave sold)/;
const SEM_LOC = new Set(['', 'na', 'n a', 'nao informado', 'nao se aplica', 'sem', 'nenhum', '0']);
/* categoria do defeito pela descrição (texto normalizado): vale a primeira regra que casar */
const CAT_DEF = [
  ['Solda', /\b(solda\w*|soldage\w*|solder\w*|estanho|ponte|pontes|bridge|curto de solda|ilha\w*|pad\w* sem|sem solda|respingo\w*|esferas?|alagad\w*)\b/],
  ['Teste elétrico e funcional', /\b(vpp|hipot|tensao|tensoes|corrente|indutanc\w*|capacitanc\w*|resistenc\w*|eletric\w*|teste\w*|test|nao liga|nao carrega|nao funciona|nao acende|nao conecta|nao reconhece|curto|aberto eletric\w*|queimad\w*|ruido|noise|funciona\w*|burn ?in|ict|ate|ats\d?|rf|wifi|wi fi|5g|2 4g|potenc\w*|consumo|led\w*|audio|video|focus|foco|ptz|cfg|configurac\w*|firmware|software|sinal|ping|rede|lan|wan|usb|carga|descarga|soc|ocv|ir |impedanc\w*|isolac\w*|rigidez|polaridade|in out|protec\w*|falha de (?!tampo)|thr|load|overcurrent|overcharge|overdischarge|voltage|vin|fin|ir|arc|comunic\w*|camera|speaker|mic|microfone|alto falante|break ?down|device id|btn|check|tco|ac on|uvp\d?|ovp\d?|ocp\d?|otp\d?|sar|delay|rotac\w*|centraliz\w*|nao abre|short|vibrac\w*|reset\w*|limit|wlan|mac|sensing|sensitivity|consumption|dimming|visao|resistance|olp\w*|pairing|bluetooth|bt|display|tela|touch|sensor\w*|leitura|[a-z]{1,4}\d{1,4}[a-z]?)\b/],
  ['Fios e bobinamento', /\b(fio\w*|bobin\w*|enfitament\w*|carretel\w*|espira\w*|enrolament\w*|tap|nucleo|ferrite|verniz|esmalte|terminal tranc\w*)\b/],
  ['Fita, película e colagem', /\b(fita\w*|pelicula\w*|mylar|cola\w*|adesiv\w*|silicone|epox\w*|head pad|resina|vedac\w*|kapton|isolant\w*|espuma|pad termico|thermal pad)\b/],
  ['Identificação e impressão', /\b(tampograf\w*|etiquet\w*|serigraf\w*|impress\w*|gravac\w*|gravad\w*|laser|label|qr ?code|barcode|codigo de barras|rotulo\w*|marcac\w*|logo\w*|selo|lote|data code|datacode|simbolo\w*|borrad\w*|ilegive\w*)\b/],
  ['Dimensional', /\b(comprimento|dimens\w*|espessura|especificac\w*|medida\w*|altura|largura|gap|peso|empenad\w*|deformad\w*|deformac\w*|torto|torta|entortad\w*|desnivel\w*|planicidade|folga|flambad\w*|dobrad\w*)\b/],
  ['Componente e montagem', /\b(componente\w*|faltando|falta|ausente|invertid\w*|deslocad\w*|trocad\w*|errad\w*|conector\w*|montag\w*|montad\w*|desalinhad\w*|parafuso\w*|cabo\w*|placa\w*|pcb|pino\w*|projec\w*|levantad\w*|tombstone|tombado|alto|alta|solt\w*|encaix\w*|clip\w*|trava\w*|mola\w*|tampa\w*|botao|botoes|lente\w*|antena\w*|jumper\w*|polarizad\w*|celula\w*|pcm|nickel|nikel|niquel|tab|tabs|capa|ima|chicote|housing|carcaca|bateria|capacitor\w*|ic|smd|dobra|dog ear)\b/],
  ['Aspecto e cosmético', /\b(risc\w*|batid\w*|amassad\w*|sujeira|suj\w*|detrito\w*|mancha\w*|marca\w*|rebarba\w*|quebrad\w*|trinc\w*|arranhad\w*|oxid\w*|case|bolha\w*|enrugad\w*|danificad\w*|rompid\w*|rasgad\w*|furad\w*|corroid\w*|contamina\w*|poeira|digital|impureza\w*|cor|desbotad\w*|exposto|exposta)\b/],
];
const catDefeito = (k) => { if (!k || k === '-') return 'Sem descrição'; for (const [n, rx] of CAT_DEF) if (rx.test(k)) return n; return 'Outros'; };
let DEFS = new Map(), DCATS = [];

function prepare(raw) {
  const hoje = hojeISO();
  const memo = new Map();
  const N = (s) => { let v = memo.get(s); if (v === undefined) { v = U.norm(s); memo.set(s, v); } return v; };
  const anos = d3.rollups(raw.P.filter((r) => r.dia), (v) => v.length, (r) => r.dia.slice(0, 4)).sort((a, b) => b[1] - a[1]);
  ANO = anos.length ? anos[0][0] : hoje.slice(0, 4);
  const ok = (r) => r.dia && r.dia.slice(0, 4) === ANO && r.dia <= hoje;
  // grafia mais usada para estação e defeito (junta "ICT" e "ICT ", "Revisao final" e "Revisão Final")
  const grafia = (campo) => {
    const m = new Map();
    raw.D.forEach((r) => { const k = N(r[campo]); if (!k) return; let e = m.get(k); if (!e) { e = new Map(); m.set(k, e); } e.set(r[campo], (e.get(r[campo]) || 0) + 1); });
    const out = new Map(); m.forEach((e, k) => out.set(k, [...e].sort((a, b) => b[1] - a[1])[0][0])); return out;
  };
  const gSt = grafia('st'), gDf = grafia('df');
  const descPN = new Map();
  d3.rollups(raw.P.concat(raw.D).filter((r) => r.pn && r.desc), (v) => v.length, (r) => r.pn, (r) => r.desc).forEach(([pn, ds]) => descPN.set(pn, ds.sort((a, b) => b[1] - a[1])[0][0]));
  const base = (r) => {
    const dia = r.dia;
    return { fam: r.fam, dia, mes: dia.slice(0, 7), wk: wkKey(dia), dow: new Date(utc(dia)).getUTCDay(), tn: turnoN(r.tn), ln: r.ln || 'Não informada', pn: r.pn, cat: r.cat || 'Não informada',
      modelo: descPN.get(r.pn) || r.desc || r.pn || 'Não informado', led: r.fam === 'Adaptador' && /LED\s*DRIVER/i.test(r.cat || ''), comp: N(r.cat).startsWith('complementacao'), q: r.q || 0 };
  };
  P = raw.P.filter(ok).map(base);
  const memoCat = new Map();
  const retira = (r) => N(r.st) === 'revisao 1 trafo'; // estação removida do painel (pedido da Qualidade)
  D = raw.D.filter((r) => ok(r) && !retira(r)).map((r) => {
    const o = base(r);
    const ks = N(r.st), kd = N(r.df);
    o.stN = gSt.get(ks) || 'Não informada'; o.stK = o.fam + '|' + (ks || '-'); o.touch = RX_TOUCH.test(ks);
    if (o.touch) o.stN = 'Touch Up';
    o.dfK = kd || '-'; o.dfN = gDf.get(kd) || 'Não informado'; o.cod = r.cod;
    let dc = memoCat.get(o.dfK); if (dc === undefined) { dc = catDefeito(o.dfK); memoCat.set(o.dfK, dc); } o.dcat = dc;
    o.loc = SEM_LOC.has(N(r.loc)) ? '' : String(r.loc).toUpperCase();
    return o;
  });
  FORA = raw.P.length + raw.D.filter((r) => !retira(r)).length - P.length - D.length;
  INV = raw.P.concat(raw.D).filter((r) => r.inv).length;
  CORTE = d3.max(P.concat(D), (r) => r.dia) || hoje;
  MESES = [...new Set(P.map((r) => r.mes))].sort();
  SEMANAS = [...new Set(P.map((r) => r.wk))].sort();
  const fams = [...new Set(P.map((r) => r.fam).concat(D.map((r) => r.fam)))];
  SEGS = fams.concat(P.some((r) => r.led) ? [LED] : []).sort(ordFam);
  LINHAS = [...new Set(P.map((r) => r.ln))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  CATS = [...new Set(P.map((r) => r.cat))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  TOUCH_FAMS = new Set(D.filter((r) => r.touch).map((r) => r.fam));
  DEFS = new Map(); const qCat = new Map();
  D.forEach((r) => { let o = DEFS.get(r.dfK); if (!o) { o = { k: r.dfK, nome: r.dfN, cat: r.dcat, q: 0 }; DEFS.set(r.dfK, o); } o.q += r.q; qCat.set(r.dcat, (qCat.get(r.dcat) || 0) + r.q); });
  DCATS = [...qCat].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  SEG_COMP = new Map(); SEG_TOUCH = new Map();
  SEGS.forEach((s) => {
    const cs = new Set(P.filter((r) => r.comp && naSeg(r, s)).map((r) => r.cat));
    if (cs.size) SEG_COMP.set(s, cs);
    const ts = new Set(D.filter((r) => r.touch && naSeg(r, s)).map((r) => nomeTouch(r.stN)));
    if (ts.size) SEG_TOUCH.set(s, ts);
  });
  mkItens();
}
/* Wave Soldering = Touch Up: no FPY as duas aparecem como Touch Up */
const nomeTouch = (s) => (RX_TOUCH.test(U.norm(s)) ? 'Touch Up' : s);
/* ================= Category / Station: itens comparáveis =================
   f: família · c: categoria (fam|cat) · s: estação (stK) · g: grupo
   d(r) escolhe os defeitos, p(r) escolhe a produção (estação: produção da família, como na matriz). */
const PZ_MAX = 5;
const TIPO_N = { grp: 'grupo', fam: 'família', cat: 'categoria', st: 'estação' };
function mkItens() {
  ITENS = new Map();
  const add = (o) => { ITENS.set(o.id, o); return o; };
  const cats = [], sts = [];
  d3.rollups(P, (v) => d3.sum(v, (r) => r.q), (r) => r.fam, (r) => r.cat).forEach(([fam, cs]) => cs.forEach(([cat, q]) => cats.push(add({ id: 'c:' + fam + '|' + cat, tipo: 'cat', nome: cat, sub: fam, fam, fams: [fam], q, membros: [],
    d: (r) => r.fam === fam && r.cat === cat, p: (r) => r.fam === fam && r.cat === cat }))));
  d3.groups(D.filter((r) => !r.stK.endsWith('|-')), (r) => r.stK).forEach(([k, rs]) => { const fam = rs[0].fam; sts.push(add({ id: 's:' + k, tipo: 'st', nome: rs[0].stN, sub: fam, fam, fams: [fam], q: d3.sum(rs, (r) => r.q), membros: [],
    d: (r) => r.stK === k, p: (r) => r.fam === fam })); });
  const porQ = (a, b) => b.q - a.q;
  const nk = (it) => U.norm(it.nome);
  const grupoCat = (id, nome, rot, sub, mem) => {
    if (!mem.length) return; mem.sort(porQ);
    const ks = new Set(mem.map((m) => m.fam + '|' + m.nome));
    add({ id, tipo: 'grp', eixo: 'cat', nome, rot, sub, fams: [...new Set(mem.map((m) => m.fam))], q: d3.sum(mem, (m) => m.q), membros: mem.map((m) => m.id), d: (r) => ks.has(r.fam + '|' + r.cat), p: (r) => ks.has(r.fam + '|' + r.cat) });
  };
  const comp = cats.filter((c) => nk(c).startsWith('complementacao'));
  const smt = cats.filter((c) => c.fam === 'SMT' && !nk(c).startsWith('complementacao'));
  grupoCat('g:smt', 'SMT sem complementação', 'SMT sem complementação', `${smt.length} categorias`, smt);
  grupoCat('g:comp', 'Complementação SMT', 'Complementação SMT', `${comp.length} categorias`, comp);
  const touch = sts.filter((t) => RX_TOUCH.test(nk(t))).sort(porQ);
  if (touch.length) {
    const ks = new Set(touch.map((t) => t.id.slice(2))), fs = new Set(touch.map((t) => t.fam));
    add({ id: 'g:touch', tipo: 'grp', eixo: 'st', nome: 'Touch Up', rot: 'Touch Up · todas as famílias', sub: touch.map((t) => `${t.nome} · ${t.fam}`).join(' + '), fams: [...fs], q: d3.sum(touch, (t) => t.q),
      membros: touch.map((t) => t.id), d: (r) => ks.has(r.stK), p: (r) => fs.has(r.fam) });
  }
  SEGS.forEach((sg) => {
    const fam = sg === LED ? 'Adaptador' : sg;
    const membros = sg === LED ? [] : fam === 'SMT' ? ['g:smt', 'g:comp'].filter((id) => ITENS.has(id)) : cats.filter((c) => c.fam === fam).sort(porQ).map((c) => c.id);
    add({ id: 'f:' + sg, tipo: 'fam', nome: sg, sub: sg === LED ? 'categoria LED DRIVER do Adaptador' : 'família inteira', seg: sg, fam, fams: [fam], q: d3.sum(P.filter((r) => naSeg(r, sg)), (r) => r.q), membros,
      d: (r) => naSeg(r, sg), p: (r) => naSeg(r, sg) });
  });
}
const rotItem = (it) => it.rot || it.nome;
const nomeFam = (it) => (it.tipo === 'cat' || it.tipo === 'st' ? `${it.nome} · ${it.fam}` : it.nome);
const eixoDe = (it) => (it.tipo === 'grp' ? it.eixo : it.tipo);
/* select agrupado por família; extras = optgroups no começo ([rótulo, [[valor, texto], ...]]) */
function opcoesLista(sel, itens, vazio, extras = []) {
  sel.replaceChildren(new Option(vazio, ''));
  const og = (rot, ops) => { if (!ops.length) return; const g = document.createElement('optgroup'); g.label = rot; ops.forEach(([v, t]) => g.append(new Option(t, v))); sel.append(g); };
  extras.forEach(([rot, ops]) => og(rot, ops));
  const az = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
  [...new Set(itens.map((it) => it.fam))].sort(ordFam).forEach((f) => og(f, itens.filter((it) => it.fam === f).sort(az).map((it) => [it.id, it.nome])));
}

function somar(rd, rp) { let d = 0, p = 0; for (const r of rd) d += r.q; for (const r of rp) p += r.q; return { d, p, y: p ? 1 - d / p : null, ppm: p ? (d / p) * 1e6 : null, n: rd.length }; }
function agg(rd, rp, key) {
  const m = new Map();
  const get = (k) => { let o = m.get(k); if (!o) { o = { k, d: 0, p: 0, n: 0 }; m.set(k, o); } return o; };
  for (const r of rp) { const k = key(r, 'P'); if (k != null) get(k).p += r.q; }
  for (const r of rd) { const k = key(r, 'D'); if (k != null) { const o = get(k); o.d += r.q; o.n += 1; } }
  m.forEach((o) => { o.y = o.p ? 1 - o.d / o.p : null; o.idx = o.p ? o.d / o.p : null; });
  return m;
}
const naSeg = (r, s) => (s === LED ? r.led : r.fam === s);

/* ================= estado ================= */
const S = { periodo: 'todos', turnos: new Set(), segs: new Set(), linha: '', cat: '', est: '', def: '', comp: 'com', touch: 'com', mxSel: { cat: [], st: [] }, gran: 'wk', mxPor: 'fam', t5: 'wk', m5: 'def', tnPor: 'tn',
  sort: { cat: ['d', -1], modelos: ['d', -1], linhas: ['p', -1], reg: ['dia', 1] }, busca: { modelos: '', linhas: '', reg: '', dtipo: '' }, mais: { cat: false, modelos: false, linhas: false, mx: false, dtipo: false } };
const REG = { mes: null, dia: null, def: '', page: 0, size: 25, assin: '', perAnt: 'todos' };
const PZ = { cor: new Map(), gran: 'mes' };
/* filtros do topo sem a família (a grade de famílias compara as famílias entre si).
   Estação e "só Touch Up": produção = da família que tem a estação, como no FPY de estação. */
function filtroSemSeg(semDef) {
  const tn = S.turnos.size ? S.turnos : null, ln = S.linha;
  const ic = S.cat ? ITENS.get(S.cat) : null, ie = S.est ? ITENS.get(S.est) : null;
  const cm = modo(S.comp), tm = modo(S.touch);
  const fd = semDef ? null : defOk(S.def);
  const base = (r) => (!tn || tn.has(r.tn)) && (!ln || r.ln === ln) && (cm === 'com' || (cm === 'so') === r.comp);
  return {
    d: (r) => base(r) && (!ic || ic.d(r)) && (!ie || ie.d(r)) && (tm === 'com' || (tm === 'so') === r.touch) && (!fd || fd(r)),
    p: (r) => base(r) && (!ic || ic.p(r)) && (!ie || ie.p(r)) && (tm !== 'so' || TOUCH_FAMS.has(r.fam)),
  };
}
/* "Lado a lado" é uma visão: no resto do painel vale como "Com" */
const modo = (v) => (v === 'lado' ? 'com' : v);
const DIMS = ['comp', 'touch'];
const temDim = (dim, s) => (dim === 'comp' ? SEG_COMP : SEG_TOUCH).has(s);
/* famílias da seleção que têm complementação / Touch Up. Sem seleção: todas as que têm (Led Driver já está dentro do Adaptador). */
function segsCom(dim) {
  if (S.segs.size) return SEGS.filter((s) => S.segs.has(s) && temDim(dim, s));
  return SEGS.filter((s) => temDim(dim, s) && !(s === LED && temDim(dim, 'Adaptador')));
}
const listaTxt = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
const estacoesTouch = (segs) => [...new Set(segs.flatMap((s) => [...(SEG_TOUCH.get(s) || [])]))].sort();
/* tipo de defeito: 'n:<categoria>' ou 'd:<tipo>' */
function defOk(v) {
  if (!v) return null;
  if (v.startsWith('n:')) { const c = v.slice(2); return (r) => r.dcat === c; }
  const k = v.slice(2); return (r) => r.dfK === k;
}
const defNome = (v) => (!v ? '' : v.startsWith('n:') ? v.slice(2) : (DEFS.get(v.slice(2)) || { nome: v.slice(2) }).nome);
/* opções agrupadas: categorias primeiro, depois os tipos de cada categoria (mais frequentes primeiro) */
function opcoesDefeito(sel, rows, vazio, atual) {
  const qd = new Map(), qc = new Map();
  rows.forEach((r) => { qd.set(r.dfK, (qd.get(r.dfK) || 0) + r.q); qc.set(r.dcat, (qc.get(r.dcat) || 0) + r.q); });
  if (atual && atual.startsWith('d:') && !qd.has(atual.slice(2)) && DEFS.has(atual.slice(2))) { qd.set(atual.slice(2), 0); qc.set(DEFS.get(atual.slice(2)).cat, qc.get(DEFS.get(atual.slice(2)).cat) || 0); }
  if (atual && atual.startsWith('n:') && !qc.has(atual.slice(2))) qc.set(atual.slice(2), 0);
  const tot = d3.sum([...qc.values()]) || 1;
  sel.replaceChildren(new Option(vazio, ''));
  const og = (rot, ops) => { if (!ops.length) return; const g = document.createElement('optgroup'); g.label = rot; ops.forEach(([v, t]) => g.append(new Option(t, v))); sel.append(g); };
  const cats = [...qc].sort((a, b) => b[1] - a[1]);
  og('Categorias de defeito', cats.map(([c, q]) => ['n:' + c, `${c} · ${P0.format(q / tot)} (${nI.format(q)})`]));
  cats.forEach(([c]) => og(c, [...qd].filter(([k]) => (DEFS.get(k) || {}).cat === c).sort((a, b) => b[1] - a[1]).map(([k, q]) => ['d:' + k, `${(DEFS.get(k) || { nome: k }).nome} (${nI.format(q)})`])));
  sel.value = atual || '';
  return { qd, qc };
}
function filtroAtual(semDef) {
  const segs = [...S.segs], f = filtroSemSeg(semDef);
  const sg = (r) => !segs.length || segs.some((s) => naSeg(r, s));
  return { d: (r) => sg(r) && f.d(r), p: (r) => sg(r) && f.p(r) };
}
const filtroExtra = () => !!(S.cat || S.est || S.def || modo(S.comp) !== 'com' || modo(S.touch) !== 'com');
const parcial = (m) => m === MESES[MESES.length - 1] && CORTE < iso(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0));
const prevMes = (m) => { const i = MESES.indexOf(m); return i > 0 ? MESES[i - 1] : null; };
const pick = (m) => { S.periodo = S.periodo === m ? 'todos' : m; render(); };
let visivel = false;
const fpyTxt = (y, d = 2) => (y == null ? '—' : pct(y, d));
const qtyFmt = (v) => (v >= 100000 ? nC.format(v) : nI.format(Math.round(v)));
const ppTxt = (v) => (v == null ? '—' : nD.format(v * 100).replace(/^0,0$/, '<0,1') + ' p.p.');

/* ================= utilidades locais ================= */
function th(table, key, cols, rerender) {
  const thead = el('thead'), tr = el('tr');
  cols.forEach((c) => {
    const h = el('th', c.cls || null); h.scope = 'col';
    if (c.sort && key) {
      const [k, dir] = S.sort[key];
      h.setAttribute('aria-sort', k === c.sort ? (dir === 1 ? 'ascending' : 'descending') : 'none');
      const b = el('button', null, c.label); b.type = 'button';
      b.addEventListener('click', () => { const s = S.sort[key]; if (s[0] === c.sort) s[1] *= -1; else { s[0] = c.sort; s[1] = c.text || c.asc ? 1 : -1; } rerender(); });
      h.append(b);
    } else h.textContent = c.label;
    tr.append(h);
  });
  thead.append(tr); table.append(thead);
}
const ordenar = (key) => (a, b) => {
  const [k, dir] = S.sort[key]; const x = a[k], y = b[k];
  if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
  return (typeof x === 'string' ? x.localeCompare(y, 'pt-BR', { numeric: true }) : x - y) * dir || (b.d || 0) - (a.d || 0);
};
function limitar(chave, rows, rotulo) {
  const b = document.querySelector(`[data-fmore="${chave}"]`);
  const lim = LIMITE[chave] || 12;
  if (b) { b.hidden = rows.length <= lim; b.textContent = S.mais[chave] ? 'Mostrar menos' : `Ver todos (${nI.format(rows.length)} ${rotulo})`; b.setAttribute('aria-expanded', String(S.mais[chave])); }
  return S.mais[chave] ? rows : rows.slice(0, lim);
}
function td(node, cls) { const c = el('td', cls == null ? 'r' : cls); if (typeof node === 'string') c.textContent = node; else c.append(node); return c; }
function arrow(cur, prev, goodUp = true, lim = 0.0005) {
  const a = el('span', 'arw');
  if (cur == null || prev == null) return a;
  const d = cur - prev;
  if (Math.abs(d) < lim) { a.textContent = '→'; a.classList.add('is-flat'); a.title = 'estável contra o período anterior'; return a; }
  a.textContent = d > 0 ? '▲' : '▼'; a.classList.add((d > 0) === goodUp ? 'is-good' : 'is-bad');
  a.title = pp(d) + ' contra o período anterior';
  return a;
}
const corFPY = (y, ref) => (y == null || ref == null ? '' : y < ref - 0.005 ? ' is-bad-txt' : y > ref + 0.002 ? ' is-good-txt' : '');
/* linhas com barra: nome | barra | 3 valores */
function crows(box, itens, opts) {
  box.replaceChildren();
  const cab = el('div', 'crow crow--h');
  cab.append(el('span', null, opts.rotulo || ''), el('span'), ...opts.cols.map((c) => el('span', 'r', c)));
  box.append(cab);
  if (!itens.length) { box.append(el('p', 'empty', opts.vazio || 'Nada no filtro.')); return; }
  const mx = d3.max(itens, opts.barra) || 1;
  itens.forEach((d) => {
    const r = el('div', 'crow' + (opts.ativo && opts.ativo(d) ? ' is-sel' : '') + (opts.clique ? ' clk' : ''));
    const t = el('div', 't'); const i = el('i', 'grow-x' + (opts.tom ? ' ' + opts.tom(d) : '')); i.style.width = Math.max(0, (opts.barra(d) / mx) * 100) + '%'; t.append(i);
    const nome = el('span', 'l'); nome.append(document.createTextNode(d.nome)); if (d.sub) nome.append(el('small', null, d.sub)); nome.title = d.nome + (d.sub ? ' · ' + d.sub : '');
    r.append(nome, t, ...opts.vals(d).map(([v, cls]) => el(cls && cls.startsWith('b') ? 'b' : 'span', 'r' + (cls ? ' ' + cls.replace(/^b ?/, '') : ''), v)));
    if (opts.titulo) r.title = opts.titulo(d);
    if (opts.clique) r.addEventListener('click', () => opts.clique(d));
    box.append(r);
  });
}
function spark(box, pts, opts = {}) {
  const w = Math.max(60, box.clientWidth || opts.w || 160), h = opts.h || 34;
  const svg = svgIn(box, w, h).attr('aria-hidden', 'true');
  const v = pts.filter((p) => p.v != null);
  if (v.length < 2) return;
  let [lo, hi] = d3.extent(v, (p) => p.v); if (hi - lo < 1e-6) { lo -= 0.001; hi += 0.001; }
  const x = d3.scaleLinear([0, pts.length - 1], [3, w - 3]), y = d3.scaleLinear([lo, hi], [h - 4, 4]);
  const idx = new Map(pts.map((p, i) => [p, i]));
  if (opts.area) svg.append('path').attr('class', 'spk-area').attr('d', d3.area().x((p) => x(idx.get(p))).y0(h).y1((p) => y(p.v))(v));
  svg.append('path').attr('class', 'spk-line' + (opts.cls ? ' ' + opts.cls : '')).attr('d', d3.line().x((p) => x(idx.get(p))).y((p) => y(p.v))(v));
  const last = v[v.length - 1];
  svg.append('circle').attr('class', 'spk-dot').attr('cx', x(idx.get(last))).attr('cy', y(last.v)).attr('r', 2.6);
  if (opts.sel != null) { const s = pts.find((p) => p.k === opts.sel && p.v != null); if (s) svg.append('circle').attr('class', 'spk-sel').attr('cx', x(idx.get(s))).attr('cy', y(s.v)).attr('r', 3.6); }
}

/* ================= filtros ================= */
function fillFiltros() {
  $('f-f-periodo').replaceChildren(new Option(MESES.length ? `Acumulado (${mesC(MESES[0])}/${MESES[0].slice(2, 4)}–${mesC(MESES[MESES.length - 1])}/${MESES[MESES.length - 1].slice(2, 4)})` : 'Acumulado', 'todos'),
    ...MESES.map((m) => new Option(`${mesL(m)} ${m.slice(0, 4)}${parcial(m) ? ' (parcial)' : ''}`, m)));
  const fc = $('f-f-fam'); fc.replaceChildren();
  SEGS.forEach((s) => {
    const b = el('button', 'chip-btn', s); b.type = 'button'; b.dataset.s = s;
    const dica = [];
    if (s === LED) dica.push('Categoria LED DRIVER do BD_ADAPTADOR (aba Led Driver do Power BI)');
    if (SEG_COMP.has(s)) { const t = el('small', 'chip-tag', 'compl.'); b.append(t); dica.push(`Tem complementação (${SEG_COMP.get(s).size} categoria${SEG_COMP.get(s).size === 1 ? '' : 's'}): libera o filtro Complementação e a visão lado a lado`); }
    if (SEG_TOUCH.has(s)) { const ts = [...SEG_TOUCH.get(s)]; b.append(el('small', 'chip-tag', 'touch')); dica.push(`Tem ${ts.join(' e ')}: libera o filtro Touch Up e a visão lado a lado`); }
    if (dica.length) b.title = dica.join('\n');
    b.addEventListener('click', () => { if (S.segs.has(s)) S.segs.delete(s); else S.segs.add(s); if (S.segs.size === SEGS.length) S.segs.clear(); S.linha = ''; render(); });
    fc.append(b);
  });
  $('f-reg-mes').replaceChildren(new Option('Todos os meses', 'todos'), ...MESES.slice().reverse().map((m) => new Option(`${mesL(m)} ${m.slice(0, 4)}${parcial(m) ? ' (parcial)' : ''}`, m)));
}
function opcoesDependentes() {
  const segOk = (r) => !S.segs.size || [...S.segs].some((s) => naSeg(r, s));
  const ps = P.filter(segOk);
  const lin = [...new Set(ps.map((r) => r.ln))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const cm = modo(S.comp), tm = modo(S.touch);
  const compOk = (r) => cm === 'com' || (cm === 'so') === r.comp;
  const catOk = new Set(ps.filter(compOk).map((r) => 'c:' + r.fam + '|' + r.cat));
  const stOk = new Set(D.filter((r) => segOk(r) && (tm === 'com' || (tm === 'so') === r.touch)).map((r) => 's:' + r.stK));
  const cats = [...ITENS.values()].filter((it) => it.tipo === 'cat' && catOk.has(it.id)), sts = [...ITENS.values()].filter((it) => it.tipo === 'st' && stOk.has(it.id));
  if (S.linha && !lin.includes(S.linha)) S.linha = '';
  if (S.cat && !catOk.has(S.cat)) S.cat = '';
  if (S.est && !stOk.has(S.est)) S.est = '';
  // tipo de defeito: some se não existir na nova seleção
  const fs0 = filtroSemSeg(true), segD = (r) => segOk(r) && fs0.d(r);
  const sd = $('f-f-def'), chD = [[...S.segs].join(), S.linha, S.cat, S.est, cm, tm, [...S.turnos].join()].join('|');
  if (sd.dataset.k !== chD || sd.dataset.v !== S.def) {
    const rowsD = D.filter(segD);
    const { qd, qc } = opcoesDefeito(sd, rowsD, 'Todos os tipos de defeito', '');
    if (S.def && !(S.def.startsWith('n:') ? qc.has(S.def.slice(2)) : qd.has(S.def.slice(2)))) S.def = '';
    sd.value = S.def; sd.dataset.k = chD; sd.dataset.v = S.def;
  }
  const sl = $('f-f-linha');
  const chave = lin.join('|') + '#' + cats.map((it) => it.id).join('|') + '#' + sts.map((it) => it.id).join('|');
  if (sl.dataset.k !== chave) {
    sl.replaceChildren(new Option('Todas as linhas', ''), ...lin.map((l) => new Option(l, l)));
    opcoesLista($('f-f-cat'), cats, 'Todas as categorias');
    opcoesLista($('f-f-est'), sts, 'Todas as estações');
    sl.dataset.k = chave;
  }
}
function initFiltros() {
  $('f-f-periodo').addEventListener('change', (e) => { S.periodo = e.target.value; render(); });
  const ft = $('f-f-turno');
  ['Todos', '1º', '2º', '3º'].forEach((t) => {
    const b = el('button', null, t === 'Todos' ? 'Todos' : t + ' turno'); b.type = 'button'; b.dataset.t = t;
    b.addEventListener('click', () => { if (t === 'Todos') S.turnos.clear(); else if (S.turnos.has(t)) S.turnos.delete(t); else S.turnos.add(t); if (S.turnos.size === 3) S.turnos.clear(); render(); });
    ft.append(b);
  });
  $('f-f-linha').addEventListener('change', (e) => { S.linha = e.target.value; render(); });
  $('f-f-cat').addEventListener('change', (e) => { S.cat = e.target.value; render(); });
  $('f-f-est').addEventListener('change', (e) => { S.est = e.target.value; render(); });
  $('f-f-def').addEventListener('change', (e) => { S.def = e.target.value; S.mais.dtipo = false; render(); });
  $('f-reg-def').addEventListener('change', (e) => { REG.def = e.target.value; REG.dia = null; REG.page = 0; render(); });
  $('f-s-dtipo').addEventListener('input', (e) => { S.busca.dtipo = e.target.value.trim().toLowerCase(); render(); });
  DIMS.forEach((dim) => document.querySelectorAll(`#f-f-${dim} [data-v]`).forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.v;
    if (b.getAttribute('aria-disabled') === 'true') { semDim(dim, v); return; }
    const abrir = v === 'lado' && S[dim] !== 'lado';
    S[dim] = v === 'lado' && S[dim] === 'lado' ? 'com' : v;
    render();
    if (abrir) ldRolar(dim);
  })));
  $('f-f-limpar').addEventListener('click', () => { S.periodo = 'todos'; S.turnos.clear(); S.segs.clear(); S.linha = ''; S.cat = ''; S.est = ''; S.def = ''; S.comp = 'com'; S.touch = 'com'; render(); });
  $('f-pz-pre').addEventListener('click', (e) => { const b = e.target.closest('[data-pre]'); if (b) pzPreset(b.dataset.pre); });
  document.querySelectorAll('#f-pz-gran [data-g]').forEach((b) => b.addEventListener('click', () => { PZ.gran = b.dataset.g; render(); }));
  $('f-pz-add').addEventListener('change', (e) => { const v = e.target.value; e.target.value = ''; if (v) pzAdd(v); });
  $('f-pz-limpar').addEventListener('click', () => { S.mxSel[S.mxPor] = []; render(); });
  document.querySelectorAll('#fy-gran [data-gran]').forEach((b) => b.addEventListener('click', () => { S.gran = b.dataset.gran; render(); }));
  document.querySelectorAll('#f-mx-por [data-por]').forEach((b) => b.addEventListener('click', () => { S.mxPor = b.dataset.por; S.mais.mx = false; render(); }));
  document.querySelectorAll('#f-t5-gran [data-g]').forEach((b) => b.addEventListener('click', () => { S.t5 = b.dataset.g; render(); }));
  document.querySelectorAll('#f-m5-por [data-m]').forEach((b) => b.addEventListener('click', () => { S.m5 = b.dataset.m; render(); }));
  document.querySelectorAll('#f-tn-por [data-t]').forEach((b) => b.addEventListener('click', () => { S.tnPor = b.dataset.t; render(); }));
  document.querySelectorAll('[data-fmore]').forEach((b) => b.addEventListener('click', () => { S.mais[b.dataset.fmore] = !S.mais[b.dataset.fmore]; render(); }));
  [['f-s-modelo', 'modelos'], ['f-s-linha', 'linhas']].forEach(([id, k]) => $(id).addEventListener('input', (e) => { S.busca[k] = e.target.value.trim().toLowerCase(); render(); }));
  $('f-s-reg').addEventListener('input', (e) => { S.busca.reg = e.target.value.trim().toLowerCase(); REG.page = 0; render(); });
  $('f-reg-mes').addEventListener('change', (e) => { REG.mes = e.target.value; REG.dia = null; REG.page = 0; render(); });
  $('f-reg-size').addEventListener('change', (e) => { REG.size = Number(e.target.value); REG.page = 0; render(); });
  $('f-reg-prev').addEventListener('click', () => { REG.page = Math.max(0, REG.page - 1); render(); });
  $('f-reg-next').addEventListener('click', () => { REG.page += 1; render(); });
  $('f-reg-csv').addEventListener('click', baixarCSV);
}
/* Complementação e Touch Up só valem para as famílias que têm isso no banco de dados:
   a seleção de família liga ou trava os dois controles (e volta para "Com" quando trava). */
function travas() {
  DIMS.forEach((dim) => {
    const com = segsCom(dim), on = com.length > 0;
    if (!on && S[dim] !== 'com') S[dim] = 'com';
    const g = $('f-g-' + dim), av = $('f-av-' + dim);
    g.classList.toggle('is-off', !on);
    g.classList.toggle('is-on', on && S.segs.size > 0);
    document.querySelectorAll(`#f-f-${dim} button`).forEach((b) => b.setAttribute('aria-disabled', String(!on)));
    const sel = SEGS.filter((s) => S.segs.has(s));
    const onde = SEGS.filter((s) => temDim(dim, s));
    const ondeTxt = listaTxt(onde);
    const oque = dim === 'comp' ? 'categorias COMPLEMENTAÇÃO' : 'a estação Touch Up';
    if (!onde.length) { av.textContent = 'não há na base'; g.title = `Nenhuma família do banco de dados tem ${oque}.`; return; }
    if (!on) {
      av.textContent = 'não há em ' + listaTxt(sel);
      g.title = `${listaTxt(sel)} não ${sel.length > 1 ? 'têm' : 'tem'} ${oque} no banco de dados. Existe em: ${ondeTxt}. Clique para ir direto.`;
      return;
    }
    av.textContent = (sel.length && com.length < sel.length ? 'só em ' : 'em ') + listaTxt(com);
    g.title = sel.length ? `Vale para ${listaTxt(com)}${com.length < sel.length ? ` (${listaTxt(sel.filter((s) => !com.includes(s)))} não ${sel.length - com.length > 1 ? 'têm' : 'tem'})` : ''}.` : `Existe em: ${ondeTxt}. Selecione a família para travar o filtro nela.`;
  });
}
/* clique num controle travado: explica e oferece ir para a família que tem */
function semDim(dim, v) {
  const alvo = SEGS.filter((s) => temDim(dim, s) && !(s === LED && temDim(dim, 'Adaptador')));
  if (!alvo.length) return;
  const sel = SEGS.filter((s) => S.segs.has(s));
  const nome = dim === 'comp' ? 'Complementação' : 'Touch Up';
  U.aviso(`${listaTxt(sel)} não ${sel.length > 1 ? 'têm' : 'tem'} ${nome} no banco de dados. Existe em ${listaTxt(alvo)}.`, 'info', {
    rotulo: alvo.length === 1 ? `Ir para ${alvo[0]}` : `Ir para ${listaTxt(alvo)}`,
    fn: () => { S.segs.clear(); alvo.forEach((s) => S.segs.add(s)); S.linha = ''; S[dim] = v; $('pq-aviso').hidden = true; render(); if (v === 'lado') ldRolar(dim); },
  });
}
function syncFiltros() {
  travas();
  opcoesDependentes();
  $('f-f-periodo').value = S.periodo;
  $('f-f-linha').value = S.linha;
  $('f-f-cat').value = S.cat;
  $('f-f-est').value = S.est;
  $('f-f-def').value = S.def;
  document.querySelectorAll('#f-f-turno button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === 'Todos' ? !S.turnos.size : S.turnos.has(b.dataset.t))));
  document.querySelectorAll('#f-f-fam button').forEach((b) => b.setAttribute('aria-pressed', String(S.segs.has(b.dataset.s))));
  [['#fy-gran button', 'gran', S.gran], ['#f-mx-por button', 'por', S.mxPor], ['#f-t5-gran button', 'g', S.t5], ['#f-m5-por button', 'm', S.m5], ['#f-tn-por button', 't', S.tnPor], ['#f-f-comp button', 'v', S.comp], ['#f-f-touch button', 'v', S.touch], ['#f-pz-gran button', 'g', PZ.gran]].forEach(([q, k, v]) => document.querySelectorAll(q).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[k] === v))));
  const at = [];
  if (S.periodo !== 'todos') at.push(mesC(S.periodo) + '/' + S.periodo.slice(2, 4));
  if (S.segs.size) at.push([...S.segs].sort(ordFam).join(' + '));
  if (S.turnos.size) at.push([...S.turnos].sort().join('+') + ' turno');
  if (S.linha) at.push(S.linha);
  if (S.cat && ITENS.get(S.cat)) at.push(ITENS.get(S.cat).nome);
  if (S.comp !== 'com') at.push(S.comp === 'sem' ? 'sem complementação' : S.comp === 'lado' ? 'complementação lado a lado' : 'só complementação');
  if (S.est && ITENS.get(S.est)) at.push(nomeFam(ITENS.get(S.est)));
  if (S.touch !== 'com') at.push(S.touch === 'sem' ? 'sem Touch Up' : S.touch === 'lado' ? 'Touch Up lado a lado' : 'só Touch Up');
  if (S.def) at.push((S.def.startsWith('n:') ? 'defeitos de ' : 'defeito ') + defNome(S.def));
  $('f-f-limpar').hidden = !at.length;
  $('f-tb-filtros').textContent = at.length ? at.join(' · ') : 'nenhum';
}

/* ================= seções ================= */
function hero(ctx) {
  const { C, B, c, prev } = ctx;
  $('f-tb-periodo').textContent = S.periodo === 'todos' ? (MESES.length ? `${mesC(MESES[0])} – ${mesC(MESES[MESES.length - 1])} ${MESES[0].slice(0, 4)}` : '—') : `${mesL(S.periodo)} ${S.periodo.slice(0, 4)}`;
  $('f-tb-prod').textContent = nI.format(Math.round(c.p));
  $('f-tb-corte').textContent = dBR(CORTE);
  const pc = prev ? prev.c : null;
  const parc = S.periodo !== 'todos' && parcial(S.periodo);
  const meses = [...agg(B.D, B.P, (r) => r.mes).values()].filter((m) => m.p && !parcial(m.k)).sort((a, b) => a.k.localeCompare(b.k));
  const melhor = d3.greatest(meses, (m) => m.y), pior = d3.least(meses, (m) => m.y);
  const diasProd = new Set(C.P.map((r) => r.dia)).size;
  const defs = [...agg(C.D, [], (r) => r.dfK).values()].sort((a, b) => b.d - a.d);
  const nomeDef = new Map(C.D.map((r) => [r.dfK, r.dfN]));
  let acc = 0, n80 = 0; for (const x of defs) { if (acc / (c.d || 1) >= 0.8 - 1e-9) break; acc += x.d; n80 += 1; }
  const top3 = defs.slice(0, 3), d3s = d3.sum(top3, (x) => x.d);
  const yPot = c.p ? 1 - (c.d - d3s) / c.p : null;
  const comp = (v, pv) => (v == null || pv == null ? 'info' : v >= pv - 0.0005 ? 'ok' : v < pv - 0.005 ? 'bad' : 'warn');
  const curto = (s, n = 26) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const k = [
    { lbl: S.def ? 'FPY · só ' + curto(defNome(S.def), 24) : 'FPY · First Pass Yield', v: c.y == null ? '—' : P2f.format(c.y * 100), small: '%', sig: comp(c.y, pc && pc.y),
      ctx: pc && pc.y != null && c.y != null ? [[pp(c.y - pc.y), 'b'], [' contra ' + mesC(prev.mes) + (parc ? ' · mês parcial' : ''), '']]
        : melhor && pior && S.periodo === 'todos' ? [['melhor ', ''], [mesC(melhor.k) + ' ' + pct(melhor.y, 2), 'b'], [' · pior ', ''], [mesC(pior.k) + ' ' + pct(pior.y, 2), 'b']] : [['sem período anterior para comparar', '']] },
    { lbl: 'Peças produzidas', v: qtyFmt(c.p), sig: 'info',
      ctx: S.periodo === 'todos' ? [['média de ', ''], [qtyFmt(meses.length ? d3.mean(meses, (m) => m.p) : 0), 'b'], [' por mês fechado', '']]
        : parc ? [['mês parcial · ', ''], [nI.format(diasProd), 'b'], [' dias com produção', '']]
        : pc && pc.p ? [[sgn(c.p / pc.p - 1, (x) => P1.format(x)), 'b'], [' contra ' + mesC(prev.mes), '']] : [[nI.format(diasProd), 'b'], [' dias com produção', '']] },
    { lbl: 'Defeitos apontados', v: qtyFmt(c.d), sig: pc && pc.ppm != null && c.ppm != null ? (c.ppm <= pc.ppm ? 'ok' : 'warn') : 'info',
      ctx: [[c.ppm == null ? '—' : nI.format(Math.round(c.ppm)), 'b'], [' PPM · ', ''], [nI.format(c.n), 'b'], [' apontamentos', '']] },
    { lbl: 'Pareto 80%', v: nI.format(n80), small: n80 === 1 ? 'defeito' : 'defeitos', sig: 'info',
      ctx: defs.length ? [['de ', ''], [nI.format(defs.length), 'b'], [' tipos · nº 1: ', ''], [curto(nomeDef.get(defs[0].k) || '—'), 'b'], [` (${P1.format(defs[0].d / (c.d || 1))})`, '']] : [['nenhum defeito no filtro', '']] },
    { lbl: 'Potencial sem o top 3', v: yPot == null ? '—' : P2f.format(yPot * 100), small: '%', sig: 'info',
      ctx: top3.length ? [[pp(yPot - c.y), 'b'], [' de FPY se os 3 maiores defeitos fossem eliminados', '']] : [['nenhum defeito no filtro', '']] },
  ];
  const box = $('f-kpis'); box.replaceChildren();
  k.forEach((x) => {
    const a = el('article', 'kpi');
    const sg = el('i', 'sig s-' + x.sig); sg.title = { ok: 'Dentro do esperado', warn: 'Atenção', bad: 'Pede ação', info: 'Sem comparação' }[x.sig];
    const v = el('p', 'v', x.v); if (x.small) v.append(el('small', null, x.small));
    const cx = el('p', 'ctx'); x.ctx.forEach(([t, b]) => cx.append(b ? el('b', null, t) : document.createTextNode(t)));
    a.append(sg, el('p', 'lbl', x.lbl), v, cx);
    if (x.lbl.startsWith('Potencial') && top3.length) a.title = 'Top 3: ' + top3.map((t) => nomeDef.get(t.k) + ' (' + nI.format(t.d) + ')').join(' · ');
    box.append(a);
  });
}

function famGrid(ctx) {
  const { B, C } = ctx;
  const box = $('f-fgrid'); box.replaceChildren();
  const fech = MESES.filter((m) => !parcial(m));
  const refA = S.periodo !== 'todos' ? prevMes(S.periodo) : fech[fech.length - 2];
  const refB = S.periodo !== 'todos' ? S.periodo : fech[fech.length - 1];
  const bPorMes = (rd, rp) => agg(rd, rp, (r) => r.mes);
  const cell = (nome, sub, rd, rp, cd, cp, opts = {}) => {
    const cc = somar(cd, cp);
    const m = bPorMes(rd, rp);
    const a = m.get(refA), b = m.get(refB);
    const d = el(opts.clique ? 'button' : 'div', 'fc' + (opts.cls ? ' ' + opts.cls : '') + (opts.sel ? ' is-sel' : ''));
    if (opts.clique) { d.type = 'button'; d.addEventListener('click', opts.clique); d.setAttribute('aria-pressed', String(!!opts.sel)); }
    const h = el('span', 'lbl', nome); if (sub) h.append(el('small', null, sub));
    const v = el('b', 'n', cc.y == null ? '—' : P2f.format(cc.y * 100)); v.append(el('small', null, '%'));
    const dl = el('span', 'fc-d');
    if (a && b && a.y != null && b.y != null) { const dd = b.y - a.y; dl.append(arrow(b.y, a.y, true, 0.0005), document.createTextNode(`${Math.abs(dd) < 0.0005 ? 'estável' : pp(dd)} ${mesC(refB)}×${mesC(refA)}`)); } else dl.textContent = '—';
    const meta = el('span', 'mut', `${nC3.format(cc.p)} pçs · ${nC3.format(cc.d)} def`);
    const sp = el('div', 'spk');
    d.append(h, v, dl, meta, sp);
    d.title = `${nome}: FPY ${fpyTxt(cc.y)} · ${nI.format(Math.round(cc.p))} peças · ${nI.format(cc.d)} defeitos` + (opts.dica ? '\n' + opts.dica : '');
    box.append(d);
    spark(sp, MESES.map((mm) => ({ k: mm, v: m.get(mm) && m.get(mm).p ? m.get(mm).y : null })), { w: 150, h: 30, sel: S.periodo !== 'todos' ? S.periodo : null, cls: opts.cls === 'fc--total' ? 'spk-line--inv' : '' });
    return cc;
  };
  cell(S.segs.size || filtroExtra() ? 'Filtro atual' : 'Todas as famílias', null, B.D, B.P, C.D, C.P, { cls: 'fc--total' });
  // famílias: respeitam turno/linha/categoria, ignoram a seleção de família para a comparação
  const fs = filtroSemSeg();
  const per = (r) => S.periodo === 'todos' || r.mes === S.periodo;
  const bd = D.filter(fs.d), bp = P.filter(fs.p);
  SEGS.forEach((s) => {
    const rd = bd.filter((r) => naSeg(r, s)), rp = bp.filter((r) => naSeg(r, s));
    if (!rp.length && !rd.length) return;
    cell(s, s === LED ? '(Adapt.)' : null, rd, rp, rd.filter(per), rp.filter(per), {
      sel: S.segs.has(s), cls: s === LED ? 'fc--sub' : '', dica: s === LED ? 'Categoria LED DRIVER do BD_ADAPTADOR, como a aba Led Driver do Power BI. Já está somada em Adaptador.' : '',
      clique: () => { if (S.segs.has(s) && S.segs.size === 1) S.segs.clear(); else { S.segs.clear(); S.segs.add(s); } S.linha = ''; render(); } });
  });
  const fora = $('f-fora');
  const av = [];
  if (FORA) av.push(`${nI.format(FORA)} linha${FORA === 1 ? '' : 's'} com data fora de ${ANO} (ou no futuro) ficaram fora dos cálculos`);
  if (INV) av.push(`${nI.format(INV)} quantidade${INV === 1 ? '' : 's'} não numérica${INV === 1 ? '' : 's'} contada${INV === 1 ? '' : 's'} como 0`);
  fora.hidden = !av.length;
  fora.textContent = av.length ? av.join(' · ') + '. Corrija no BD e atualize a base.' : '';
  const dn = $('f-def-nota');
  dn.hidden = !S.def;
  if (S.def) {
    dn.replaceChildren(document.createTextNode(`Tipo de defeito escolhido: `), el('b', null, (S.def.startsWith('n:') ? 'categoria ' : '') + defNome(S.def)),
      document.createTextNode('. O FPY mostra só a perda desse defeito (1 − peças com esse defeito ÷ peças produzidas); a produção continua a mesma. '));
    const b = el('button', 'lnk', 'Voltar ao FPY completo'); b.type = 'button'; b.addEventListener('click', () => { S.def = ''; render(); }); dn.append(b);
  }
}

/* ================= Família lado a lado =================
   Complementação: total × SMT (sem as categorias COMPLEMENTAÇÃO) × só complementação, cada uma sobre a própria produção.
   Touch Up: família total × sem a estação × a estação, todas sobre a produção da família (como no FPY de estação).
   Usa período, turno e linha do topo; categoria, estação e o outro controle não cortam esta visão. */
const LD = { gran: 'mes' };
const ppX = (v) => (v == null || !isFinite(v) ? '—' : sgn(v * 100, (x) => (x < 1 ? P2f : nD).format(x)) + ' p.p.');
const ppA = (v) => (v == null || !isFinite(v) ? '—' : (Math.abs(v * 100) < 1 ? P2f : nD).format(Math.abs(v * 100)) + ' p.p.');
const ppC = (v) => (v == null || !isFinite(v) ? '—' : Math.abs(v) < 0.00005 ? '0,00' : sgn(v * 100, (x) => P2f.format(x)));
function ldRolar(dim) {
  const p = $('f-lado-' + dim); if (!p) return;
  const top = document.querySelector('.top'), f = document.querySelector('#view-fpy .filters');
  const fixo = f && getComputedStyle(f).position === 'sticky' ? f.offsetHeight : 0;
  const y = p.getBoundingClientRect().top + scrollY - (top ? top.offsetHeight : 56) - fixo - 12;
  scrollTo({ top: Math.max(0, y), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function ldCalc(dim) {
  const segs = segsCom(dim), comp = dim === 'comp';
  const base = (r) => (!S.turnos.size || S.turnos.has(r.tn)) && (!S.linha || r.ln === S.linha) && segs.some((s) => naSeg(r, s));
  const bd = D.filter(base), bp = P.filter(base);
  const isX = comp ? (r) => r.comp : (r) => r.touch;
  const per = (r) => S.periodo === 'todos' || r.mes === S.periodo;
  const mk = (k, slot, rd, rp) => { const cd = rd.filter(per), cp = rp.filter(per); return { k, slot, rd, rp, cd, cp, c: somar(cd, cp), tot: somar(rd, rp), m: agg(rd, rp, (r) => r.mes) }; };
  const ser = {
    T: mk('T', 'T', bd, bp),
    N: mk('N', 0, bd.filter((r) => !isX(r)), comp ? bp.filter((r) => !r.comp) : bp),
    X: mk('X', 1, bd.filter(isX), comp ? bp.filter((r) => r.comp) : bp),
  };
  const fam = listaTxt(segs);
  let nm;
  if (comp) {
    const ncat = new Set(segs.flatMap((s) => [...SEG_COMP.get(s)])).size;
    nm = { fam, x: 'complementação', T: [fam + ' + Complementação', 'família inteira', 'Total'], N: [fam, 'sem complementação', fam],
      X: ['Complementação', `${ncat} categoria${ncat === 1 ? '' : 's'} COMPLEMENTAÇÃO`, 'Complementação'], band: 'Efeito da complementação' };
  } else {
    const est = estacoesTouch(segs).join(' + ');
    nm = { fam, x: est, T: [fam + ' total', 'com ' + est, 'Família inteira'], N: ['Sem ' + est, 'demais estações · mesma produção', 'Sem a estação'],
      X: [est, 'FPY da estação = 1 − def. ÷ produção', 'Estação'], band: 'Perda de ' + est };
  }
  return { dim, comp, segs, ser, nm, isX };
}
function ladoALado() {
  const box = $('f-lado');
  const dims = DIMS.filter((d) => S[d] === 'lado' && segsCom(d).length);
  box.hidden = !dims.length;
  box.replaceChildren();
  dims.forEach((dim) => { try { ldPainel(box, ldCalc(dim)); } catch (e) { console.error('FPY lado a lado', dim, e); } });
}
function ldPainel(box, L) {
  const { nm, comp, segs, ser } = L;
  const pan = el('section', 'ld'); pan.id = 'f-lado-' + L.dim; pan.setAttribute('aria-label', 'Família lado a lado');
  box.append(pan);
  // cabeçalho
  const h = el('div', 'ld-h'), ht = el('div');
  ht.append(el('p', 'lbl', 'Família lado a lado · ' + (comp ? 'Complementação' : 'Touch Up')));
  const h3 = el('h3'); if (comp) h3.append(document.createTextNode(nm.fam + ' × '), el('em', null, 'Complementação')); else h3.append(document.createTextNode(nm.fam + ' · '), el('em', null, `com × sem ${nm.x}`)); ht.append(h3);
  const tools = el('div', 'ld-tools');
  const sg = el('div', 'seg seg--sm'); sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', 'Tempo do gráfico');
  [['mes', 'Mês'], ['wk', 'Semana']].forEach(([g, t]) => { const b = el('button', null, t); b.type = 'button'; b.setAttribute('aria-pressed', String(LD.gran === g)); b.addEventListener('click', () => { LD.gran = g; render(); }); sg.append(b); });
  const fx = el('button', 'btn ghost ld-x', 'Fechar ×'); fx.type = 'button'; fx.title = 'Fechar a visão lado a lado (o filtro volta para Com)';
  fx.addEventListener('click', () => { S[L.dim] = 'com'; render(); });
  tools.append(sg, fx); h.append(ht, tools); pan.append(h);
  const outras = S.segs.size ? SEGS.filter((s) => S.segs.has(s) && !segs.includes(s)) : [];
  const perTxt = S.periodo === 'todos' ? 'acumulado do ano' : `${mesL(S.periodo)} ${S.periodo.slice(0, 4)}`;
  const nota = el('p', 'note ld-nota');
  nota.append(el('b', null, 'Base: ' + nm.fam), document.createTextNode(
    (outras.length ? ` (${listaTxt(outras)} não ${outras.length > 1 ? 'têm' : 'tem'} ${comp ? 'complementação' : nm.x} e ${outras.length > 1 ? 'ficam' : 'fica'} de fora desta visão)` : !S.segs.size ? ` (as famílias do banco de dados que têm ${comp ? 'complementação' : 'Touch Up'})` : '')
    + ` · cartões: ${perTxt}` + (S.turnos.size || S.linha ? ' · turno e linha do topo valem aqui' : '') + '. '
    + (comp ? `${nm.fam} = sem as categorias COMPLEMENTAÇÃO (defeitos e produção); cada parte tem o FPY sobre a própria produção.`
      : `As três medidas usam a produção da família: a diferença entre "total" e "sem ${nm.x}" é exatamente o que a estação tira do FPY.`)));
  pan.append(nota);
  if (!ser.T.tot.p) { pan.append(el('p', 'empty', 'Sem produção desta família no turno e linha escolhidos.')); return; }
  // cartões + leitura
  const cards = el('div', 'ld-cards');
  ['T', 'N', 'X'].forEach((k) => cards.append(ldCard(L, k)));
  pan.append(cards);
  if (segs.length > 1) pan.append(ldFamilias(L));
  // gráfico + listas
  const body = el('div', 'ld-body');
  const cw = el('div', 'ld-chart'), chH = el('div', 'panel-h');
  chH.append(el('h3', null, LD.gran === 'mes' ? 'FPY por mês' : 'FPY por semana (WK)'), el('span', 'lbl', comp ? 'faixa: efeito da complementação' : 'faixa: o que a estação tira'));
  const sc = el('div', 'evo-scroll'), cb = el('div', 'chart chart--ld'); sc.append(cb);
  const leg = el('div', 'legend');
  ['T', 'N', 'X'].forEach((k) => { const sp = el('span'); sp.append(el('i', 'sq pz-sq' + ser[k].slot), document.createTextNode(nm[k][0])); leg.append(sp); });
  const lb = el('span'); lb.append(el('i', 'lg-band'), document.createTextNode(nm.band)); leg.append(lb);
  cw.append(chH, sc, leg);
  body.append(cw, ldListas(L));
  pan.append(body);
  // matriz mês a mês
  const mw = el('div', 'matrix-wrap ld-mx'), mt = el('table', 'mx mx--fpy'); mw.append(mt); pan.append(mw);
  ldMatriz(mt, L);
  ldGrafico(cb, sc, cw, L);
}
function ldRefs() {
  const fech = MESES.filter((m) => !parcial(m));
  return { mA: S.periodo !== 'todos' ? prevMes(S.periodo) : fech[fech.length - 2], mB: S.periodo !== 'todos' ? S.periodo : fech[fech.length - 1] };
}
function ldCard(L, k) {
  const { nm, comp, ser } = L, s = ser[k], c = s.c, T = ser.T.c;
  const card = el('article', 'pz-card pz-s' + s.slot + (k === 'T' ? ' ld-card--t' : ''));
  const t = el('div', 'pz-t'); t.append(el('span', 'pz-tipo', nm[k][2]), el('b', null, nm[k][0]), el('small', null, nm[k][1])); t.title = nm[k][0] + ' · ' + nm[k][1];
  const hh = el('div', 'pz-h'); hh.append(t);
  const v = el('p', 'pz-v', c.y == null ? '—' : P2f.format(c.y * 100)); if (c.y != null) v.append(el('small', null, '%'));
  const { mA, mB } = ldRefs();
  const a = s.m.get(mA), b = s.m.get(mB);
  const dl = el('p', 'fc-d');
  if (a && b && a.p && b.p) { const dd = b.y - a.y; dl.append(arrow(b.y, a.y, true, 0.0005), document.createTextNode(`${Math.abs(dd) < 0.0005 ? 'estável' : pp(dd)} ${mesC(mB)}×${mesC(mA)}`)); } else dl.textContent = c.p ? 'sem mês anterior para comparar' : 'sem produção no período';
  const meta = el('p', 'pz-m', comp || k === 'T' ? `${qtyFmt(c.p)} pçs · ${qtyFmt(c.d)} def · ${c.ppm == null ? '—' : nI.format(Math.round(c.ppm))} PPM` : `${qtyFmt(c.d)} def · ${c.ppm == null ? '—' : nI.format(Math.round(c.ppm))} PPM · ${qtyFmt(c.p)} pçs`);
  meta.title = `${nI.format(Math.round(c.p))} peças produzidas · ${nI.format(c.d)} peças com defeito`;
  card.append(hh, v, dl, meta);
  // peso: quanto a parte representa no volume e na perda da família
  const peso = el('div', 'ld-peso');
  const barra = (rot, f, dica) => { const tt = el('div', 't'), i = el('i'); i.style.width = Math.max(0, Math.min(1, f || 0)) * 100 + '%'; tt.append(i); const r = el('span', null, rot); r.title = dica; peso.append(r, tt, el('b', null, f == null ? '—' : P0.format(f))); };
  if (k === 'T') {
    if (comp) barra('Compl.', T.p ? ser.X.c.p / T.p : null, 'Parte da produção da família que é complementação');
    else barra('Estação', T.d ? ser.X.c.d / T.d : null, 'Parte das peças com defeito da família que vem da estação');
  } else if (comp) {
    barra('Produção', T.p ? c.p / T.p : null, 'Parte da produção da família');
    barra('Defeitos', T.d ? c.d / T.d : null, 'Parte das peças com defeito da família');
  } else {
    barra('Perda', T.d ? c.d / T.d : null, 'Parte das peças com defeito da família');
  }
  card.append(peso);
  const onde = (campo, rot) => {
    const g = d3.rollups(s.cd, (vv) => d3.sum(vv, (r) => r.q), (r) => r[campo] + (L.segs.length > 1 ? '\u0001' + r.fam : '')).sort((p1, p2) => p2[1] - p1[1])[0];
    const o = el('p', 'pz-o'); o.append(el('span', 'lbl', rot));
    if (g) { const [nome, fam] = g[0].split('\u0001'); const bb = el('b', null, nome + (fam ? ' · ' + fam : '')); bb.title = bb.textContent; o.append(bb, el('em', null, `${nI.format(g[1])} pçs · ${P0.format(g[1] / (c.d || 1))} dos defeitos`)); } else o.append(el('b', 'muted', '—'));
    return o;
  };
  card.append(comp ? onde('cat', 'Categoria com mais defeito') : k === 'X' ? onde('modelo', 'Modelo com mais defeito') : onde('stN', 'Estação com mais defeito'));
  if (k !== 'T') {
    const f = el('div', 'ld-f'), b2 = el('button', 'btn ghost', k === 'N' ? `Painel sem ${comp ? 'complementação' : nm.x}` : `Painel só ${comp ? 'complementação' : nm.x}`); b2.type = 'button';
    b2.title = 'Aplica ao painel inteiro (fecha esta visão; o botão Lado a lado volta para ela)';
    b2.addEventListener('click', () => { S.segs = new Set(L.segs); S.linha = S.linha && P.some((r) => r.ln === S.linha && L.segs.some((sg2) => naSeg(r, sg2))) ? S.linha : ''; S[L.dim] = k === 'N' ? 'sem' : 'so'; render(); $('f-familias').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    f.append(b2); card.append(f);
  }
  return card;
}
/* várias famílias na base (ex.: Adaptador e Modem): uma linha por família */
function ldFamilias(L) {
  const { comp, ser } = L;
  const w = el('div', 'tbl-wrap ld-fams'), t = el('table', 'tbl tbl--pn'); w.append(t);
  const cols = comp ? ['Família', 'Produzido', 'FPY total', 'FPY sem compl.', 'FPY compl.', 'Efeito', '% prod. compl.', '% def. compl.']
    : ['Família', 'Estação', 'Produzido', 'FPY total', 'FPY sem', 'FPY estação', 'Perda', '% da perda'];
  const hr = el('tr'); cols.forEach((c, i) => hr.append(el('th', i < (comp ? 1 : 2) ? null : 'r', c))); const th0 = el('thead'); th0.append(hr); t.append(th0);
  const tb = el('tbody');
  L.segs.forEach((s) => {
    const f = (rows) => rows.filter((r) => naSeg(r, s));
    const tt = somar(f(ser.T.cd), f(ser.T.cp)), nn = somar(f(ser.N.cd), f(ser.N.cp)), xx = somar(f(ser.X.cd), f(ser.X.cp));
    const tr = el('tr', 'clk'); tr.title = `Ver só ${s} lado a lado`;
    tr.addEventListener('click', () => { S.segs = new Set([s]); S.linha = ''; render(); });
    const nmc = el('td', 'name', s); if (s === LED) nmc.append(el('small', null, 'no Adaptador'));
    tr.append(nmc);
    if (!comp) tr.append(td([...SEG_TOUCH.get(s)].join(' + '), ''));
    const yv = (o) => td(fpyTxt(o.y));
    if (comp) tr.append(td(qtyFmt(tt.p)), yv(tt), yv(nn), yv(xx), td(tt.y != null && nn.y != null ? ppX(tt.y - nn.y) : '—'), td(tt.p ? P1.format(xx.p / tt.p) : '—'), td(tt.d ? P1.format(xx.d / tt.d) : '—'));
    else tr.append(td(qtyFmt(tt.p)), yv(tt), yv(nn), yv(xx), td(tt.p ? ppX(-xx.d / tt.p) : '—'), td(tt.d ? P1.format(xx.d / tt.d) : '—'));
    tb.append(tr);
  });
  t.append(tb);
  return w;
}
/* defeitos lado a lado (complementação) · defeitos e modelos da estação (Touch Up) */
function ldListas(L) {
  const { comp, nm, ser } = L;
  const box = el('div', 'ld-lists');
  const lista = (titulo, sub, slot, linhas, vazio) => {
    const d = el('div', 'ld-list pz-s' + slot), h4 = el('h4'); h4.append(document.createTextNode(titulo), el('small', null, sub)); d.append(h4);
    const ol = el('ol', 'ld-def');
    linhas.forEach((l) => { const li = el('li'); const sp = el('span', null, l.nome); sp.title = l.nome; const ex = el('i', l.cls || null, l.x); if (l.xt) ex.title = l.xt; li.append(sp, el('b', null, nI.format(l.q)), el('em', null, l.pc), ex); if (l.t) li.title = l.t; ol.append(li); });
    if (!linhas.length) ol.append(el('li', 'muted', vazio));
    d.append(ol); box.append(d);
  };
  const porDef = (rows) => new Map(d3.rollups(rows, (v) => ({ q: d3.sum(v, (r) => r.q), nome: v[0].dfN }), (r) => r.dfK));
  if (comp) {
    const n = ser.N.c, x = ser.X.c, mN = porDef(ser.N.cd), mX = porDef(ser.X.cd);
    const lin = (m, tot, outra, pOut, p, outroNome) => [...m.entries()].sort((a, b) => b[1].q - a[1].q).slice(0, 5).map(([k, o]) => {
      const ro = outra.get(k), taxa = p ? o.q / p : 0, tOut = ro && pOut ? ro.q / pOut : 0;
      const r = tOut ? taxa / tOut : null;
      return { nome: o.nome, q: o.q, pc: P0.format(o.q / (tot || 1)), x: r == null ? 'só aqui' : (r >= 10 ? nI.format(Math.round(r)) : nD.format(r)) + '×',
        cls: r == null || r > 1.25 ? 'is-bad' : r < 0.8 ? 'is-good' : '', xt: r == null ? `Não aparece em ${outroNome} no período` : `Por peça, ${nD.format(r)}× a taxa de ${outroNome} (${nI.format(Math.round(taxa * 1e6))} × ${nI.format(Math.round(tOut * 1e6))} PPM)`,
        t: `${o.nome}: ${nI.format(o.q)} peças · ${P1.format(o.q / (tot || 1))} dos defeitos` };
    });
    lista('Defeitos · ' + nm.N[0], 'qtd · % · por peça vs compl.', 0, lin(mN, n.d, mX, x.p, n.p, 'complementação'), 'Nenhum defeito em ' + nm.N[0] + '.');
    lista('Defeitos · complementação', 'qtd · % · por peça vs ' + nm.N[0], 1, lin(mX, x.d, mN, n.p, x.p, nm.N[0]), 'Nenhum defeito na complementação.');
  } else {
    const x = ser.X.c, tp = ser.T.c.p;
    const defs = [...porDef(ser.X.cd).values()].sort((a, b) => b.q - a.q).slice(0, 5)
      .map((o) => ({ nome: o.nome, q: o.q, pc: P0.format(o.q / (x.d || 1)), x: ppX(-o.q / (tp || 1)).replace(' p.p.', ''), xt: 'p.p. que o defeito tira do FPY da família', t: `${o.nome}: ${nI.format(o.q)} peças · ${P1.format(o.q / (x.d || 1))} dos defeitos da estação` }));
    lista(`Defeitos em ${nm.x}`, 'qtd · % · p.p. no FPY', 1, defs, 'Nenhum defeito da estação no período.');
    const pMod = new Map(d3.rollups(ser.T.cp, (v) => d3.sum(v, (r) => r.q), (r) => r.modelo));
    const mods = d3.rollups(ser.X.cd, (v) => d3.sum(v, (r) => r.q), (r) => r.modelo).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([m, q]) => {
      const p = pMod.get(m) || 0, idx = p ? q / p : null;
      return { nome: m, q, pc: P0.format(q / (x.d || 1)), x: idx == null ? '—' : pct(idx, 2), cls: idx != null && x.p && idx > (x.d / x.p) * 1.5 ? 'is-bad' : '',
        xt: idx == null ? 'Sem produção do modelo no período' : `Índice do modelo na estação: ${pct(idx, 2)} (média da estação ${pct(x.d / (x.p || 1), 2)})`, t: `${m}: ${nI.format(q)} peças com defeito na estação` };
    });
    lista(`Modelos · ${nm.x}`, 'qtd · % · índice', 1, mods, 'Nenhum modelo com defeito na estação.');
  }
  return box;
}
function ldMatriz(t, L) {
  const { nm, comp, ser } = L;
  const row = (k) => ({ nome: nm[k][0], sub: nm[k][1], slot: ser[k].slot, m: ser[k].m, tot: ser[k].tot });
  mxTabela(t, [row('T'), row('N'), row('X')], 'Mês a mês');
  const tb = t.tBodies[0];
  const { mA, mB } = ldRefs(), sel = S.periodo;
  const extra = (rot, dica, f, fmt, ruim, first) => {
    const tr = el('tr', 'ld-xr' + (first ? ' ld-xr--first' : '')); const n = el('td', null, rot); n.title = dica; tr.append(n);
    const acc = f(ser.T.tot, ser.N.tot, ser.X.tot);
    MESES.forEach((m) => {
      const tt = ser.T.m.get(m), nn = ser.N.m.get(m) || { d: 0, p: 0, y: null }, xx = ser.X.m.get(m) || { d: 0, p: 0, y: null };
      const v = tt && tt.p ? f(tt, nn, xx) : null;
      const c = el('td', v == null ? 'zero' : ruim && acc != null ? ruim(v, acc) : '');
      if (sel !== 'todos' && m !== sel) c.classList.add('dim');
      c.append(el('span', 'c', v == null ? '—' : fmt(v))); c.addEventListener('click', () => pick(m)); c.style.cursor = 'pointer';
      tr.append(c);
    });
    const tt = el('td', 'tot'); tt.append(el('span', 'c', acc == null ? '—' : fmt(acc))); tr.append(tt);
    const va = (m) => { const a = ser.T.m.get(m); return a && a.p ? f(a, ser.N.m.get(m) || { d: 0, p: 0, y: null }, ser.X.m.get(m) || { d: 0, p: 0, y: null }) : null; };
    const a = va(mA), b = va(mB);
    tr.append(el('td', 'vs', a != null && b != null ? ppC(b - a) : '—'));
    tb.append(tr);
  };
  const tolPP = (lo, hi) => (v, acc) => (v < acc - lo ? 'is-bad' : v > acc + hi ? 'is-good' : '');
  if (comp) {
    extra('Efeito no FPY (p.p.)', `FPY total − FPY ${nm.N[0]}: quanto a complementação mexe no FPY da família`, (t2, n2) => (t2.y != null && n2.y != null ? t2.y - n2.y : null), ppC, tolPP(0.0003, 0.0003), true);
    extra('% da produção · compl.', 'Parte das peças produzidas que é complementação', (t2, n2, x2) => (t2.p ? x2.p / t2.p : null), (v) => P1.format(v));
    extra('% dos defeitos · compl.', 'Parte das peças com defeito que vem da complementação', (t2, n2, x2) => (t2.d ? x2.d / t2.d : null), (v) => P1.format(v));
  } else {
    extra(`Perda · ${nm.x} (p.p.)`, 'p.p. que a estação tira do FPY da família', (t2, n2, x2) => (t2.p ? -x2.d / t2.p : null), ppC, tolPP(0.0005, 0.0005), true);
    extra('% da perda · estação', 'Parte das peças com defeito da família que vem da estação', (t2, n2, x2) => (t2.d ? x2.d / t2.d : null), (v) => P1.format(v));
  }
}
function ldGrafico(box, sc, tipBox, L) {
  const { nm, ser } = L;
  const mes = LD.gran === 'mes';
  const key = mes ? (r) => r.mes : (r) => r.wk;
  const ks = ['T', 'N', 'X'];
  const S2 = ks.map((k) => ({ k, slot: ser[k].slot, nome: nm[k][0], m: mes ? ser[k].m : agg(ser[k].rd, ser[k].rp, key) }));
  const tempos = (mes ? MESES : SEMANAS).filter((k) => { const o = S2[0].m.get(k); return o && o.p; });
  if (!tempos.length) { box.replaceChildren(el('p', 'empty', 'Sem produção no filtro.')); return; }
  S2.forEach((s2) => { s2.pts = tempos.map((k) => { const o = s2.m.get(k); return { k, y: o && o.p ? o.y : null, d: o ? o.d : 0, p: o ? o.p : 0 }; }); });
  const ys = S2.flatMap((s2) => s2.pts.map((q) => q.y)).filter((v) => v != null);
  const larg = sc.clientWidth || 800, rotulos = larg >= 560;
  const w = Math.max(320, larg, mes ? 0 : tempos.length * 20 + 120), h = 290, mt = 14, mb = 30;
  const svg = svgIn(box, w, h).attr('aria-label', 'FPY lado a lado');
  const lo = Math.max(0, Math.floor((d3.min(ys) - 0.002) * 500) / 500), hi = Math.min(1, Math.ceil((d3.max(ys) + 0.001) * 500) / 500);
  const y = d3.scaleLinear([lo, hi > lo ? hi : lo + 0.01], [h - mb, mt]);
  const tk = y.ticks(5), casas = tk.length > 1 ? Math.max(0, Math.min(2, Math.ceil(-Math.log10((tk[1] - tk[0]) * 100) - 1e-9))) : 1;
  const ml = textW(svg, tk.map((v) => pct(v, casas))) + 14;
  const curto = (s3, n) => (s3.length > n ? s3.slice(0, n - 1) + '…' : s3);
  const labs = S2.map((s2) => { const ult = [...s2.pts].reverse().find((q) => q.y != null); return ult ? { s2, ult, txt: curto(s2.nome, 22) + '  ' + pct(ult.y, 2) } : null; }).filter(Boolean);
  const medir = (txts) => { const t = svg.append('text').attr('class', 'pz-lab'); const wd = d3.max(txts, (s3) => { t.text(s3); return t.node().getComputedTextLength(); }) || 0; t.remove(); return wd; };
  const mr = rotulos ? Math.min(240, medir(labs.map((l) => l.txt)) + 30) : 14;
  const x = d3.scalePoint(tempos, [ml, w - mr]).padding(0.4);
  tk.forEach((v) => { svg.append('line').attr('class', 'grid').attr('x1', ml).attr('x2', w - mr).attr('y1', y(v)).attr('y2', y(v)); svg.append('text').attr('x', ml - 8).attr('y', y(v)).attr('dy', '0.32em').attr('text-anchor', 'end').text(pct(v, casas)); });
  const mesDe = (k) => (mes ? k : wkFim(k).slice(0, 7));
  if (S.periodo !== 'todos') {
    const kk = tempos.filter((k) => mesDe(k) === S.periodo);
    if (kk.length) { const st = x.step(); svg.append('rect').attr('class', 'pz-band').attr('x', x(kk[0]) - st / 2).attr('width', x(kk[kk.length - 1]) - x(kk[0]) + st).attr('y', mt - 6).attr('height', h - mb - mt + 6); }
  }
  const lab = mes ? (k) => mesC(k) + '/' + k.slice(2, 4) : wkLab;
  const every = Math.max(1, Math.ceil(44 / x.step()));
  svg.selectAll('text.xl').data(tempos.filter((k, i) => i % every === 0)).join('text').attr('class', (k) => (mesDe(k) === S.periodo ? 'strong' : null)).attr('text-anchor', 'middle').attr('x', (k) => x(k)).attr('y', h - 9).text(lab);
  // faixa entre o total e o normal / sem a estação = o que a complementação / estação faz no FPY
  const fx = tempos.map((k, i) => ({ k, a: S2[0].pts[i].y, b: S2[1].pts[i].y }));
  svg.append('path').datum(fx).attr('class', 'ld-band').attr('d', d3.area().defined((q) => q.a != null && q.b != null).x((q) => x(q.k)).y0((q) => y(q.a)).y1((q) => y(q.b)));
  const g = svg.append('g').attr('class', 'grow');
  [...S2].reverse().forEach((s2) => {
    g.append('path').datum(s2.pts).attr('class', 'pz-ln pz-s' + s2.slot + (s2.k === 'T' ? ' ld-ln--t' : '')).attr('d', d3.line().defined((q) => q.y != null).x((q) => x(q.k)).y((q) => y(q.y)));
    if (mes || x.step() >= 14) g.selectAll(null).data(s2.pts.filter((q) => q.y != null)).join('circle').attr('class', 'pz-pt pz-s' + s2.slot).attr('cx', (q) => x(q.k)).attr('cy', (q) => y(q.y)).attr('r', mes ? (s2.k === 'T' ? 4.5 : 3.6) : 2.8);
  });
  if (rotulos && labs.length) {
    labs.forEach((l) => { l.y0 = y(l.ult.y); l.yy = l.y0; });
    labs.sort((a, b) => a.y0 - b.y0);
    for (let i = 1; i < labs.length; i += 1) labs[i].yy = Math.max(labs[i].yy, labs[i - 1].yy + 15);
    const over = labs[labs.length - 1].yy - (h - mb); if (over > 0) labs.forEach((l) => { l.yy -= over; });
    for (let i = labs.length - 2; i >= 0; i -= 1) labs[i].yy = Math.min(labs[i].yy, labs[i + 1].yy - 15);
    const x0 = w - mr + 8;
    labs.forEach((l) => {
      svg.append('line').attr('class', 'pz-lead').attr('x1', x(l.ult.k) + 5).attr('x2', x0 + 2).attr('y1', l.y0).attr('y2', l.yy);
      svg.append('circle').attr('class', 'pz-pt pz-s' + l.s2.slot).attr('cx', x0 + 6).attr('cy', l.yy).attr('r', 4);
      svg.append('text').attr('class', 'pz-lab').attr('x', x0 + 14).attr('y', l.yy).attr('dy', '0.32em').text(l.txt);
    });
  }
  const tip = tipFor(tipBox);
  const cross = svg.append('line').attr('class', 'pz-cross').attr('y1', mt - 6).attr('y2', h - mb).style('opacity', 0);
  svg.selectAll('rect.hit').data(tempos).join('rect').attr('class', 'hit').attr('x', (k) => x(k) - x.step() / 2).attr('width', x.step()).attr('y', 0).attr('height', h - mb)
    .on('mousemove', (ev, k) => {
      cross.attr('x1', x(k)).attr('x2', x(k)).style('opacity', 1);
      const i = tempos.indexOf(k), a = S2[0].pts[i], b = S2[1].pts[i], c2 = S2[2].pts[i];
      const linhas = S2.map((s2) => { const q = s2.pts[i]; return [curto(s2.nome, 22), q && q.y != null ? `${pct(q.y, 2)} · ${nC3.format(q.d)} def` : 'sem produção', 'pz-sq' + s2.slot]; });
      if (a.y != null && b.y != null) linhas.push([nm.band, ppX(a.y - b.y)]);
      if (L.comp && a.p) linhas.push(['Compl. na produção', P1.format(c2.p / a.p)]);
      if (!L.comp && a.d) linhas.push(['Estação na perda', P1.format(c2.d / a.d)]);
      tip.show(ev, mes ? mesL(k) + ' ' + k.slice(0, 4) : `${wkLab(k)} · ${dBR(wkIni(k)).slice(0, 5)} a ${dBR(wkFim(k)).slice(0, 5)}`, linhas);
    })
    .on('mouseleave', () => { tip.hide(); cross.style('opacity', 0); }).on('click', (ev, k) => pick(mesDe(k)));
  animate(box, 'f-ld-' + L.dim);
}

function tabelaCategorias(ctx) {
  const { C, c, prev, B } = ctx;
  const t = $('f-t-cat'); t.replaceChildren();
  const rerender = () => tabelaCategorias(ctx);
  th(t, 'cat', [{ label: 'Categoria', sort: 'nome', text: true }, { label: 'Produzido', cls: 'r', sort: 'p' }, { label: 'Defeitos', cls: 'r', sort: 'd' }, { label: 'FPY', cls: 'r', sort: 'y', asc: true }, { label: 'Perda', cls: 'r', sort: 'perda' }, { label: 'PPM', cls: 'r hide-sm', sort: 'ppm' }], rerender);
  const fech = MESES.filter((m) => !parcial(m));
  const refRows = prev ? prev : fech.length >= 2 ? { D: B.D.filter((r) => r.mes === fech[fech.length - 2]), P: B.P.filter((r) => r.mes === fech[fech.length - 2]) } : null;
  const curRows = prev ? C : fech.length ? { D: B.D.filter((r) => r.mes === fech[fech.length - 1]), P: B.P.filter((r) => r.mes === fech[fech.length - 1]) } : null;
  const key = (r) => r.fam + '|' + r.cat;
  const ref = refRows ? agg(refRows.D, refRows.P, key) : new Map(), cur = curRows ? agg(curRows.D, curRows.P, key) : new Map();
  const rows = [...agg(C.D, C.P, key).values()].map((o) => { const [fam, cat] = o.k.split('|'); return { ...o, fam, cat, nome: cat, perda: c.p ? o.d / c.p : null, ppm: o.p ? (o.d / o.p) * 1e6 : null }; })
    .filter((o) => o.p || o.d).sort(ordenar('cat'));
  const tb = el('tbody');
  limitar('cat', rows, 'categorias').forEach((o) => {
    const id = 'c:' + o.k;
    const tr = el('tr', 'clk' + (S.cat === id ? ' is-sel' : ''));
    tr.addEventListener('click', () => { S.cat = S.cat === id ? '' : id; render(); });
    const n = el('td', 'name', o.cat); n.append(el('small', null, o.fam + (o.fam === 'Adaptador' && /LED/i.test(o.cat) ? ' · aba Led Driver' : '')));
    const fy = el('td', 'r'); const a = cur.get(o.k), b = ref.get(o.k); fy.append(arrow(a && a.y, b && b.y), el('span', 'pn' + corFPY(o.y, ctx.famY.get(o.fam)), fpyTxt(o.y)));
    tr.append(n, td(qtyFmt(o.p), 'r'), el('td', 'r big' + (o.d ? '' : ' zero'), nI.format(o.d)), fy, td(el('span', 'pn is-red', ppTxt(o.perda))), td(o.ppm == null ? '—' : nI.format(Math.round(o.ppm)), 'r hide-sm'));
    tb.append(tr);
  });
  const s = el('tr', 'sum');
  s.append(el('td', null, 'Total'), td(qtyFmt(c.p), 'r'), el('td', 'r big', nI.format(c.d)), td(fpyTxt(c.y), 'r'), td(ppTxt(c.y == null ? null : 1 - c.y), 'r'), td(c.ppm == null ? '—' : nI.format(Math.round(c.ppm)), 'r hide-sm'));
  tb.append(s);
  t.append(tb);
}

function tabelaModelos(ctx) {
  const { C, c } = ctx;
  const t = $('f-t-mod'); t.replaceChildren();
  const rerender = () => tabelaModelos(ctx);
  th(t, 'modelos', [{ label: 'Modelo', sort: 'modelo', text: true }, { label: 'Produzido', cls: 'r', sort: 'p' }, { label: 'Defeitos', cls: 'r', sort: 'd' }, { label: 'FPY', cls: 'r', sort: 'y', asc: true }, { label: 'Índice', cls: 'r', sort: 'idx' }, { label: 'Perda', cls: 'r hide-sm', sort: 'perda' }], rerender);
  const q = S.busca.modelos;
  const info = new Map(); C.P.concat(C.D).forEach((r) => { const k = r.fam + '|' + r.pn; if (!info.has(k)) info.set(k, r); });
  const rows = [...agg(C.D, C.P, (r) => r.fam + '|' + r.pn).values()].map((o) => { const r = info.get(o.k); return { ...o, modelo: r.modelo, pn: r.pn, fam: r.fam, cat: r.cat, perda: c.p ? o.d / c.p : null }; })
    .filter((o) => !q || (o.modelo + ' ' + o.pn + ' ' + o.cat).toLowerCase().includes(q)).sort(ordenar('modelos'));
  const tb = el('tbody');
  limitar('modelos', rows, 'modelos').forEach((o) => {
    const tr = el('tr');
    const n = el('td', 'name', o.modelo); n.append(el('small', null, `${o.pn || 'sem PN'} · ${o.fam} · ${o.cat}`));
    tr.append(n, td(o.p ? qtyFmt(o.p) : '—', 'r'), el('td', 'r big' + (o.d ? '' : ' zero'), nI.format(o.d)), td(el('span', 'pn' + corFPY(o.y, ctx.famY.get(o.fam)), o.p ? fpyTxt(o.y) : 'sem produção')),
      td(el('span', 'pn is-red', o.idx == null ? '—' : pct(o.idx, 2))), td(ppTxt(o.perda), 'r hide-sm'));
    tb.append(tr);
  });
  if (!rows.length) { const tr = el('tr'); const x = el('td', 'empty-row', 'Nenhum modelo com esse filtro.'); x.colSpan = 6; tr.append(x); tb.append(tr); }
  t.append(tb);
}

function evolucao(ctx) {
  const { B } = ctx;
  const box = $('f-c-evo'), sc = $('f-evo-scroll');
  const key = S.gran === 'mes' ? (r) => r.mes : S.gran === 'dia' ? (r) => r.dia : (r) => r.wk;
  const lab = S.gran === 'mes' ? (k) => mesC(k) + '/' + k.slice(2, 4) : S.gran === 'dia' ? (k) => k.slice(8, 10) + '/' + k.slice(5, 7) : wkLab;
  $('f-evo-titulo').textContent = S.gran === 'mes' ? 'Yield por mês' : S.gran === 'dia' ? 'Yield por dia' : 'Yield por semana (WK)';
  const mesDe = S.gran === 'mes' ? (k) => k : S.gran === 'dia' ? (k) => k.slice(0, 7) : (k) => wkFim(k).slice(0, 7);
  const g = [...agg(B.D, B.P, key).values()].filter((o) => o.p).sort((a, b) => a.k.localeCompare(b.k)).map((o) => ({ ...o, mes: mesDe(o.k) }));
  if (!g.length) { box.replaceChildren(el('p', 'empty', 'Nenhuma produção no filtro.')); return; }
  const w = Math.max(320, sc.clientWidth || 900), h = 330, mt = 30, mb = 34;
  const svg = svgIn(box, w, h).attr('aria-label', 'Evolução do FPY');
  const maxBar = d3.max(g, (d) => d.p) || 1;
  const y = d3.scaleLinear([0, maxBar / 0.55], [h - mb, mt]);
  const ml = textW(svg, y.ticks(4).map((t) => nC.format(t))) + 14, mr = 54;
  const bw = (w - ml - mr) / g.length;
  const ys = g.map((d) => d.y).filter((v) => v != null);
  const lo = Math.max(0, Math.floor((d3.min(ys) - 0.004) * 200) / 200);
  const yR = d3.scaleLinear([lo, 1], [h - mb - 4, mt + 6]);
  const x = d3.scaleBand(g.map((d) => d.k), [ml, w - mr]).paddingInner(bw < 8 ? 0.1 : 0.25).paddingOuter(0.1);
  const sub = x.bandwidth();
  y.ticks(4).filter((t) => t <= maxBar * 1.05).forEach((t) => { svg.append('line').attr('class', t === 0 ? 'base' : 'grid').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)); svg.append('text').attr('x', ml - 8).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(nC.format(t)); });
  yR.ticks(5).forEach((t) => svg.append('text').attr('x', w - mr + 8).attr('y', yR(t)).attr('dy', '0.32em').text(pct(t, t * 100 % 1 ? 1 : 0)));
  const sel = S.periodo, dim = (d) => sel !== 'todos' && d.mes !== sel;
  const gB = svg.append('g').attr('class', 'grow');
  g.forEach((d) => {
    gB.append('rect').attr('class', 'st-f-E').attr('x', x(d.k)).attr('width', sub).attr('y', y(d.p)).attr('height', y(0) - y(d.p)).style('opacity', (dim(d) ? 0.25 : 1) * 0.5);
  });
  const acum = somar(B.D, B.P).y;
  if (acum != null && acum >= lo) {
    svg.append('line').attr('class', 'ref').attr('x1', ml).attr('x2', w - mr).attr('y1', yR(acum)).attr('y2', yR(acum));
    svg.append('text').attr('class', 'val--sm muted-t').attr('x', ml + 4).attr('y', yR(acum) + 13).text('acumulado ' + pct(acum, 2));
  }
  const pts = g.filter((d) => d.y != null);
  const cx = (d) => x(d.k) + sub / 2;
  svg.append('path').datum(pts).attr('class', 'line line--good').attr('d', d3.line().x(cx).y((d) => yR(Math.max(lo, d.y))));
  svg.selectAll('circle.pt').data(pts).join('circle').attr('class', 'pt pt--good').attr('cx', cx).attr('cy', (d) => yR(Math.max(lo, d.y))).attr('r', bw < 10 ? 1.6 : 3.6).style('opacity', (d) => (dim(d) ? 0.3 : 1));
  const passo = Math.max(1, Math.ceil(46 / bw));
  if (bw >= 3) svg.selectAll('text.ix').data(pts.filter((d, i) => i % passo === 0 || i === pts.length - 1)).join('text').attr('class', 'val val--good').attr('text-anchor', 'middle').attr('x', cx).attr('y', (d) => yR(Math.max(lo, d.y)) - 10).style('opacity', (d) => (dim(d) ? 0.3 : 1)).text((d) => pct(d.y, bw >= 52 ? 2 : 1));
  const every = Math.max(1, Math.ceil(40 / bw));
  svg.selectAll('text.xl').data(g.filter((d, i) => i % every === 0)).join('text').attr('class', (d) => (d.mes === sel ? 'strong' : null)).attr('text-anchor', 'middle').attr('x', cx).attr('y', h - 10).text((d) => lab(d.k));
  const tip = tipFor(sc.parentElement);
  svg.selectAll('rect.hit').data(g).join('rect').attr('class', 'hit').attr('x', (d) => x(d.k) - (x.step() - sub) / 2).attr('width', x.step()).attr('y', 0).attr('height', h - mb)
    .on('mousemove', (ev, d) => tip.show(ev, S.gran === 'dia' ? DOW[new Date(utc(d.k)).getUTCDay()] + ', ' + dBR(d.k) : S.gran === 'wk' ? `${wkLab(d.k)} · ${dBR(wkIni(d.k)).slice(0, 5)} a ${dBR(wkFim(d.k)).slice(0, 5)}` : mesL(d.k) + ' ' + d.k.slice(0, 4), [
      ['FPY', fpyTxt(d.y)], ['Peças produzidas', nI.format(Math.round(d.p)), 'st-E'], ['Defeitos', nI.format(d.d)], ['PPM', nI.format(Math.round((d.d / d.p) * 1e6))]]))
    .on('mouseleave', () => tip.hide()).on('click', (ev, d) => pick(d.mes));
  animate(box, 'f-evo');
}

function matriz(ctx) {
  const { B } = ctx;
  const t = $('f-t-mx'); t.replaceChildren();
  const pc = pzCalc();
  if (pc) {
    limitar('mx', [], '');
    mxTabela(t, pc.itens.map((x) => ({ nome: x.it.nome, sub: TIPO_N[x.it.tipo] + ' · ' + (x.it.tipo === 'grp' ? x.it.fams.join(' + ') : x.it.fam), slot: x.slot, m: x.m, tot: somar(x.rd, x.rp) })), pc.e === 'cat' ? 'Categoria' : 'Estação');
    return;
  }
  const sel = S.periodo;
  let linhas = [];
  if (S.mxPor === 'fam') {
    const segs = S.segs.size ? SEGS.filter((s) => S.segs.has(s)) : SEGS;
    linhas = segs.map((s) => { const rd = B.D.filter((r) => naSeg(r, s)), rp = B.P.filter((r) => naSeg(r, s)); return { nome: s, sub: s === LED ? 'no Adaptador' : '', m: agg(rd, rp, (r) => r.mes), tot: somar(rd, rp) }; }).filter((l) => l.tot.p);
  } else if (S.mxPor === 'cat') {
    const g = d3.groups(B.P.concat(B.D), (r) => r.fam + '|' + r.cat);
    linhas = g.map(([k]) => { const [fam, cat] = k.split('|'); const rd = B.D.filter((r) => r.fam === fam && r.cat === cat), rp = B.P.filter((r) => r.fam === fam && r.cat === cat); return { nome: cat, sub: fam, m: agg(rd, rp, (r) => r.mes), tot: somar(rd, rp) }; })
      .filter((l) => l.tot.p).sort((a, b) => b.tot.d - a.tot.d);
  } else {
    const pFam = agg([], B.P, (r) => r.fam + '|' + r.mes), pTot = agg([], B.P, (r) => r.fam);
    linhas = d3.groups(B.D, (r) => r.stK).map(([k, rd]) => {
      const fam = rd[0].fam, m = new Map();
      d3.rollups(rd, (v) => d3.sum(v, (r) => r.q), (r) => r.mes).forEach(([mm, d]) => { const p = (pFam.get(fam + '|' + mm) || {}).p || 0; m.set(mm, { d, p, y: p ? 1 - d / p : null }); });
      MESES.forEach((mm) => { if (!m.has(mm)) { const p = (pFam.get(fam + '|' + mm) || {}).p || 0; if (p) m.set(mm, { d: 0, p, y: 1 }); } });
      const d = d3.sum(rd, (r) => r.q), p = (pTot.get(fam) || {}).p || 0;
      return { nome: rd[0].stN, sub: fam, m, tot: { d, p, y: p ? 1 - d / p : null } };
    }).filter((l) => l.tot.p).sort((a, b) => b.tot.d / b.tot.p - a.tot.d / a.tot.p);
  }
  mxTabela(t, limitar('mx', linhas, S.mxPor === 'fam' ? 'famílias' : S.mxPor === 'cat' ? 'categorias' : 'estações'), S.mxPor === 'fam' ? 'Família' : S.mxPor === 'cat' ? 'Categoria' : 'Estação',
    { nome: 'Total do filtro', m: agg(B.D, B.P, (r) => r.mes), tot: somar(B.D, B.P) });
}
/* tabela mês a mês (matriz do FPY e comparação em paralelo) */
function mxTabela(t, linhas, rotulo, total) {
  t.replaceChildren();
  const sel = S.periodo;
  const fech = MESES.filter((m) => !parcial(m));
  const mA = sel !== 'todos' ? prevMes(sel) : fech[fech.length - 2], mB = sel !== 'todos' ? sel : fech[fech.length - 1];
  const thead = el('thead'), hr = el('tr');
  hr.append(el('th', null, rotulo));
  MESES.forEach((m) => { const h = el('th', (m === sel ? 'is-sel ' : '') + 'clk-th', mesC(m) + (parcial(m) ? '*' : '')); h.title = 'Filtrar ' + mesL(m); h.addEventListener('click', () => pick(m)); hr.append(h); });
  hr.append(el('th', null, 'Acum.'), el('th', null, mB && mA ? `${mesC(mB)}×${mesC(mA)}` : 'Δ'));
  thead.append(hr);
  const tb = el('tbody');
  const linha = (l, cls) => {
    const tr = el('tr', cls || null);
    const n = el('td'); if (l.slot != null) n.append(el('i', 'sq pz-sq' + l.slot)); n.append(document.createTextNode(l.nome)); if (l.sub) n.append(el('small', null, l.sub)); tr.append(n);
    const ref = l.tot.y;
    const difs = MESES.map((m) => { const o = l.m.get(m); return o && o.p && o.y != null && ref != null ? o.y - ref : 0; });
    const esc = Math.max(0.004, d3.max(difs, Math.abs) || 0);
    MESES.forEach((m, i) => {
      const o = l.m.get(m);
      const c = el('td', o && o.p ? 'fy' : 'zero');
      if (sel !== 'todos' && m !== sel) c.classList.add('dim');
      if (o && o.p && o.y != null) {
        const f = Math.min(1, Math.abs(difs[i]) / esc);
        if (f > 0.08) c.style.background = `color-mix(in srgb, var(${difs[i] < 0 ? '--red' : '--good'}) ${Math.round(6 + 34 * f)}%, var(--surface))`;
        c.append(el('span', 'c', P2f.format(o.y * 100)));
        c.title = `${l.nome} · ${mesL(m)}: FPY ${fpyTxt(o.y)} · ${nI.format(o.d)} defeitos em ${nI.format(Math.round(o.p))} peças`;
      } else c.append(el('span', 'c', '—'));
      c.addEventListener('click', () => pick(m));
      tr.append(c);
    });
    const tt = el('td', 'tot'); tt.append(el('span', 'c', ref == null ? '—' : P2f.format(ref * 100))); tr.append(tt);
    const a = l.m.get(mA), b = l.m.get(mB);
    const dv = a && b && a.p && b.p ? b.y - a.y : null;
    const vs = el('td', 'vs' + (dv == null ? '' : dv < -0.0005 ? ' is-bad' : dv > 0.0005 ? ' is-good' : ''), dv == null ? '—' : Math.abs(dv) < 0.0005 ? '0,0' : sgn(dv * 100, (x) => nD.format(x)));
    tr.append(vs);
    tb.append(tr);
  };
  linhas.forEach((l) => linha(l));
  if (total) linha(total, 'sum');
  t.append(thead, tb);
}

/* ================= Categoria / Estação em paralelo (dentro da matriz) ================= */
const eixoMx = () => (S.mxPor === 'est' ? 'st' : S.mxPor === 'cat' ? 'cat' : null);
const PRESETS = { cat: [['smt', 'SMT × Complementação']], st: [['touch', 'Touch Up por família']] };
function pzPreLista(k) {
  if (k === 'smt') return ['g:smt', 'g:comp'].filter((id) => ITENS.has(id));
  if (k === 'touch') { const g = ITENS.get('g:touch'); return g ? [g.id, ...g.membros].slice(0, PZ_MAX) : []; }
  return [];
}
function pzExpande(sg) {
  const f = ITENS.get('f:' + sg); if (!f) return [];
  if (eixoMx() === 'cat') return f.membros.slice(0, PZ_MAX);
  return [...ITENS.values()].filter((it) => it.tipo === 'st' && it.fam === f.fam).sort((a, b) => b.q - a.q).slice(0, PZ_MAX).map((it) => it.id);
}
function pzAdd(v) {
  const e = eixoMx(); if (!e) return;
  if (v.startsWith('x:')) { S.mxSel[e] = pzExpande(v.slice(2)); render(); return; }
  const ids = S.mxSel[e];
  if (ids.includes(v)) return;
  if (ids.length >= PZ_MAX) { U.aviso(`A comparação tem no máximo ${PZ_MAX} itens. Tire um (×) antes de adicionar ${rotItem(ITENS.get(v))}.`, 'info'); return; }
  S.mxSel[e] = [...ids, v]; render();
}
function pzTirar(id) { const e = eixoMx(); if (e) { S.mxSel[e] = S.mxSel[e].filter((x) => x !== id); render(); } }
function pzPreset(k) { const e = eixoMx(); if (!e) return; const l = pzPreLista(k); S.mxSel[e] = S.mxSel[e].join() === l.join() ? [] : l; render(); }
/* cor fica com o item enquanto ele estiver na comparação (não muda quando outro sai) */
function pzCores(ids) {
  [...PZ.cor.keys()].forEach((k) => { if (!ids.includes(k)) PZ.cor.delete(k); });
  const usados = new Set(PZ.cor.values());
  ids.forEach((id) => { if (!PZ.cor.has(id)) { let k = 0; while (usados.has(k)) k += 1; PZ.cor.set(id, k); usados.add(k); } });
}
/* itens selecionados: usam período, turno e linha; os demais filtros do topo não cortam a comparação */
function pzCalc() {
  const e = eixoMx();
  const ids = e ? S.mxSel[e].filter((id) => ITENS.has(id)) : [];
  PZ.cur = null;
  if (!ids.length) return null;
  pzCores(ids);
  const base = (r) => (!S.turnos.size || S.turnos.has(r.tn)) && (!S.linha || r.ln === S.linha);
  const bd = D.filter(base), bp = P.filter(base);
  const per = (r) => S.periodo === 'todos' || r.mes === S.periodo;
  const itens = ids.map((id) => {
    const it = ITENS.get(id), rd = bd.filter(it.d), rp = bp.filter(it.p), cd = rd.filter(per), cp = rp.filter(per);
    return { it, slot: PZ.cor.get(id), rd, rp, cd, cp, c: somar(cd, cp), m: agg(rd, rp, (r) => r.mes) };
  });
  PZ.cur = { e, itens };
  return PZ.cur;
}
function pzAtivo(it) {
  if (it.id === 'g:comp') return S.comp === 'so';
  if (it.id === 'g:smt') return S.comp === 'sem' && S.segs.size === 1 && S.segs.has('SMT');
  if (it.id === 'g:touch') return S.touch === 'so';
  return it.tipo === 'cat' ? S.cat === it.id : S.est === it.id;
}
function pzFiltrar(it) {
  const on = pzAtivo(it);
  if (it.id === 'g:comp') S.comp = on ? 'com' : 'so';
  else if (it.id === 'g:smt') { S.segs.clear(); if (on) S.comp = 'com'; else { S.comp = 'sem'; S.segs.add('SMT'); } }
  else if (it.id === 'g:touch') S.touch = on ? 'com' : 'so';
  else if (it.tipo === 'cat') {
    S.cat = on ? '' : it.id;
    if (!on) { const c = U.norm(it.nome).startsWith('complementacao'); if ((S.comp === 'sem' && c) || (S.comp === 'so' && !c)) S.comp = 'com'; }
  } else {
    S.est = on ? '' : it.id;
    if (!on) { const t = RX_TOUCH.test(U.norm(it.nome)); if ((S.touch === 'sem' && t) || (S.touch === 'so' && !t)) S.touch = 'com'; }
  }
  if (!on && S.segs.size && !it.fams.some((f) => [...S.segs].some((sg) => (sg === LED ? f === 'Adaptador' : f === sg)))) S.segs.clear();
  S.linha = ''; render();
  $('f-familias').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function paralelo() {
  const e = eixoMx();
  const tools = $('f-pz-tools'), box = $('f-pz-box'), nota = $('f-pz-nota');
  tools.hidden = !e; nota.hidden = !e;
  if (!e) { box.hidden = true; return; }
  const ids = S.mxSel[e].filter((id) => ITENS.has(id));
  $('f-pz-pre').replaceChildren(...PRESETS[e].map(([k, t]) => { const b = el('button', null, t); b.type = 'button'; b.dataset.pre = k; b.setAttribute('aria-pressed', String(!!ids.length && pzPreLista(k).join() === ids.join())); return b; }));
  $('f-pz-add-lbl').textContent = e === 'cat' ? 'Selecionar categoria' : 'Selecionar estação';
  const its = [...ITENS.values()].filter((it) => it.tipo === e && !ids.includes(it.id));
  const grupos = [...ITENS.values()].filter((it) => it.tipo === 'grp' && it.eixo === e && !ids.includes(it.id)).map((it) => [it.id, rotItem(it)]);
  const fams = SEGS.filter((sg) => sg !== LED).map((sg) => ITENS.get('f:' + sg)).filter((f) => f && (e === 'st' || f.membros.length > 1))
    .map((f) => ['x:' + f.seg, e === 'cat' ? (f.fam === 'SMT' ? 'SMT → SMT e Complementação SMT' : `${f.nome} → categorias`) : `${f.nome} → estações com mais defeito`]);
  opcoesLista($('f-pz-add'), its, ids.length >= PZ_MAX ? `Limite de ${PZ_MAX}: tire um para adicionar` : '+ Escolher…', [['Grupos', grupos], ['Família inteira (troca a seleção)', fams]]);
  const ch = $('f-pz-chips'); ch.replaceChildren();
  if (!ids.length) ch.append(el('span', 'pz-vazio', 'nenhum item: a matriz mostra todas as linhas'));
  ids.forEach((id) => { const it = ITENS.get(id); const b = el('button', 'chip-btn pz-chip'); b.type = 'button'; b.append(el('i', 'sq pz-sq' + PZ.cor.get(id)), document.createTextNode(nomeFam(it)), el('span', 'pz-chip-x', '×')); b.title = 'Tirar ' + nomeFam(it) + ' da comparação'; b.setAttribute('aria-label', b.title); b.addEventListener('click', () => pzTirar(id)); ch.append(b); });
  $('f-pz-limpar').hidden = !ids.length;
  nota.textContent = ids.length
    ? `${ids.length} de ${PZ_MAX} em paralelo. A comparação usa o período, turno e linha do topo; família, categoria, estação, complementação e Touch Up do topo não cortam os itens escolhidos.${e === 'st' ? ' FPY de estação = 1 − defeitos da estação ÷ produção da família.' : ''}`
    : `Escolha ${e === 'cat' ? 'categorias, ou SMT × Complementação,' : 'estações, ou Touch Up por família,'} para ver lado a lado com cartões e gráfico. Sem seleção, a matriz mostra todas as linhas.`;
  box.hidden = !PZ.cur;
  if (PZ.cur) { pzCards(PZ.cur.itens); pzGrafico(PZ.cur.itens); }
}
function pzCards(itens) {
  const box = $('f-pz-cards'); box.replaceChildren();
  const fech = MESES.filter((m) => !parcial(m));
  const refA = S.periodo !== 'todos' ? prevMes(S.periodo) : fech[fech.length - 2];
  const refB = S.periodo !== 'todos' ? S.periodo : fech[fech.length - 1];
  itens.forEach((x) => {
    const { it, c } = x;
    const card = el('article', 'pz-card pz-s' + x.slot);
    const h = el('div', 'pz-h'), t = el('div', 'pz-t');
    t.append(el('span', 'pz-tipo', TIPO_N[it.tipo]), el('b', null, it.nome), el('small', null, it.tipo === 'cat' || it.tipo === 'st' ? it.fam : it.sub));
    t.title = `${it.nome} · ${it.tipo === 'cat' || it.tipo === 'st' ? it.fam : it.sub}`;
    h.append(t);
    const v = el('p', 'pz-v', c.y == null ? '—' : P2f.format(c.y * 100)); if (c.y != null) v.append(el('small', null, '%'));
    const a = x.m.get(refA), b = x.m.get(refB);
    const dl = el('p', 'fc-d');
    if (a && b && a.p && b.p) { const dd = b.y - a.y; dl.append(arrow(b.y, a.y, true, 0.0005), document.createTextNode(`${Math.abs(dd) < 0.0005 ? 'estável' : pp(dd)} ${mesC(refB)}×${mesC(refA)}`)); } else dl.textContent = c.p ? 'sem mês anterior para comparar' : 'sem produção no filtro';
    const meta = el('p', 'pz-m', `${qtyFmt(c.p)} pçs · ${qtyFmt(c.d)} def · ${c.ppm == null ? '—' : nI.format(Math.round(c.ppm))} PPM`);
    meta.title = `${nI.format(Math.round(c.p))} peças produzidas · ${nI.format(c.d)} peças com defeito` + (it.tipo === 'st' || (it.tipo === 'grp' && it.id === 'g:touch') ? '\nProdução = da família, como no FPY de estação' : '');
    const defs = d3.rollups(x.cd, (vv) => d3.sum(vv, (r) => r.q), (r) => r.dfN).sort((p1, p2) => p2[1] - p1[1]).slice(0, 3);
    const ol = el('ol', 'pz-def');
    defs.forEach(([n, q]) => { const li = el('li'); li.append(el('span', null, n), el('b', null, nI.format(q)), el('em', null, P0.format(q / (c.d || 1)))); li.title = `${n}: ${nI.format(q)} peças · ${P1.format(q / (c.d || 1))} dos defeitos do item`; ol.append(li); });
    if (!defs.length) ol.append(el('li', 'muted', 'Nenhum defeito no filtro'));
    const onde = (campo, rot, comFam) => {
      const g = d3.rollups(x.cd, (vv) => d3.sum(vv, (r) => r.q), (r) => r[campo] + (comFam ? '\u0001' + r.fam : '')).sort((p1, p2) => p2[1] - p1[1])[0];
      const o = el('p', 'pz-o'); o.append(el('span', 'lbl', rot));
      if (g) { const [nome, fam] = g[0].split('\u0001'); const bb = el('b', null, nome + (fam && it.fams.length > 1 ? ' · ' + fam : '')); bb.title = bb.textContent; o.append(bb, el('em', null, `${nI.format(g[1])} pçs · ${P0.format(g[1] / (c.d || 1))}`)); } else o.append(el('b', 'muted', '—'));
      return o;
    };
    const f = el('button', 'btn ghost pz-f', pzAtivo(it) ? 'Tirar filtro do painel' : 'Filtrar o painel'); f.type = 'button';
    f.addEventListener('click', () => pzFiltrar(it));
    card.append(h, v, dl, meta, el('span', 'lbl pz-l', 'Principais defeitos'), ol, it.tipo === 'st' ? onde('cat', 'Categoria com mais defeito') : onde('stN', 'Estação com mais defeito', true), onde('modelo', 'Modelo com mais defeito'), f);
    box.append(card);
  });
}
function pzGrafico(itens) {
  const box = $('f-c-pz'), sc = $('f-pz-scroll'), leg = $('f-pz-leg');
  const mes = PZ.gran === 'mes';
  $('f-pz-tit').textContent = mes ? 'FPY por mês · em paralelo' : 'FPY por semana (WK) · em paralelo';
  leg.replaceChildren(...itens.map((x) => { const sp = el('span'); sp.append(el('i', 'sq pz-sq' + x.slot), document.createTextNode(x.it.nome + (x.it.tipo === 'cat' || x.it.tipo === 'st' ? ' · ' + x.it.fam : ''))); return sp; }));
  const key = mes ? (r) => r.mes : (r) => r.wk;
  const ser = itens.map((x) => ({ x, m: mes ? x.m : agg(x.rd, x.rp, key) }));
  const tempos = (mes ? MESES : SEMANAS).filter((k) => ser.some((s2) => s2.m.get(k) && s2.m.get(k).p));
  if (!itens.length || !tempos.length) { box.replaceChildren(el('p', 'empty', itens.length ? 'Sem produção no filtro para os itens comparados.' : 'Nada para comparar.')); return; }
  ser.forEach((s2) => { s2.pts = tempos.map((k) => { const o = s2.m.get(k); return { k, y: o && o.p ? o.y : null, d: o ? o.d : 0, p: o ? o.p : 0 }; }); });
  const ys = ser.flatMap((s2) => s2.pts.map((q) => q.y)).filter((v) => v != null);
  const larg = sc.clientWidth || 900, rotulos = larg >= 640;
  const w = Math.max(320, larg, mes ? 0 : tempos.length * 22 + 120), h = 300, mt = 16, mb = 30;
  const svg = svgIn(box, w, h).attr('aria-label', 'FPY em paralelo');
  const lo = Math.max(0, Math.floor((d3.min(ys) - 0.002) * 500) / 500), hi = Math.min(1, Math.ceil((d3.max(ys) + 0.001) * 500) / 500);
  const y = d3.scaleLinear([lo, hi > lo ? hi : lo + 0.01], [h - mb, mt]);
  const tk = y.ticks(5), casas = tk.length > 1 ? Math.max(0, Math.min(2, Math.ceil(-Math.log10((tk[1] - tk[0]) * 100) - 1e-9))) : 1;
  const ml = textW(svg, tk.map((t) => pct(t, casas))) + 14;
  const curto = (s2, n) => (s2.length > n ? s2.slice(0, n - 1) + '…' : s2);
  const labs = ser.map((s2) => { const ult = [...s2.pts].reverse().find((q) => q.y != null); return ult ? { s2, ult, txt: curto(nomeFam(s2.x.it), 24) + '  ' + pct(ult.y, 2) } : null; }).filter(Boolean);
  const medir = (txts) => { const t = svg.append('text').attr('class', 'pz-lab'); const wd = d3.max(txts, (s3) => { t.text(s3); return t.node().getComputedTextLength(); }) || 0; t.remove(); return wd; };
  const mr = rotulos ? Math.min(260, medir(labs.map((l) => l.txt)) + 30) : 14;
  const x = d3.scalePoint(tempos, [ml, w - mr]).padding(0.4);
  tk.forEach((t) => { svg.append('line').attr('class', 'grid').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)); svg.append('text').attr('x', ml - 8).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(pct(t, casas)); });
  const mesDe = (k) => (mes ? k : wkFim(k).slice(0, 7));
  if (S.periodo !== 'todos') {
    const ks = tempos.filter((k) => mesDe(k) === S.periodo);
    if (ks.length) { const st = x.step(); svg.append('rect').attr('class', 'pz-band').attr('x', x(ks[0]) - st / 2).attr('width', x(ks[ks.length - 1]) - x(ks[0]) + st).attr('y', mt - 6).attr('height', h - mb - mt + 6); }
  }
  const lab = mes ? (k) => mesC(k) + '/' + k.slice(2, 4) : wkLab;
  const every = Math.max(1, Math.ceil(44 / x.step()));
  svg.selectAll('text.xl').data(tempos.filter((k, i) => i % every === 0)).join('text').attr('class', (k) => (mesDe(k) === S.periodo ? 'strong' : null)).attr('text-anchor', 'middle').attr('x', (k) => x(k)).attr('y', h - 9).text(lab);
  const g = svg.append('g').attr('class', 'grow');
  ser.forEach((s2) => {
    g.append('path').datum(s2.pts).attr('class', 'pz-ln pz-s' + s2.x.slot).attr('d', d3.line().defined((q) => q.y != null).x((q) => x(q.k)).y((q) => y(q.y)));
    if (mes || x.step() >= 14) g.selectAll(null).data(s2.pts.filter((q) => q.y != null)).join('circle').attr('class', 'pz-pt pz-s' + s2.x.slot).attr('cx', (q) => x(q.k)).attr('cy', (q) => y(q.y)).attr('r', mes ? 4 : 3);
  });
  if (rotulos && labs.length) {
    labs.forEach((l) => { l.y0 = y(l.ult.y); l.yy = l.y0; });
    labs.sort((a, b) => a.y0 - b.y0);
    for (let i = 1; i < labs.length; i += 1) labs[i].yy = Math.max(labs[i].yy, labs[i - 1].yy + 15);
    const over = labs[labs.length - 1].yy - (h - mb); if (over > 0) labs.forEach((l) => { l.yy -= over; });
    for (let i = labs.length - 2; i >= 0; i -= 1) labs[i].yy = Math.min(labs[i].yy, labs[i + 1].yy - 15);
    const x0 = w - mr + 8;
    labs.forEach((l) => {
      svg.append('line').attr('class', 'pz-lead').attr('x1', x(l.ult.k) + 5).attr('x2', x0 + 2).attr('y1', l.y0).attr('y2', l.yy);
      svg.append('circle').attr('class', 'pz-pt pz-s' + l.s2.x.slot).attr('cx', x0 + 6).attr('cy', l.yy).attr('r', 4);
      svg.append('text').attr('class', 'pz-lab').attr('x', x0 + 14).attr('y', l.yy).attr('dy', '0.32em').text(l.txt);
    });
  }
  const tip = tipFor(sc.parentElement);
  const cross = svg.append('line').attr('class', 'pz-cross').attr('y1', mt - 6).attr('y2', h - mb).style('opacity', 0);
  svg.selectAll('rect.hit').data(tempos).join('rect').attr('class', 'hit').attr('x', (k) => x(k) - x.step() / 2).attr('width', x.step()).attr('y', 0).attr('height', h - mb)
    .on('mousemove', (ev, k) => {
      cross.attr('x1', x(k)).attr('x2', x(k)).style('opacity', 1);
      tip.show(ev, mes ? mesL(k) + ' ' + k.slice(0, 4) : `${wkLab(k)} · ${dBR(wkIni(k)).slice(0, 5)} a ${dBR(wkFim(k)).slice(0, 5)}`,
        ser.map((s2) => { const q = s2.pts.find((pp2) => pp2.k === k); return [curto(nomeFam(s2.x.it), 24), q && q.y != null ? `${pct(q.y, 2)} · ${nC3.format(q.d)} def` : 'sem produção', 'pz-sq' + s2.x.slot]; }));
    })
    .on('mouseleave', () => { tip.hide(); cross.style('opacity', 0); }).on('click', (ev, k) => pick(mesDe(k)));
  animate(box, 'f-pz');
}

/* ================= categorias e tipos de defeito (painel central) =================
   Calculado sem o filtro de tipo de defeito, para dar para comparar e trocar a escolha. */
function defeitosPainel(ctx) {
  const { c } = ctx;
  const f = filtroAtual(true);
  const per = (r) => S.periodo === 'todos' || r.mes === S.periodo;
  const dx = D.filter((r) => per(r) && f.d(r));
  const tot = d3.sum(dx, (r) => r.q) || 0, prod = c.p;
  const sel = S.def;
  const catSel = !sel ? '' : sel.startsWith('n:') ? sel.slice(2) : (DEFS.get(sel.slice(2)) || {}).cat || '';
  const porCat = [...agg(dx, [], (r) => r.dcat).values()].sort((a, b) => b.d - a.d)
    .map((o) => ({ ...o, nome: o.k, share: tot ? o.d / tot : 0, perda: prod ? o.d / prod : null, tipos: new Set(dx.filter((r) => r.dcat === o.k).map((r) => r.dfK)).size }));
  porCat.forEach((o) => { o.sub = `${nI.format(o.tipos)} tipo${o.tipos === 1 ? '' : 's'}`; });
  crows($('f-c-dcat'), porCat, { rotulo: 'Categoria', cols: ['Qtd', '%', 'p.p.'], barra: (d) => d.d, tom: (d) => (d.k === catSel ? 'is-hl' : ''),
    vals: (d) => [[qtyFmt(d.d), 'b'], [P1.format(d.share), ''], [d.perda == null ? '—' : ppC(-d.perda).replace(/^−?0,00$/, '0,00'), 'muted']], vazio: 'Nenhum defeito no filtro.',
    ativo: (d) => sel === 'n:' + d.k,
    titulo: (d) => `${d.nome}: ${nI.format(d.d)} peças com defeito (${P1.format(d.share)}) · ${d.sub} · tira ${ppA(d.perda || 0)} do FPY\nClique para filtrar o painel por esta categoria`,
    clique: (d) => { S.def = S.def === 'n:' + d.k ? '' : 'n:' + d.k; S.mais.dtipo = false; render(); } });
  // tipos: da categoria escolhida (ou todos)
  const q = S.busca.dtipo;
  let tipos = [...agg(catSel ? dx.filter((r) => r.dcat === catSel) : dx, [], (r) => r.dfK).values()].sort((a, b) => b.d - a.d)
    .map((o) => { const info = DEFS.get(o.k) || { nome: o.k, cat: '' }; return { ...o, nome: info.nome, cat: info.cat, share: tot ? o.d / tot : 0, perda: prod ? o.d / prod : null }; });
  tipos.forEach((o) => { const fams = [...new Set(dx.filter((r) => r.dfK === o.k).map((r) => r.fam))].sort(ordFam); o.sub = (catSel ? '' : o.cat + ' · ') + fams.join(' · '); });
  if (q) tipos = tipos.filter((o) => (o.nome + ' ' + o.cat).toLowerCase().includes(q));
  $('f-dtipo-tit').textContent = catSel ? 'Tipos de defeito · ' + catSel : 'Tipos de defeito';
  crows($('f-c-dtipo'), limitar('dtipo', tipos, 'tipos'), { rotulo: 'Tipo de defeito', cols: ['Qtd', '%', 'p.p.'], barra: (d) => d.d, tom: (d) => (sel === 'd:' + d.k ? 'is-hl' : ''),
    vals: (d) => [[qtyFmt(d.d), 'b'], [P1.format(d.share), ''], [d.perda == null ? '—' : ppC(-d.perda), 'muted']], vazio: q ? 'Nenhum tipo com essa busca.' : 'Nenhum defeito no filtro.',
    ativo: (d) => sel === 'd:' + d.k,
    titulo: (d) => `${d.nome}\n${nI.format(d.d)} peças (${P1.format(d.share)} dos defeitos do filtro) · tira ${ppA(d.perda || 0)} do FPY · ${d.sub}\nClique para filtrar o painel por este tipo`,
    clique: (d) => { S.def = S.def === 'd:' + d.k ? '' : 'd:' + d.k; render(); } });
  $('f-dtipo-nota').textContent = sel ? 'Filtro ativo: ' + defNome(sel) + '. Clique de novo no item escolhido (ou em Limpar filtros) para tirar.' : 'Clique numa categoria ou num tipo para filtrar o painel inteiro por ele.';
}
function pareto(ctx) {
  const { C, c } = ctx;
  const g = [...agg(C.D, [], (r) => r.dfK).values()].sort((a, b) => b.d - a.d);
  const info = new Map(); d3.groups(C.D, (r) => r.dfK).forEach(([k, rs]) => info.set(k, { nome: rs[0].dfN, fams: [...new Set(rs.map((r) => r.fam))].sort(ordFam), st: d3.rollups(rs, (v) => d3.sum(v, (r) => r.q), (r) => r.stN).sort((a, b) => b[1] - a[1])[0][0] }));
  let acc = 0, n80 = 0;
  const tot = c.d || 1;
  g.forEach((o) => { if (acc / tot < 0.8 - 1e-9) n80 += 1; o.antes = acc; acc += o.d; o.acum = acc / tot; });
  const itens = g.slice(0, 10).map((o) => { const i = info.get(o.k); return { ...o, nome: i.nome, sub: i.fams.join(' · ') + ' · ' + i.st, share: o.d / tot, vital: o.antes / tot < 0.8 - 1e-9 }; });
  const acc10 = itens.length ? itens[itens.length - 1].acum : 0;
  crows($('f-c-pareto'), itens, { rotulo: 'Defeito', cols: ['Qtd', '%', 'Acum.'], barra: (d) => d.d, tom: (d) => (d.vital ? 'is-hl' : ''),
    vals: (d) => [[nI.format(d.d), 'b'], [P1.format(d.share), ''], [P0.format(d.acum), 'muted']], vazio: 'Nenhum defeito no filtro.',
    titulo: (d) => `${d.nome}\n${nI.format(d.d)} peças (${P1.format(d.share)} dos defeitos) · ${nI.format(d.n)} apontamentos · ${d.sub}\nClique para ver os registros`,
    clique: (d) => { REG.def = 'd:' + d.k; S.busca.reg = ''; $('f-s-reg').value = ''; REG.dia = null; if (S.periodo === 'todos') REG.mes = 'todos'; render(); $('f-registros').scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  const res = $('f-perdas-resumo'); res.replaceChildren();
  if (g.length) {
    res.append(el('b', null, nI.format(n80)), document.createTextNode(' de '), el('b', null, nI.format(g.length)), document.createTextNode(' tipos de defeito somam 80% das peças com defeito (barras laranja). Os 10 maiores somam '), el('b', null, P0.format(acc10)), document.createTextNode('.'));
  } else res.textContent = 'Nenhum defeito no filtro.';
}

function top5(ctx) {
  const { C } = ctx;
  const box = $('f-c-top5'); box.replaceChildren();
  const g = [...agg(C.D, [], (r) => r.dfK).values()].sort((a, b) => b.d - a.d).slice(0, 5);
  if (!g.length) { box.append(el('p', 'empty', 'Nenhum defeito no filtro.')); return; }
  const key = S.t5 === 'dia' ? (r) => r.dia : (r) => r.wk;
  const prodT = agg([], C.P, key);
  const tempos = [...prodT.values()].filter((o) => o.p).map((o) => o.k).sort();
  const nomes = new Map(C.D.map((r) => [r.dfK, r.dfN]));
  const lab = S.t5 === 'dia' ? (k) => dBR(k).slice(0, 5) : wkLab;
  const corte = S.t5 === 'wk' ? (k) => wkFim(k) <= CORTE : () => true;
  const total = d3.sum(C.D, (r) => r.q) || 1;
  g.forEach((o, i) => {
    const dT = agg(C.D.filter((r) => r.dfK === o.k), [], key);
    const pts = tempos.map((k) => ({ k, v: (dT.has(k) ? dT.get(k).d : 0) / prodT.get(k).p }));
    const comp = pts.filter((p) => corte(p.k));
    const ult = comp.slice(-4), ant = comp.slice(-8, -4);
    const mU = ult.length ? d3.mean(ult, (p) => p.v) : null, mA = ant.length ? d3.mean(ant, (p) => p.v) : null;
    const r = el('div', 't5r');
    const nm = el('div', 't5n'); nm.append(el('b', null, nomes.get(o.k)), el('small', null, `${nI.format(o.d)} peças · ${P1.format(o.d / total)} dos defeitos`)); nm.title = nomes.get(o.k);
    const sp = el('div', 'spk spk--t5');
    const v = el('div', 't5v'); v.append(el('b', null, pct(o.d / (d3.sum(C.P, (x) => x.q) || 1), 2)), el('small', null, 'índice')); v.title = 'Índice no filtro: peças com esse defeito ÷ peças produzidas';
    const tr = el('div', 't5t');
    if (mU != null && mA != null) {
      const a = arrow(mU, mA, false, Math.max(1e-6, mA * 0.05)); tr.append(a, el('small', null, mA ? sgn(mU / mA - 1, (x) => P0.format(x)) : '—'));
      tr.title = `Média dos últimos 4 ${S.t5 === 'dia' ? 'dias' : 'semanas completas'}: ${pct(mU, 2)} · 4 anteriores: ${pct(mA, 2)}`;
    }
    r.append(el('span', 't5i', String(i + 1)), nm, sp, v, tr);
    r.title = `${nomes.get(o.k)} · ${tempos.length ? lab(tempos[0]) + ' a ' + lab(tempos[tempos.length - 1]) : ''}`;
    box.append(r);
    spark(sp, pts, { w: 220, h: 34, area: true, cls: 'spk-line--bad' });
  });
}

function modelos5(ctx) {
  const { C, c } = ctx;
  const box = $('f-c-mod5');
  const info = new Map(); C.P.concat(C.D).forEach((r) => { const k = r.fam + '|' + r.pn; if (!info.has(k)) info.set(k, r); });
  const minP = Math.max(500, c.p * 0.001);
  let g = [...agg(C.D, C.P, (r) => r.fam + '|' + r.pn).values()].filter((o) => o.p && o.d);
  g = S.m5 === 'idx' ? g.filter((o) => o.p >= minP).sort((a, b) => b.idx - a.idx) : g.sort((a, b) => b.d - a.d);
  g = g.slice(0, 5).map((o) => ({ ...o, r: info.get(o.k) }));
  box.replaceChildren();
  if (!g.length) { box.append(el('p', 'empty', 'Nenhum modelo com defeito no filtro.')); return; }
  const w = Math.max(300, box.clientWidth || 560), h = Math.max(300, Math.min(640, box.clientHeight || 300)), mt = 30, mb = 46;
  const svg = svgIn(box, w, h).attr('aria-label', 'Top 5 modelos por índice de falha');
  const maxI = d3.max(g, (d) => d.idx) || 0.01;
  const y = d3.scaleLinear([0, maxI * 1.25], [h - mb, mt]).nice();
  const lo = Math.max(0, Math.floor((d3.min(g, (d) => d.y) - 0.01) * 100) / 100);
  const yR = d3.scaleLinear([lo, 1], [h - mb - 10, mt]);
  const tl = y.ticks(4);
  const ml = textW(svg, tl.map((v) => pct(v, 1))) + 12, mr = textW(svg, yR.ticks(4).map((v) => pct(v, 0))) + 12;
  const x = d3.scaleBand(g.map((d) => d.k), [ml, w - mr]).paddingInner(0.38).paddingOuter(0.2);
  tl.forEach((v) => { svg.append('line').attr('class', v === 0 ? 'base' : 'grid').attr('x1', ml - 4).attr('x2', w - mr + 4).attr('y1', y(v)).attr('y2', y(v)); svg.append('text').attr('x', ml - 10).attr('y', y(v)).attr('dy', '0.32em').attr('text-anchor', 'end').text(pct(v, 1)); });
  yR.ticks(4).forEach((v) => svg.append('text').attr('x', w - mr + 10).attr('y', yR(v)).attr('dy', '0.32em').text(pct(v, 0)));
  svg.append('g').attr('class', 'grow').selectAll('rect').data(g).join('rect').attr('class', 'st-f-R').attr('x', (d) => x(d.k)).attr('width', x.bandwidth()).attr('y', (d) => y(d.idx)).attr('height', (d) => y(0) - y(d.idx)).style('opacity', 0.85);
  svg.selectAll('text.bv').data(g).join('text').attr('class', 'val val--xs').attr('text-anchor', 'middle').attr('x', (d) => x(d.k) + x.bandwidth() / 2).attr('y', (d) => y(d.idx) - 6).text((d) => pct(d.idx, 2));
  const cx = (d) => x(d.k) + x.bandwidth() / 2;
  svg.append('path').datum(g).attr('class', 'line line--good').attr('d', d3.line().x(cx).y((d) => yR(d.y)));
  svg.selectAll('circle.pt').data(g).join('circle').attr('class', 'pt pt--good').attr('cx', cx).attr('cy', (d) => yR(d.y)).attr('r', 4);
  svg.selectAll('text.yv').data(g).join('text').attr('class', 'val val--good halo').attr('text-anchor', 'middle').attr('x', cx).attr('y', (d) => { const a = yR(d.y) - 10, b = y(d.idx) - 6; return Math.abs(a - b) < 14 ? Math.min(a, b) - 12 : a; }).text((d) => pct(d.y, 2));
  const bwid = x.bandwidth() + x.step() * 0.3;
  const corta = (s) => { let t = s; const n = Math.max(6, Math.floor(bwid / 6.6)); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  svg.selectAll('text.xl').data(g).join('text').attr('text-anchor', 'middle').attr('x', cx).attr('y', h - mb + 16).text((d) => corta(d.r.modelo));
  if (x.step() >= 100) svg.selectAll('text.xp').data(g).join('text').attr('class', 'val--sm muted-t').attr('text-anchor', 'middle').attr('x', cx).attr('y', h - mb + 31).text((d) => d.r.pn + ' · ' + d.r.fam);
  const tip = tipFor(box);
  svg.selectAll('rect.hit').data(g).join('rect').attr('class', 'hit').attr('x', (d) => x(d.k) - (x.step() - x.bandwidth()) / 2).attr('width', x.step()).attr('y', 0).attr('height', h)
    .on('mousemove', (ev, d) => tip.show(ev, d.r.modelo, [['PN', d.r.pn], ['Família', d.r.fam + ' · ' + d.r.cat], ['Produzido', nI.format(Math.round(d.p))], ['Defeitos', nI.format(d.d), 'st-R'], ['Índice de falha', pct(d.idx, 2)], ['FPY do modelo', fpyTxt(d.y)], ['Perda no FPY do filtro', ppTxt(c.p ? d.d / c.p : null)]]))
    .on('mouseleave', () => tip.hide());
  animate(box, 'f-m5');
}

function estacoes(ctx) {
  const { C } = ctx;
  const pFam = agg([], C.P, (r) => r.fam);
  const g = d3.groups(C.D, (r) => r.stK).map(([k, rs]) => { const fam = rs[0].fam, d = d3.sum(rs, (r) => r.q), p = (pFam.get(fam) || {}).p || 0; return { k, nome: rs[0].stN, sub: fam, d, n: rs.length, perda: p ? d / p : null, y: p ? 1 - d / p : null }; })
    .filter((o) => o.perda != null).sort((a, b) => b.perda - a.perda).slice(0, 8);
  crows($('f-c-est'), g, { rotulo: 'Estação · família', cols: ['Perda', 'Defeitos', 'FPY est.'], barra: (d) => d.perda, tom: () => 'is-hl',
    vals: (d) => [[ppTxt(d.perda).replace(' p.p.', ''), 'b'], [qtyFmt(d.d), ''], [pct(d.y, 2), 'muted']], vazio: 'Nenhum defeito no filtro.',
    titulo: (d) => `${d.nome} (${d.sub}): tira ${ppTxt(d.perda)} do FPY da família · ${nI.format(d.d)} peças com defeito · ${nI.format(d.n)} apontamentos` });
}
function locais(ctx) {
  const { C } = ctx;
  const comLoc = C.D.filter((r) => r.loc);
  const tot = d3.sum(comLoc, (r) => r.q) || 1;
  const g = d3.groups(comLoc, (r) => r.fam + '|' + r.loc).map(([k, rs]) => { const d = d3.sum(rs, (r) => r.q); const top = d3.rollups(rs, (v) => d3.sum(v, (r) => r.q), (r) => r.dfN).sort((a, b) => b[1] - a[1])[0]; return { k, nome: rs[0].loc, sub: rs[0].fam + ' · ' + top[0], d, n: rs.length, share: d / tot, top: top[0] }; })
    .sort((a, b) => b.d - a.d).slice(0, 7);
  crows($('f-c-loc'), g, { rotulo: 'Local · família · principal defeito', cols: ['Qtd', '%', 'Apont.'], barra: (d) => d.d,
    vals: (d) => [[nI.format(d.d), 'b'], [P1.format(d.share), ''], [nI.format(d.n), 'muted']], vazio: 'Nenhum local informado nos defeitos do filtro.',
    titulo: (d) => `${d.nome} (${d.sub}): ${nI.format(d.d)} peças com defeito em ${nI.format(d.n)} apontamentos · ${P1.format(d.share)} dos defeitos com local informado` });
}

function turnosLinhas(ctx) {
  const { C, c, B, prev } = ctx;
  const tn = [...agg(C.D, C.P, (r) => r.tn).values()].filter((o) => o.p).sort((a, b) => a.k.localeCompare(b.k)).map((o) => ({ ...o, nome: o.k === 'N/I' ? 'Não informado' : o.k + ' turno' }));
  $('f-tn-tit').textContent = S.tnPor === 'dow' ? 'Dia da semana' : 'Turnos';
  if (S.tnPor === 'tn') crows($('f-c-turnos'), tn, { rotulo: 'Turno', cols: ['Produzido', 'Defeitos', 'FPY'], barra: (d) => d.p,
    vals: (d) => [[qtyFmt(d.p), 'b'], [qtyFmt(d.d), ''], [fpyTxt(d.y), corFPY(d.y, c.y).trim() || 'muted']],
    ativo: (d) => S.turnos.size === 1 && S.turnos.has(d.k), clique: (d) => { if (d.k === 'N/I') return; if (S.turnos.size === 1 && S.turnos.has(d.k)) S.turnos.clear(); else { S.turnos.clear(); S.turnos.add(d.k); } render(); },
    titulo: (d) => `${d.nome}: FPY ${fpyTxt(d.y)} · ${nI.format(Math.round(d.p))} peças · ${nI.format(d.d)} defeitos` });
  const dw = [...agg(C.D, C.P, (r) => r.dow).values()].filter((o) => o.p).sort((a, b) => ((a.k + 6) % 7) - ((b.k + 6) % 7)).map((o) => ({ ...o, nome: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][o.k] }));
  if (S.tnPor === 'dow') crows($('f-c-turnos'), dw, { rotulo: 'Dia', cols: ['Produzido', 'Defeitos', 'FPY'], barra: (d) => d.p, vals: (d) => [[qtyFmt(d.p), 'b'], [qtyFmt(d.d), ''], [fpyTxt(d.y), corFPY(d.y, c.y).trim() || 'muted']] });
  // linhas
  const t = $('f-t-lin'); t.replaceChildren();
  const rerender = () => turnosLinhas(ctx);
  th(t, 'linhas', [{ label: 'Linha', sort: 'k', text: true }, { label: 'Produzido', cls: 'r', sort: 'p' }, { label: 'Defeitos', cls: 'r', sort: 'd' }, { label: 'FPY', cls: 'r', sort: 'y', asc: true }, { label: 'Perda', cls: 'r hide-sm', sort: 'perda' }, { label: 'Principal defeito', cls: 'hide-sm' }], rerender);
  const fech = MESES.filter((m) => !parcial(m));
  const mRef = prev ? prev.mes : fech[fech.length - 2], mCur = prev ? S.periodo : fech[fech.length - 1];
  const ref = agg(B.D.filter((r) => r.mes === mRef), B.P.filter((r) => r.mes === mRef), (r) => r.ln), cur = agg(B.D.filter((r) => r.mes === mCur), B.P.filter((r) => r.mes === mCur), (r) => r.ln);
  const fams = d3.rollup(C.P, (v) => [...new Set(v.map((r) => r.fam))].sort(ordFam).join(' · '), (r) => r.ln);
  const famPrinc = d3.rollup(C.P, (v) => d3.rollups(v, (vv) => d3.sum(vv, (r) => r.q), (r) => r.fam).sort((a2, b2) => b2[1] - a2[1])[0][0], (r) => r.ln);
  const topD = d3.rollup(C.D, (v) => { const x = d3.rollups(v, (vv) => d3.sum(vv, (r) => r.q), (r) => r.dfN).sort((a, b) => b[1] - a[1])[0]; return { nome: x[0], d: x[1] }; }, (r) => r.ln);
  const q = S.busca.linhas;
  const rows = [...agg(C.D, C.P, (r) => r.ln).values()].filter((o) => o.p).map((o) => ({ ...o, perda: c.p ? o.d / c.p : null, fams: fams.get(o.k) || '', top: topD.get(o.k) }))
    .filter((o) => !q || (o.k + ' ' + o.fams).toLowerCase().includes(q)).sort(ordenar('linhas'));
  const semProd = [...agg(C.D, C.P, (r) => r.ln).values()].filter((o) => !o.p && o.d);
  const tb = el('tbody');
  limitar('linhas', rows, 'linhas').forEach((o) => {
    const tr = el('tr', 'clk' + (S.linha === o.k ? ' is-sel' : ''));
    tr.addEventListener('click', () => { S.linha = S.linha === o.k ? '' : o.k; render(); });
    const n = el('td', 'name', o.k); n.append(el('small', null, o.fams));
    const fy = el('td', 'r'); const a = cur.get(o.k), b = ref.get(o.k); fy.append(arrow(a && a.y, b && b.y), el('span', 'pn' + corFPY(o.y, ctx.famY.get(famPrinc.get(o.k))), fpyTxt(o.y)));
    const tp = el('td', 'ell hide-sm'); if (o.top) { tp.textContent = o.top.nome; tp.title = `${o.top.nome}: ${nI.format(o.top.d)} peças (${P0.format(o.top.d / (o.d || 1))} dos defeitos da linha)`; } else tp.textContent = '—';
    tr.append(n, td(qtyFmt(o.p), 'r'), el('td', 'r big' + (o.d ? '' : ' zero'), nI.format(o.d)), fy, td(ppTxt(o.perda), 'r hide-sm'), tp);
    tb.append(tr);
  });
  t.append(tb);
  const res = $('f-turnos-resumo'); res.replaceChildren();
  const vt = tn.filter((o) => o.p && o.k !== 'N/I');
  if (vt.length >= 2) {
    const b1 = d3.greatest(vt, (o) => o.y), w1 = d3.least(vt, (o) => o.y);
    res.append(document.createTextNode('Diferença entre turnos: '), el('b', null, pp(b1.y - w1.y)), document.createTextNode(` (${b1.nome} ${pct(b1.y, 2)} · ${w1.nome} ${pct(w1.y, 2)}).`));
  }
  if (rows.length) { const pior = d3.least(rows.filter((o) => o.p >= c.p * 0.01), (o) => o.y); if (pior) res.append(document.createTextNode(' Linha com menor FPY (≥1% do volume): '), el('b', null, `${pior.k} ${pct(pior.y, 2)}`), document.createTextNode('.')); }
  $('f-lin-nota').textContent = 'Clique numa linha para filtrar o painel. Cor do FPY: comparado com a família principal da linha.' + (semProd.length ? ` Com defeito mas sem produção apontada: ${semProd.map((o) => o.k).join(', ')} (${nI.format(d3.sum(semProd, (o) => o.d))} peças, fora do FPY por linha).` : '');
}

/* ================= registros por dia ================= */
let REG_ATUAL = [];
function registros(ctx) {
  const { B } = ctx;
  if (!REG.mes || (REG.mes !== 'todos' && !MESES.includes(REG.mes))) REG.mes = MESES[MESES.length - 1];
  if (S.periodo !== REG.perAnt) { if (S.periodo !== 'todos') { REG.mes = S.periodo; REG.dia = null; } REG.perAnt = S.periodo; }
  const todosM = REG.mes === 'todos';
  if (todosM) REG.dia = null;
  const assin = [REG.mes, REG.dia, REG.def, [...S.turnos].join(), [...S.segs].join(), S.linha, S.cat, S.est, S.def, modo(S.comp), modo(S.touch), S.busca.reg].join('|');
  if (assin !== REG.assin) { REG.assin = assin; REG.page = 0; }
  if (!REG.mes) return;
  $('f-reg-mes').value = REG.mes;
  const baseD = todosM ? B.D : B.D.filter((r) => r.mes === REG.mes), pM = todosM ? B.P : B.P.filter((r) => r.mes === REG.mes);
  // tipo de defeito só desta lista (os filtros do topo já valem)
  opcoesDefeito($('f-reg-def'), baseD, 'Todos os tipos de defeito', REG.def);
  const fdr = defOk(REG.def);
  const dM = fdr ? baseD.filter(fdr) : baseD;
  const chave = todosM ? (r) => r.mes : (r) => r.dia;
  const porDia = agg(dM, pM, chave);
  if (REG.dia && !porDia.has(REG.dia)) REG.dia = null;
  const cM = somar(dM, pM);
  const days = $('f-reg-dias'); days.replaceChildren();
  days.classList.toggle('days--meses', todosM);
  const todos = el('button', 'day day--all'); todos.type = 'button'; todos.setAttribute('aria-pressed', String(!REG.dia));
  todos.append(el('span', 'day__w', todosM ? ANO : 'mês'), el('b', 'day__n', 'Todos'), el('span', 'day__c', fpyTxt(cM.y, 1)));
  todos.addEventListener('click', () => { REG.dia = null; render(); });
  days.append(todos);
  if (todosM) {
    MESES.forEach((m) => {
      const o = porDia.get(m), tem = o && (o.p || o.d);
      const ruim = o && o.y != null && cM.y != null ? cM.y - o.y : 0;
      const b = el('button', 'day' + (tem ? '' : ' is-off') + (ruim > 0.01 ? ' has-R' : ruim > 0.003 ? ' has-P' : '')); b.type = 'button';
      b.disabled = !tem; b.setAttribute('aria-pressed', 'false');
      b.title = tem ? `${mesL(m)} ${m.slice(0, 4)}: FPY ${fpyTxt(o.y)} · ${nI.format(Math.round(o.p))} peças · ${nI.format(o.d)} defeitos · clique para abrir o mês` : `${mesL(m)}: sem produção`;
      b.append(el('span', 'day__w', parcial(m) ? 'parcial' : m.slice(0, 4)), el('b', 'day__n', mesC(m)), el('span', 'day__c', tem ? (o.y == null ? 's/ prod.' : P1.format(o.y).replace('%', '')) : '—'));
      b.addEventListener('click', () => { REG.mes = m; REG.dia = null; render(); });
      days.append(b);
    });
  }
  const yy = todosM ? 0 : Number(REG.mes.slice(0, 4)), mo = todosM ? 0 : Number(REG.mes.slice(5, 7)), nd = todosM ? 0 : new Date(Date.UTC(yy, mo, 0)).getUTCDate();
  for (let d = 1; d <= nd; d += 1) {
    const dia = `${REG.mes}-${String(d).padStart(2, '0')}`;
    const o = porDia.get(dia);
    const tem = o && (o.p || o.d);
    const ruim = o && o.y != null && cM.y != null ? cM.y - o.y : 0;
    const b = el('button', 'day' + (tem ? '' : ' is-off') + (ruim > 0.01 ? ' has-R' : ruim > 0.003 ? ' has-P' : '')); b.type = 'button';
    b.disabled = !tem; b.setAttribute('aria-pressed', String(REG.dia === dia));
    b.title = tem ? `${dBR(dia)}: FPY ${fpyTxt(o.y)} · ${nI.format(Math.round(o.p))} peças · ${nI.format(o.d)} defeitos` : `${dBR(dia)}: sem produção`;
    b.append(el('span', 'day__w', DOW[new Date(utc(dia)).getUTCDay()]), el('b', 'day__n', String(d)), el('span', 'day__c', tem ? (o.y == null ? 's/ prod.' : P1.format(o.y).replace('%', '')) : '—'));
    b.addEventListener('click', () => { REG.dia = REG.dia === dia ? null : dia; render(); });
    days.append(b);
  }
  const eD = REG.dia ? dM.filter((r) => r.dia === REG.dia) : dM, eP = REG.dia ? pM.filter((r) => r.dia === REG.dia) : pM;
  const c = somar(eD, eP);
  const sum = $('f-reg-resumo'); sum.replaceChildren();
  const cel = (lbl, v, em, cls) => { const d = el('div', 'ds' + (cls ? ' ' + cls : '')); d.append(el('span', 'lbl', lbl), el('b', null, v)); if (em) d.append(el('em', null, em)); d.title = lbl + ': ' + v + (em ? ' · ' + em : ''); sum.append(d); };
  cel(REG.dia ? DOW[new Date(utc(REG.dia)).getUTCDay()] + ', ' + dBR(REG.dia) : todosM ? `Todos os meses · ${ANO}` : mesL(REG.mes) + ' ' + REG.mes.slice(0, 4), qtyFmt(c.p), 'peças produzidas', 'ds--head');
  cel(REG.def ? 'FPY · só ' + defNome(REG.def).slice(0, 22) : 'FPY', fpyTxt(c.y), REG.dia && cM.y != null && c.y != null ? `${pp(c.y - cM.y)} contra o mês` : `${nI.format(c.n)} apontamentos`, c.y != null && cM.y != null && c.y < cM.y - 0.003 ? 'ds--bad' : 'ds--good');
  cel('Defeitos', nI.format(c.d), c.ppm == null ? '—' : `${nI.format(Math.round(c.ppm))} PPM`, c.d ? 'ds--warn' : '');
  const tdf = d3.rollups(eD, (v) => d3.sum(v, (r) => r.q), (r) => r.dfN).sort((a, b) => b[1] - a[1]);
  cel('Principal defeito', tdf.length ? tdf[0][0] : '—', tdf.length ? `${nI.format(tdf[0][1])} peças · ${P0.format(tdf[0][1] / (c.d || 1))} dos defeitos` : 'nenhum');
  const pf = agg(eD, eP, (r) => r.fam);
  const piorF = d3.least([...pf.values()].filter((o) => o.p), (o) => o.y);
  cel('Família com menor FPY', piorF ? piorF.k : '—', piorF ? `${fpyTxt(piorF.y)} · ${qtyFmt(piorF.d)} defeitos` : '—', piorF && c.y != null && piorF.y < c.y ? 'ds--bad' : '');
  cel('Linhas · modelos', `${nI.format(new Set(eP.map((r) => r.ln)).size)} · ${nI.format(new Set(eP.map((r) => r.pn)).size)}`, 'produzindo');
  const pt = agg(eD, eP, (r) => r.tn);
  cel('FPY por turno', ['1º', '2º', '3º'].filter((t) => pt.get(t) && pt.get(t).p).map((t) => `${t} ${fpyTxt(pt.get(t).y, 1)}`).join(' · ') || '—', 'por turno', 'ds--wide');
  // gráfico
  const box = $('f-c-dia');
  const w = Math.max(300, box.clientWidth), h = 200, mt = 22, mb = 24;
  if (!REG.dia) {
    $('f-reg-graf-tit').textContent = todosM ? 'FPY por mês · ' + ANO : 'FPY por dia · ' + mesL(REG.mes); $('f-reg-graf-lbl').textContent = 'Barras: produzido · linha: FPY' + (REG.def ? ' (só o defeito escolhido)' : '');
    const bk = todosM ? MESES.map((m) => ({ k: m, lab: mesC(m), o: porDia.get(m) || { d: 0, p: 0, y: null } }))
      : d3.range(1, nd + 1).map((d) => { const dia = `${REG.mes}-${String(d).padStart(2, '0')}`; return { k: dia, lab: String(d), o: porDia.get(dia) || { d: 0, p: 0, y: null } }; });
    const svg = svgIn(box, w, h).attr('aria-label', 'FPY por dia');
    const ml = 40, mr = 42;
    const maxP = d3.max(bk, (b) => b.o.p) || 1;
    const y = d3.scaleLinear([0, maxP / 0.6], [h - mb, mt]);
    const ys = bk.map((b) => b.o.y).filter((v) => v != null);
    const lo = ys.length ? Math.max(0, Math.floor((d3.min(ys) - 0.004) * 200) / 200) : 0.9;
    const yR = d3.scaleLinear([lo, 1], [h - mb - 4, mt]);
    const x = d3.scaleBand(bk.map((b) => b.k), [ml, w - mr]).paddingInner(0.22);
    y.ticks(3).filter((t) => t <= maxP).forEach((t) => { svg.append('line').attr('class', t === 0 ? 'base' : 'grid').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)); svg.append('text').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(nC.format(t)); });
    yR.ticks(3).forEach((t) => svg.append('text').attr('x', w - mr + 6).attr('y', yR(t)).attr('dy', '0.32em').text(pct(t, t * 100 % 1 ? 1 : 0)));
    bk.forEach((b) => { if (b.o.p) svg.append('rect').attr('class', 'st-f-E').attr('x', x(b.k)).attr('width', x.bandwidth()).attr('y', y(b.o.p)).attr('height', y(0) - y(b.o.p)).style('opacity', 0.5); });
    const pts = bk.filter((b) => b.o.y != null);
    const cx = (b) => x(b.k) + x.bandwidth() / 2;
    svg.append('path').datum(pts).attr('class', 'line line--good').attr('d', d3.line().x(cx).y((b) => yR(Math.max(lo, b.o.y))));
    svg.selectAll('circle.pt').data(pts).join('circle').attr('class', (b) => 'pt pt--good' + (cM.y != null && b.o.y < cM.y - 0.01 ? ' pt--bad' : '')).attr('cx', cx).attr('cy', (b) => yR(Math.max(lo, b.o.y))).attr('r', 3);
    const passo = x.bandwidth() < 14 ? 2 : 1;
    svg.selectAll('text.xl').data(bk.filter((b, i) => i % passo === 0)).join('text').attr('text-anchor', 'middle').attr('x', cx).attr('y', h - 7).text((b) => b.lab);
    if (cM.y != null) { svg.append('line').attr('class', 'ref').attr('x1', ml).attr('x2', w - mr).attr('y1', yR(Math.max(lo, cM.y))).attr('y2', yR(Math.max(lo, cM.y))); }
    const tip = tipFor(box);
    svg.selectAll('rect.hit').data(bk).join('rect').attr('class', 'hit').attr('x', (b) => x(b.k) - (x.step() - x.bandwidth()) / 2).attr('width', x.step()).attr('y', 0).attr('height', h)
      .on('mousemove', (ev, b) => tip.show(ev, todosM ? mesL(b.k) + ' ' + b.k.slice(0, 4) : DOW[new Date(utc(b.k)).getUTCDay()] + ', ' + dBR(b.k), [['FPY', fpyTxt(b.o.y)], ['Produzido', nI.format(Math.round(b.o.p)), 'st-E'], ['Defeitos', nI.format(b.o.d), 'st-R']]))
      .on('mouseleave', () => tip.hide()).on('click', (ev, b) => { if (b.o.p || b.o.d) { if (todosM) { REG.mes = b.k; REG.dia = null; } else REG.dia = b.k; render(); } });
  } else {
    $('f-reg-graf-tit').textContent = 'Defeitos por estação · ' + dBR(REG.dia); $('f-reg-graf-lbl').textContent = 'Peças com defeito · FPY da estação';
    const pFam = agg([], eP, (r) => r.fam);
    const g = d3.groups(eD, (r) => r.stK).map(([k, rs]) => { const d = d3.sum(rs, (r) => r.q), p = (pFam.get(rs[0].fam) || {}).p || 0; return { k, nome: rs[0].stN, fam: rs[0].fam, d, y: p ? 1 - d / p : null }; }).sort((a, b) => b.d - a.d).slice(0, 8);
    const svg = svgIn(box, w, h).attr('aria-label', 'Defeitos por estação no dia');
    if (!g.length) { box.replaceChildren(el('p', 'empty', 'Nenhum defeito apontado no dia.')); return tabelaReg(eD); }
    const ml = 8, mr = 8;
    const y = d3.scaleLinear([0, d3.max(g, (o) => o.d) * 1.2], [h - mb - 12, mt]);
    const x = d3.scaleBand(g.map((o) => o.k), [ml, w - mr]).paddingInner(0.3);
    svg.selectAll('rect.b').data(g).join('rect').attr('class', 'st-f-R').attr('x', (o) => x(o.k)).attr('width', x.bandwidth()).attr('y', (o) => y(o.d)).attr('height', (o) => y(0) - y(o.d)).style('opacity', 0.85);
    svg.selectAll('text.v').data(g).join('text').attr('class', 'val val--xs').attr('text-anchor', 'middle').attr('x', (o) => x(o.k) + x.bandwidth() / 2).attr('y', (o) => y(o.d) - 5).text((o) => nI.format(o.d));
    const n = Math.max(5, Math.floor((x.bandwidth() + 8) / 6.2));
    svg.selectAll('text.xl').data(g).join('text').attr('text-anchor', 'middle').attr('x', (o) => x(o.k) + x.bandwidth() / 2).attr('y', h - mb + 2).text((o) => (o.nome.length > n ? o.nome.slice(0, n - 1) + '…' : o.nome));
    svg.selectAll('text.xf').data(g).join('text').attr('class', 'val--sm muted-t').attr('text-anchor', 'middle').attr('x', (o) => x(o.k) + x.bandwidth() / 2).attr('y', h - 6).text((o) => { const s2 = o.fam + ' · ' + fpyTxt(o.y, 1); return s2.length * 6.2 > x.bandwidth() + 10 ? fpyTxt(o.y, 1) : s2; });
    const tip = tipFor(box);
    svg.selectAll('rect.hit').data(g).join('rect').attr('class', 'hit').attr('x', (o) => x(o.k)).attr('width', x.bandwidth()).attr('y', 0).attr('height', h)
      .on('mousemove', (ev, o) => tip.show(ev, o.nome + ' · ' + o.fam, [['Peças com defeito', nI.format(o.d), 'st-R'], ['FPY da estação no dia', fpyTxt(o.y)]])).on('mouseleave', () => tip.hide());
  }
  tabelaReg(eD);
}
function tabelaReg(eD) {
  const q = S.busca.reg;
  let rows = eD;
  if (q) rows = rows.filter((r) => [r.dfN, r.modelo, r.pn, r.stN, r.touch ? 'wave soldering' : '', r.loc, r.ln, r.cat, r.fam, r.cod].join(' ').toLowerCase().includes(q));
  const [k, dir] = S.sort.reg;
  rows = rows.slice().sort((a, b) => { const x1 = a[k], y1 = b[k]; return (typeof x1 === 'number' && typeof y1 === 'number' ? x1 - y1 : String(x1 ?? '').localeCompare(String(y1 ?? ''), 'pt-BR', { numeric: true })) * dir || b.q - a.q; });
  REG_ATUAL = rows;
  const pages = Math.max(1, Math.ceil(rows.length / REG.size));
  REG.page = Math.min(REG.page, pages - 1);
  const ini = REG.page * REG.size, fim = Math.min(rows.length, ini + REG.size);
  const t = $('f-t-reg'); t.replaceChildren();
  const cols = [{ label: 'Data', sort: 'dia', text: true }, { label: 'Família', sort: 'fam', text: true }, { label: 'Linha', sort: 'ln', text: true }, { label: 'Turno', cls: 'hide-sm', sort: 'tn', text: true },
    { label: 'Modelo', sort: 'modelo', text: true }, { label: 'PN', cls: 'hide-sm', sort: 'pn', text: true }, { label: 'Estação', sort: 'stN', text: true }, { label: 'Defeito', sort: 'dfN', text: true },
    { label: 'Local', cls: 'hide-md', sort: 'loc', text: true }, { label: 'Categoria', cls: 'hide-md', sort: 'cat', text: true }, { label: 'Qtd', cls: 'r', sort: 'q' }];
  th(t, 'reg', cols, () => { REG.page = 0; render(); });
  const tb = el('tbody');
  if (!rows.length) { const tr = el('tr'); const cc = el('td', 'empty-row', q ? 'Nenhum defeito com essa busca.' : REG.def ? 'Nenhum defeito desse tipo nesse período.' : 'Nenhum defeito apontado nesse período.'); cc.colSpan = cols.length; tr.append(cc); tb.append(tr); }
  rows.slice(ini, fim).forEach((r) => {
    const tr = el('tr');
    const mod = el('td', 'ell', r.modelo); mod.title = r.modelo;
    const df = el('td', 'ell'); df.textContent = r.dfN; df.title = (r.cod ? r.cod + ' · ' : '') + r.dfN;
    tr.append(el('td', 'nw mono-td', dBR(r.dia).slice(0, 5)), el('td', 'nw', r.fam), el('td', 'nw', r.ln), el('td', 'hide-sm nw', r.tn), mod, el('td', 'code-td hide-sm', r.pn), el('td', 'ell', r.stN), df,
      el('td', 'code-td hide-md', r.loc || '—'), el('td', 'ell hide-md', r.cat), el('td', 'r big', nI.format(r.q)));
    tb.append(tr);
  });
  t.append(tb);
  $('f-reg-info').textContent = rows.length ? `${nI.format(ini + 1)}–${nI.format(fim)} de ${nI.format(rows.length)} apontamentos (${nI.format(d3.sum(rows, (r) => r.q))} peças) · página ${REG.page + 1} de ${pages}` : '0 apontamentos';
  $('f-reg-prev').disabled = REG.page === 0;
  $('f-reg-next').disabled = REG.page >= pages - 1;
  $('f-reg-size').value = String(REG.size);
}
function baixarCSV() {
  const cab = ['familia', 'data', 'semana', 'turno', 'linha', 'pn', 'modelo', 'categoria', 'estacao', 'cod_defeito', 'defeito', 'local', 'qtd'];
  const esc = PainelLocal.campoCSV;
  const linhas = REG_ATUAL.map((r) => [r.fam, r.dia, wkLab(r.wk), r.tn, r.ln, r.pn, r.modelo, r.cat, r.stN, r.cod, r.dfN, r.loc, r.q].map(esc).join(';'));
  const blob = new Blob(['﻿' + cab.join(';') + '\n' + linhas.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'defeitos_fpy_' + (REG.dia || REG.mes) + (REG.def ? '_' + U.norm(defNome(REG.def)).replace(/ /g, '_').slice(0, 40) : '') + '.csv';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ================= render ================= */
function render() {
  if (!visivel) return;
  syncFiltros();
  const filtro = filtroAtual();
  const B = { D: D.filter(filtro.d), P: P.filter(filtro.p) };
  const C = S.periodo === 'todos' ? B : { D: B.D.filter((r) => r.mes === S.periodo), P: B.P.filter((r) => r.mes === S.periodo) };
  const c = somar(C.D, C.P);
  const pm = S.periodo !== 'todos' ? prevMes(S.periodo) : null;
  const prev = pm ? (() => { const rd = B.D.filter((r) => r.mes === pm), rp = B.P.filter((r) => r.mes === pm); return rp.length ? { mes: pm, D: rd, P: rp, c: somar(rd, rp) } : null; })() : null;
  const famY = new Map([...agg(C.D, C.P, (r) => r.fam).values()].map((o) => [o.k, o.y]));
  const ctx = { B, C, c, prev, famY };
  [hero, famGrid, ladoALado, tabelaCategorias, tabelaModelos, evolucao, matriz, paralelo, pareto, top5, estacoes, defeitosPainel, locais, modelos5, turnosLinhas, registros].forEach((f) => { try { f(ctx); } catch (e) { console.error('FPY', f.name, e); } });
}

/* ================= leitura dos BD ================= */
const CAMPOS = {
  dia: (c) => c === 'date' || c === 'data', tn: (c) => c === 'turno' || c === 'shift', ln: (c) => c === 'line' || c === 'linha', pn: (c) => c === 'pn',
  desc: (c) => c.startsWith('desc pn') || c === 'descricao', cod: (c) => c.startsWith('cod defect'), df: (c) => c.startsWith('defect description'),
  st: (c) => c === 'station' || c === 'estacao', loc: (c) => c === 'location' || c === 'local', cat: (c) => c === 'category' || c === 'categoria',
  q: (c) => c.startsWith('qtd defect') || c.startsWith('qty defect') || c.startsWith('qtd produz') || c.startsWith('qty produz'),
};
function famDoArquivo(nome) {
  const m = nome.match(/^BD_(.+?)(?:_\d{4})?\.xls[xm]$/i);
  const k = (m ? m[1] : nome.replace(/\.[^.]+$/, '')).toUpperCase().trim().replace(/[\s-]+/g, '_');
  return FAM[k] || k.replace(/_/g, ' ').split(' ').filter(Boolean).map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');
}
function dataSo(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = U.limpa(v);
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return '';
}
const texto = (v) => (v == null ? '' : typeof v === 'number' ? String(v) : U.limpa(v));
function qtd(v) {
  if (v == null || v === '') return [null, false];
  if (typeof v === 'number') return [Math.round(v * 100) / 100, false];
  const s = U.limpa(v);
  if (/^-?\d+([.,]\d+)?$/.test(s)) return [Math.round(Number(s.replace(',', '.')) * 100) / 100, false];
  return [0, true];
}
function lerAba(linhas, fam, tipo, nomeArq) {
  let hi = -1;
  for (let i = 0; i < Math.min(linhas.length, 12) && hi < 0; i += 1) { const cab = (linhas[i] || []).map((x) => U.norm(x)); if (cab.includes('pn') && cab.some((c) => c === 'date' || c === 'data')) hi = i; }
  if (hi < 0) throw new Error(`${nomeArq}: não achei o cabeçalho (Date, Week, Month, Turno, Line, PN…) na aba ${tipo === 'D' ? 'BD_DEFECT FPY' : 'BD_QTD. PRODUZ'}.`);
  const cab = linhas[hi].map((x) => U.norm(x));
  const mapa = {}; for (const [k, t] of Object.entries(CAMPOS)) { mapa[k] = -1; for (let i = 0; i < cab.length; i += 1) if (cab[i] && t(cab[i])) { mapa[k] = i; break; } }
  if (mapa.q < 0) throw new Error(`${nomeArq}: coluna ${tipo === 'D' ? 'Qtd. Defect' : 'Qtd. Produz'} não encontrada.`);
  const out = [];
  for (const l of linhas.slice(hi + 1)) {
    if (!l) continue;
    const g = (k) => (mapa[k] >= 0 ? l[mapa[k]] : null);
    const [q, ruim] = qtd(g('q'));
    if ((g('dia') == null || g('dia') === '') && !g('pn') && q == null) continue;
    const r = { fam, dia: dataSo(g('dia')), tn: texto(g('tn')), ln: texto(g('ln')), pn: texto(g('pn')).toUpperCase(), desc: texto(g('desc')), cat: texto(g('cat')), q: q || 0 };
    if (tipo === 'D') Object.assign(r, { cod: texto(g('cod')), df: texto(g('df')), st: texto(g('st')), loc: texto(g('loc')) });
    if (ruim) r.inv = 1;
    out.push(r);
  }
  return out;
}
async function lerBD(buf, nomeArq) {
  const { abas } = await U.abrirXLSX(buf);
  const fam = famDoArquivo(nomeArq);
  const aD = abas.find((a) => U.norm(a.nome).includes('defect')), aP = abas.find((a) => U.norm(a.nome).includes('produz'));
  if (!aD || !aP) throw new Error(`${nomeArq}: faltam as abas BD_DEFECT FPY e/ou BD_QTD. PRODUZ.`);
  return { fam, D: lerAba(await aD.ler(), fam, 'D', nomeArq), P: lerAba(await aP.ler(), fam, 'P', nomeArq) };
}
const ehBD = (nome) => /^BD_.+\.xls[xm]$/i.test(nome) && !nome.startsWith('~$');

/* ================= base embutida (compactada) ================= */
const KD = ['fam', 'dia', 'tn', 'ln', 'pn', 'desc', 'cat', 'cod', 'df', 'st', 'loc'], KP = ['fam', 'dia', 'tn', 'ln', 'pn', 'desc', 'cat'];
function compactarObj(raw) {
  const s = [], ix = new Map();
  const i = (v) => { v = v || ''; let n = ix.get(v); if (n == null) { n = s.length; s.push(v); ix.set(v, n); } return n; };
  const lin = (r, ks) => { const a = ks.map((k) => i(r[k])); a.push(r.q); if (r.inv) a.push(1); return a; };
  return { v: 1, s, D: raw.D.map((r) => lin(r, KD)), P: raw.P.map((r) => lin(r, KP)) };
}
function expandirObj(o) {
  const ex = (a, ks) => { const r = {}; ks.forEach((k, j) => { r[k] = o.s[a[j]]; }); r.q = a[ks.length]; if (a[ks.length + 1]) r.inv = 1; return r; };
  return { D: o.D.map((a) => ex(a, KD)), P: o.P.map((a) => ex(a, KP)) };
}
async function descompactar(b64) {
  if (!b64) return { D: [], P: [] };
  const z = await JSZip.loadAsync(b64, { base64: true });
  return expandirObj(JSON.parse(await z.file('fpy.json').async('string')));
}
async function compactar(raw) {
  const z = new JSZip(); z.file('fpy.json', JSON.stringify(compactarObj(raw)));
  return z.generateAsync({ type: 'base64', compression: 'DEFLATE', compressionOptions: { level: 9 } });
}

function carregar(raw, meta) {
  RAW = raw;
  prepare(raw);
  META = meta;
  S.periodo = 'todos'; S.turnos.clear(); S.segs.clear(); S.linha = ''; S.cat = ''; S.est = ''; S.def = ''; REG.def = ''; S.comp = 'com'; S.touch = 'com'; S.mxSel = { cat: [], st: [] }; PZ.cor.clear();
  REG.mes = MESES[MESES.length - 1]; REG.dia = null; REG.page = 0; REG.perAnt = 'todos';
  $('f-f-linha').dataset.k = ''; $('f-f-def').dataset.k = '';
  fillFiltros();
  $('f-tb-base').textContent = meta.nome;
  $('f-foot-base').textContent = meta.nome + (meta.origem === 'carregada' ? ` (lida em ${dhBR(meta.em)})` : '');
  render();
}
async function aplicarArquivos(arquivos) {
  const lista = arquivos.filter((f) => ehBD(f.name));
  if (!lista.length) throw new Error('Nenhum arquivo BD_….xlsm encontrado (BD_SMT_2026, BD_BATERIA_2026, BD_ADAPTADOR_2026…).');
  U.aviso(`Lendo ${lista.length} banco${lista.length === 1 ? '' : 's'} de dados FPY…`, 'info');
  const raw = { D: [], P: [] }, resumo = [];
  for (const [i, f] of lista.entries()) {
    U.aviso(`Lendo ${f.name} (${i + 1} de ${lista.length})…`, 'info');
    const r = await lerBD(await f.arrayBuffer(), f.name);
    raw.D.push(...r.D); raw.P.push(...r.P);
    const dd = d3.sum(r.D, (x) => x.q), pp2 = d3.sum(r.P, (x) => x.q);
    resumo.push(`${r.fam} ${pp2 ? pct(1 - dd / pp2, 2) : '—'}`);
  }
  const meta = { nome: `${lista.length} bancos de dados FPY`, origem: 'carregada', em: U.agoraLocal(), arquivos: lista.map((f) => f.name) };
  carregar(raw, meta);
  U.aviso('FPY atualizado: ' + resumo.join(' · ') + (FORA ? ' · ' + nI.format(FORA) + ' linhas fora do período' : ''), 'ok', restaurarBase());
}

function restaurarBase() {
  return {
    rotulo: 'Restaurar base inicial',
    fn: () => {
      carregar(EMBUTIDA, { nome: $('fy-base-nome').textContent, origem: 'embutida' });
      U.aviso('Base inicial de FPY restaurada.', 'info');
    }
  };
}

async function importarArquivos(arquivos) {
  if (arquivos.every((arquivo) => ehBD(arquivo.name))) return aplicarArquivos(arquivos);
  if (arquivos.length !== 1) throw new Error('Selecione uma base consolidada ou um conjunto de planilhas BD_.');
  const arquivo = arquivos[0];
  U.aviso('Lendo ' + arquivo.name + '…', 'info');
  const base = await PainelLocal.importarRendimento(arquivo);
  carregar(base.raw, { nome: arquivo.name, origem: 'carregada', em: U.agoraLocal() });
  const detalhes = [arquivo.name, nI.format(base.count) + ' registros'];
  if (base.ignored) detalhes.push(nI.format(base.ignored) + ' linhas inválidas ignoradas');
  if (FORA) detalhes.push(nI.format(FORA) + ' linhas fora do período');
  U.aviso(detalhes.join(' · '), 'ok', restaurarBase());
}

window.FPY = {
  compactar,
  async boot(b64) {
    EMBUTIDA = await descompactar(b64);
    initFiltros();
    $('fy-arquivo').addEventListener('change', async (e) => {
      const fs = [...(e.target.files || [])]; e.target.value = '';
      if (!fs.length) return;
      try { await importarArquivos(fs); } catch (er) { U.aviso('Não foi possível ler os dados de FPY. ' + (er.message || er), 'erro'); }
    });
    carregar(EMBUTIDA, { nome: $('fy-base-nome').textContent, origem: 'embutida' });
  },
  mostrar(v) { visivel = v; if (v) render(); },
  render,
  async dadosSalvar() { return { base: await compactar(RAW), nome: META.nome }; },
  resumo: () => { const c = somar(D, P); return { p: c.p, d: c.d, y: c.y, corte: CORTE }; },
};
})();
