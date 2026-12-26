/**
 * Bundled skill provider for dsh-fangqiu-forge.
 *
 * Skills live under ./skills/<name>/SKILL.md. The loaded content appends the
 * package README and the prompt protocol verbatim, so the model always reads
 * the same readable instructions that the plugin ships.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PROVIDER_NAME = 'fangqiu'

const SOURCE = 'bundled'
const BUNDLED_SKILL_RANK = 600
const INVOCATION = Object.freeze({ modelInvocable: true, userInvocable: true })
const SKILLS_ROOT = fileURLToPath(new URL('./skills/', import.meta.url))
const README_PATH = fileURLToPath(new URL('./README.md', import.meta.url))
const PROTOCOL_PATH = fileURLToPath(new URL('./docs/PROMPT_PROTOCOL.md', import.meta.url))
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export class FangqiuSkillProvider {
  name = PROVIDER_NAME

  constructor(ctx, isEnabled) {
    this.ctx = ctx
    this.isEnabled = typeof isEnabled === 'function' ? isEnabled : () => true
  }

  async list(options) {
    if (!this.isEnabled()) return []
    const entries = await readdir(SKILLS_ROOT, { withFileTypes: true })
    const parsedEntries = await Promise.all(entries
      .filter(entry => entry.isDirectory())
      .map(async (entry) => {
        const directory = join(SKILLS_ROOT, entry.name)
        const file = join(directory, 'SKILL.md')
        const parsed = await this.parse(file, options.signal)
        return parsed === undefined ? undefined : { parsed, file, directory }
      }))
    const candidates = []
    for (const entry of parsedEntries) {
      if (entry === undefined) continue
      const { parsed, file, directory } = entry
      candidates.push({
        name: parsed.name,
        description: parsed.description,
        ...(parsed.whenToUse !== undefined ? { whenToUse: parsed.whenToUse } : {}),
        invocation: INVOCATION,
        provider: PROVIDER_NAME,
        source: SOURCE,
        rank: BUNDLED_SKILL_RANK,
        locator: { file, directory },
        resourceBase: { kind: 'directory', path: directory },
        path: file,
      })
    }
    return candidates.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  }

  async get(candidate, options) {
    if (!this.isEnabled()) return undefined
    const locator = candidate.locator
    const parsed = await this.parse(locator.file, options.signal)
    if (parsed === undefined) return undefined
    const [readme, protocol] = await Promise.all([
      readFile(README_PATH, { encoding: 'utf8', signal: options.signal }),
      readFile(PROTOCOL_PATH, { encoding: 'utf8', signal: options.signal }),
    ])
    return {
      name: parsed.name,
      description: parsed.description,
      ...(parsed.whenToUse !== undefined ? { whenToUse: parsed.whenToUse } : {}),
      invocation: INVOCATION,
      provider: PROVIDER_NAME,
      source: SOURCE,
      resourceBase: { kind: 'directory', path: locator.directory },
      path: locator.file,
      content: `${parsed.content}\n\n---\n\n# README.md（全文嵌入，保持可读）\n\n${readme}\n\n---\n\n# FANGQIU-WORKFLOW-PROTOCOL（全文嵌入，保持可读）\n\n${protocol}`,
    }
  }

  async parse(file, signal) {
    let raw
    try {
      raw = await readFile(file, { encoding: 'utf8', signal })
    } catch (error) {
      if (signal?.aborted === true) throw error
      if (hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR')) return undefined
      throw error
    }
    const parsed = parseSkillAsset(raw)
    if (parsed === undefined) {
      this.ctx.logger?.warn?.(`dsh-fangqiu-forge: bundled skill file ${file} is malformed and was skipped`)
      return undefined
    }
    if (!SKILL_NAME.test(parsed.name)) {
      this.ctx.logger?.warn?.(`dsh-fangqiu-forge: bundled skill file ${file} has invalid skill name "${parsed.name}" and was skipped`)
      return undefined
    }
    return parsed
  }
}

export function parseSkillAsset(raw) {
  const firstLineEnd = raw.indexOf('\n')
  if (firstLineEnd < 0) return undefined
  const firstLine = raw.slice(0, firstLineEnd).replace(/\r$/, '')
  if (firstLine !== '---') return undefined
  const closing = findClosingFence(raw, firstLineEnd + 1)
  if (closing === undefined) return undefined
  const frontmatter = raw.slice(firstLineEnd + 1, closing.start)
  const name = scalarField(frontmatter, 'name')
  const description = scalarField(frontmatter, 'description')
  if (name === undefined || description === undefined) return undefined
  const whenToUse = scalarField(frontmatter, 'whenToUse')
  return {
    name,
    description,
    ...(whenToUse !== undefined ? { whenToUse } : {}),
    content: raw.slice(closing.bodyStart).trim(),
  }
}

function findClosingFence(raw, start) {
  let lineStart = start
  while (lineStart <= raw.length) {
    const nextNewline = raw.indexOf('\n', lineStart)
    const lineEnd = nextNewline < 0 ? raw.length : nextNewline
    const line = raw.slice(lineStart, lineEnd).replace(/\r$/, '')
    if (line === '---') {
      return { start: lineStart, bodyStart: nextNewline < 0 ? raw.length : nextNewline + 1 }
    }
    if (nextNewline < 0) return undefined
    lineStart = nextNewline + 1
  }
  return undefined
}

function scalarField(frontmatter, key) {
  for (const line of frontmatter.split('\n')) {
    const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (match === null || match[1] !== key) continue
    const value = match[2].trim()
    if (value.length === 0) return undefined
    const quote = value[0]
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
      return value.slice(1, -1)
    }
    return value
  }
  return undefined
}

function hasErrorCode(error, code) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code
}