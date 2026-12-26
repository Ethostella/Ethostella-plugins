/** Markdown/纯文本 → WordprocessingML（.docx）：不依赖外部库，保留标题、段落、列表、引用、代码块、链接与表格。 */
import { writeZip } from "./zip.js"
import { xmlEscape } from "./word-io.js"
import { parseMarkdownTables } from "./table-io.js"

const HEADING_SIZES = [36, 32, 28, 26, 24, 24]
const BODY_FONT = "宋体"
const HEADING_FONT = "黑体"
const LATIN_FONT = "Calibri"

function runXml(text, fmt = {}, ctx = null) {
  const value = String(text ?? "")
  if (value === "") return ""
  const props = []
  if (fmt.code) props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="宋体"/>')
  else if (fmt.eastAsia) props.push(`<w:rFonts w:ascii="${LATIN_FONT}" w:hAnsi="${LATIN_FONT}" w:eastAsia="${fmt.eastAsia}"/>`)
  if (fmt.bold) props.push("<w:b/><w:bCs/>")
  if (fmt.italic) props.push("<w:i/><w:iCs/>")
  if (fmt.strike) props.push("<w:strike/>")
  if (fmt.color) props.push(`<w:color w:val="${fmt.color}"/>`)
  const size = fmt.size ?? (fmt.code ? 22 : undefined)
  if (size) props.push(`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`)
  if (fmt.underline) props.push('<w:u w:val="single"/>')
  if (fmt.code) props.push('<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>')
  const rPr = props.length > 0 ? `<w:rPr>${props.join("")}</w:rPr>` : ""
  let inner = ""
  for (const part of value.split(/(\n|\t)/)) {
    if (part === "\n") inner += "<w:br/>"
    else if (part === "\t") inner += "<w:tab/>"
    else if (part !== "") inner += `<w:t xml:space="preserve">${xmlEscape(part)}</w:t>`
  }
  return `<w:r>${rPr}${inner}</w:r>`
}

const INLINE_RE = /(\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|\x60([^\x60\n]+)\x60|\[([^\]\n]+)\]\(([^)\n]+)\)|\*([^*\n]+)\*|_([^_\n]+)_)/g
function inlineXml(text, fmt = {}, ctx = null) {
  const source = String(text ?? "")
  const re = new RegExp(INLINE_RE.source, INLINE_RE.flags)
  let out = "", last = 0, m
  while ((m = re.exec(source)) !== null) {
    if (m.index > last) out += runXml(source.slice(last, m.index), fmt, ctx)
    if (m[2] !== undefined) out += inlineXml(m[2], { ...fmt, bold: true }, ctx)
    else if (m[3] !== undefined) out += inlineXml(m[3], { ...fmt, bold: true }, ctx)
    else if (m[4] !== undefined) out += inlineXml(m[4], { ...fmt, strike: true }, ctx)
    else if (m[5] !== undefined) out += runXml(m[5], { ...fmt, code: true }, ctx)
    else if (m[6] !== undefined) {
      const label = m[6], rawUrl = m[7].trim(), safe = /^(https?:\/\/|mailto:)/i.test(rawUrl)
      if (safe && ctx) {
        const id = "rId" + (ctx.links.length + 2)
        ctx.links.push({ id, target: rawUrl })
        out += `<w:hyperlink r:id="${id}" w:history="1">${inlineXml(label, { ...fmt, color: "0563C1", underline: true }, ctx)}</w:hyperlink>`
      } else if (safe) out += inlineXml(label, { ...fmt, color: "0563C1", underline: true }, ctx)
      else out += runXml(label + "（" + rawUrl + "）", fmt, ctx)
    } else if (m[8] !== undefined) out += inlineXml(m[8], { ...fmt, italic: true }, ctx)
    else if (m[9] !== undefined) out += inlineXml(m[9], { ...fmt, italic: true }, ctx)
    last = re.lastIndex
  }
  if (last < source.length) out += runXml(source.slice(last), fmt, ctx)
  return out
}

function isTableStart(lines, i) {
  const line = (lines[i] ?? "").trim(), next = lines[i + 1] ?? ""
  return line.includes("|") && /^\s*\|?\s*:?-{3,}/.test(next)
}
function isBlockStart(lines, i) {
  const t = (lines[i] ?? "").trim()
  return /^#{1,6}\s+/.test(t) || /^(`{3,}|~{3,})/.test(t) || /^>/.test(t) || /^[-+*]\s+/.test(t) || /^\d+[.)]\s+/.test(t) || /^([-*_])(?:\s*\1){2,}\s*$/.test(t) || isTableStart(lines, i)
}
export function parseDocumentBlocks(markdown) {
  const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n"), blocks = []
  let i = 0
  while (i < lines.length) {
    const raw = lines[i], t = raw.trim()
    if (t === "") { i++; continue }
    const fence = t.match(/^(`{3,}|~{3,})(.*)$/)
    if (fence) {
      const mark = fence[1], ch = mark[0], lang = fence[2].trim(), code = []
      i++
      while (i < lines.length) {
        const close = lines[i].trim()
        if (close.startsWith(ch.repeat(mark.length)) && close.replace(new RegExp("^" + (ch === "`" ? "`" : "~") + "+"), "").trim() === "") { i++; break }
        code.push(lines[i]); i++
      }
      blocks.push({ type: "code", text: code.join("\n"), lang }); continue
    }
    const heading = t.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) { blocks.push({ type: "heading", level: heading[1].length, text: heading[2] }); i++; continue }
    if (/^([-*_])(?:\s*\1){2,}\s*$/.test(t)) { blocks.push({ type: "rule" }); i++; continue }
    if (isTableStart(lines, i)) {
      const tableLines = []
      while (i < lines.length && lines[i].trim() !== "" && lines[i].includes("|")) { tableLines.push(lines[i]); i++ }
      const parsed = parseMarkdownTables(tableLines.join("\n"))
      if (parsed.length > 0) { blocks.push({ type: "table", rows: parsed[0].rows }); continue }
      i -= tableLines.length
    }
    if (/^>\s?/.test(t)) {
      const quote = []
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) { quote.push(lines[i].trim().replace(/^>+\s?/, "")); i++ }
      blocks.push({ type: "quote", text: quote.join("\n") }); continue
    }
    const list = raw.match(/^(\s*)([-+*]|\d+[.)])\s+(.*)$/);
    if (list) {
      const ordered = /^\d/.test(list[2]), level = Math.min(3, Math.floor(list[1].replace(/\t/g, "  ").length / 2)), index = ordered ? parseInt(list[2], 10) : 0
      blocks.push({ type: "list", ordered, level, index, text: list[3] }); i++; continue
    }
    const para = [];
    while (i < lines.length && lines[i].trim() !== "" && (para.length === 0 || !isBlockStart(lines, i))) { para.push(lines[i].trim()); i++ }
    if (para.length > 0) blocks.push({ type: "paragraph", text: para.join("\n") });
  }
  return blocks
}

function cellParagraph(text, header, ctx, base = { size: 21 }) {
  const fmt = { ...base, bold: header };
  return `<w:p><w:pPr><w:pStyle w:val="TableText"/><w:spacing w:before="30" w:after="30" w:line="260" w:lineRule="auto"/></w:pPr>${inlineXml(text, fmt, ctx)}</w:p>`
}
function tableXml(rows, page, ctx, cellFmt = { size: 21 }) {
  const data = Array.isArray(rows) && rows.length > 0 ? rows : [[""]]
  const cols = data.reduce((n, r) => Math.max(n, Array.isArray(r) ? r.length : 1), 1)
  const colW = Math.max(400, Math.floor(page.usable / cols))
  const border = ["top", "left", "bottom", "right", "insideH", "insideV"].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`).join("")
  let xml = `<w:tbl><w:tblPr><w:tblW w:w="${colW * cols}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>`
  for (let c = 0; c < cols; c++) xml += `<w:gridCol w:w="${colW}"/>`
  xml += "</w:tblGrid>"
  data.forEach((row, ri) => {
    xml += "<w:tr>" + (ri === 0 ? "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>" : "<w:trPr><w:cantSplit/></w:trPr>")
    for (let c = 0; c < cols; c++) {
      const cell = Array.isArray(row) ? row[c] : undefined
      const shade = ri === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>' : ""
      xml += `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${shade}<w:vAlign w:val="center"/></w:tcPr>${cellParagraph(cell ?? "", ri === 0, ctx, cellFmt)}</w:tc>`
    }
    xml += "</w:tr>"
  });
  return xml + "</w:tbl>"
}

function styleDef(id, name, { pPr = "", rPr = "", basedOn = "", next = "", isDefault = false, custom = false } = {}) {
  return `<w:style w:type="paragraph"${isDefault ? ' w:default="1"' : ""}${custom ? ' w:customStyle="1"' : ""} w:styleId="${id}"><w:name w:val="${name}"/>${basedOn ? `<w:basedOn w:val="${basedOn}"/>` : ""}${next ? `<w:next w:val="${next}"/>` : ""}<w:qFormat/>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}</w:style>`
}
function buildStyles() {
  const fonts = '<w:rFonts w:ascii="' + LATIN_FONT + '" w:hAnsi="' + LATIN_FONT + '" w:eastAsia="' + BODY_FONT + '"/>'
  const heading = (level) => styleDef("Heading" + level, "heading " + level, { basedOn: "Normal", next: "LiteratureBody", pPr: '<w:keepNext/><w:keepLines/><w:spacing w:before="' + (level <= 2 ? 280 : 220) + '" w:after="120" w:line="320" w:lineRule="auto"/><w:outlineLvl w:val="' + (level - 1) + '"/>', rPr: '<w:rFonts w:ascii="' + LATIN_FONT + '" w:hAnsi="' + LATIN_FONT + '" w:eastAsia="' + HEADING_FONT + '"/><w:b/><w:bCs/><w:sz w:val="' + HEADING_SIZES[level - 1] + '"/><w:szCs w:val="' + HEADING_SIZES[level - 1] + '"/>' })
  const styles = [
    '<w:docDefaults><w:rPrDefault><w:rPr>' + fonts + '<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>',
    styleDef("Normal", "Normal", { isDefault: true, pPr: '<w:spacing w:before="0" w:after="120" w:line="360" w:lineRule="auto"/>', rPr: fonts + '<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/>' }),
    styleDef("Title", "Title", { basedOn: "Normal", next: "LiteratureBody", pPr: '<w:spacing w:before="0" w:after="360" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/>', rPr: '<w:rFonts w:ascii="' + LATIN_FONT + '" w:hAnsi="' + LATIN_FONT + '" w:eastAsia="' + HEADING_FONT + '"/><w:b/><w:bCs/><w:sz w:val="44"/><w:szCs w:val="44"/>' }),
    ...[1, 2, 3, 4, 5, 6].map(heading),
    styleDef("LiteratureBody", "Literature Body", { basedOn: "Normal", custom: true, pPr: '<w:spacing w:before="0" w:after="120" w:line="360" w:lineRule="auto"/><w:ind w:firstLineChars="200" w:firstLine="480"/><w:jc w:val="left"/>' }),
    styleDef("Quote", "Quote", { basedOn: "Normal", custom: true, pPr: '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="B0B0B0"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F7F7F7"/><w:spacing w:before="80" w:after="160" w:line="340" w:lineRule="auto"/><w:ind w:left="480" w:right="240"/>', rPr: '<w:color w:val="444444"/><w:sz w:val="23"/><w:szCs w:val="23"/>' }),
    styleDef("ListParagraph", "List Paragraph", { basedOn: "Normal", custom: true, pPr: '<w:spacing w:before="0" w:after="60" w:line="340" w:lineRule="auto"/>' }),
    styleDef("CodeBlock", "Code Block", { basedOn: "Normal", custom: true, pPr: '<w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/><w:spacing w:before="80" w:after="160" w:line="260" w:lineRule="auto"/><w:ind w:left="120" w:right="120"/>', rPr: '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="宋体"/><w:sz w:val="20"/><w:szCs w:val="20"/>' }),
    styleDef("TableText", "Table Text", { basedOn: "Normal", custom: true, pPr: '<w:spacing w:before="30" w:after="30" w:line="260" w:lineRule="auto"/>', rPr: '<w:sz w:val="21"/><w:szCs w:val="21"/>' }),
  ]
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + styles.join("") + "</w:styles>"
}

/** 版式预设：只影响排版，不改正文。general 沿用 0.4.1 的默认样式。 */
export const DOCUMENT_PRESETS = {
  general: { label: '通用', bodyFont: '宋体', headingFont: '黑体', titleFont: '黑体', latinFont: LATIN_FONT, bodySize: 24, titleSize: 44, headingSizes: HEADING_SIZES, margins: { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 720, footer: 720 }, line: 360, lineRule: 'auto', firstLine: 480, pageNumber: false },
  official: { label: '公文式', bodyFont: '仿宋', headingFont: '黑体', titleFont: '方正小标宋简体', latinFont: 'Times New Roman', bodySize: 32, titleSize: 44, headingSizes: [32, 32, 32, 32, 32, 32], margins: { top: 2098, right: 1474, bottom: 1984, left: 1587, header: 851, footer: 1247 }, line: 560, lineRule: 'exact', firstLine: 640, pageNumber: true },
  academic: { label: '学术论文式', bodyFont: '宋体', headingFont: '黑体', titleFont: '黑体', latinFont: 'Times New Roman', bodySize: 24, titleSize: 44, headingSizes: [32, 28, 24, 24, 24, 24], margins: { top: 1440, right: 1800, bottom: 1440, left: 1800, header: 851, footer: 992 }, line: 360, lineRule: 'auto', firstLine: 480, pageNumber: true },
}

function fontXml(eastAsia, latin) {
  return '<w:rFonts w:ascii="' + latin + '" w:hAnsi="' + latin + '" w:eastAsia="' + eastAsia + '"/>'
}
function sizeXml(sz) { return '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>' }
function presetStyles(preset) {
  const p = DOCUMENT_PRESETS[preset]
  const bodyR = fontXml(p.bodyFont, p.latinFont)
  const spacing = (before = 0, after = 0) => '<w:spacing w:before="' + before + '" w:after="' + after + '" w:line="' + p.line + '" w:lineRule="' + p.lineRule + '"/>'
  const indent = '<w:ind w:firstLineChars="200" w:firstLine="' + p.firstLine + '"/>'
  const heading = (level) => {
    let font = p.headingFont, size = p.headingSizes[level - 1], bold = true, jc = '', before = 280, after = 120
    if (preset === 'official') {
      bold = level >= 3
      if (level === 2) font = '楷体'
      else if (level >= 3) font = p.bodyFont
    } else if (preset === 'academic') {
      if (level === 1) { jc = '<w:jc w:val="center"/>'; before = 320; after = 180 }
      else { before = level === 2 ? 240 : 180; after = 100 }
    }
    const line = preset === 'official' ? '<w:spacing w:before="0" w:after="0" w:line="' + p.line + '" w:lineRule="' + p.lineRule + '"/>' + indent : '<w:spacing w:before="' + before + '" w:after="' + after + '" w:line="' + p.line + '" w:lineRule="' + p.lineRule + '"/>' + (preset === 'official' ? '' : '<w:ind w:firstLineChars="0" w:firstLine="0"/>')
    return styleDef('Heading' + level, 'heading ' + level, { basedOn: 'Normal', next: 'LiteratureBody', pPr: '<w:keepNext/><w:keepLines/>' + line + jc + '<w:outlineLvl w:val="' + (level - 1) + '"/>', rPr: fontXml(font, p.latinFont) + (bold ? '<w:b/><w:bCs/>' : '') + sizeXml(size) })
  }
  const titleBold = preset === 'academic'
  const titleSpacing = preset === 'official'
    ? '<w:spacing w:before="0" w:after="360" w:line="560" w:lineRule="exact"/>'
    : '<w:spacing w:before="0" w:after="360" w:line="' + p.line + '" w:lineRule="' + p.lineRule + '"/><w:ind w:firstLineChars="0" w:firstLine="0"/>'
  // 正文统一左对齐：避免 Word 在部分兼容模式/字体回退组合下把两端对齐撑成异常字间距。
  const bodyExtra = '<w:jc w:val="left"/>'
  const quoteSize = preset === 'official' ? 28 : 23
  const tableSize = preset === 'official' ? 28 : 21
  const styles = [
    '<w:docDefaults><w:rPrDefault><w:rPr>' + bodyR + sizeXml(p.bodySize) + '<w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>' + spacing(0, 0) + '</w:pPr></w:pPrDefault></w:docDefaults>',
    styleDef('Normal', 'Normal', { isDefault: true, pPr: spacing(0, 120), rPr: bodyR + sizeXml(p.bodySize) + '<w:lang w:val="en-US" w:eastAsia="zh-CN"/>' }),
    styleDef('Title', 'Title', { basedOn: 'Normal', next: 'LiteratureBody', pPr: titleSpacing + '<w:jc w:val="center"/>', rPr: fontXml(p.titleFont, p.latinFont) + (titleBold ? '<w:b/><w:bCs/>' : '') + sizeXml(p.titleSize) }),
    ...[1, 2, 3, 4, 5, 6].map(heading),
    styleDef('LiteratureBody', 'Literature Body', { basedOn: 'Normal', custom: true, pPr: spacing(0, preset === 'official' ? 0 : 120) + indent + bodyExtra }),
    styleDef('Quote', 'Quote', { basedOn: 'Normal', custom: true, pPr: '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="B0B0B0"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F7F7F7"/><w:spacing w:before="80" w:after="160" w:line="' + p.line + '" w:lineRule="' + p.lineRule + '"/><w:ind w:left="480" w:right="240"/>', rPr: bodyR + '<w:color w:val="444444"/>' + sizeXml(quoteSize) }),
    styleDef('ListParagraph', 'List Paragraph', { basedOn: 'Normal', custom: true, pPr: spacing(0, 60), rPr: bodyR + sizeXml(p.bodySize) }),
    styleDef('CodeBlock', 'Code Block', { basedOn: 'Normal', custom: true, pPr: '<w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/><w:spacing w:before="80" w:after="160" w:line="260" w:lineRule="auto"/><w:ind w:left="120" w:right="120"/>', rPr: '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="宋体"/>' + sizeXml(20) }),
    styleDef('TableText', 'Table Text', { basedOn: 'Normal', custom: true, pPr: '<w:spacing w:before="30" w:after="30" w:line="260" w:lineRule="auto"/>', rPr: bodyR + sizeXml(tableSize) }),
  ]
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + styles.join('') + '</w:styles>'
}

function fieldRuns(instr, placeholder, rPr) {
  return '<w:r>' + rPr + '<w:fldChar w:fldCharType="begin"/></w:r><w:r>' + rPr + '<w:instrText xml:space="preserve"> ' + instr + ' </w:instrText></w:r><w:r>' + rPr + '<w:fldChar w:fldCharType="separate"/></w:r><w:r>' + rPr + '<w:t>' + placeholder + '</w:t></w:r><w:r>' + rPr + '<w:fldChar w:fldCharType="end"/></w:r>'
}
function headerFooterXml(kind, text, preset, pageNumber) {
  const p = DOCUMENT_PRESETS[preset]
  const sz = preset === 'official' ? 28 : 21
  const rPr = '<w:rPr>' + fontXml(preset === 'official' ? '宋体' : '宋体', p.latinFont) + sizeXml(sz) + '</w:rPr>'
  const run = (t) => '<w:r>' + rPr + '<w:t xml:space="preserve">' + xmlEscape(t) + '</w:t></w:r>'
  let inner = ''
  if (kind === 'header') {
    if (text) inner = run(text)
  } else {
    if (text) inner += run(text + (pageNumber ? '    ' : ''))
    if (pageNumber) {
      const field = fieldRuns('PAGE', '1', rPr)
      if (preset === 'official') inner += run('— ') + field + run(' —')
      else if (preset === 'academic') inner += run('第 ') + field + run(' 页')
      else inner += field
    }
  }
  const root = kind === 'header' ? 'hdr' : 'ftr'
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:' + root + ' xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:p><w:pPr><w:pStyle w:val="Normal"/><w:jc w:val="center"/></w:pPr>' + inner + '</w:p></w:' + root + '>'
}
function tocXml() {
  return '<w:p><w:pPr><w:pStyle w:val="Normal"/><w:spacing w:before="240" w:after="120"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr><w:t>目  录</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>请在 Word 中更新域（右键目录或 Ctrl+A 后 F9）以生成目录与页码。</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'
}

export function buildDocxFromMarkdown(markdown, options = {}) {
  const source = String(markdown ?? '').replace(/\r\n?/g, '\n')
  if (source.trim() === '') throw new Error('文档正文为空，无法生成 Word 文档。')
  const presetName = typeof options.preset === 'string' && options.preset.trim() !== '' ? options.preset.trim().toLowerCase() : 'general'
  const preset = DOCUMENT_PRESETS[presetName]
  if (!preset) throw new Error('不支持的 Word 版式预设：' + presetName + '（可选 general / official / academic）。')
  const warnings = []
  const blocks = parseDocumentBlocks(source)
  const explicitTitle = typeof options.title === 'string' ? options.title.trim() : ''
  if (explicitTitle !== '' && blocks[0]?.type !== 'heading') blocks.unshift({ type: 'title', text: explicitTitle })
  const maxCols = blocks.reduce((n, b) => b.type === 'table' ? Math.max(n, b.rows.reduce((m, r) => Math.max(m, r.length), 0)) : n, 0)
  const landscape = maxCols > 4
  const mar = preset.margins
  const pageW = landscape ? 16838 : 11906, pageH = landscape ? 11906 : 16838
  const usable = presetName === 'general' ? (landscape ? 13958 : 9026) : pageW - mar.left - mar.right
  const page = { w: pageW, h: pageH, usable }
  const headerText = typeof options.headerText === 'string' ? options.headerText.trim() : ''
  const footerText = typeof options.footerText === 'string' ? options.footerText.trim() : ''
  const pageNumber = typeof options.pageNumber === 'boolean' ? options.pageNumber : preset.pageNumber === true
  const toc = options.toc === true
  const abstractText = typeof options.abstract === 'string' ? options.abstract.trim() : ''
  const keywordsRaw = Array.isArray(options.keywords) ? options.keywords.join('；') : (typeof options.keywords === 'string' ? options.keywords.trim() : '')
  const keywordsText = keywordsRaw.split(/[;；,，\n]+/).map(s => s.trim()).filter(Boolean).join('；')
  const ctx = { links: [] }
  const stats = { blocks: blocks.length, headings: 0, paragraphs: 0, tables: 0, tableRows: 0, listItems: 0, quotes: 0, codeBlocks: 0, rules: 0, links: 0, characters: source.replace(/\s/g, '').length }
  let body = ''
  const para = (style, inner, extra = '') => '<w:p><w:pPr><w:pStyle w:val="' + style + '"/>' + extra + '</w:pPr>' + inner + '</w:p>'
  const cellFmt = presetName === 'official' ? { eastAsia: '仿宋', size: 28 } : (presetName === 'academic' ? { eastAsia: '宋体', size: 21 } : { size: 21 })
  const titleFmt = presetName === 'official' ? { eastAsia: '方正小标宋简体', size: 44 } : (presetName === 'academic' ? { eastAsia: '黑体', bold: true, size: 44 } : { eastAsia: HEADING_FONT, bold: true })
  let tocInserted = !toc
  let frontInserted = false
  const frontMatter = () => {
    if (frontInserted) return ''
    frontInserted = true
    if (presetName !== 'academic' || (!abstractText && !keywordsText)) return ''
    const labelRpr = '<w:rPr><w:b/><w:bCs/></w:rPr>'
    let xml = ''
    if (abstractText) xml += para('Normal', '<w:r>' + labelRpr + '<w:t xml:space="preserve">摘要：</w:t></w:r>' + inlineXml(abstractText.replace(/\n+/g, ' '), {}, ctx), '<w:ind w:firstLine="0" w:firstLineChars="0"/><w:jc w:val="left"/>')
    if (keywordsText) xml += para('Normal', '<w:r>' + labelRpr + '<w:t xml:space="preserve">关键词：</w:t></w:r>' + runXml(keywordsText, {}, ctx), '<w:ind w:firstLine="0" w:firstLineChars="0"/>')
    return xml
  }
  const leadingTitle = blocks.length > 0 && (blocks[0].type === 'title' || (blocks[0].type === 'heading' && blocks[0].level === 1))
  if (!leadingTitle) { body += frontMatter(); if (!tocInserted) { body += tocXml(); tocInserted = true } }
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi]
    const isLeadingTitle = bi === 0 && leadingTitle
    if (b.type === 'title') { stats.headings++; body += para('Title', inlineXml(b.text, titleFmt, ctx)); if (isLeadingTitle) { body += frontMatter(); if (!tocInserted) { body += tocXml(); tocInserted = true } } }
    else if (b.type === 'heading') {
      stats.headings++
      body += para('Heading' + b.level, inlineXml(b.text, {}, ctx))
      if (isLeadingTitle) { body += frontMatter(); if (!tocInserted) { body += tocXml(); tocInserted = true } }
    }
    else if (b.type === 'paragraph') { stats.paragraphs++; body += para('LiteratureBody', inlineXml(b.text, {}, ctx)) }
    else if (b.type === 'quote') { stats.quotes++; body += para('Quote', inlineXml(b.text, {}, ctx)) }
    else if (b.type === 'code') { stats.codeBlocks++; body += para('CodeBlock', runXml(b.text, { code: true, size: 20 }, ctx)) }
    else if (b.type === 'rule') { stats.rules++; body += '<w:p><w:pPr><w:pStyle w:val="Normal"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="B0B0B0"/></w:pBdr></w:pPr></w:p>' }
    else if (b.type === 'list') {
      stats.listItems++
      const bullet = b.ordered ? b.index + '. ' : (b.level === 0 ? '• ' : (b.level === 1 ? '◦ ' : '▪ '))
      const indent = '<w:ind w:left="' + (540 + b.level * 360) + '" w:hanging="270"/>'
      body += para('ListParagraph', '<w:r><w:t xml:space="preserve">' + xmlEscape(bullet) + '</w:t></w:r>' + inlineXml(b.text, {}, ctx), indent)
    } else if (b.type === 'table') {
      stats.tables++; stats.tableRows += b.rows.length; body += tableXml(b.rows, page, ctx, cellFmt)
      body += '<w:p><w:pPr><w:pStyle w:val="Normal"/><w:spacing w:before="0" w:after="120" w:line="240" w:lineRule="auto"/></w:pPr></w:p>'
    }
  }
  if (!frontInserted) body = frontMatter() + body
  if (!tocInserted) body = tocXml() + body
  if (presetName === 'general' && (abstractText || keywordsText)) warnings.push('abstract/keywords 仅在 academic（学术论文式）预设下排版；本次为 general 预设，已忽略这两项。')
  if (presetName === 'official' && (abstractText || keywordsText)) warnings.push('abstract/keywords 仅在 academic（学术论文式）预设下排版；本次为 official 预设，已忽略这两项。')
  if (toc) warnings.push('目录与页码为 Word 域：已写入 TOC 域并标记打开时更新域，本工具不计算页码，须在 Word/WPS 中实际更新后才能确认目录页码。')
  if (presetName !== 'general') warnings.push(presetName === 'official' ? '公文式预设依赖本机字体（方正小标宋简体、仿宋、楷体、黑体），缺失时由 Office/WPS 回退替换；未实机渲染核对，请打开后目视检查。' : '学术论文式预设依赖本机字体（黑体、宋体），缺失时由 Office/WPS 回退替换；未实机渲染核对，请打开后目视检查。')
  stats.links = ctx.links.length
  const firstHeading = blocks.find(b => b.type === 'heading')?.text ?? ''
  const plainTitle = (explicitTitle || firstHeading || '未命名文书').replace(/\*\*|__|~~|[*_\x60]/g, '').trim() || '未命名文书'
  // relationships: styles first, hyperlinks next, then optional settings/header/footer
  const rels = [{ id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles', target: 'styles.xml' }]
  for (const l of ctx.links) rels.push({ id: l.id, type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', target: l.target, external: true })
  const nextRelId = () => 'rId' + (rels.length + 1)
  let settingsRelId = null
  if (toc) { settingsRelId = nextRelId(); rels.push({ id: settingsRelId, type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings', target: 'settings.xml' }) }
  let headerRelId = null, footerRelId = null
  if (headerText) { headerRelId = nextRelId(); rels.push({ id: headerRelId, type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header', target: 'header1.xml' }) }
  if (footerText || pageNumber) { footerRelId = nextRelId(); rels.push({ id: footerRelId, type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer', target: 'footer1.xml' }) }
  const sectRefs = (headerRelId ? '<w:headerReference w:type="default" r:id="' + headerRelId + '"/>' : '') + (footerRelId ? '<w:footerReference w:type="default" r:id="' + footerRelId + '"/>' : '')
  const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body + '<w:sectPr>' + sectRefs + '<w:pgSz w:w="' + page.w + '" w:h="' + page.h + '"' + (landscape ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="' + mar.top + '" w:right="' + mar.right + '" w:bottom="' + mar.bottom + '" w:left="' + mar.left + '" w:header="' + mar.header + '" w:footer="' + mar.footer + '" w:gutter="0"/></w:sectPr></w:body></w:document>'
  const now = new Date().toISOString()
  const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' + '<dc:title>' + xmlEscape(plainTitle) + '</dc:title><dc:creator>dsh-fangqiu-forge</dc:creator><cp:lastModifiedBy>dsh-fangqiu-forge</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>'
  let contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
  if (toc) contentTypes += '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
  if (headerRelId) contentTypes += '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
  if (footerRelId) contentTypes += '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
  contentTypes += '</Types>'
  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'
  const docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels.map(l => '<Relationship Id="' + l.id + '" Type="' + l.type + '" Target="' + xmlEscape(l.target) + '"' + (l.external ? ' TargetMode="External"' : '') + '/>').join('') + '</Relationships>'
  const files = [
    { name: '[Content_Types].xml', data: contentTypes }, { name: '_rels/.rels', data: rootRels },
    { name: 'word/document.xml', data: documentXml }, { name: 'word/_rels/document.xml.rels', data: docRels },
    { name: 'word/styles.xml', data: presetName === 'general' ? buildStyles() : presetStyles(presetName) }, { name: 'docProps/core.xml', data: core },
  ]
  if (toc) files.push({ name: 'word/settings.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields w:val="true"/></w:settings>' })
  if (headerRelId) files.push({ name: 'word/header1.xml', data: headerFooterXml('header', headerText, presetName, false) })
  if (footerRelId) files.push({ name: 'word/footer1.xml', data: headerFooterXml('footer', footerText, presetName, pageNumber) })
  const buffer = writeZip(files)
  const features = { preset: presetName, presetLabel: preset.label, tocField: toc, pageNumberField: Boolean(footerRelId && pageNumber), header: Boolean(headerRelId), footer: Boolean(footerRelId), abstract: Boolean(abstractText) && presetName === 'academic', keywords: Boolean(keywordsText) && presetName === 'academic', directoryPageNumbersComputed: false }
  return { buffer, stats, title: plainTitle, layout: landscape ? 'landscape' : 'portrait', links: ctx.links.map(l => l.target), preset: presetName, warnings, features }
}