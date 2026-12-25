/** 有界、惰性、带 CRC32 的 ZIP 读取与 OOXML 写入（仅 Node 内置 zlib）。 */
import { deflateRawSync, inflateRawSync } from 'node:zlib'

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); table[n] = c >>> 0 }
  return table
})()
export function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

/** 防 ZIP 炸弹的硬上限；个别调用方可在测试中传入更小的 limits，生产不暴露放宽开关。 */
export const ZIP_LIMITS = Object.freeze({
  maxInputBytes: 64 * 1024 * 1024,
  maxEntries: 4096,
  maxEntryUncompressedBytes: 64 * 1024 * 1024,
  maxTotalUncompressedBytes: 128 * 1024 * 1024,
  maxCompressionRatio: 200,
})

function fail(message) { throw new Error(message) }
function hasZip64Extra(buf, start, length) {
  let p = start
  const end = start + length
  while (p < end) {
    if (p + 4 > end) fail('ZIP 扩展字段损坏')
    const id = buf.readUInt16LE(p), size = buf.readUInt16LE(p + 2)
    if (p + 4 + size > end) fail('ZIP 扩展字段越界')
    if (id === 0x0001) return true
    p += 4 + size
  }
  return false
}
function decodeName(buf, start, len, flags, label) {
  const raw = buf.subarray(start, start + len)
  const name = raw.toString((flags & 0x0800) ? 'utf8' : 'latin1')
  if (!name || name.includes('\0') || name.includes('\\') || name.startsWith('/')) fail('ZIP 条目名称非法：' + label)
  if (name.split('/').some(seg => seg === '..')) fail('ZIP 条目名称不允许上级目录片段：' + name)
  return name
}

/**
 * 解析并校验 ZIP/OOXML：拒绝加密、多卷、ZIP64、重名、越界/重叠数据区、可疑压缩比。
 * 返回惰性归档对象：has/keys/size 不分配解压内存，只有 get(name) 才解压该条目并校验长度和 CRC32。
 */
export function readZip(buffer, options = {}) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
  const limits = { ...ZIP_LIMITS, ...options }
  if (buf.length > limits.maxInputBytes) fail('ZIP 输入超过 ' + Math.round(limits.maxInputBytes / 1024 / 1024) + 'MB 上限，未解析')
  if (buf.length < 22) fail('不是有效的 ZIP/OOXML 文件（长度不足）')
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) !== 0x06054b50) continue
    if (i + 22 + buf.readUInt16LE(i + 20) === buf.length) { eocd = i; break }
  }
  if (eocd < 0) fail('不是有效的 ZIP/OOXML 文件（找不到完整目录结尾，可能已加密或格式不支持）')
  const diskNo = buf.readUInt16LE(eocd + 4), cdDisk = buf.readUInt16LE(eocd + 6), entriesDisk = buf.readUInt16LE(eocd + 8), entriesTotal = buf.readUInt16LE(eocd + 10)
  const cdSize = buf.readUInt32LE(eocd + 12), cdOffset = buf.readUInt32LE(eocd + 16)
  if (diskNo !== 0 || cdDisk !== 0 || entriesDisk !== entriesTotal) fail('暂不支持多卷 ZIP')
  if (entriesDisk === 0xffff || entriesTotal === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff || diskNo === 0xffff || cdDisk === 0xffff) fail('暂不支持 ZIP64 归档，请另存为普通 ZIP/OOXML')
  if (entriesTotal > limits.maxEntries) fail('ZIP 条目数超过上限 ' + limits.maxEntries)
  const cdEnd = cdOffset + cdSize
  if (cdEnd > eocd) fail('ZIP 中央目录越界')
  if (cdEnd < eocd) {
    // 仅允许标准中央目录数字签名记录占据目录与 EOCD 之间的间隙，其余隐藏数据拒绝。
    const okSig = eocd - cdEnd >= 6 && buf.readUInt32LE(cdEnd) === 0x05054b50 && cdEnd + 6 + buf.readUInt16LE(cdEnd + 2) === eocd
    if (!okSig) fail('ZIP 中央目录与目录结尾之间存在无法解释的数据')
  }
  const infos = new Map()
  let totalUncompressed = 0
  let ptr = cdOffset
  const spans = []
  for (let i = 0; i < entriesTotal; i++) {
    if (ptr + 46 > cdEnd || buf.readUInt32LE(ptr) !== 0x02014b50) fail('ZIP 中央目录损坏（条目 ' + (i + 1) + '）')
    const flags = buf.readUInt16LE(ptr + 8), method = buf.readUInt16LE(ptr + 10), crc = buf.readUInt32LE(ptr + 16)
    const compSize = buf.readUInt32LE(ptr + 20), uncompSize = buf.readUInt32LE(ptr + 24)
    const nameLen = buf.readUInt16LE(ptr + 28), extraLen = buf.readUInt16LE(ptr + 30), commentLen = buf.readUInt16LE(ptr + 32)
    const diskStart = buf.readUInt16LE(ptr + 34), localOffset = buf.readUInt32LE(ptr + 42)
    const next = ptr + 46 + nameLen + extraLen + commentLen
    if (next > cdEnd) fail('ZIP 中央目录条目越界')
    if (nameLen === 0) fail('ZIP 中央目录条目缺少名称')
    const name = decodeName(buf, ptr + 46, nameLen, flags, '条目 ' + (i + 1))
    if (infos.has(name)) fail('ZIP 含有重名条目：' + name)
    if (flags & 0x0001 || flags & 0x0040 || flags & 0x2000) fail('文件已加密，暂不支持读取：' + name)
    if (method !== 0 && method !== 8) fail('不支持的 ZIP 压缩方式 ' + method + '：' + name)
    if (diskStart !== 0) fail('暂不支持多卷 ZIP 条目：' + name)
    if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOffset === 0xffffffff || diskStart === 0xffff || hasZip64Extra(buf, ptr + 46 + nameLen, extraLen)) fail('暂不支持 ZIP64 条目：' + name)
    if (uncompSize > limits.maxEntryUncompressedBytes) fail('ZIP 条目解压后超过单项上限：' + name)
    totalUncompressed += uncompSize
    if (totalUncompressed > limits.maxTotalUncompressedBytes) fail('ZIP 声明解压总量超过上限')
    if (method === 0 && compSize !== uncompSize) fail('ZIP 存储条目的压缩/原始大小不一致：' + name)
    if (method === 8 && uncompSize > 0 && (compSize === 0 || uncompSize / compSize > limits.maxCompressionRatio)) fail('ZIP 条目压缩比异常（疑似 ZIP 炸弹）：' + name)
    const localEnd = localOffset + 30 > cdOffset ? -1 : localOffset + 30
    if (localEnd < 0 || buf.readUInt32LE(localOffset) !== 0x04034b50) fail('ZIP 本地文件头损坏：' + name)
    const localFlags = buf.readUInt16LE(localOffset + 6), localMethod = buf.readUInt16LE(localOffset + 8)
    const localNameLen = buf.readUInt16LE(localOffset + 26), localExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localEnd + localNameLen + localExtraLen
    const dataEnd = dataStart + compSize
    if (dataEnd > cdOffset || dataEnd < dataStart) fail('ZIP 条目数据越界：' + name)
    if ((localFlags & 0x0849) !== (flags & 0x0849) || localMethod !== method) fail('ZIP 本地文件头与中央目录不一致：' + name)
    if (localNameLen !== nameLen || decodeName(buf, localOffset + 30, localNameLen, localFlags, name) !== name) fail('ZIP 本地文件名与中央目录不一致：' + name)
    if ((localFlags & 0x0008) === 0) {
      const localComp = buf.readUInt32LE(localOffset + 18), localUncomp = buf.readUInt32LE(localOffset + 22), localCrc = buf.readUInt32LE(localOffset + 14)
      if (localComp !== compSize || localUncomp !== uncompSize || localCrc !== crc) fail('ZIP 本地文件头大小或校验值与中央目录不一致：' + name)
    }
    spans.push({ start: localOffset, end: dataEnd, name })
    infos.set(name, { name, flags, method, crc, compSize, uncompSize, dataStart, dataEnd })
    ptr = next
  }
  if (ptr !== cdEnd) fail('ZIP 中央目录条目数与声明不符或含多余数据')
  spans.sort((a, b) => a.start - b.start)
  for (let i = 1; i < spans.length; i++) if (spans[i].start < spans[i - 1].end) fail('ZIP 条目数据区重叠：' + spans[i - 1].name + ' / ' + spans[i].name)
  const inflated = new Map()
  function get(name) {
    if (!infos.has(name)) return undefined
    if (inflated.has(name)) return inflated.get(name)
    const info = infos.get(name)
    const raw = buf.subarray(info.dataStart, info.dataEnd)
    let data
    if (info.method === 0) data = Buffer.from(raw)
    else {
      try { data = inflateRawSync(raw, { maxOutputLength: Math.max(1, info.uncompSize) }) }
      catch (error) {
        if (error && (error.code === 'ERR_BUFFER_TOO_LARGE' || /larger than|Cannot create a Buffer/i.test(String(error.message)))) fail('ZIP 条目实际解压大小超过声明上限：' + name)
        fail('ZIP 条目解压失败：' + name + '（' + String(error && error.message || error) + '）')
      }
    }
    if (data.length !== info.uncompSize) fail('ZIP 解压长度与声明不符：' + name)
    if (crc32(data) !== info.crc) fail('ZIP CRC32 校验失败：' + name)
    inflated.set(name, data)
    return data
  }
  return {
    get,
    has(name) { return infos.has(name) },
    keys() { return infos.keys() },
    get size() { return infos.size },
    * entries() { for (const name of infos.keys()) yield [name, get(name)] },
    * values() { for (const name of infos.keys()) yield get(name) },
    [Symbol.iterator]() { return this.entries() },
  }
}

export function writeZip(files) {
  const now = new Date()
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((Math.floor(now.getSeconds() / 2)) & 0x1f)
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f)
  const locals = [], centrals = []
  let offset = 0
  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8')
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(String(file.data), 'utf8')
    const compressed = deflateRawSync(data, { level: 9 })
    const crc = crc32(data)
    const local = Buffer.alloc(30 + nameBuf.length)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8)
    local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28); nameBuf.copy(local, 30)
    const central = Buffer.alloc(46 + nameBuf.length)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10)
    central.writeUInt16LE(dosTime, 12); central.writeUInt16LE(dosDate, 14); central.writeUInt32LE(crc, 16); central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE(offset, 42); nameBuf.copy(central, 46)
    locals.push(local, compressed); centrals.push(central)
    offset += local.length + compressed.length
  }
  const cd = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, eocd])
}
