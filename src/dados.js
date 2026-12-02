const Dados = (() => {
  'use strict';

  const DIA = 86400000;
  const texto = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const chave = (value) => texto(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const ausente = 'Sem informação';

  const comuns = {
    date: ['data realizado', 'data realizada', 'data hora', 'data', 'date'],
    line: ['linha', 'line'],
    shift: ['turno', 'shift'],
    model: ['modelo', 'model', 'pn']
  };
  const formatos = {
    auditoria: {
      fields: { ...comuns, id: ['cod auditoria', 'codigo auditoria', 'codigo', 'cod', 'id'], status: ['status', 'resultado'], group: ['tipo auditoria', 'tipo de auditoria', 'tipo', 'categoria'], subject: ['auditoria', 'descricao'], owner: ['operador', 'auditor', 'responsavel'] },
      required: ['date', 'id', 'status']
    },
    rendimento: {
      fields: { ...comuns, group: ['familia', 'familia produto', 'produto'], produced: ['produzido', 'producao', 'quantidade produzida', 'qtd produzida', 'pecas produzidas'], defects: ['defeitos', 'pecas com defeito', 'quantidade defeitos', 'qtd defeitos', 'reprovadas'],
        category: ['categoria'], defect: ['defeito', 'descricao do defeito'], defectCode: ['codigo do defeito'], station: ['estacao'], location: ['local'] },
      required: ['date', 'produced', 'defects']
    }
  };
  const nomesStatus = ['Aprovado', 'Reprovado', 'Em andamento', 'Aguardando atribuição', 'Não finalizado'];
  const statusPorChave = new Map(nomesStatus.map((name) => [chave(name), name]));

  function lerData(value, date1904) {
    const input = texto(value);
    if (!input) return null;
    if (typeof value === 'number' || /^\d{4,7}(?:[.,]\d+)?$/.test(input)) {
      const serial = Number(input.replace(',', '.'));
      if (serial < (date1904 ? 0 : 1) || serial > 2958465 || (!date1904 && Math.floor(serial) === 60)) return null;
      const offset = date1904 ? 24107 : (serial < 60 ? 25568 : 25569);
      const date = iso((Math.floor(serial) - offset) * DIA);
      return date.length === 10 ? date : null;
    }
    const local = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/);
    const standard = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?)?$/);
    if (!local && !standard) return null;
    const [year, month, day] = standard ? standard.slice(1, 4) : [local[3], local[2], local[1]];
    const date = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0');
    const ms = Date.parse(date + 'T00:00:00Z');
    return Number.isFinite(ms) && iso(ms) === date ? date : null;
  }

  function quantidade(value) {
    if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
    const input = texto(value);
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,0+)?$/.test(input)) return null;
    const number = Number(input.split(',')[0].replaceAll('.', ''));
    return Number.isSafeInteger(number) ? number : null;
  }

  function horario(value) {
    const input = texto(value);
    const match = /[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(input);
    if (match) {
      const [, hora, minuto, segundo = '00'] = match;
      if (Number(hora) < 24 && Number(minuto) < 60 && Number(segundo) < 60) {
        return hora.padStart(2, '0') + ':' + minuto + ':' + segundo;
      }
    }
    if (/^\d{1,7}[.,]\d+$/.test(input)) {
      const number = Number(input.replace(',', '.'));
      const milliseconds = Math.min(DIA - 1, Math.round((number % 1) * DIA));
      return new Date(milliseconds).toISOString().slice(11, 19);
    }
    return '00:00:00';
  }

  function mapearCabecalho(rows, tipo) {
    const formato = formatos[tipo];
    for (const [index, row] of rows.slice(0, 40).entries()) {
      const header = row.map(chave);
      const columns = Object.fromEntries(Object.entries(formato.fields).map(([field, labels]) => {
        for (const label of labels) {
          const position = header.indexOf(label);
          if (position !== -1) return [field, position];
        }
        return [field, -1];
      }));
      if (formato.required.every((field) => columns[field] !== -1)) return { columns, index };
    }
    return null;
  }

  function normalizar(rows, tipo, header, date1904 = false) {
    const { columns, index } = header;
    const data = [];
    let ignored = 0;
    let unknownStatus = 0;
    for (let i = index + 1; i < rows.length; i += 1) {
      const cells = rows[i];
      if (!cells.some((value) => texto(value))) continue;
      const cell = (field) => cells[columns[field]];
      const date = lerData(cell('date'), date1904);
      if (!date) { ignored += 1; continue; }
      const row = { date, line: texto(cell('line')) || ausente, shift: texto(cell('shift')) || ausente, model: texto(cell('model')), group: texto(cell('group')) || ausente };
      if (tipo === 'auditoria') {
        const id = texto(cell('id'));
        const originalStatus = texto(cell('status'));
        if (!id || !originalStatus) { ignored += 1; continue; }
        const status = statusPorChave.get(chave(originalStatus));
        if (!status) unknownStatus += 1;
        row.id = id;
        row.dateTime = date + 'T' + horario(cell('date'));
        row.status = status || 'Não finalizado';
        row.subject = texto(cell('subject'));
        row.owner = texto(cell('owner'));
      } else {
        const produced = quantidade(cell('produced'));
        const defects = quantidade(cell('defects'));
        if (produced === null || defects === null || defects > produced) { ignored += 1; continue; }
        row.produced = produced;
        row.defects = defects;
        for (const field of ['category', 'defect', 'defectCode', 'station', 'location']) row[field] = texto(cell(field));
      }
      data.push(row);
    }
    if (!data.length) throw new Error('Nenhum registro válido. Confira as datas e os campos obrigatórios.');
    data.sort((a, b) => b.date.localeCompare(a.date));
    return { rows: data, ignored, unknownStatus };
  }

  function linhasCSV(input, separator) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < input.length; i += 1) {
      const character = input[i];
      if (quoted) {
        if (character !== '"') field += character;
        else if (input[i + 1] === '"') { field += '"'; i += 1; }
        else quoted = false;
      } else if (character === '"' && !field) {
        quoted = true;
      } else if (character === separator) {
        row.push(field); field = '';
      } else if (character === '\r' || character === '\n') {
        if (character === '\r' && input[i + 1] === '\n') i += 1;
        row.push(field); rows.push(row); row = []; field = '';
      } else {
        field += character;
      }
    }
    if (quoted) throw new Error('Há um campo entre aspas que não foi fechado no CSV.');
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function faltaCabecalho(tipo) {
    return new Error(tipo === 'auditoria' ?
      'Cabeçalho não encontrado. Use Data, Código e Status.' :
      'Cabeçalho não encontrado. Use Data, Produzido e Defeitos na mesma aba.');
  }

  function CSV(input, tipo) {
    const source = input.replace(/^\uFEFF/, '');
    let parseError;
    let parsed = false;
    for (const separator of [';', ',', '\t']) {
      let rows;
      try { rows = linhasCSV(source, separator); }
      catch (error) { parseError = error; continue; }
      parsed = true;
      const header = mapearCabecalho(rows, tipo);
      if (header) return normalizar(rows, tipo, header);
    }
    throw parsed ? faltaCabecalho(tipo) : parseError;
  }

  const elements = (document, name) => [...document.getElementsByTagNameNS('*', name)];
  const richText = (node) => elements(node, 't').filter((item) => item.parentNode.localName !== 'rPh').map((item) => item.textContent).join('');
  function colIndex(reference) {
    const letters = /^[A-Z]+/.exec(reference || '')?.[0];
    if (!letters) return -1;
    return [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) - 1;
  }

  async function Excel(buffer, indicador) {
    let zip;
    try { zip = await JSZip.loadAsync(buffer); }
    catch { throw new Error('O arquivo não pôde ser aberto como Excel. Se estiver sendo salvo, tente novamente.'); }
    const read = async (path) => {
      const file = zip.file(path);
      if (!file) return null;
      const doc = new DOMParser().parseFromString(await file.async('string'), 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) throw new Error('O Excel contém XML inválido.');
      return doc;
    };
    const [workbook, relations, strings] = await Promise.all([
      read('xl/workbook.xml'), read('xl/_rels/workbook.xml.rels'), read('xl/sharedStrings.xml')
    ]);
    if (!workbook || !relations) throw new Error('Estrutura da planilha Excel não encontrada.');
    const stringTable = strings ? elements(strings, 'si').map(richText) : [];
    const date1904 = ['1', 'true'].includes(elements(workbook, 'workbookPr')[0]?.getAttribute('date1904'));
    const paths = new Map(elements(relations, 'Relationship')
      .filter((item) => item.getAttribute('TargetMode') !== 'External' && item.getAttribute('Type')?.endsWith('/worksheet'))
      .map((item) => [item.getAttribute('Id'), item.getAttribute('Target')]));
    const names = elements(workbook, 'sheet').map((item) => ({
      name: item.getAttribute('name'),
      id: [...item.attributes].find((attr) => attr.localName === 'id')?.value
    })).filter((sheet) => paths.has(sheet.id));
    const preferred = indicador.aba || (indicador.tipo === 'auditoria' ? 'Relatório' : '');
    const preferredSheet = names.find((sheet) => chave(sheet.name) === chave(preferred));
    if (indicador.aba && !preferredSheet) throw new Error('Aba configurada não encontrada: ' + indicador.aba + '.');
    const sheets = indicador.aba ? [preferredSheet] :
      (preferredSheet ? [preferredSheet, ...names.filter((sheet) => sheet !== preferredSheet)] : names);
    let invalidRecords;
    for (const sheet of sheets) {
      const path = new URL(paths.get(sheet.id), 'https://excel.invalid/xl/workbook.xml');
      if (path.origin !== 'https://excel.invalid') continue;
      const document = await read(decodeURIComponent(path.pathname.slice(1)));
      if (!document) continue;
      const rows = elements(document, 'row').map((row) => {
        const cells = [];
        for (const cell of elements(row, 'c')) {
          const index = colIndex(cell.getAttribute('r'));
          if (index < 0) continue;
          const type = cell.getAttribute('t');
          const value = elements(cell, 'v')[0]?.textContent;
          if (type === 'inlineStr') cells[index] = richText(cell);
          else if (type === 's') cells[index] = value === undefined ? '' : stringTable[Number(value)];
          else if (type === 'str' || type === 'd') cells[index] = value;
          else if ((type === null || type === 'n') && value !== undefined && value !== '') cells[index] = Number(value);
        }
        return cells;
      });
      const header = mapearCabecalho(rows, indicador.tipo);
      if (!header) continue;
      try {
        return { ...normalizar(rows, indicador.tipo, header, date1904), sheet: sheet.name };
      } catch (error) {
        invalidRecords = error;
      }
    }
    throw invalidRecords || faltaCabecalho(indicador.tipo);
  }

  function decodificarCSV(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { return new TextDecoder('windows-1252').decode(bytes); }
  }

  async function importar(file, indicador) {
    const buffer = await file.arrayBuffer();
    const parsed = /\.csv$/i.test(file.name) ? CSV(decodificarCSV(buffer), indicador.tipo) : await Excel(buffer, indicador);
    return { ...parsed, name: file.name, demo: false };
  }

  return { CSV, importar };
})();
