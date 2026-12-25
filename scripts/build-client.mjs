/**
 * 构建浏览器端 client.js：把服务端同一套默认值、42 文体（含文学写作专项设置选项）、30 作家名录内联进 scripts/client-app.js。
 * 用法：node scripts/build-client.mjs（在插件目录或任意目录运行均可）。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const load = async name => import(pathToFileURL(join(ROOT, name)).href)
const genres = await load('genres.js')
const writers = await load('writers.js')
const settings = await load('settings.js')
const contextRules = await load('context-rules.js')
const packageJson = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'))
if (typeof packageJson.version !== 'string' || packageJson.version.trim() === '') throw new Error('package.json 缺少版本号')
if (typeof packageJson.author !== 'string' || packageJson.author.trim() === '') throw new Error('package.json 缺少作者归属')

const data = {
  packageVersion: packageJson.version,
  packageAuthor: packageJson.author.trim(),
  categories: genres.MODERN_CATEGORIES,
  genres: genres.MODERN_GENRES,
  genreMap: genres.MODERN_GENRE_MAP,
  attrLabels: genres.MODERN_ATTRIBUTE_LABELS,
  literatureCategoryKey: genres.LITERATURE_CATEGORY_KEY,
  literatureOptions: genres.LITERATURE_OPTIONS,
  literatureDefaults: genres.LITERATURE_DEFAULTS,
  literatureLabels: genres.LITERATURE_SETTING_LABELS,
  literaryGuidance: genres.LITERARY_GUIDANCE,
  writers: writers.WRITERS,
  writerMap: writers.WRITER_MAP,
  styleGroups: writers.STYLE_GROUPS,
  templateTypes: settings.TEMPLATE_TYPES,
  scales: settings.SCALES,
  titleSources: settings.TITLE_SOURCES,
  ancientGenres: settings.ANCIENT_GENRES,
  branches: settings.BRANCHES,
  branchLabels: settings.BRANCH_LABELS,
  defaultSettings: settings.DEFAULT_SETTINGS,
  safetyFloor: settings.SAFETY_FLOOR,
  customStyleMinChars: settings.CUSTOM_STYLE_MIN_CHARS,
  aiDisclaimer: settings.AI_RATE_DISCLAIMER,
  useScenes: contextRules.USE_SCENES,
  audienceTypes: contextRules.AUDIENCE_TYPES,
}

const template = await readFile(join(ROOT, 'scripts', 'client-app.js'), 'utf8')
const marker = 'const DATA = __LITERATURE_DATA__'
if (!template.includes(marker)) throw new Error('client-app.js 中缺少数据占位符')
const json = JSON.stringify(data)
const output = template.replace(marker, 'const DATA = ' + json)
if (output.includes('__LITERATURE_DATA__')) throw new Error('构建结果仍有未替换的数据占位符')
const banner = '/* 自动生成：由 scripts/build-client.mjs 从 scripts/client-app.js 构建，请勿直接手改本文件。 */\n'
await writeFile(join(ROOT, 'client.js'), banner + output, 'utf8')
const counts = { version: data.packageVersion, categories: data.categories.length, genres: data.genres.length, writers: data.writers.length, bytes: Buffer.byteLength(output, 'utf8') }
if (counts.categories !== 7 || counts.genres !== 42 || counts.writers !== 30) throw new Error('名录数量异常：' + JSON.stringify(counts))
process.stdout.write('client.js 构建完成：' + JSON.stringify(counts) + '\n')
