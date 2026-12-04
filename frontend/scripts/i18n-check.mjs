// Translation checks for the app (run from frontend/):
//
//   node scripts/i18n-check.mjs [files…]        every t('…') / tn(n, '…', '…') key without a Spanish or Russian translation
//   node scripts/i18n-check.mjs --raw [files…]  visible English text that is not wrapped in t() yet (heuristic)
//
// With no files, the whole src/ is checked. Exit code 1 when something is missing (useful in CI).

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const { DICT } = await import('../src/i18n/dict/index.ts')

const args = process.argv.slice(2)
const raw = args[0] === '--raw'
const given = raw ? args.slice(1) : args
const root = fileURLToPath(new URL('../src/', import.meta.url))

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return f === 'i18n' ? [] : walk(p)
    return /\.(tsx?|mjs)$/.test(f) && !/\.d\.ts$/.test(f) ? [p] : []
  })
}
const files = given.length ? given : walk(root)

const STR = String.raw`'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|\`([^\`$]*)\``
const unq = (m, i) => (m[i] ?? m[i + 1] ?? m[i + 2] ?? '').replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n')
const lineOf = (src, idx) => src.slice(0, idx).split('\n').length

let problems = 0
for (const file of files) {
  const src = readFileSync(file, 'utf8')
  const rel = relative(process.cwd(), file)
  if (!raw) {
    const keys = []
    for (const m of src.matchAll(new RegExp(String.raw`\bt\(\s*(?:${STR})`, 'g'))) keys.push([unq(m, 1), m.index])
    for (const m of src.matchAll(new RegExp(String.raw`\btn\([^,]+,\s*(?:${STR})\s*,\s*(?:${STR})`, 'g'))) {
      keys.push([unq(m, 1), m.index], [unq(m, 4), m.index])
    }
    for (const [k, at] of keys) {
      for (const lang of ['es', 'ru']) {
        if (DICT[lang][k] === undefined) { problems++; console.log(`${rel}:${lineOf(src, at)}  [${lang}] ${JSON.stringify(k)}`) }
      }
    }
  } else {
    if (!file.endsWith('.tsx') && !file.endsWith('.ts')) continue
    const lines = src.split('\n')
    lines.forEach((line, i) => {
      const hits = []
      if (/^\s*(\/\/|\*|\/\*)/.test(line) || /\bimport\b/.test(line)) return
      // JSX text between tags: >Some words<
      for (const m of line.matchAll(/>\s*([^<>{}]*[A-Za-z]{2,}[^<>{}]*?)\s*(?=<|\{|$)/g)) {
        const s = m[1].trim()
        if (s && /[A-Za-z]{2,}/.test(s) && !/^[\w.-]+$/.test(s) && !/=>|\(\)|&&|\|\|/.test(s)) hits.push(s)
      }
      // Text props
      for (const m of line.matchAll(/\b(placeholder|title|aria-label|alt|label|hint|empty)="([^"]*[A-Za-z]{2,}[^"]*)"/g)) hits.push(`${m[1]}="${m[2]}"`)
      // Messages in calls
      for (const m of line.matchAll(/\b(toast|alert|confirm|setError|setStatus|setMsg|setNote|notify|show)\(\s*['"`]([^'"`]*[A-Za-z]{3,}[^'"`]*)['"`]/g)) hits.push(`${m[1]}('${m[2]}')`)
      for (const m of line.matchAll(/new Error\(\s*['"`]([^'"`]*[A-Za-z]{3,}[^'"`]*)['"`]/g)) hits.push(`Error('${m[1]}')`)
      for (const h of hits) { problems++; console.log(`${rel}:${i + 1}  ${h.slice(0, 140)}`) }
    })
  }
}
console.log(problems ? `\n${problems} ${raw ? 'untranslated strings (some may be false positives: names, codes, examples)' : 'missing translations'}` : 'OK — nothing missing')
process.exit(problems ? 1 : 0)
