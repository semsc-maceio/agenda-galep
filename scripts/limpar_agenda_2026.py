#!/usr/bin/env python3
"""
Limpa a planilha "AGENDA EVENTOS 2026.xlsx" e gera os arquivos de importação.

Saídas (na raiz do repositório):
  - agenda_eventos_2026_importavel.csv  (14 colunas de CAMPOS_CSV, separador ';')
  - relatorio_limpeza.csv               (rastro por linha de origem: importado,
                                         mesclado, descartado e ajustes aplicados)
  - capelinha_2026_extraido.csv         (aba fora do padrão preservada à parte)
  - shows_e_corridas_extraido.csv       (aba fora do padrão preservada à parte)

O script usa apenas a biblioteca padrão do Python 3.
"""

from __future__ import annotations

import csv
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Iterable

RAIZ = Path(__file__).resolve().parent.parent
XLSX_PADRAO = RAIZ / "AGENDA EVENTOS 2026.xlsx"

CAMPOS_CSV = [
    "NUMERO_PROCESSO",
    "SOLICITACAO",
    "NOME_EVENTO",
    "RESPONSAVEL",
    "ENDERECO",
    "BAIRRO",
    "MONTAGEM",
    "DATA",
    "HORARIO",
    "DESMONTAGEM",
    "NATUREZA",
    "PUBLICO_ESTIMADO",
    "STATUS",
    "OBSERVACOES",
]

# ---------------------------------------------------------------------------
# Catálogos (espelham supabase/migrations/0004 e 0008)
# ---------------------------------------------------------------------------

NATUREZAS: dict[str, str] = {
    "ACAO CULTURAL": "AÇÃO CULTURAL",
    "CORRIDA": "CORRIDA",
    "CULTURAL": "CULTURAL",
    "ESPORTIVO": "ESPORTIVO",
    "FEIRA": "FEIRA",
    "OUTROS": "OUTROS",
    "RELIGIOSO": "RELIGIOSO",
    "SOCIAL": "SOCIAL",
}

NATUREZA_ALIASES: dict[str, str] = {
    "SHOW/FESTA": "CULTURAL",
    "SHOW": "CULTURAL",
    "FESTA": "CULTURAL",
    "CARNAVALESCO": "CULTURAL",
    "CIRCO/PARK": "CULTURAL",
    "PARQUE/CIRCO": "CULTURAL",
    "ESPORTIVO/LAZER": "ESPORTIVO",
    "LAZER": "OUTROS",
    "POLITICO": "OUTROS",
}

# chave sem acento -> grafia canônica (mesma de exibição do catálogo)
BAIRROS: dict[str, str] = {
    "ANTARES": "ANTARES",
    "AREA RURAL": "ÁREA RURAL",
    "BARRO DURO": "BARRO DURO",
    "BEBEDOURO": "BEBEDOURO",
    "BENEDITO BENTES": "BENEDITO BENTES",
    "BOM PARTO": "BOM PARTO",
    "CANAA": "CANAÃ",
    "CENTRO": "CENTRO",
    "CHA DA JAQUEIRA": "CHÃ DA JAQUEIRA",
    "CHA DE BEBEDOURO": "CHÃ DE BEBEDOURO",
    "CIDADE UNIVERSITARIA": "CIDADE UNIVERSITÁRIA",
    "CLIMA BOM": "CLIMA BOM",
    "CRUZ DAS ALMAS": "CRUZ DAS ALMAS",
    "FAROL": "FAROL",
    "FEITOSA": "FEITOSA",
    "FERNAO VELHO": "FERNÃO VELHO",
    "GARCA TORTA": "GARÇA TORTA",
    "GRUTA DE LOURDES": "GRUTA DE LOURDES",
    "GUAXUMA": "GUAXUMA",
    "IPIOCA": "IPIOCA",
    "JACARECICA": "JACARECICA",
    "JACINTINHO": "JACINTINHO",
    "JARAGUA": "JARAGUÁ",
    "JARDIM PETROPOLIS": "JARDIM PETRÓPOLIS",
    "JATIUCA": "JATIÚCA",
    "LEVADA": "LEVADA",
    "MANGABEIRAS": "MANGABEIRAS",
    "MUTANGE": "MUTANGE",
    "OURO PRETO": "OURO PRETO",
    "PAJUCARA": "PAJUÇARA",
    "PESCARIA": "PESCARIA",
    "PETROPOLIS": "PETRÓPOLIS",
    "PINHEIRO": "PINHEIRO",
    "PITANGUINHA": "PITANGUINHA",
    "POCO": "POÇO",
    "PONTA DA TERRA": "PONTA DA TERRA",
    "PONTA GROSSA": "PONTA GROSSA",
    "PONTA VERDE": "PONTA VERDE",
    "PONTAL DA BARRA": "PONTAL DA BARRA",
    "PRADO": "PRADO",
    "RIACHO DOCE": "RIACHO DOCE",
    "RIO NOVO": "RIO NOVO",
    "SANTA AMELIA": "SANTA AMÉLIA",
    "SANTA LUCIA": "SANTA LÚCIA",
    "SANTO AMARO": "SANTO AMARO",
    "SANTOS DUMONT": "SANTOS DUMONT",
    "SAO JORGE": "SÃO JORGE",
    "SERRARIA": "SERRARIA",
    "TABULEIRO DOS MARTINS": "TABULEIRO DOS MARTINS",
    "TRAPICHE DA BARRA": "TRAPICHE DA BARRA",
    "VERGEL DO LAGO": "VERGEL DO LAGO",
}

BAIRRO_ALIASES: dict[str, str] = {
    "JATIUCA": "JATIÚCA",
    "JARAGUA": "JARAGUÁ",
    "JARAGUAA": "JARAGUÁ",
    "JARAGUA - TRAPICHE": "JARAGUÁ",
    "JARAGUA / PONTA VERDE": "JARAGUÁ",
    "FERNAO VELHO": "FERNÃO VELHO",
    "PINTAGUINHA": "PITANGUINHA",
    "PINTANGUINHA": "PITANGUINHA",
    "PNHEIRO": "PINHEIRO",
    "TRAPICHE": "TRAPICHE DA BARRA",
    "TRAPICHE DA BARRA": "TRAPICHE DA BARRA",
    "TABULEIRO": "TABULEIRO DOS MARTINS",
    "TABULEIRO DO MARTINS": "TABULEIRO DOS MARTINS",
    "TABULEIRO DOS MARTINS": "TABULEIRO DOS MARTINS",
    "VERGEL": "VERGEL DO LAGO",
    "VERGEL DO LAGO": "VERGEL DO LAGO",
    "GRUTA": "GRUTA DE LOURDES",
    "GRUTA DE LURDES": "GRUTA DE LOURDES",
    "GRUTA DOS LOURDES": "GRUTA DE LOURDES",
    "GRUTA DE LOURDES": "GRUTA DE LOURDES",
    "CHA DA JAQUERIA": "CHÃ DA JAQUEIRA",
    "CHA DO BEBEDOURO": "CHÃ DE BEBEDOURO",
    "PONTAL DA BARA": "PONTAL DA BARRA",
    "PONTA DA BARRA": "PONTAL DA BARRA",
    "PONTAL": "PONTAL DA BARRA",
    "PETROPILIS": "PETRÓPOLIS",
    "JARDIM PETROPILIS": "JARDIM PETRÓPOLIS",
    "JACITINHO": "JACINTINHO",
    "BENEDITO BENTES II": "BENEDITO BENTES",
    "BENEDITO BENTES III": "BENEDITO BENTES",
    "BENEDITO BENTES I": "BENEDITO BENTES",
    "BENEDITO BENTES 1": "BENEDITO BENTES",
    "BENEDITO BENTES 2": "BENEDITO BENTES",
    "AMELIA ROSA": "SANTA AMÉLIA",
    # Conjuntos/loteamentos reais da planilha, mapeados para o bairro do
    # catálogo que os contém (conferido em leis/CEP/prefeitura e nas próprias
    # duplicatas da planilha):
    "BIU": "BENEDITO BENTES",
    "GROTA DO CIGANO": "JACINTINHO",
    "VALE DO REGINALDO": "POÇO",
    "OSMAN LOUREIRO": "CLIMA BOM",
    "ROSANE COLLOR": "CLIMA BOM",
    "GRACILIANO RAMOS": "CIDADE UNIVERSITÁRIA",
    "SALVADOR LYRA": "TABULEIRO DOS MARTINS",
    "JOSE TENORIO": "SERRARIA",
    "SITIO SAO JORGE": "SÃO JORGE",
    "SOBRAL": "PRADO",
    "VILLAGE CAMPESTRE": "CIDADE UNIVERSITÁRIA",
    "VILLAGE CAMPESTRE II": "CIDADE UNIVERSITÁRIA",
    "VILLAGE CAMPESTRE 2": "CIDADE UNIVERSITÁRIA",
}

STATUS_VALIDOS: dict[str, str] = {
    "PENDENTE": "Pendente",
    "AUTORIZADO": "Autorizado",
    "INDEFERIDO": "Indeferido",
    "DESISTENTE": "Desistente",
    "DESISTENCIA": "Desistente",
    "IRREGULAR": "Irregular",
}

MESES_TAB: dict[str, int] = {
    "JAN": 1,
    "FEV": 2,
    "MAR": 3,
    "ABR": 4,
    "MAIO": 5,
    "MAI": 5,
    "JUN": 6,
    "JUL": 7,
    "AGO": 8,
    "SET": 9,
    "OUT": 10,
    "NOV": 11,
    "DEZ": 12,
}

MESES_NOME: dict[str, int] = {
    "JANEIRO": 1,
    "FEVEREIRO": 2,
    "MARCO": 3,
    "ABRIL": 4,
    "MAIO": 5,
    "JUNHO": 6,
    "JULHO": 7,
    "AGOSTO": 8,
    "SETEMBRO": 9,
    "OUTUBRO": 10,
    "NOVEMBRO": 11,
    "DEZEMBRO": 12,
}

SHEET_ORDEM: dict[str, int] = {
    "JAN 01": 101,
    "FEV 02": 102,
    "CARNAVAL 2026": 50,
    "CAMAROTES CARNAVAL": 51,
    "MAR 03": 103,
    "ABR 04": 104,
    "MAIO 05": 105,
    "SÃO JOÃO 2026": 80,
    "JUN 06": 106,
    "JUL 07": 107,
    "AGO 08": 108,
    "SET 09": 109,
    "OUT 10": 110,
    "NOV 11": 111,
    "DEZ 12": 112,
    "EVENTOS ORLA PAJUÇARA - JARAGUÁ": 40,
}

CABECALHO_ALIASES: dict[str, str] = {
    "N PROCESSO": "processo",
    "N° PROCESSO": "processo",
    "Nº PROCESSO": "processo",
    "NO PROCESSO": "processo",
    "NUMERO PROCESSO": "processo",
    "SOLICITACAO": "solicitacao",
    "NOME DO EVENTO": "nome",
    "RESPONSAVEL": "responsavel",
    "ENDERECO": "endereco",
    "BAIRRO": "bairro",
    "MONTAGEM": "montagem",
    "DATA": "data",
    "HORARIO": "horario",
    "DESMONTAGEM": "desmontagem",
    "PUBLICO ESTIMADO": "publico",
    "NATUREZA": "natureza",
    "STATUS": "status",
}

MES_ANO_PADRAO = 2026
MAX_DIAS_BLOCO = 366


# ---------------------------------------------------------------------------
# Utilidades gerais
# ---------------------------------------------------------------------------


def chave(texto: object) -> str:
    """Caixa alta, sem acentos, espaços normalizados (como chave_comparacao)."""
    s = unicodedata.normalize("NFD", "" if texto is None else str(texto))
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.replace("º", "").replace("ª", "")
    return re.sub(r"\s+", " ", s).strip().upper()


def limpar_celula(valor: object) -> str:
    if valor is None:
        return ""
    s = str(valor).replace("\u00a0", " ").replace("\u200b", "")
    s = s.replace("\r", " ").replace("\n", " ")
    s = re.sub(r"\s+", " ", s).strip()
    s = s.strip("|").strip()
    return s


def formatar_data(d: date) -> str:
    return f"{d.day:02d}/{d.month:02d}/{d.year:04d}"


def formatar_hora(minutos: int) -> str:
    minutos = minutos % 1440
    return f"{minutos // 60:02d}:{minutos % 60:02d}"


def excel_serial_para_data(serial: float) -> date:
    base = date(1899, 12, 30)
    return base + timedelta(days=int(serial))


def corrigir_ano(texto_ano: str, ano_padrao: int = MES_ANO_PADRAO) -> int:
    s = texto_ano.strip()
    if len(s) == 2:
        return 2000 + int(s)
    if len(s) == 3:
        if s.startswith("0") and 20 <= int(s[1:]) <= 39:
            return 2000 + int(s[1:])
        if s == "202":
            return 2026
        return ano_padrao
    if len(s) == 4:
        y = int(s)
        if 1990 <= y <= 2100:
            return y
        # erros de digitação observados (0206/0202/20260): usa o ano do contexto
        return ano_padrao
    if len(s) == 5 and s.startswith("202") and s.endswith("0"):
        return int(s[:4])
    return ano_padrao


def excel_serial_para_datetime(serial: float) -> tuple[date, int | None]:
    """Converte serial Excel em (data, minutos do dia ou None se 00:00)."""
    dia = excel_serial_para_data(serial)
    frac = serial - int(serial)
    if frac <= 0.0001 or frac >= 0.9999:
        return dia, None
    minutos = int(round(frac * 1440))
    if minutos >= 1440:
        dia = dia + timedelta(days=1)
        minutos -= 1440
    return dia, minutos


def normalizar_mes_aba(nome_aba: str) -> int:
    up = chave(nome_aba)
    if "ORLA" in up:
        return 1
    if "CARNAVAL" in up:
        return 2
    if "SÃO JOÃO" in up or "SAO JOAO" in up:
        return 6
    token = up.split()[0]
    return MESES_TAB.get(token, 1)


# ---------------------------------------------------------------------------
# Leitura do XLSX
# ---------------------------------------------------------------------------


NS_XLSX = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}


def _col_idx(ref: str) -> int:
    m = re.match(r"([A-Z]+)", ref)
    if not m:
        return 0
    c = 0
    for ch in m.group(1):
        c = c * 26 + (ord(ch) - 64)
    return c - 1


def ler_xlsx(caminho: Path) -> dict[str, dict[int, dict[int, str]]]:
    z = zipfile.ZipFile(caminho)
    shared: list[str] = []
    if "xl/sharedStrings.xml" in z.namelist():
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall("m:si", NS_XLSX):
            shared.append("".join(t.text or "" for t in si.iter(f"{{{NS_XLSX['m']}}}t")))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    relmap = {r.attrib["Id"]: r.attrib["Target"] for r in rels}
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    sheets = [
        (s.attrib["name"], relmap[s.attrib[f"{{{NS_XLSX['r']}}}id"]])
        for s in wb.find("m:sheets", NS_XLSX)
    ]
    saida: dict[str, dict[int, dict[int, str]]] = {}
    for nome, target in sheets:
        path = ("xl/" + target.lstrip("/")) if not target.startswith("/") else target.lstrip("/")
        data = ET.fromstring(z.read(path))
        rows: dict[int, dict[int, str]] = {}
        for row in data.iter(f"{{{NS_XLSX['m']}}}row"):
            rnum = int(row.attrib.get("r", "0"))
            cells: dict[int, str] = {}
            for c in row.findall("m:c", NS_XLSX):
                ref = c.attrib.get("r", "A1")
                t = c.attrib.get("t")
                v = c.find("m:v", NS_XLSX)
                isv = c.find("m:is", NS_XLSX)
                val: str | None = None
                if t == "s" and v is not None and v.text is not None:
                    val = shared[int(v.text)]
                elif t == "inlineStr" and isv is not None:
                    val = "".join(tt.text or "" for tt in isv.iter(f"{{{NS_XLSX['m']}}}t"))
                elif v is not None and v.text is not None:
                    val = v.text
                if val is not None and str(val).strip() != "":
                    cells[_col_idx(ref)] = str(val)
            if cells:
                rows[rnum] = cells
        saida[nome] = rows
    return saida


# ---------------------------------------------------------------------------
# Datas
# ---------------------------------------------------------------------------


class ErroData(ValueError):
    pass


@dataclass(frozen=True)
class BlocoData:
    inicio: date
    fim: date


def _parse_token_data(token: str, mes_padrao: int, ano_padrao: int) -> date:
    t = token.strip(" .'\"").strip()
    if not t:
        raise ErroData("data vazia")
    # 10/072026 (dd/mmyyyy)
    m = re.fullmatch(r"(\d{1,2})/(\d{2})(\d{4})", t)
    if m:
        d, mes, ano = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return _montar_data(d, mes, ano)
    # dd/mm/aaaa, dd/mm/aa, dd/mm/aaa
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{2,4})", t)
    if m:
        d, mes = int(m.group(1)), int(m.group(2))
        ano = corrigir_ano(m.group(3), ano_padrao)
        return _montar_data(d, mes, ano)
    # dd/mm (ano implícito)
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})", t)
    if m:
        return _montar_data(int(m.group(1)), int(m.group(2)), ano_padrao)
    # dd/aaaa (mês implícito)
    m = re.fullmatch(r"(\d{1,2})/(\d{4})", t)
    if m:
        return _montar_data(int(m.group(1)), mes_padrao, int(m.group(2)))
    # dd DE MES [DE AAAA]
    m = re.fullmatch(r"(\d{1,2})\s+DE\s+([A-ZÇ]+)(?:\s+DE\s+(\d{2,4}))?", t)
    if m:
        mes_nome = chave(m.group(2))
        if mes_nome in MESES_NOME:
            ano = corrigir_ano(m.group(3), ano_padrao) if m.group(3) else ano_padrao
            return _montar_data(int(m.group(1)), MESES_NOME[mes_nome], ano)
    # dd
    m = re.fullmatch(r"(\d{1,2})", t)
    if m:
        return _montar_data(int(m.group(1)), mes_padrao, ano_padrao)
    raise ErroData(f"token de data inválido: {token!r}")


def _montar_data(d: int, mes: int, ano: int) -> date:
    try:
        return date(ano, mes, d)
    except ValueError as exc:
        raise ErroData(f"data inválida: {d:02d}/{mes:02d}/{ano:04d}") from exc


def _datas_de_serial(texto: str, ano_padrao: int = MES_ANO_PADRAO) -> list[BlocoData] | None:
    s = texto.strip()
    if re.fullmatch(r"\d{5}(?:\.0+)?", s):
        n = int(float(s))
        if 44000 <= n <= 48000:
            d = excel_serial_para_data(n)
            # serial de ano claramente fora da agenda (ex.: 44986 -> 01/03/2023,
            # enquanto o processo, a aba e a montagem são de 01/03/2026): mantém
            # dia/mês e corrige o ano para o ano de referência.
            if d.year not in (ano_padrao - 1, ano_padrao, ano_padrao + 1):
                try:
                    d = date(ano_padrao, d.month, d.day)
                except ValueError:
                    d = date(ano_padrao, d.month, min(d.day, 28))
            return [BlocoData(d, d)]
        raise ErroData(f"serial fora da faixa esperada: {texto}")
    return None


def parse_data_expressao(
    bruto: object,
    mes_padrao: int = 1,
    ano_padrao: int = MES_ANO_PADRAO,
) -> list[BlocoData]:
    """Interpreta o campo DATA e devolve blocos (únicos ou intervalos)."""
    texto = limpar_celula(bruto)
    if not texto:
        raise ErroData("DATA vazia")

    serial = _datas_de_serial(texto, ano_padrao)
    if serial is not None:
        return serial

    s = texto.upper()
    s = s.replace("´", "").replace("`", "").replace("’", "'")
    s = re.sub(r"\s+", " ", s)
    # intervalos textuais
    # "ATÉ DIA 30/01/2026" -> "30/01/2026"
    s = re.sub(r"\bAT[ÉE]\s+DIA\b", " ", s)
    s = re.sub(r"\bAO DIA\b", " A ", s)
    s = re.sub(r"\bDO DIA\b", " ", s)
    s = re.sub(r"\bAT[ÉE]\b", " A ", s)
    # traços entre números/datas
    s = re.sub(r"(?<=\d)\s*[-–—]+\s*(?=\d)", " A ", s)
    s = re.sub(r"\s*[-–—]{2,}\s*", " E ", s)
    s = re.sub(r"\s*[-–—]+\s*$", "", s)
    # à/á/â como "a"
    s = re.sub(r"\s+[ÀÁÂ]\s+", " A ", s)
    s = s.strip(" .'\"")
    s = re.sub(r"^\s*(?:DE|DIA)\s+", "", s)
    s = s.strip(" .'\"")
    # lista de dias abreviada "25.26" -> "25,26"
    s = re.sub(r"(?<=\d)\.(?=\d{1,2}(?=[,;]|\s+E\s+|/|\s*$))", ",", s)
    s = s.replace(";", ",")

    partes = [p.strip() for p in re.split(r"\s*,\s*|\s+E\s+", s) if p.strip()]
    if not partes:
        raise ErroData("DATA vazia")

    # Separa tokens presos por espaço (ex.: "16/10/2026 17/10/2026")
    expandidas: list[str] = []
    for p in partes:
        if " A " in p:
            expandidas.append(p)
            continue
        toks = p.split()
        if len(toks) > 1 and all(
            re.fullmatch(r"\d{1,2}/\d{1,2}/\d{2,4}|\d{1,2}/\d{1,2}|\d{1,2}", t) for t in toks
        ):
            expandidas.extend(toks)
        else:
            expandidas.append(p)

    resultado: list[BlocoData] = []
    ctx_mes, ctx_ano = mes_padrao, ano_padrao

    for parte in reversed(expandidas):
        if " A " in parte:
            lados = [x.strip() for x in parte.split(" A ")]
            if len(lados) != 2:
                raise ErroData(f"intervalo inválido: {parte!r}")
            esq_txt, dir_txt = lados
            # o lado direito pode conter sufixo de ano/mês do contexto
            direita = _parse_token_data(dir_txt, ctx_mes, ctx_ano)
            esquerda = _parse_token_data(esq_txt, direita.month, direita.year)
            if direita < esquerda:
                raise ErroData(f"intervalo com fim anterior ao início: {parte!r}")
            if (direita - esquerda).days + 1 > MAX_DIAS_BLOCO:
                raise ErroData(f"intervalo maior que 366 dias: {parte!r}")
            resultado.append(BlocoData(esquerda, direita))
            ctx_mes, ctx_ano = direita.month, direita.year
        else:
            d = _parse_token_data(parte, ctx_mes, ctx_ano)
            resultado.append(BlocoData(d, d))
            ctx_mes, ctx_ano = d.month, d.year

    resultado.reverse()
    # remove duplicatas exatas preservando ordem
    vistos: set[tuple[date, date]] = set()
    unicos: list[BlocoData] = []
    for b in resultado:
        k = (b.inicio, b.fim)
        if k not in vistos:
            vistos.add(k)
            unicos.append(b)
    if not unicos:
        raise ErroData("DATA vazia")
    return unicos


def expandir_blocos(blocos: Iterable[BlocoData]) -> list[date]:
    datas: set[date] = set()
    for b in blocos:
        d = b.inicio
        while d <= b.fim:
            datas.add(d)
            d += timedelta(days=1)
    return sorted(datas)


def comprimir_datas(datas: Iterable[date]) -> str:
    ordenadas = sorted(set(datas))
    if not ordenadas:
        return ""
    trechos: list[str] = []
    i = 0
    while i < len(ordenadas):
        j = i
        while j + 1 < len(ordenadas) and ordenadas[j + 1] == ordenadas[j] + timedelta(days=1):
            j += 1
        # intervalos no máximo 366 dias (regra do importador)
        inicio = i
        while inicio <= j:
            fim = min(inicio + MAX_DIAS_BLOCO - 1, j)
            a, b = ordenadas[inicio], ordenadas[fim]
            if a == b:
                trechos.append(formatar_data(a))
            else:
                trechos.append(f"{formatar_data(a)} A {formatar_data(b)}")
            inicio = fim + 1
        i = j + 1
    return ", ".join(trechos)


def parse_data_hora_avulsa(
    bruto: object,
    mes_padrao: int,
    ano_padrao: int,
    eh_desmontagem: bool,
) -> tuple[datetime | None, int | None, str | None, str | None]:
    """
    Interpreta MONTAGEM/DESMONTAGEM.

    Retorna (datetime_absoluto | None, hora_simples_min | None, nota | None, erro | None).
    """
    texto = limpar_celula(bruto)
    if not texto:
        return None, None, None, None
    original = texto
    s = texto.strip().strip("'\"")

    # data/hora entre parênteses: "22/08/2026 (APÓS AS 16:00H)"
    hora_extra: int | None = None
    m_par = re.search(r"\(([^)]*)\)", s)
    if m_par:
        dentro = m_par.group(1)
        mh = re.search(r"(\d{1,2})(?::(\d{2}))?\s*H?", dentro)
        if mh and "HORA" in chave(dentro):
            hh = int(mh.group(1))
            mm = int(mh.group(2) or 0)
            if 0 <= hh <= 23 and 0 <= mm <= 59:
                hora_extra = hh * 60 + mm
        s = (s[: m_par.start()] + s[m_par.end() :]).strip()

    s = s.strip(" .'\"")
    if not s:
        return None, None, None, None

    # serial/data-hora Excel (precisa vir antes da fração: "46031.0" é
    # serial de data, não 46031 dias fracionários)
    if re.fullmatch(r"\d{5}(?:\.\d+)?", s):
        val = float(s)
        dia, minutos = excel_serial_para_datetime(val)
        if dia.year not in (ano_padrao - 1, ano_padrao, ano_padrao + 1):
            try:
                dia = date(ano_padrao, dia.month, dia.day)
            except ValueError:
                dia = date(ano_padrao, dia.month, min(dia.day, 28))
        min_final = minutos if minutos is not None else (hora_extra if hora_extra is not None else 480)
        dt = datetime.combine(dia, time(min_final // 60, min_final % 60))
        nota = f"{original} -> {formatar_data(dia)} {formatar_hora(min_final)}"
        return dt, None, nota, None

    # fração de dia (hora do Excel)
    if re.fullmatch(r"\d*\.\d+|\d+\.0+", s):
        val = float(s)
        if 0 <= val < 1:
            minutos = int(round(val * 1440))
            if minutos >= 1440:
                minutos = 1439
            return None, minutos, f"{original} -> {formatar_hora(minutos)}", None
        if val == 1.0:
            return None, 0, f"{original} -> 00:00", None
        return None, None, None, f"valor fracionário inválido: {original!r}"

    # dd/mm/aaaa HH:MM
    m = re.fullmatch(r"(\d{1,2}/\d{1,2}/\d{2,4})\s+(\d{1,2}):(\d{2})", s)
    if m:
        try:
            d = _parse_token_data(m.group(1), mes_padrao, ano_padrao)
        except ErroData as exc:
            return None, None, None, str(exc)
        hh, mm = int(m.group(2)), int(m.group(3))
        if not (0 <= hh <= 23 and 0 <= mm <= 59):
            return None, None, None, f"hora inválida: {original!r}"
        min_final = hh * 60 + mm
        return datetime.combine(d, time(hh, mm)), None, f"{original} -> {formatar_data(d)} {formatar_hora(min_final)}", None

    # faixa com ano final claramente digitado errado (ex.: 28/12/2026 A
    # 30/12/2027 para evento de 27/12/2026): tenta o mesmo dia/mês no ano inicial
    s_para_parse = s
    m_faixa = re.fullmatch(
        r"(\d{1,2}/\d{1,2}/(\d{4}))\s+(?:A|À|AT[ÉE])\s+(\d{1,2}/\d{1,2}/(\d{4}))", s
    )
    if m_faixa:
        try:
            ini = _parse_token_data(m_faixa.group(1), mes_padrao, ano_padrao)
            fim = _parse_token_data(m_faixa.group(3), mes_padrao, ano_padrao)
            if (fim - ini).days > 366 and fim.year == ini.year + 1:
                fim_corrigido = fim.replace(year=ini.year)
                if fim_corrigido >= ini:
                    s_para_parse = f"{formatar_data(ini)} A {formatar_data(fim_corrigido)}"
        except (ErroData, ValueError):
            pass

    # dd/mm/aaaa (sem hora) ou faixa dd/mm/aaaa A dd/mm/aaaa
    try:
        blocos = parse_data_expressao(s_para_parse, mes_padrao, ano_padrao)
    except ErroData:
        blocos = []

    if blocos:
        if eh_desmontagem:
            dia = max(b.fim for b in blocos)
        else:
            dia = min(b.inicio for b in blocos)
        min_final = hora_extra if hora_extra is not None else 480
        dt = datetime.combine(dia, time(min_final // 60, min_final % 60))
        return dt, None, f"{original} -> {formatar_data(dia)} {formatar_hora(min_final)}", None

    return None, None, None, f"valor inválido de {'desmontagem' if eh_desmontagem else 'montagem'}: {original!r}"


# ---------------------------------------------------------------------------
# Horário
# ---------------------------------------------------------------------------

# intervalo: (inicio_min, fim_bruto_min) — fim pode ser menor que início (vira dia seguinte)
Intervalo = tuple[int, int]


def _minutos_de_hora_texto(tok: str) -> int | None:
    t = tok.strip().upper()
    t = t.replace("H", "")
    t = t.replace("Q", "")
    t = t.replace("O", "0")
    m = re.fullmatch(r"(\d{1,2})(?::(\d{1,2}))?", t)
    if not m:
        return None
    hh = int(m.group(1))
    mm = int(m.group(2) or 0)
    if hh == 24 and mm == 0:
        return 0
    if not (0 <= hh <= 23 and 0 <= mm <= 59):
        return None
    return hh * 60 + mm


def _normalizar_texto_horario(texto: str) -> str:
    s = chave(texto)
    s = s.replace("::", ":")
    s = s.replace(";", ":")
    # letras O no lugar de zero em horários
    s = s.replace(":OO", ":00").replace(":O0", ":00").replace(":0O", ":00")
    s = re.sub(r"(?<=:)(\d)O|O(?=\d)", lambda m: (m.group(1) if m.group(1) else "") + "0", s)
    # 04:0H -> 04:00; 22:000H -> 22:00; 07:000 -> 07:00
    s = re.sub(r":(\d{2})0+(?=H|\b)", r":\1", s)
    s = re.sub(r":(\d)(?=H|\b)", r":0\1", s)
    # remove sufixo H após HH:MM
    s = re.sub(r"(\d{2}:\d{2})H\b", r"\1", s)
    # 5H / 14H -> 05:00 / 14:00 (sem confundir o H de 08:00H)
    s = re.sub(r"(?<![:0-9])(\d{1,2})H\b", lambda m: f"{int(m.group(1)):02d}:00", s)
    # separadores de intervalo (chave() remove acentos: ÀS/ÁS/ÂS/Á/A -> AS/A)
    s = re.sub(r"\s+AS\s+", " AS ", s)
    s = re.sub(r"\s+A\s+", " AS ", s)
    # limpa parênteses/observações
    s = re.sub(r"\s*\([^)]*\)", "", s).strip()
    # "15:00 20:00" -> "15:00 AS 20:00"
    if " AS " not in s:
        m = re.fullmatch(r"(\d{1,2}:\d{2})\s+(\d{1,2}:\d{2})", s)
        if m:
            s = f"{m.group(1)} AS {m.group(2)}"
    return re.sub(r"\s+", " ", s).strip()


def parse_intervalo_horario(texto: str) -> Intervalo | None:
    s = _normalizar_texto_horario(texto)
    if " AS " not in s:
        return None
    partes = [p.strip() for p in s.split(" AS ") if p.strip()]
    if len(partes) != 2:
        return None
    ini = _minutos_de_hora_texto(partes[0])
    fim = _minutos_de_hora_texto(partes[1])
    if ini is None or fim is None:
        return None
    if ini == fim:
        return None
    return (ini, fim)


def _intervalo_estendido(iv: Intervalo) -> tuple[int, int]:
    ini, fim = iv
    return (ini, fim + 1440 if fim < ini else fim)


def formatar_intervalo(iv: Intervalo) -> str:
    ini, fim = iv
    return f"{formatar_hora(ini)} AS {formatar_hora(fim)}"


def parse_horario_bruto(
    bruto: object,
    datas_ocorrencia: list[date],
    mes_padrao: int,
    ano_padrao: int,
) -> tuple[Intervalo | None, dict[date, Intervalo], list[str]]:
    """
    Devolve (intervalo_padrao, excecoes_por_data, avisos). Levanta ErroData se inválido.
    """
    texto = limpar_celula(bruto)
    if not texto:
        raise ErroData("HORARIO vazio")
    original = texto
    s = chave(texto)
    avisos: list[str] = []

    # Formato com datas explícitas: "28/08: 16:00H ÀS 20:00H, 29/08: ..."
    if re.search(r"\d{1,2}/\d{1,2}\s*:", s):
        excecoes: dict[date, Intervalo] = {}
        ano_ref = ano_padrao
        if datas_ocorrencia:
            ano_ref = datas_ocorrencia[0].year
        for m in re.finditer(
            r"(\d{1,2})/(\d{1,2})\s*:\s*(.*?)(?=(?:,\s*\d{1,2}/\d{1,2}\s*:)|$)", s
        ):
            dia, mes = int(m.group(1)), int(m.group(2))
            iv = parse_intervalo_horario(m.group(3))
            if iv is None:
                raise ErroData(f"exceção de horário inválida: {m.group(0)!r}")
            try:
                d = date(ano_ref, mes, dia)
            except ValueError as exc:
                raise ErroData(f"data inválida na exceção de horário: {m.group(1)}/{m.group(2)}") from exc
            excecoes[d] = iv
        if not excecoes:
            raise ErroData(f"horário inválido: {original!r}")
        # mantém apenas exceções cobertas por datas quando há datas conhecidas
        if datas_ocorrencia:
            fora = [d for d in excecoes if d not in set(datas_ocorrencia)]
            if fora:
                avisos.append(f"exceções fora das datas ignoradas: {', '.join(formatar_data(d) for d in fora)}")
                excecoes = {d: iv for d, iv in excecoes.items() if d in set(datas_ocorrencia)}
        if not excecoes:
            raise ErroData(f"horário inválido: {original!r}")
        return None, excecoes, avisos

    # Vários intervalos separados por E (ex.: 16H ÀS 22H E 10H ÀS 17H)
    limpo = re.sub(r"\s*\([^)]*\)", "", original).strip()
    norm_limpo = _normalizar_texto_horario(limpo)
    if re.search(r"\s+E\s+", norm_limpo):
        partes_e = [p.strip() for p in re.split(r"\s+E\s+", norm_limpo) if p.strip()]
        intervalos = [parse_intervalo_horario(p) for p in partes_e]
        if len(intervalos) >= 2 and all(iv is not None for iv in intervalos):
            if len(datas_ocorrencia) < 2:
                raise ErroData(f"horário com dois intervalos exige duas datas: {original!r}")
            primeiro = intervalos[0]
            assert primeiro is not None
            excecoes = {}
            for i, d in enumerate(datas_ocorrencia[1:], start=1):
                iv = intervalos[min(i, len(intervalos) - 1)]
                assert iv is not None
                excecoes[d] = iv
            avisos.append(f"horário com intervalos por dia interpretado sequencialmente: {original!r}")
            return primeiro, excecoes, avisos

    iv = parse_intervalo_horario(limpo)
    if iv is None:
        raise ErroData(f"horário inválido: {original!r}")
    return iv, {}, avisos


# ---------------------------------------------------------------------------
# Processo, solicitação, público, bairro, natureza, status
# ---------------------------------------------------------------------------


def normalizar_processo(bruto: object) -> tuple[str | None, list[str], list[str]]:
    """Retorna (processo_canonico | None, notas, erros)."""
    original = limpar_celula(bruto)
    notas: list[str] = []
    if not original:
        return None, notas, ["NUMERO_PROCESSO vazio"]

    # dois processos numa célula
    achados = re.findall(r"\*?\d{4,5}[./]\d{1,9}[./]\d{3,4}", original)
    if len(achados) >= 2:
        primeiro, _, _ = normalizar_processo(achados[0])
        notas.append(f"célula tinha 2 processos ({original}); adotado {achados[0]} e registrado secundário: {achados[1]}")
        if primeiro is not None:
            # acrescenta observação para preservar o segundo
            return primeiro, notas, []
        return None, notas, [f"NUMERO_PROCESSO inválido: {original!r}"]

    s = original.replace(" ", "").lstrip("*")
    # notação científica do Excel (ex.: 1.3000307332026E13)
    m = re.fullmatch(r"(\d)(?:\.(\d+))?[Ee]\+?(\d+)", s)
    if m:
        digitos = m.group(1) + (m.group(2) or "")
        exp = int(m.group(3))
        alvo = exp + 1
        if len(digitos) < alvo:
            digitos += "0" * (alvo - len(digitos))
        else:
            digitos = digitos[:alvo]
        if digitos.startswith("13000") and len(digitos) >= 13:
            prefixo = "13000"
            ano = digitos[-4:]
            meio = digitos[5:-4]
        else:
            prefixo, meio, ano = digitos[:-9], digitos[-9:-4], digitos[-4:]
        s = f"{prefixo}/{meio}/{ano}"
        notas.append(f"processo em notação científica convertido: {original} -> {s}")

    if not re.fullmatch(r"\d{1,12}[./]\d{1,9}[./\d]{0,20}", s):
        return None, notas, [f"NUMERO_PROCESSO inválido: {original!r}"]

    # trata formatos com pontos ou faltando barra
    s2 = s.replace(".", "/")
    partes = [p for p in s2.split("/") if p]
    if len(partes) == 2:
        p, b = partes
        if len(b) == 4:
            # a pode conter prefixo+meio (ex.: 1300062081/2026)
            if len(p) > 5 and p.startswith("13000"):
                partes = ["13000", p[5:], b]
            elif len(p) == 4 and p in {"1500", "2100", "1180", "1160", "1260"}:
                partes = [p, "", b]
            else:
                # 11800/42052026 -> 11800/4205/2026
                if b.endswith("2026") or b.endswith("2025") or b.endswith("2027"):
                    partes = [p, b[:-4], b[-4:]]
        elif len(b) == 8 and b[-4:] in {"2025", "2026", "2027"}:
            partes = [p, b[:-4], b[-4:]]
    if len(partes) == 3:
        p, meio, ano = partes
        if len(ano) == 3 and ano.startswith("0"):
            ano = "2" + ano
        elif ano == "202":
            ano = "2026"
        elif len(ano) == 5 and ano.startswith("202") and ano.endswith("0"):
            ano = ano[:4]
        if not (p.isdigit() and meio.isdigit() and ano.isdigit()):
            return None, notas, [f"NUMERO_PROCESSO inválido: {original!r}"]
        if not (2015 <= int(ano) <= 2035):
            return None, notas, [f"NUMERO_PROCESSO com ano inválido: {original!r}"]
        canon = f"{p}/{meio}/{ano}"
    else:
        return None, notas, [f"NUMERO_PROCESSO inválido: {original!r}"]

    if canon != original.replace(" ", "").lstrip("*"):
        notas.append(f"NUMERO_PROCESSO: {original} -> {canon}")
    return canon, notas, []


def normalizar_solicitacao(bruto: object) -> tuple[str | None, str | None]:
    original = limpar_celula(bruto)
    if not original:
        return None, "SOLICITACAO vazia"
    s = original.strip()
    # serial Excel
    if re.fullmatch(r"\d{5}(?:\.0+)?", s):
        n = int(float(s))
        if 44000 <= n <= 48000:
            return formatar_data(excel_serial_para_data(n)), f"SOLICITACAO: {original} -> {formatar_data(excel_serial_para_data(n))}"
    # notação científica 1.3072026E7 -> 13072026 -> 13/07/2026
    m = re.fullmatch(r"(\d)\.(\d+)[Ee]\+?(\d+)", s)
    if m:
        digitos = m.group(1) + m.group(2)
        exp = int(m.group(3))
        if len(digitos) < exp + 1:
            digitos += "0" * (exp + 1 - len(digitos))
        else:
            digitos = digitos[: exp + 1]
        if len(digitos) == 8:
            d, mes, ano = int(digitos[:2]), int(digitos[2:4]), int(digitos[4:])
            try:
                dt = date(ano, mes, d)
                return formatar_data(dt), f"SOLICITACAO: {original} -> {formatar_data(dt)}"
            except ValueError:
                pass
    # 14/01/02/026 -> 14/01/2026 (segmento extra antes do ano)
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{1,2})/(\d{2,3})", s)
    if m:
        d, mes, _extra, ano_txt = int(m.group(1)), int(m.group(2)), m.group(3), m.group(4)
        ano = corrigir_ano(ano_txt)
        try:
            dt = date(ano, mes, d)
            return formatar_data(dt), f"SOLICITACAO: {original} -> {formatar_data(dt)}"
        except ValueError:
            pass
    # 10/072026 ou 28/072026
    m = re.fullmatch(r"(\d{1,2})/(\d{2})(\d{4})", s)
    if m:
        d, mes, ano = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            dt = date(ano, mes, d)
            return formatar_data(dt), f"SOLICITACAO: {original} -> {formatar_data(dt)}"
        except ValueError:
            pass
    # datas normais
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{2,4})", s)
    if m:
        d, mes, mes_note = int(m.group(1)), int(m.group(2)), None
        if mes == 0:
            mes = 1
            mes_note = f" (mês 0 corrigido para 01 em {original})"
        ano = corrigir_ano(m.group(3))
        try:
            dt = date(ano, mes, d)
            return formatar_data(dt), (f"SOLICITACAO: {original} -> {formatar_data(dt)}{mes_note}" if formatar_data(dt) != s else None)
        except ValueError:
            pass
    return None, f"SOLICITACAO inválida: {original!r}"


def parece_publico(texto: str) -> bool:
    up = chave(texto)
    return bool(re.search(r"\d", up) and re.search(r"PESSOAS?|PESSOAS?/DIA|PESOOAS|PÉSSOAS|MIL", up))


def parse_publico(bruto: object) -> tuple[int | None, str | None]:
    """Converte PUBLICO_ESTIMADO em inteiro. Retorna (valor, ajuste/erro)."""
    original = limpar_celula(bruto)
    if not original:
        return None, "PUBLICO_ESTIMADO vazio"
    s = chave(original)
    # números simples/decimais (inclusive .0)
    if re.fullmatch(r"\d+(?:[.,]\d+)?", s):
        if "." in s:
            inteiro_txt, dec = s.split(".", 1)
            if len(inteiro_txt) >= 2 and dec.isdigit():
                # pode ser milhar com ponto (ex.: 150.0 é decimal; 1.200 é milhar)
                if len(dec) == 3:
                    val = int(inteiro_txt + dec)
                    if 40000 <= val <= 50000:
                        return None, f"PUBLICO_ESTIMADO parece serial/data: {original!r}"
                    return val, f"PUBLICO_ESTIMADO: {original} -> {val}"
                if int(float(s)) >= 40000:
                    return None, f"PUBLICO_ESTIMADO parece serial/data: {original!r}"
                val = int(float(s))
                return val, (f"PUBLICO_ESTIMADO: {original} -> {val}" if str(val) != original else None)
        val = int(s)
        if 40000 <= val <= 50000:
            return None, f"PUBLICO_ESTIMADO parece serial/data: {original!r}"
        return val, None

    # remove sufixo /DIA
    s2 = s.replace("/DIA", "").strip()
    m = re.search(r"(\d[\d.,]*)\s*(MIL)?\s*(?:PESSOAS?|PESOOAS|PESSOAS?|PESSOA)?", s2)
    if not m:
        return None, f"PUBLICO_ESTIMADO não numérico: {original!r}"
    num_txt = m.group(1).strip(".,")
    tem_mil = bool(m.group(2))
    # normaliza número: "1.2000" (erro de digitação) -> 1200; milhares com ponto
    if "." in num_txt:
        partes = [p for p in num_txt.split(".") if p]
        if all(len(p) == 3 for p in partes[1:]):
            num = int("".join(partes))
        else:
            # ex.: 1.2000 -> trata como 1.200 (remove zeros extras no fim do grupo)
            if re.fullmatch(r"\d\.\d{4,}", num_txt):
                base, resto = num_txt.split(".")
                # ex.: 1.2000 -> remove zeros extras do grupo final até 3 dígitos
                while len(resto) > 3 and resto.endswith("0"):
                    resto = resto[:-1]
                if len(resto) == 3:
                    num = int(base + resto)
                else:
                    try:
                        num = int(float(num_txt))
                    except ValueError:
                        return None, f"PUBLICO_ESTIMADO inválido: {original!r}"
            else:
                try:
                    num = int(float(num_txt.replace(",", ".")))
                except ValueError:
                    return None, f"PUBLICO_ESTIMADO inválido: {original!r}"
    else:
        try:
            num = int(num_txt)
        except ValueError:
            return None, f"PUBLICO_ESTIMADO inválido: {original!r}"
    if tem_mil:
        # "1.000 MIL", "5.000 MIL", "10.000 MIL" -> MIL redundante quando o número já é >= 1000
        if num >= 1000:
            val = num
        else:
            val = num * 1000
    else:
        val = num
    if val < 0:
        return None, f"PUBLICO_ESTIMADO inválido: {original!r}"
    ajuste = f"PUBLICO_ESTIMADO: {original} -> {val}"
    return val, ajuste


def _base_bairro(k: str) -> str | None:
    """Resolve uma chave simples (sem compostos) para grafia canônica."""
    if not k:
        return None
    if k in BAIRRO_ALIASES:
        return BAIRRO_ALIASES[k]
    if k in BAIRROS:
        return BAIRROS[k]
    # remove sufixo numérico/romano (ex.: CLIMA BOM II, JARDIM PETROPOLIS 1, BENEDITO BENTES II)
    m = re.fullmatch(r"(.+?)\s+(?:I{1,3}|IV|\d{1,2})(?:\s*[/,-]\s*(?:I{1,3}|IV|\d{1,2}))*", k)
    if m:
        base = m.group(1).strip()
        if base in BAIRRO_ALIASES:
            return BAIRRO_ALIASES[base]
        if base in BAIRROS:
            return BAIRROS[base]
    # BENEDITO BENTES 1/2/I/II
    if k.startswith("BENEDITO BENTES "):
        return "BENEDITO BENTES"
    if k.startswith("JARDIM PETROPOLIS"):
        return "JARDIM PETRÓPOLIS"
    if k.startswith("CLIMA BOM"):
        return "CLIMA BOM"
    return None


def normalizar_bairro(bruto: object) -> tuple[str | None, str | None]:
    original = limpar_celula(bruto)
    if not original:
        return None, None
    s = chave(original)
    direto = _base_bairro(s)
    if direto:
        return direto, (f"BAIRRO: {original} -> {direto}" if direto != original.upper() else None)

    # compostos: separa por -, /, ,, ;, E, parênteses e escolhe o primeiro conhecido
    segmentos = [
        seg.strip(" ()")
        for seg in re.split(r"\s*[-,/;]\s*|\s+E\s+|\(|\)", s)
        if seg.strip(" ()")
    ]
    # também tenta pedaços com " - " preservados? já separados
    for seg in segmentos:
        res = _base_bairro(seg.strip())
        if res:
            return res, f"BAIRRO: {original} -> {res}"
    # tenta remover parênteses: "GRACILIANO RAMOS (CIDADE UNIVERSITARIA)"
    # e outros nomes reais fora do catálogo: mantém em caixa alta
    normalizado = re.sub(r"\s+", " ", original).strip().upper()
    ajuste = f"BAIRRO (fora do catálogo): {original} -> {normalizado}" if normalizado != original else None
    return normalizado, ajuste


def normalizar_natureza(bruto: object) -> tuple[str, bool, str | None]:
    original = limpar_celula(bruto)
    if not original:
        return "OUTROS", False, None
    k = chave(original)
    if k in NATUREZAS:
        canon = NATUREZAS[k]
        return canon, True, (f"NATUREZA: {original} -> {canon}" if canon != original.upper() else None)
    if k in NATUREZA_ALIASES:
        canon = NATUREZA_ALIASES[k]
        return canon, True, f"NATUREZA: {original} -> {canon}"
    # pessoas no campo natureza: será tratado como público; natureza cai para OUTROS
    if re.search(r"PESSOAS?", k):
        return "OUTROS", False, f"NATUREZA com público deslocado ({original}) -> OUTROS"
    return "OUTROS", False, f"NATUREZA desconhecida ({original}) -> OUTROS"


def normalizar_status(bruto: object) -> tuple[str, bool, str | None]:
    original = limpar_celula(bruto)
    if not original:
        return "Pendente", False, None
    k = chave(original)
    if k in STATUS_VALIDOS:
        canon = STATUS_VALIDOS[k]
        ajuste = f"STATUS: {original} -> {canon}" if canon != original else None
        return canon, True, ajuste
    return "Pendente", False, f"STATUS inválido/vazio ({original}) -> Pendente"


# ---------------------------------------------------------------------------
# Linhas
# ---------------------------------------------------------------------------


@dataclass
class LinhaNormalizada:
    sheet: str
    row: int
    raw: dict[str, str]
    processo: str | None = None
    notas_processo: list[str] = field(default_factory=list)
    solicitacao: str | None = None
    nome: str = ""
    responsavel: str = ""
    endereco: str = ""
    bairro: str | None = None
    datas: list[date] = field(default_factory=list)
    ocorrencias: dict[date, Intervalo] = field(default_factory=dict)
    horario_padrao: Intervalo | None = None
    horario_excecoes: dict[date, Intervalo] = field(default_factory=dict)
    montagem_dt: datetime | None = None
    montagem_hora: int | None = None
    desmontagem_dt: datetime | None = None
    desmontagem_hora: int | None = None
    publico: int | None = None
    natureza: str = "OUTROS"
    natureza_explicita: bool = False
    status: str = "Pendente"
    status_explicito: bool = False
    ajustes: list[str] = field(default_factory=list)
    erros: list[str] = field(default_factory=list)
    notas: list[str] = field(default_factory=list)

    @property
    def score(self) -> float:
        pontos = 0.0
        if self.processo:
            pontos += 1
        if self.solicitacao:
            pontos += 1
        if self.nome:
            pontos += 1
        if self.responsavel:
            pontos += 1
        if self.endereco:
            pontos += 1
        if self.bairro:
            pontos += 1
        if self.datas:
            pontos += 1
        if self.horario_padrao is not None or self.horario_excecoes:
            pontos += 1
        if self.publico is not None:
            pontos += 1
        if self.natureza_explicita:
            pontos += 0.5
        if self.status_explicito:
            pontos += 0.5
        pontos += SHEET_ORDEM.get(self.sheet, 0) / 1000.0
        return pontos


def _eh_serial_data(texto: str) -> bool:
    s = texto.strip()
    if not re.fullmatch(r"\d{5}(?:\.\d+)?", s):
        return False
    return 44000 <= float(s) <= 48000


def _eh_intervalo_horario(texto: str) -> bool:
    return parse_intervalo_horario(texto) is not None


def preparar_linha(
    sheet: str,
    row_num: int,
    raw: dict[str, str],
    mes_aba: int,
) -> LinhaNormalizada:
    ln = LinhaNormalizada(sheet=sheet, row=row_num, raw=dict(raw))
    ajustes = ln.ajustes
    erros = ln.erros

    # ---- cópia mutável dos campos para reparos de colunas trocadas ----
    f = {k: limpar_celula(v) for k, v in raw.items()}
    for k in ("processo", "solicitacao", "nome", "responsavel", "endereco", "bairro", "montagem", "data", "horario", "desmontagem", "publico", "natureza", "status"):
        f.setdefault(k, "")

    # 1) processo
    proc, notas_p, errs_p = normalizar_processo(f["processo"])
    ln.processo = proc
    ln.notas_processo.extend(notas_p)
    if errs_p:
        erros.extend(errs_p)
    elif proc and notas_p:
        ajustes.extend(notas_p)

    # 2) reparos de colunas trocadas (natureza x público, desmontagem x público/intervalo)
    # natureza com "N PESSOAS" e público com palavra de natureza
    nat_txt, pub_txt = f["natureza"], f["publico"]
    if re.search(r"PESSOAS?", chave(nat_txt)) and chave(pub_txt) in NATUREZAS or (
        re.search(r"PESSOAS?", chave(nat_txt)) and chave(pub_txt) in NATUREZA_ALIASES
    ):
        f["natureza"], f["publico"] = pub_txt, nat_txt
        ajustes.append(f"troca NATUREZA/PUBLICO_ESTIMADO ({nat_txt} x {pub_txt})")

    # público com serial/data e desmontagem com público
    if _eh_serial_data(f["publico"]):
        if parece_publico(f["desmontagem"]):
            antigo_pub, antigo_desm = f["publico"], f["desmontagem"]
            f["publico"], f["desmontagem"] = antigo_desm, antigo_pub
            ajustes.append(f"troca PUBLICO_ESTIMADO/DESMONTAGEM ({antigo_pub} x {antigo_desm})")
        else:
            # público preenchido com data por engano: tenta o desmontagem se for público
            if parece_publico(f["desmontagem"]):
                f["publico"] = f["desmontagem"]
                f["desmontagem"] = ""
                ajustes.append("público movido de DESMONTAGEM")

    if parece_publico(f["desmontagem"]):
        if not f["publico"] or not re.search(r"\d", chave(f["publico"])):
            f["publico"] = f["desmontagem"]
            ajustes.append(f"PUBLICO_ESTIMADO movido de DESMONTAGEM: {f['desmontagem']}")
        f["desmontagem"] = ""

    # desmontagem com intervalo de horário
    if _eh_intervalo_horario(f["desmontagem"]):
        if not f["horario"] or not _eh_intervalo_horario(f["horario"]):
            f["horario"] = f["desmontagem"]
            ajustes.append(f"HORARIO movido de DESMONTAGEM: {f['desmontagem']}")
        f["desmontagem"] = ""

    # horário com serial/data e desmontagem com intervalo
    if _eh_serial_data(f["horario"]) and _eh_intervalo_horario(f["desmontagem"]):
        f["horario"], f["desmontagem"] = f["desmontagem"], ""
        ajustes.append("HORARIO/DESMONTAGEM trocados")

    # público com texto de natureza (RELIGIOSO) e natureza vazia -> natureza
    if chave(f["publico"]) in NATUREZAS or chave(f["publico"]) in NATUREZA_ALIASES:
        if not f["natureza"]:
            f["natureza"] = f["publico"]
            f["publico"] = ""
            ajustes.append(f"NATUREZA movida de PUBLICO_ESTIMADO: {f['natureza']}")

    # 3) solicitação
    sol, sol_aj = normalizar_solicitacao(f["solicitacao"])
    ln.solicitacao = sol
    if sol_aj and sol:
        ajustes.append(sol_aj)
    elif sol_aj and not sol:
        erros.append(sol_aj)

    # 4) textos
    ln.nome = re.sub(r"\s+", " ", f["nome"]).strip().upper()
    ln.responsavel = re.sub(r"\s+", " ", f["responsavel"]).strip().upper()
    ln.endereco = re.sub(r"\s+", " ", f["endereco"]).strip().upper()
    if not ln.nome:
        erros.append("NOME_EVENTO vazio")
    if not ln.responsavel:
        erros.append("RESPONSAVEL vazio")
    if not ln.endereco:
        erros.append("ENDERECO vazio")

    # 5) data
    blocos: list[BlocoData] = []
    try:
        blocos = parse_data_expressao(f["data"], mes_aba, MES_ANO_PADRAO)
        ln.datas = expandir_blocos(blocos)
        texto_data = comprimir_datas(ln.datas)
        if texto_data != limpar_celula(f["data"]):
            ajustes.append(f"DATA: {limpar_celula(f['data'])} -> {texto_data}")
    except ErroData as exc:
        erros.append(f"DATA inválida: {exc}")

    mes_data_padrao = ln.datas[0].month if ln.datas else mes_aba
    ano_data_padrao = ln.datas[0].year if ln.datas else MES_ANO_PADRAO

    # 6) horário
    try:
        padrao, excecoes, avisos_h = parse_horario_bruto(
            f["horario"], ln.datas, mes_aba, MES_ANO_PADRAO
        )
        ln.horario_padrao = padrao
        ln.horario_excecoes = excecoes
        if avisos_h:
            ln.notas.extend(avisos_h)
        ajustes.extend(avisos_h)
        # monta ocorrências
        if ln.horario_padrao is not None or excecoes:
            if padrao is None:
                # só exceções: usa o mais comum como padrão para cobrir todas as datas
                contagem = Counter(excecoes.values())
                if contagem:
                    padrao_escolhido = contagem.most_common(1)[0][0]
                    ln.horario_padrao = padrao_escolhido
            if ln.datas:
                for d in ln.datas:
                    iv = excecoes.get(d, ln.horario_padrao)
                    if iv is not None:
                        ln.ocorrencias[d] = iv
                if len(ln.ocorrencias) < len(ln.datas):
                    # exceções não cobrem alguma data e não há padrão
                    erros.append("HORARIO sem padrão para todas as datas")
        texto_h = formatar_horario_consolidado(ln.ocorrencias) if ln.ocorrencias else ""
        if texto_h and texto_h != limpar_celula(f["horario"]):
            ajustes.append(f"HORARIO: {limpar_celula(f['horario'])} -> {texto_h}")
    except ErroData as exc:
        erros.append(str(exc))

    # 7) público
    pub, pub_aj = parse_publico(f["publico"])
    ln.publico = pub
    if pub_aj and pub is not None:
        ajustes.append(pub_aj)
    elif pub_aj and pub is None:
        erros.append(pub_aj)

    # 8) natureza
    nat, nat_exp, nat_aj = normalizar_natureza(f["natureza"])
    ln.natureza = nat
    ln.natureza_explicita = nat_exp
    if nat_aj:
        ajustes.append(nat_aj)

    # 9) status
    st, st_exp, st_aj = normalizar_status(f["status"])
    ln.status = st
    ln.status_explicito = st_exp
    if st_aj:
        ajustes.append(st_aj)

    # 10) bairro
    bairro, bairro_aj = normalizar_bairro(f["bairro"])
    ln.bairro = bairro
    if bairro_aj:
        ajustes.append(bairro_aj)
    if not bairro:
        erros.append("BAIRRO vazio")

    # 11) montagem / desmontagem
    try:
        m_dt, m_hora, m_nota, m_err = parse_data_hora_avulsa(
            f["montagem"], mes_data_padrao, ano_data_padrao, eh_desmontagem=False
        )
        ln.montagem_dt, ln.montagem_hora = m_dt, m_hora
        if m_nota:
            ajustes.append(f"MONTAGEM: {m_nota}")
        if m_err:
            ln.notas.append(f"MONTAGEM inválida descartada: {m_err}")
            ajustes.append(f"MONTAGEM descartada ({limpar_celula(f['montagem'])})")
    except Exception as exc:  # pragma: no cover - proteção
        ln.notas.append(f"MONTAGEM inválida descartada: {exc}")
        ajustes.append(f"MONTAGEM descartada ({limpar_celula(f['montagem'])})")

    try:
        d_dt, d_hora, d_nota, d_err = parse_data_hora_avulsa(
            f["desmontagem"], mes_data_padrao, ano_data_padrao, eh_desmontagem=True
        )
        ln.desmontagem_dt, ln.desmontagem_hora = d_dt, d_hora
        if d_nota:
            ajustes.append(f"DESMONTAGEM: {d_nota}")
        if d_err:
            ln.notas.append(f"DESMONTAGEM inválida descartada: {d_err}")
            ajustes.append(f"DESMONTAGEM descartada ({limpar_celula(f['desmontagem'])})")
    except Exception as exc:  # pragma: no cover
        ln.notas.append(f"DESMONTAGEM inválida descartada: {exc}")
        ajustes.append(f"DESMONTAGEM descartada ({limpar_celula(f['desmontagem'])})")

    return ln


def formatar_horario_consolidado(ocorrencias: dict[date, Intervalo]) -> str:
    """Gera HORARIO padrão + exceções a partir do mapa data -> intervalo."""
    if not ocorrencias:
        return ""
    contagem = Counter(ocorrencias.values())
    # empate: usa o intervalo da data mais antiga
    data_mais_antiga = min(ocorrencias)
    padrao = contagem.most_common(1)[0][0]
    empates = [iv for iv, c in contagem.items() if c == contagem[padrao]]
    if len(empates) > 1:
        padrao = ocorrencias[data_mais_antiga]
    datas_exc = sorted(d for d, iv in ocorrencias.items() if iv != padrao)
    if not datas_exc:
        return formatar_intervalo(padrao)
    trechos = [formatar_intervalo(padrao)]
    por_iv: dict[Intervalo, list[date]] = defaultdict(list)
    for d in datas_exc:
        por_iv[ocorrencias[d]].append(d)
    for iv in sorted(por_iv, key=lambda x: min(por_iv[x])):
        datas_iv = sorted(por_iv[iv])
        # agrupa dias consecutivos em faixas
        i = 0
        while i < len(datas_iv):
            j = i
            while j + 1 < len(datas_iv) and datas_iv[j + 1] == datas_iv[j] + timedelta(days=1):
                j += 1
            a, b = datas_iv[i], datas_iv[j]
            if a == b:
                alvo = formatar_data(a)
            else:
                alvo = f"{formatar_data(a)} A {formatar_data(b)}"
            trechos.append(f"{alvo}: {formatar_intervalo(iv)}")
            i = j + 1
    return "; ".join(trechos)


# ---------------------------------------------------------------------------
# Agrupamento / consolidação por processo
# ---------------------------------------------------------------------------


STOP_TOKENS = {
    "DE", "DO", "DA", "DOS", "DAS", "E", "NA", "NO", "EM", "A", "O", "AS", "OS",
    "UM", "UMA", "PARA", "COM", "AO", "AOS", "NA", "PELO", "PELA", "2025", "2026", "2027",
}


def tokens_nome(nome: str) -> set[str]:
    k = chave(nome)
    k = k.replace("º", "").replace("ª", "")
    toks = re.findall(r"[A-Z0-9]+", k)
    return {t for t in toks if t not in STOP_TOKENS and not re.fullmatch(r"\d+", t)}


def nomes_parecidos(a: str, b: str) -> bool:
    ka, kb = chave(a), chave(b)
    if not ka or not kb:
        return ka == kb
    if ka == kb:
        return True
    if ka in kb or kb in ka:
        return min(len(ka), len(kb)) >= 8
    ta, tb = tokens_nome(a), tokens_nome(b)
    if not ta or not tb:
        return False
    inter = ta & tb
    if not inter:
        return False
    jacc = len(inter) / len(ta | tb)
    if jacc >= 0.5:
        return True
    if ta <= tb or tb <= ta:
        return True
    # primeira palavra igual + outra palavra com radical comum (ex.: VIRTUOSAS EMPREENDEDORAS x VIRTUOSAS EMPREENDENDO)
    lista_a = sorted(ta, key=lambda x: (len(x), x))
    lista_b = sorted(tb, key=lambda x: (len(x), x))
    primeiro_a = chave(a).split()[0] if chave(a).split() else ""
    primeiro_b = chave(b).split()[0] if chave(b).split() else ""
    if primeiro_a and primeiro_a == primeiro_b:
        for x in ta:
            for y in tb:
                minlen = min(len(x), len(y))
                if minlen >= 6 and (x.startswith(y) or y.startswith(x)):
                    return True
    return False


def bairros_compativeis(a: str | None, b: str | None) -> bool:
    if not a or not b:
        return True
    return chave(a) == chave(b)


def intervalos_compativeis(la: LinhaNormalizada, lb: LinhaNormalizada) -> bool:
    if not la.horario_padrao or not lb.horario_padrao:
        return True
    return la.horario_padrao == lb.horario_padrao


def agrupar_em_clusters(linhas: list[LinhaNormalizada]) -> list[list[LinhaNormalizada]]:
    n = len(linhas)
    pai = list(range(n))

    def find(x: int) -> int:
        while pai[x] != x:
            pai[x] = pai[pai[x]]
            x = pai[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            pai[rb] = ra

    for i in range(n):
        la = linhas[i]
        for j in range(i + 1, n):
            lb = linhas[j]
            mesmo_nome = nomes_parecidos(la.nome, lb.nome)
            datas_a, datas_b = set(la.datas), set(lb.datas)
            mesma_ocorrencia = bool(datas_a & datas_b)
            mesmo_horario = la.horario_padrao is not None and la.horario_padrao == lb.horario_padrao
            bairro_ok = bairros_compativeis(la.bairro, lb.bairro)
            if mesmo_nome:
                # nomes muito diferentes para o mesmo processo sem datas em comum
                # e sem mesmo horário/bairro são tratados como eventos distintos
                if mesma_ocorrencia or (not datas_a and not datas_b):
                    union(i, j)
                elif mesmo_horario and bairro_ok:
                    union(i, j)
                elif la.bairro and lb.bairro and chave(la.bairro) == chave(lb.bairro) and la.publico == lb.publico:
                    union(i, j)
                elif nomes_contidos_fortes(la.nome, lb.nome):
                    union(i, j)
            elif mesma_ocorrencia and mesmo_horario and bairro_ok:
                union(i, j)
    grupos: dict[int, list[LinhaNormalizada]] = defaultdict(list)
    for idx, ln in enumerate(linhas):
        grupos[find(idx)].append(ln)
    return list(grupos.values())


def nomes_contidos_fortes(a: str, b: str) -> bool:
    ka, kb = chave(a), chave(b)
    if not ka or not kb:
        return False
    return (ka in kb or kb in ka) and min(len(ka), len(kb)) >= 12


def escolher_representante(linhas: list[LinhaNormalizada]) -> LinhaNormalizada:
    return max(linhas, key=lambda ln: (ln.score, -ln.row))


def resolver_montagem_desmontagem(
    linhas_cluster: list[LinhaNormalizada],
    linhas_grupo: list[LinhaNormalizada],
    ocorrencias: dict[date, Intervalo],
) -> tuple[str, str, list[str]]:
    """Retorna (montagem_texto, desmontagem_texto, avisos)."""
    avisos: list[str] = []
    if not ocorrencias:
        return "", "", avisos
    datas = sorted(ocorrencias)
    primeira_data = datas[0]
    ultima_data = datas[-1]
    ini_min, fim_ext = _intervalo_estendido(ocorrencias[primeira_data])
    inicio_primeira = datetime.combine(primeira_data, time(0, 0)) + timedelta(minutes=ini_min)
    ini_ult, fim_ext_ult = _intervalo_estendido(ocorrencias[ultima_data])
    fim_ultima = datetime.combine(ultima_data, time(0, 0)) + timedelta(minutes=fim_ext_ult)

    candidatas_m: list[datetime] = []
    candidatas_d: list[datetime] = []
    fontes = linhas_cluster if any(
        ln.montagem_dt or ln.montagem_hora or ln.desmontagem_dt or ln.desmontagem_hora
        for ln in linhas_cluster
    ) else linhas_grupo

    for ln in fontes:
        if ln.montagem_dt is not None:
            if ln.montagem_dt <= inicio_primeira:
                candidatas_m.append(ln.montagem_dt)
            else:
                avisos.append(f"montagem inválida descartada ({formatar_data(ln.montagem_dt.date())} {formatar_hora(ln.montagem_dt.hour*60+ln.montagem_dt.minute)})")
        if ln.montagem_hora is not None:
            min_h = ln.montagem_hora
            d = primeira_data if min_h <= ini_min else primeira_data - timedelta(days=1)
            dt = datetime.combine(d, time(0, 0)) + timedelta(minutes=min_h)
            if dt <= inicio_primeira:
                candidatas_m.append(dt)
        if ln.desmontagem_dt is not None:
            if ln.desmontagem_dt >= fim_ultima:
                candidatas_d.append(ln.desmontagem_dt)
            else:
                avisos.append(f"desmontagem inválida descartada ({formatar_data(ln.desmontagem_dt.date())} {formatar_hora(ln.desmontagem_dt.hour*60+ln.desmontagem_dt.minute)})")
        if ln.desmontagem_hora is not None:
            min_h = ln.desmontagem_hora
            fim_dia = fim_ext_ult % 1440
            d = ultima_data if fim_dia <= min_h else ultima_data + timedelta(days=1)
            dt = datetime.combine(d, time(0, 0)) + timedelta(minutes=min_h)
            if dt >= fim_ultima:
                candidatas_d.append(dt)

    m_txt = ""
    d_txt = ""
    if candidatas_m:
        dt = min(candidatas_m)
        m_txt = f"{formatar_data(dt.date())} {formatar_hora(dt.hour * 60 + dt.minute)}"
    if candidatas_d:
        dt = max(candidatas_d)
        d_txt = f"{formatar_data(dt.date())} {formatar_hora(dt.hour * 60 + dt.minute)}"
    return m_txt, d_txt, avisos


def montar_registro_consolidado(
    linhas_grupo: list[LinhaNormalizada],
    clusters: list[list[LinhaNormalizada]],
) -> tuple[list[str] | None, dict[str, str | None] | None, list[str], dict[int, tuple[str, str]]]:
    """
    Consolida um processo. Retorna:
      (campos_csv ou None, resultados_por_id_linha, motivos, ...).
    """
    # escolhe cluster principal
    def score_cluster(cl: list[LinhaNormalizada]) -> tuple[float, int, int]:
        return (max(ln.score for ln in cl), len(cl), max(SHEET_ORDEM.get(ln.sheet, 0) for ln in cl))

    cluster_principal = max(clusters, key=score_cluster)
    # linha representante: maior score; desempate por aba mais recente e ordem
    rep = escolher_representante(cluster_principal)

    resultados: dict[int, tuple[str, str]] = {}
    motivos: list[str] = []

    def key_ln(ln: LinhaNormalizada) -> int:
        return id(ln)

    # ordena todas as linhas para fallback de campos
    todas_ordenadas = sorted(linhas_grupo, key=lambda x: (-x.score, -SHEET_ORDEM.get(x.sheet, 0), x.row))
    principal_ordenadas = sorted(cluster_principal, key=lambda x: (-x.score, -SHEET_ORDEM.get(x.sheet, 0), x.row))

    def primeiro_valido(campo: str, lista: list[LinhaNormalizada]):
        for x in lista:
            v = getattr(x, campo)
            if isinstance(v, bool):
                if v and getattr(x, campo):
                    return getattr(x, campo)
            elif v:
                return v
        return None

    # valores escalares (prioriza cluster principal, depois demais para preencher lacunas)
    solicitacao = primeiro_valido("solicitacao", principal_ordenadas + todas_ordenadas)
    nome = rep.nome or primeiro_valido("nome", todas_ordenadas) or ""
    responsavel = rep.responsavel or primeiro_valido("responsavel", todas_ordenadas) or ""
    endereco = rep.endereco or primeiro_valido("endereco", todas_ordenadas) or ""
    bairro = rep.bairro or primeiro_valido("bairro", todas_ordenadas)

    # natureza: explícita do representante; se não explícita, tenta explícita no grupo
    natureza = rep.natureza
    natureza_exp = rep.natureza_explicita
    if not natureza_exp:
        for x in principal_ordenadas + todas_ordenadas:
            if x.natureza_explicita and x.natureza != "OUTROS":
                natureza = x.natureza
                natureza_exp = True
                break
            if x.natureza_explicita and not natureza_exp:
                natureza = x.natureza
                natureza_exp = True
    # status
    status = rep.status
    status_exp = rep.status_explicito
    if not status_exp:
        for x in principal_ordenadas + todas_ordenadas:
            if x.status_explicito:
                status = x.status
                status_exp = True
                break
    # público
    publico = rep.publico
    if publico is None:
        for x in principal_ordenadas + todas_ordenadas:
            if x.publico is not None:
                publico = x.publico
                break

    # ocorrências: linhas do cluster principal (completando horário por fallback)
    fallback_iv: Intervalo | None = rep.horario_padrao
    if fallback_iv is None:
        for x in principal_ordenadas + todas_ordenadas:
            if x.horario_padrao is not None:
                fallback_iv = x.horario_padrao
                break
    ocorrencias: dict[date, Intervalo] = {}
    for x in principal_ordenadas:
        if not x.datas:
            continue
        for d in x.datas:
            if d in ocorrencias:
                continue
            iv = x.ocorrencias.get(d) or x.horario_excecoes.get(d) or x.horario_padrao or fallback_iv
            if iv is not None:
                ocorrencias[d] = iv
    datas_origem_principal = set(ocorrencias)
    if not ocorrencias:
        # caso raro: cluster principal sem datas; tenta outras linhas do processo
        for x in todas_ordenadas:
            if not x.datas:
                continue
            for d in x.datas:
                iv = x.ocorrencias.get(d) or x.horario_padrao or fallback_iv
                if iv is not None:
                    ocorrencias[d] = iv
            if ocorrencias:
                motivos.append(f"datas completadas a partir de outra linha do processo ({x.sheet} {x.row})")
                break

    # bairro derivado do endereço, se ainda vazio
    if not bairro and endereco:
        end_chave = chave(endereco)
        # endereços/equipamentos públicos conhecidos da planilha, conferidos em
        # fontes oficiais/CEP (ver relatório): usados só quando a célula BAIRRO
        # veio vazia.
        mapa_endereco = (
            ("GERMANO LOPES CORDEIRO", "GRUTA DE LOURDES"),
            ("RUA SOL NASCENTE", "BOM PARTO"),
            ("MACEIO SHOPPING", "MANGABEIRAS"),
            ("PARQUE SHOPPING", "CRUZ DAS ALMAS"),
        )
        for trecho, bdisp in mapa_endereco:
            if trecho in end_chave:
                bairro = bdisp
                motivos.append(f"BAIRRO derivado de ENDERECO ({trecho}): {bdisp}")
                break
        if not bairro:
            for bkey, bdisp in BAIRROS.items():
                if re.search(rf"\b{re.escape(bkey)}\b", end_chave):
                    bairro = bdisp
                    motivos.append(f"BAIRRO derivado de ENDERECO: {bdisp}")
                    break

    if not bairro:
        for x in todas_ordenadas:
            if x.bairro:
                bairro = x.bairro
                break

    # montagem/desmontagem
    montagem_txt, desmontagem_txt, avisos_md = resolver_montagem_desmontagem(
        cluster_principal, linhas_grupo, ocorrencias
    )

    faltantes: list[str] = []
    if not nome:
        faltantes.append("NOME_EVENTO")
    if not solicitacao:
        faltantes.append("SOLICITACAO")
    if not responsavel:
        faltantes.append("RESPONSAVEL")
    if not endereco:
        faltantes.append("ENDERECO")
    if not bairro:
        faltantes.append("BAIRRO")
    if not ocorrencias:
        faltantes.append("DATA")
    if publico is None:
        faltantes.append("PUBLICO_ESTIMADO")
    if not natureza:
        faltantes.append("NATUREZA")
    if not status:
        faltantes.append("STATUS")
    if rep.processo is None:
        faltantes.append("NUMERO_PROCESSO")

    if faltantes:
        # TODAS as linhas do processo são descartadas
        motivo = "Campos obrigatórios ausentes/inválidos: " + ", ".join(faltantes)
        for x in linhas_grupo:
            resultados[key_ln(x)] = ("DESCARTADO", motivo)
        return None, None, [motivo], resultados

    # monta campos finais
    data_txt = comprimir_datas(ocorrencias.keys())
    horario_txt = formatar_horario_consolidado(ocorrencias)
    observacoes_partes: list[str] = []
    for x in principal_ordenadas:
        for nota in x.notas_processo:
            if "secundário" in nota or "2 processos" in nota:
                msec = re.search(r"secundário:\s*(\S+)", nota)
                if msec:
                    observacoes_partes.append(f"PROCESSO_SECUNDARIO={msec.group(1)}")
    observacoes = "; ".join(dict.fromkeys(observacoes_partes))

    campos: dict[str, str | None] = {
        "NUMERO_PROCESSO": rep.processo,
        "SOLICITACAO": solicitacao,
        "NOME_EVENTO": nome,
        "RESPONSAVEL": responsavel,
        "ENDERECO": endereco,
        "BAIRRO": bairro,
        "MONTAGEM": montagem_txt,
        "DATA": data_txt,
        "HORARIO": horario_txt,
        "DESMONTAGEM": desmontagem_txt,
        "NATUREZA": natureza,
        "PUBLICO_ESTIMADO": str(publico) if publico is not None else None,
        "STATUS": status,
        "OBSERVACOES": observacoes,
    }

    # marca resultados das linhas
    extras_relatorio = list(dict.fromkeys(motivos + avisos_md))
    if extras_relatorio and hasattr(rep, "ajustes"):
        rep.ajustes.extend(extras_relatorio)
    principal_ids = {key_ln(x) for x in cluster_principal}
    for x in linhas_grupo:
        if key_ln(x) in principal_ids:
            if x is rep:
                resultados[key_ln(x)] = ("IMPORTADO", "Linha representativa do processo consolidado")
            else:
                resultados[key_ln(x)] = ("MESCLADO", f"Mesclada ao processo {rep.processo}")
        else:
            resultados[key_ln(x)] = (
                "DESCARTADO",
                f"Conflito de processo: outra ocorrência/evento com mesmo número; mantido o registro principal ({rep.nome}).",
            )

    return [str(campos[c] if campos[c] is not None else "") for c in CAMPOS_CSV], campos, motivos + avisos_md, resultados


# ---------------------------------------------------------------------------
# Abas fora do padrão
# ---------------------------------------------------------------------------


def extrair_capelinha(rows: dict[int, dict[int, str]]) -> tuple[list[dict[str, str]], int]:
    mes_atual = 1
    dia_por_col: dict[int, int] = {}
    extraidos: list[dict[str, str]] = []
    total_celulas = 0
    for rn in sorted(rows):
        cells = rows[rn]
        for col, valor in sorted(cells.items()):
            txt = limpar_celula(valor)
            if not txt:
                continue
            up = chave(txt)
            mm = re.fullmatch(r"([A-Z]+)\s+(\d{2})", up)
            if col == 0 and mm and mm.group(1) in MESES_NOME:
                mes_atual = MESES_NOME[mm.group(1)]
                dia_por_col = {}
                continue
            if up in {"DOMINGO", "SEGUNDA", "TERÇA", "QUARTA", "QUINTA", "SEXTA", "SÁBADO"} or up in {
                "DOMINGO", "SEGUNDA", "TERCA", "QUARTA", "QUINTA", "SEXTA", "SABADO"
            }:
                continue
            if re.fullmatch(r"\d{1,2}", txt):
                # linha de dias do calendário
                dia_por_col[col] = int(txt)
                continue
            # conteúdo de evento/observação
            if rn < 10:
                continue
            dia = dia_por_col.get(col)
            if dia is None:
                # pode ser uma linha de dias ainda não mapeada
                continue
            try:
                dt = date(MES_ANO_PADRAO, mes_atual, dia)
            except ValueError:
                dt = None
            proc = ""
            horario = ""
            mp = re.search(r"\d{4,5}[./]\d{1,8}[./]\d{3,4}", txt)
            if mp:
                proc_raw, _, _ = normalizar_processo(mp.group(0))
                proc = proc_raw or mp.group(0)
            # intervalo de horário
            try:
                iv = parse_intervalo_horario(txt)
                if iv is not None:
                    horario = formatar_intervalo(iv)
                else:
                    mh = re.search(r"(\d{1,2})(?::(\d{2}))?\s*H", txt, re.IGNORECASE)
                    if mh:
                        horario = f"{int(mh.group(1)):02d}:{mh.group(2) or '00'}"
            except Exception:
                horario = ""
            extraidos.append(
                {
                    "ABA": "CAPELINHA 2026",
                    "LINHA": str(rn),
                    "COLUNA": str(col),
                    "DATA": formatar_data(dt) if dt else "",
                    "HORARIO": horario,
                    "PROCESSO": proc,
                    "CONTEUDO_ORIGINAL": txt,
                }
            )
            total_celulas += 1
    return extraidos, total_celulas


def extrair_shows(rows: dict[int, dict[int, str]]) -> list[dict[str, str]]:
    extraidos: list[dict[str, str]] = []
    for rn in sorted(rows):
        cells = rows[rn]
        nome = limpar_celula(cells.get(0, ""))
        if not nome:
            continue
        endereco = limpar_celula(cells.get(1, ""))
        bairro_raw = limpar_celula(cells.get(2, ""))
        data_raw = limpar_celula(cells.get(3, ""))
        horario_raw = limpar_celula(cells.get(4, ""))
        try:
            datas = comprimir_datas(expandir_blocos(parse_data_expressao(data_raw, 8, MES_ANO_PADRAO)))
        except ErroData:
            datas = data_raw
        bairro, _ = normalizar_bairro(bairro_raw)
        try:
            iv = parse_intervalo_horario(horario_raw)
            horario = formatar_intervalo(iv) if iv else horario_raw
        except Exception:
            horario = horario_raw
        extraidos.append(
            {
                "LINHA": str(rn),
                "NOME_EVENTO": nome.upper(),
                "ENDERECO": endereco.upper(),
                "BAIRRO": bairro or bairro_raw.upper(),
                "DATA": datas,
                "HORARIO": horario,
                "OBSERVACAO": "Aba de referência sem número de processo, solicitação, responsável, público, natureza e status; não importável diretamente.",
            }
        )
    return extraidos


# ---------------------------------------------------------------------------
# Leitura das abas padrão
# ---------------------------------------------------------------------------


def mapear_cabecalho_linha(cells: dict[int, str]) -> dict[str, int]:
    mapa: dict[str, int] = {}
    for col, valor in cells.items():
        k = chave(valor)
        if k in CABECALHO_ALIASES:
            mapa[CABECALHO_ALIASES[k]] = col
    return mapa


def detectar_cabecalho(rows: dict[int, dict[int, str]]) -> tuple[int, dict[str, int]]:
    candidatos: list[tuple[int, dict[str, int]]] = []
    for rn in sorted(rows):
        if rn > 20:
            break
        cells = {col: limpar_celula(v) for col, v in rows[rn].items()}
        mapa = mapear_cabecalho_linha(cells)
        if "processo" in mapa and "nome" in mapa and ("data" in mapa or "solicitacao" in mapa):
            candidatos.append((rn, mapa))
    if not candidatos:
        raise RuntimeError("Cabeçalho não encontrado")
    return max(candidatos, key=lambda x: x[0])


def ler_linhas_abas_padrao(
    dados: dict[str, dict[int, dict[int, str]]],
) -> tuple[list[LinhaNormalizada], int, int]:
    linhas: list[LinhaNormalizada] = []
    fantasmas = 0
    total_brutas = 0
    abas_ignoradas = {"CAPELINHA 2026", "SHOWS E CORRIDAS"}
    for sheet in sorted(dados, key=lambda s: SHEET_ORDEM.get(s, 999)):
        if sheet in abas_ignoradas:
            continue
        rows = dados[sheet]
        header_row, mapa = detectar_cabecalho(rows)
        mes_aba = normalizar_mes_aba(sheet)
        for rn in sorted(rows):
            if rn <= header_row:
                continue
            cells = {col: limpar_celula(v) for col, v in rows[rn].items()}
            raw = {campo: cells.get(col, "") for campo, col in mapa.items()}
            if not any(v for v in raw.values()):
                continue
            total_brutas += 1
            preenchidos = [k for k, v in raw.items() if v]
            if preenchidos == ["status"]:
                fantasmas += 1
                continue
            linhas.append(preparar_linha(sheet, rn, raw, mes_aba))

    return linhas, fantasmas, total_brutas


# ---------------------------------------------------------------------------
# Relatório e saída
# ---------------------------------------------------------------------------


def escrever_csv(caminho: Path, colunas: list[str], linhas: list[dict[str, str]]) -> None:
    with caminho.open("w", encoding="utf-8", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=colunas, delimiter=";", lineterminator="\n", quoting=csv.QUOTE_MINIMAL)
        writer.writeheader()
        for linha in linhas:
            writer.writerow({c: linha.get(c, "") for c in colunas})


def executar(xlsx_path: Path) -> int:
    dados = ler_xlsx(xlsx_path)
    linhas_padrao, fantasmas, total_brutas = ler_linhas_abas_padrao(dados)

    # ---- absorção de linhas sem processo por nome/data em processo existente ----
    por_processo: dict[str, list[LinhaNormalizada]] = defaultdict(list)
    sem_processo: list[LinhaNormalizada] = []
    for ln in linhas_padrao:
        if ln.processo:
            por_processo[ln.processo].append(ln)
        else:
            sem_processo.append(ln)

    # índice nome -> processos
    indice_nomes: dict[str, set[str]] = defaultdict(set)
    for proc, grupo in por_processo.items():
        for x in grupo:
            if x.nome:
                indice_nomes[chave(x.nome)].add(proc)

    absorvidas: dict[int, tuple[str, str]] = {}
    for ln in sem_processo:
        if ln.nome:
            alvo = None
            for proc, nomes in indice_nomes.items():
                if nomes and (chave(ln.nome) in nomes or any(nomes_parecidos(ln.nome, n) for n in nomes)):
                    if proc in por_processo:
                        datas_alvo = {d for x in por_processo[proc] for d in x.datas}
                        if not ln.datas or datas_alvo & set(ln.datas):
                            alvo = proc
                            break
            if alvo:
                # Linha sem processo cujo nome/data já existe em processo
                # reconhecido: registra como mesclada no relatório (não cria
                # novo processo nem inventa número). Datas novas não são
                # adicionadas por segurança.
                absorvidas[id(ln)] = (alvo, "Linha sem processo absorvida por correspondência de nome/data")

    resultados_relatorio: dict[int, tuple[str, str, str]] = {}
    registros_saida: list[dict[str, str]] = []
    processos_ok = 0

    for proc, grupo in sorted(por_processo.items()):
        clusters = agrupar_em_clusters(grupo)
        campos, _mapcampos, motivos, resultados = montar_registro_consolidado(grupo, clusters)
        if campos is not None:
            processos_ok += 1
            registros_saida.append(dict(zip(CAMPOS_CSV, campos)))
        for ln in grupo:
            res, motivo = resultados.get(id(ln), ("DESCARTADO", "Não consolidado"))
            resultados_relatorio[id(ln)] = (res, motivo, "")

    # linhas sem processo
    for ln in sem_processo:
        motivo_base = "; ".join(ln.erros) if ln.erros else "Sem número de processo e sem correspondência"
        if id(ln) in absorvidas:
            alvo, motivo = absorvidas[id(ln)]
            resultados_relatorio[id(ln)] = ("MESCLADO", f"{motivo} ({alvo})", "")
        else:
            resultados_relatorio[id(ln)] = (
                "DESCARTADO",
                f"Sem NUMERO_PROCESSO válido; {motivo_base}",
                "",
            )

    # relatório por linha da planilha
    relatorio: list[dict[str, str]] = []
    for ln in sorted(linhas_padrao, key=lambda x: (SHEET_ORDEM.get(x.sheet, 999), x.row)):
        res, motivo, _ = resultados_relatorio.get(id(ln), ("DESCARTADO", "Não consolidado", ""))
        ajustes = list(dict.fromkeys(ln.ajustes + ln.notas))
        relatorio.append(
            {
                "ABA": ln.sheet,
                "LINHA": str(ln.row),
                "NUMERO_PROCESSO_ORIGINAL": ln.raw.get("processo", ""),
                "NOME_EVENTO_ORIGINAL": ln.raw.get("nome", ""),
                "RESULTADO": res,
                "PROCESSO_FINAL": ln.processo or "",
                "CAMPOS_AJUSTADOS": " | ".join(ajustes),
                "MOTIVO": motivo,
            }
        )

    # abas fora do padrão
    cap_extraidos, cap_total = extrair_capelinha(dados.get("CAPELINHA 2026", {}))
    escrever_csv(
        RAIZ / "capelinha_2026_extraido.csv",
        ["ABA", "LINHA", "COLUNA", "DATA", "HORARIO", "PROCESSO", "CONTEUDO_ORIGINAL"],
        cap_extraidos,
    )
    for item in cap_extraidos:
        relatorio.append(
            {
                "ABA": item["ABA"],
                "LINHA": item["LINHA"],
                "NUMERO_PROCESSO_ORIGINAL": item["PROCESSO"],
                "NOME_EVENTO_ORIGINAL": "",
                "RESULTADO": "NAO_IMPORTADO",
                "PROCESSO_FINAL": "",
                "CAMPOS_AJUSTADOS": f"DATA={item['DATA']} HORARIO={item['HORARIO']}",
                "MOTIVO": "Aba fora do padrão (calendário) sem campos mínimos obrigatórios; registro preservado em capelinha_2026_extraido.csv",
            }
        )

    shows_extraidos = extrair_shows(dados.get("SHOWS E CORRIDAS", {}))
    escrever_csv(
        RAIZ / "shows_e_corridas_extraido.csv",
        ["LINHA", "NOME_EVENTO", "ENDERECO", "BAIRRO", "DATA", "HORARIO", "OBSERVACAO"],
        shows_extraidos,
    )
    for item in shows_extraidos:
        relatorio.append(
            {
                "ABA": "SHOWS E CORRIDAS",
                "LINHA": item["LINHA"],
                "NUMERO_PROCESSO_ORIGINAL": "",
                "NOME_EVENTO_ORIGINAL": item["NOME_EVENTO"],
                "RESULTADO": "NAO_IMPORTADO",
                "PROCESSO_FINAL": "",
                "CAMPOS_AJUSTADOS": f"DATA={item['DATA']} HORARIO={item['HORARIO']}",
                "MOTIVO": "Aba fora do padrão sem número de processo, solicitação, responsável, público, natureza e status; registro preservado em shows_e_corridas_extraido.csv",
            }
        )

    escrever_csv(
        RAIZ / "relatorio_limpeza.csv",
        [
            "ABA",
            "LINHA",
            "NUMERO_PROCESSO_ORIGINAL",
            "NOME_EVENTO_ORIGINAL",
            "RESULTADO",
            "PROCESSO_FINAL",
            "CAMPOS_AJUSTADOS",
            "MOTIVO",
        ],
        relatorio,
    )
    escrever_csv(
        RAIZ / "agenda_eventos_2026_importavel.csv",
        CAMPOS_CSV,
        registros_saida,
    )

    # resumo
    contagem = Counter(r["RESULTADO"] for r in relatorio if r["ABA"] not in {"CAPELINHA 2026", "SHOWS E CORRIDAS"})
    print(f"Planilha: {xlsx_path}")
    print(f"Linhas de dados lidas (abas padrão, incluindo fantasmas): {total_brutas}")
    print(f"  Linhas fantasmas ignoradas (só STATUS): {fantasmas}")
    print(f"  Linhas efetivas analisadas: {len(linhas_padrao)}")
    print(f"  Aba CAPELINHA 2026: {cap_total} células extraídas para capelinha_2026_extraido.csv")
    print(f"  Aba SHOWS E CORRIDAS: {len(shows_extraidos)} linhas extraídas para shows_e_corridas_extraido.csv")
    print(f"Processos consolidados importáveis: {processos_ok}")
    print(f"Registros no CSV de importação: {len(registros_saida)}")
    print(f"Resultado por linha (abas padrão): {dict(contagem)}")
    # contagem de linhas rejeitadas/mescladas por motivos mais comuns
    motivos = Counter(r["MOTIVO"] for r in relatorio if r["RESULTADO"] == "DESCARTADO")
    print("Principais motivos de descarte:")
    for m, c in motivos.most_common(15):
        print(f"  {c:4d}  {m}")

    return 0


if __name__ == "__main__":
    caminho = Path(sys.argv[1]) if len(sys.argv) > 1 else XLSX_PADRAO
    raise SystemExit(executar(caminho))
