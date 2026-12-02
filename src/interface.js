/* Adapta planilhas consolidadas aos módulos do painel. */
const PainelLocal = (() => {
  'use strict';

  const configuracao = new Map(JSON.parse(document.getElementById('indicadores-locais').textContent)
    .map((item) => [item.id, item]));
  const exemplos = JSON.parse(document.getElementById('exemplos-locais').textContent);
  const estado = JSON.parse(document.getElementById('estado-painel').textContent);
  const modelo = document.documentElement.cloneNode(true);
  modelo.removeAttribute('data-theme');
  const { $, el, nI, pct, dBR, aviso } = window.QU;
  const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  const modulos = {
    pqc: { painel: window.PQC, titulo: 'Qualidade de processo · PQC', arquivo: 'pq-arquivo' },
    fpy: { painel: window.FPY, titulo: 'Rendimento de primeira passagem · FPY', arquivo: 'fy-arquivo' }
  };
  let tela = 'inicio';
  const statusOriginal = {
    'Em andamento': 'Em Andamento',
    'Aguardando atribuição': 'Aguardando Atribuição',
    'Não finalizado': 'Não Finalizado'
  };

  function auditorias(base) {
    return base.rows.map((row) => ({
      codigo: row.id,
      data_hora: row.dateTime || row.date + 'T00:00:00',
      status: statusOriginal[row.status] || row.status,
      tipo: row.group,
      auditoria: row.subject,
      linha: row.line,
      turno: row.shift,
      modelo: row.model || 'N/A',
      auditor: row.owner
    }));
  }

  function rendimento(base) {
    const raw = { P: [], D: [] };
    for (const row of base.rows) {
      const registro = {
        fam: row.group, dia: row.date, tn: row.shift, ln: row.line,
        pn: row.model.toUpperCase(), desc: row.model, cat: row.category || ''
      };
      raw.P.push({ ...registro, q: row.produced });
      if (row.defects) raw.D.push({
        ...registro, q: row.defects, cod: row.defectCode || '', df: row.defect || '',
        st: row.station || '', loc: row.location || ''
      });
    }
    return raw;
  }

  function expandirAuditorias(embutida) {
    const colunas = ['status', 'tipo', 'auditoria', 'modelo', 'linha', 'turno', 'auditor'];
    return embutida.rows.map((valores) => {
      const linha = { codigo: valores[0], data_hora: valores[1] };
      colunas.forEach((nome, i) => { linha[nome] = embutida.dict[nome][valores[i + 2]]; });
      return linha;
    });
  }

  async function iniciar() {
    const pqc = estado?.pqc ? expandirAuditorias(estado.pqc.base) :
      auditorias(Dados.CSV(exemplos.pqc.csv, 'auditoria'));
    const fpy = estado?.fpy?.base || await window.FPY.compactar(rendimento(Dados.CSV(exemplos.fpy.csv, 'rendimento')));
    if (estado?.pqc) $('pq-base-nome').textContent = estado.pqc.nome;
    if (estado?.fpy) $('fy-base-nome').textContent = estado.fpy.nome;
    window.PQC.boot(pqc);
    await window.FPY.boot(fpy);

    $('ir-inicio').addEventListener('click', (evento) => { evento.preventDefault(); navegar('inicio'); });
    for (const botao of document.querySelectorAll('[data-abrir], #view-switch [data-v]')) {
      botao.addEventListener('click', () => navegar(botao.dataset.abrir || botao.dataset.v));
    }
    $('pq-atualizar').addEventListener('click', () => {
      const modulo = modulos[tela];
      if (modulo) $(modulo.arquivo).click();
    });
    $('pq-salvar').addEventListener('click', salvar);
    addEventListener('hashchange', () => {
      const destino = location.hash.slice(1);
      if (!destino || destino === 'inicio' || Object.hasOwn(modulos, destino)) mostrar(destino || 'inicio');
    });
    let largura = innerWidth;
    let pendente;
    addEventListener('resize', () => {
      if (largura === innerWidth) return;
      largura = innerWidth;
      clearTimeout(pendente);
      pendente = setTimeout(() => modulos[tela]?.painel.render(), 150);
    });
    mostrar(location.hash.slice(1), false);
  }

  function celula([rotulo, valor]) {
    const celula = el('div');
    celula.append(el('span', null, rotulo), el('b', null, valor));
    return celula;
  }

  function resumoInicio() {
    const p = window.PQC.resumo();
    const f = window.FPY.resumo();
    const corte = (dia) => dia ? dBR(dia).slice(0, 5) : '—';
    $('home-pqc-stats').replaceChildren(...[
      ['Auditorias', nI.format(p.registros)], ['Índice de aprovação', pct(p.idx, 2)],
      ['Pendências', nI.format(p.pend)], ['Dados até', corte(p.corte)]
    ].map(celula));
    $('home-fpy-stats').replaceChildren(...[
      ['Produzido', compacto.format(f.p)], ['FPY', pct(f.y, 2)],
      ['Defeitos', compacto.format(f.d)], ['Dados até', corte(f.corte)]
    ].map(celula));
  }

  function mostrar(destino, rolar = true) {
    const inicio = !Object.hasOwn(modulos, destino);
    tela = inicio ? 'inicio' : destino;
    document.body.dataset.view = inicio ? 'home' : tela;
    $('view-home').hidden = !inicio;
    $('view-switch').hidden = inicio;
    document.querySelector('.top-btns').hidden = inicio;
    $('pq-aviso').hidden = true;
    const titulo = inicio ? 'Painel da Qualidade' : modulos[tela].titulo;
    $('doc-code').textContent = titulo.toUpperCase();
    document.title = titulo;
    for (const [id, modulo] of Object.entries(modulos)) {
      const aberto = tela === id;
      $('view-' + id).hidden = !aberto;
      $('nav-' + id).hidden = !aberto;
      document.querySelector('#view-switch [data-v="' + id + '"]').setAttribute('aria-pressed', String(aberto));
      modulo.painel.mostrar(aberto);
    }
    if (inicio) resumoInicio();
    if (rolar) window.scrollTo(0, 0);
  }

  function navegar(destino) {
    if (location.hash === '#' + destino) mostrar(destino);
    else location.hash = destino;
  }

  async function salvar() {
    const botao = $('pq-salvar');
    botao.disabled = true;
    try {
      const [pqc, fpy] = await Promise.all([window.PQC.dadosSalvar(), window.FPY.dadosSalvar()]);
      const copia = modelo.cloneNode(true);
      copia.querySelector('#estado-painel').textContent = JSON.stringify({ pqc, fpy }).replaceAll('<', '\\u003c');
      const url = URL.createObjectURL(new Blob(['<!doctype html>\n' + copia.outerHTML], { type: 'text/html;charset=utf-8' }));
      const link = el('a');
      link.href = url;
      link.download = 'Painel_Indicadores_salvo.html';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      aviso('Painel salvo com as bases atuais de PQC e FPY.', 'ok');
    } catch (erro) {
      aviso('Não foi possível salvar o painel. ' + erro.message, 'erro');
    } finally {
      botao.disabled = false;
    }
  }

  async function importarAuditorias(file) {
    const base = await Dados.importar(file, configuracao.get('pqc'));
    return { rows: auditorias(base), ignoradas: base.ignored, desconhecidos: base.unknownStatus };
  }

  async function importarRendimento(file) {
    const base = await Dados.importar(file, configuracao.get('fpy'));
    return { raw: rendimento(base), count: base.rows.length, ignored: base.ignored };
  }

  function campoCSV(value) {
    let campo = String(value ?? '');
    if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(campo)) campo = "'" + campo;
    return /[;"\r\n]/.test(campo) ? '"' + campo.replaceAll('"', '""') + '"' : campo;
  }

  return { iniciar, importarAuditorias, importarRendimento, campoCSV };
})();

PainelLocal.iniciar().catch((error) => {
  console.error(error);
  window.QU.aviso('Não foi possível abrir o painel: ' + error.message, 'erro');
});
