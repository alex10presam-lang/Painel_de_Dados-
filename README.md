# Painel de Indicadores de Qualidade

Painel de demonstração em português com dados fictícios de **PQC** e **FPY**, visual em verde-petróleo e temas claro e escuro.

## Abrir o painel

Baixe [Painel_Indicadores.html](Painel_Indicadores.html) e abra o arquivo no Edge ou Chrome. O painel, as fontes, os gráficos e os exemplos funcionam offline. A tela inicial traz 431 auditorias simuladas em PQC e 288 apontamentos de produção em FPY.

- **PQC.** Acompanhe as auditorias por status, tipo, linha, operador e turno. O índice de aprovação divide as auditorias aprovadas pelo total do filtro.
- **FPY.** Acompanhe produção, rendimento e defeitos por família e estação. O rendimento é um menos a soma de defeitos dividida pela soma de peças produzidas.

## Usar sua própria base

No indicador, clique em **Atualizar base** e selecione um Excel (`.xlsx` ou `.xlsm`) ou CSV compatível. Para FPY, também é possível selecionar vários arquivos `BD_*.xlsx` ou `BD_*.xlsm`, com as abas `BD_DEFECT FPY` e `BD_QTD. PRODUZ`.

| Base | Colunas obrigatórias | Exemplo |
| --- | --- | --- |
| PQC | Data, Código, Status | [dados/pqc.csv](dados/pqc.csv) |
| FPY consolidado | Data, Produzido, Defeitos | [dados/fpy.csv](dados/fpy.csv) |

Os exemplos mostram também as colunas opcionais de linha, turno, modelo e outras dimensões. **Salvar painel** baixa um novo HTML com as duas bases atuais. Abra essa cópia para retomar os dados importados ou abra o arquivo inicial para voltar aos exemplos.

## Regenerar o HTML

Na raiz do projeto, execute com Python 3.8 ou mais recente.

```sh
python montar_painel.py
```

O script reúne os [arquivos da interface](src/), os [exemplos CSV](dados/) e os recursos de terceiros no HTML final. Edite `src/painel.html` e `src/estilos.css` para alterar o visual, `src/dados.js` para adaptar a importação e `src/pqc.js` e `src/fpy.js` para ajustar os indicadores.

As licenças de D3, JSZip e das fontes estão em [src/vendor](src/vendor) e [src/fonts](src/fonts).
