/** Generate locale/*.json from the single runtime dictionary pair in client.js. */

import { readFile, writeFile } from 'node:fs/promises'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
let api
const context = {
  window: {
    __ModuleLoader__: {
      load(module) {
        api = module.factory(() => ({ createElement() {} }))
      },
    },
  },
  console,
  setTimeout,
  clearTimeout,
  AbortController,
}
vm.runInNewContext(
  source.replace('    // __TEST_EXPORTS__', '    return { zh, en };'),
  context,
)
for (const lang of ['zh', 'en']) {
  const dictionary = api[lang]
  const target = new URL(`../locale/${lang}.json`, import.meta.url)
  await writeFile(target, `${JSON.stringify(dictionary, null, 2)}\n`, 'utf8')
  console.log(`wrote ${target.pathname} (${Object.keys(dictionary).length} keys)`)
}
