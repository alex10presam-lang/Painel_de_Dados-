# Painel de Indicadores de Qualidade

Projeto de portfólio em **Ciência de Dados**, com foco em **análise exploratória, preparação de dados e visualização**. O painel reúne auditorias de processo e apontamentos de produção para investigar onde se concentram reprovações, pendências e defeitos.

O painel abre no navegador e vem com **431 auditorias simuladas** e **288 apontamentos de produção simulados**. A demonstração funciona offline, com os dados e os recursos incluídos no próprio HTML.

## Experimente o painel

1. Abra [Painel_Indicadores.html](Painel_Indicadores.html) no GitHub e use o botão **Download raw file** para baixar o arquivo.
2. Abra o arquivo baixado no Chrome ou Edge.
3. Na tela inicial, selecione **PQC** para explorar as auditorias ou **FPY** para explorar o rendimento. Altere os filtros para acompanhar como os indicadores mudam.

## Perguntas que o painel ajuda a responder

| Visão | Perguntas | Recursos |
| --- | --- | --- |
| **PQC · Process Quality Control** | Como evolui a aprovação das auditorias? Em quais linhas, turnos ou tipos de auditoria se concentram as pendências e reprovações? | Distribuição por status, evolução do índice, tabelas por tipo e modelo e consulta aos registros. |
| **FPY · First Pass Yield** | Como o rendimento varia por período e família de produto? Quais defeitos e estações concentram as perdas? | Evolução do rendimento, comparações por família, Pareto de defeitos e recortes por linha, turno e estação. |

## Como os indicadores são calculados

| Indicador | Regra no recorte selecionado | Resultado no conjunto fictício completo |
| --- | --- | --- |
| **Índice de aprovação (PQC)** | Auditorias aprovadas ÷ total de auditorias, incluindo as pendentes. | **91,65%** · 395 aprovadas em 431 auditorias. |
| **Rendimento na primeira passagem (FPY)** | 1 − (soma de defeitos ÷ soma de peças produzidas). | **97,72%** · 4.383 defeitos em 192.419 peças produzidas. |

O FPY é calculado sobre os totais do recorte, de modo que grupos com maior volume de produção tenham o peso correspondente no resultado. O Pareto usa a frequência acumulada dos defeitos para mostrar quais tipos concentram as ocorrências. Os resultados acima foram calculados com os CSVs de demonstração e servem como referência para explorar o painel.

## Habilidades demonstradas no código

| Habilidade | Aplicação no projeto | Onde conferir |
| --- | --- | --- |
| **Ingestão e preparação de dados** | Leitura de CSV e Excel, reconhecimento de variações de cabeçalhos, padronização de datas e status e validação de campos obrigatórios. A base consolidada de FPY também valida se a quantidade de defeitos excede a produção. | [src/dados.js](src/dados.js) |
| **Análise exploratória e definição de métricas** | Agregação por período e dimensões operacionais, cálculo de taxas com denominadores explícitos e comparação com períodos anteriores. | [src/pqc.js](src/pqc.js) e [src/fpy.js](src/fpy.js) |
| **Visualização e comunicação de dados** | Construção de gráficos interativos com D3.js e navegação dos indicadores agregados até os registros que os compõem. | [src/painel.html](src/painel.html), [PQC](src/pqc.js) e [FPY](src/fpy.js) |
| **Reprodutibilidade e entrega** | Organização das bases de exemplo e empacotamento do código, gráficos e fontes em um HTML portátil por meio de um script Python. | [dados/](dados/) e [montar_painel.py](montar_painel.py) |

## Experimente outra base

No painel correspondente, clique em **Atualizar base** e selecione um CSV ou uma planilha Excel (`.xlsx` ou `.xlsm`). Os exemplos abaixo também servem de modelo para montar os arquivos.

| Base | Colunas obrigatórias | Arquivo de exemplo |
| --- | --- | --- |
| Auditorias PQC | Data, Código, Status | [dados/pqc.csv](dados/pqc.csv) |
| FPY consolidado | Data, Produzido, Defeitos | [dados/fpy.csv](dados/fpy.csv) |

Os exemplos incluem dimensões opcionais como linha, turno, modelo e família. No FPY também é possível importar vários arquivos `BD_*.xlsx` ou `BD_*.xlsm` com as abas `BD_DEFECT FPY` e `BD_QTD. PRODUZ`.

A importação acontece no navegador. O botão **Salvar painel** gera uma cópia do HTML com as duas bases atuais incorporadas. Reabra o arquivo original para voltar aos dados fictícios.

## Como regenerar o HTML

O projeto usa **JavaScript, D3.js, JSZip, HTML e CSS** no navegador. Para gerar o artefato a partir dos arquivos-fonte, execute na raiz do repositório com **Python 3.8 ou superior**.

```bash
python montar_painel.py
```

O script atualiza `Painel_Indicadores.html` com os arquivos de [src/](src/), os CSVs de exemplo e as bibliotecas e fontes distribuídas no repositório. As licenças desses recursos estão em [src/vendor/](src/vendor/) e [src/fonts/](src/fonts/).

[Perfil no GitHub](https://github.com/alex10presam-lang)
