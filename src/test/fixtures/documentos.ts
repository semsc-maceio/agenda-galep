import JSZip from 'jszip'
import {
  TOKENS_ALVARA,
  TOKENS_DECLARACAO,
  type TipoDocumento,
} from '@/utils/documentos'

/**
 * Modelos `.docx` sintéticos usados apenas nos testes unitários. Os modelos
 * oficiais ficam no bucket privado `confeccao_docs` do Supabase Storage,
 * fora do versionamento, então os testes geram um pacote mínimo com todos os
 * marcadores esperados.
 */

function paragrafo(conteudo: string, atributos = ''): string {
  return `<w:p${atributos}><w:r><w:t>${conteudo}</w:t></w:r></w:p>`
}

function marcadores(tokens: readonly string[]): string {
  return tokens.map((token) => paragrafo(`{{${token}}}`)).join('')
}

function xmlAlvara(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>',
    paragrafo('ALVARÁ {{IDENTIFICADOR_DOC}} - {{ALVARA_NUMERO}}'),
    '<w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="9636"/></w:tabs></w:pPr><w:r><w:t>Maceió, {{DATA_EMISSAO}}</w:t></w:r></w:p>',
    paragrafo('Válido até {{VALIDO_ATE}}'),
    paragrafo('{{ASSINATURA_4_NOME}}'),
    paragrafo('{{ASSINATURA_4_MATRICULA}}'),
    marcadores(TOKENS_ALVARA),
    '<w:p w14:paraId="1"><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>TERMO DE COMPROMISSO</w:t></w:r></w:p>',
    paragrafo('Termo de compromisso do alvará.', ' w14:paraId="2"'),
    '<w:p w14:paraId="3"><w:r><w:t>      ___________________________________________                                                        {{DATA_EMISSAO}}</w:t></w:r></w:p>',
    '</w:body></w:document>',
  ].join('')
}

function xmlDeclaracao(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>',
    paragrafo('DECLARAÇÃO {{IDENTIFICADOR_DOC}} - {{NUMERO_PROCESSO_MEIO}}'),
    marcadores(TOKENS_DECLARACAO),
    '<w:p w14:paraId="2"><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>Desde já, fica o requerente ciente das condições deste documento.</w:t></w:r></w:p>',
    paragrafo('Maceió/AL, {{DATA_LONGA}}.'),
    paragrafo('_________________________________'),
    paragrafo('{{ASSINANTE_NOME}}'),
    paragrafo('{{ASSINANTE_CPF}}'),
    paragrafo('Recebido em: {{DATA_EMISSAO}}'),
    paragrafo('__________________________________'),
    '</w:body></w:document>',
  ].join('')
}

export async function criarModeloDocumento(tipo: TipoDocumento): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  )
  zip.file('word/styles.xml', '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>')
  zip.file('word/document.xml', tipo === 'ALVARA' ? xmlAlvara() : xmlDeclaracao())
  return zip.generateAsync({ type: 'uint8array' })
}
