import z from '@deepseek-ai/schemastery'
import { AI_RATE_DEFAULT_TARGET, ANCIENT_GENRES, DEFAULT_PRINCIPLES, DEFAULT_SETTINGS, DEFAULT_TEMPLATE_WEIGHTS } from './settings.js'
import { LITERATURE_DEFAULTS, LITERATURE_OPTIONS } from './genres.js'

const principleSchema = z.object({
  id: z.string().default(''),
  name: z.string().default(''),
  weight: z.number().min(0).max(100).default(50),
  scale: z.union(['strict', 'standard', 'loose']).default('standard'),
  custom: z.boolean().default(false),
})
const templateSchema = z.object({
  shu: z.number().min(0).max(100).default(DEFAULT_TEMPLATE_WEIGHTS.shu),
  ji: z.number().min(0).max(100).default(DEFAULT_TEMPLATE_WEIGHTS.ji),
  zhi: z.number().min(0).max(100).default(DEFAULT_TEMPLATE_WEIGHTS.zhi),
  zhuan: z.number().min(0).max(100).default(DEFAULT_TEMPLATE_WEIGHTS.zhuan),
  tu: z.number().min(0).max(100).default(DEFAULT_TEMPLATE_WEIGHTS.tu),
  biao: z.number().min(0).max(100).default(DEFAULT_TEMPLATE_WEIGHTS.biao),
  lu: z.number().min(0).max(100).default(DEFAULT_TEMPLATE_WEIGHTS.lu),
}).default({ ...DEFAULT_TEMPLATE_WEIGHTS })
const outlineSchema = z.object({
  titleSource: z.union(['mixed', 'ai', 'self']).default(DEFAULT_SETTINGS.ancient.outline.titleSource),
  useStyleReference: z.boolean().default(DEFAULT_SETTINGS.ancient.outline.useStyleReference),
  styleReference: z.string().default(DEFAULT_SETTINGS.ancient.outline.styleReference),
  validate: z.boolean().default(DEFAULT_SETTINGS.ancient.outline.validate),
  validateStrictness: z.union(['strict', 'standard', 'loose']).default(DEFAULT_SETTINGS.ancient.outline.validateStrictness),
}).default({ ...DEFAULT_SETTINGS.ancient.outline })
const principlesSchema = z.object({
  confirmBeforeUse: z.boolean().default(DEFAULT_SETTINGS.ancient.principles.confirmBeforeUse),
  items: z.array(principleSchema).default(DEFAULT_PRINCIPLES.map(item => ({ ...item }))),
}).default({ confirmBeforeUse: DEFAULT_SETTINGS.ancient.principles.confirmBeforeUse, items: DEFAULT_PRINCIPLES.map(item => ({ ...item })) })
const ancientSchema = z.object({
  genre: z.union(ANCIENT_GENRES).default(DEFAULT_SETTINGS.ancient.genre),
  template: templateSchema,
  outline: outlineSchema,
  principles: principlesSchema,
}).default({ ...DEFAULT_SETTINGS.ancient })
const literatureSchema = z.object({
  perspective: z.union(LITERATURE_OPTIONS.perspective.map(item => item.key)).default(LITERATURE_DEFAULTS.perspective),
  language: z.union(LITERATURE_OPTIONS.language.map(item => item.key)).default(LITERATURE_DEFAULTS.language),
  emotion: z.union(LITERATURE_OPTIONS.emotion.map(item => item.key)).default(LITERATURE_DEFAULTS.emotion),
  pacing: z.union(LITERATURE_OPTIONS.pacing.map(item => item.key)).default(LITERATURE_DEFAULTS.pacing),
  ending: z.union(LITERATURE_OPTIONS.ending.map(item => item.key)).default(LITERATURE_DEFAULTS.ending),
  poetryForm: z.union(LITERATURE_OPTIONS.poetryForm.map(item => item.key)).default(LITERATURE_DEFAULTS.poetryForm),
}).default({ ...LITERATURE_DEFAULTS })
const modernSchema = z.object({
  genre: z.string().default(DEFAULT_SETTINGS.modern.genre),
  literature: literatureSchema,
}).default({ ...DEFAULT_SETTINGS.modern })
const aiRateSchema = z.object({
  showHint: z.boolean().default(DEFAULT_SETTINGS.aiRate.showHint),
  targetMax: z.number().min(0).max(100).default(AI_RATE_DEFAULT_TARGET),
  autoReduceOnRequest: z.boolean().default(DEFAULT_SETTINGS.aiRate.autoReduceOnRequest),
}).default({ ...DEFAULT_SETTINGS.aiRate })
const innovationSchema = z.object({
  enabled: z.boolean().default(false),
  hardBoundaries: z.array(z.string()).default(['topic', 'compliance']),
  candidatesPerRound: z.number().min(1).max(8).default(3),
  maxRounds: z.union([5, 10]).default(10),
  relaxPassAverage: z.number().min(2.5).max(5).default(2.5),
}).default({ ...DEFAULT_SETTINGS.innovation })
const infoDataSchema = z.object({
  enabled: z.boolean().default(true),
  passScore: z.number().min(0).max(100).default(80),
  maxAttempts: z.number().min(1).max(3).default(3),
}).default({ ...DEFAULT_SETTINGS.infoData })
const writingSchema = z.object({
  generationMode: z.union(['whole', 'module']).default('whole'),
  targetWords: z.number().min(0).max(2000000).default(0),
  tolerancePercent: z.number().min(0).max(50).default(10),
}).default({ ...DEFAULT_SETTINGS.writing })
const contextSchema = z.object({
  useScene: z.string().default(''), audience: z.string().default(''),
  customAudienceType: z.string().default(''), customAudienceFocus: z.string().default(''),
}).default({ ...DEFAULT_SETTINGS.context })
const customStyleSchema = z.object({
  id: z.string().default(''),
  name: z.string().default(''),
  branch: z.union(['ancient', 'modern']).default('modern'),
  styleGroup: z.string().default('自定义'),
  text: z.string().default(''),
  createdAt: z.string().default(''),
  updatedAt: z.string().default(''),
})
const styleSchema = z.object({
  ancientWriterId: z.string().default(''),
  modernWriterId: z.string().default(''),
  customStyles: z.array(customStyleSchema).default([]),
}).default({ ancientWriterId: '', modernWriterId: '', customStyles: [] })
const tableSchema = z.object({
  strictSource: z.boolean().default(true),
  missingPlaceholder: z.string().default('待核实'),
}).default({ strictSource: true, missingPlaceholder: '待核实' })

export const Config = z.object({
  branch: z.union(['ancient', 'modern']).default(DEFAULT_SETTINGS.branch),
  autoDetect: z.boolean().default(DEFAULT_SETTINGS.autoDetect),
  autoExecute: z.boolean().default(DEFAULT_SETTINGS.autoExecute),
  ancient: ancientSchema,
  modern: modernSchema,
  aiRate: aiRateSchema,
  style: styleSchema,
  table: tableSchema,
  innovation: innovationSchema,
  infoData: infoDataSchema,
  writing: writingSchema,
  context: contextSchema,
  // 0.2.0 旧字段：保留在 schema 中以便读取并自动迁移；新保存只写新结构。
  template: z.any(),
  outline: z.any(),
  principles: z.any(),
}).volatile()
