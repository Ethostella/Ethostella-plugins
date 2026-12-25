/** 版本与归属单一数据源：运行时帮助、评分契约和构建脚本读取 package.json，避免署名与版本漂移。 */
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
export const PACKAGE_VERSION = pkg.version
export const PACKAGE_AUTHOR = typeof pkg.author === 'string' ? pkg.author.trim() : ''
if (!PACKAGE_AUTHOR) throw new Error('package.json 缺少作者归属')
