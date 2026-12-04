// All dictionaries merged: common words first, then each part of the app (a part's own wording wins).
import board from './board.ts'
import common from './common.ts'
import loads from './loads.ts'
import people from './people.ts'
import site from './site.ts'
import tools from './tools.ts'

const parts = [common, site, tools, board, loads, people]

export const DICT: Record<'es' | 'ru', Record<string, string>> = {
  es: Object.assign({}, ...parts.map((p) => p.es)),
  ru: Object.assign({}, ...parts.map((p) => p.ru)),
}
