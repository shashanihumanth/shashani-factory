import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8')
const manifest = JSON.parse(read('package.json'))
const rows = [...read('cordis.patch.yml').matchAll(/^ +name: ['"]?(shashani-factory(?:\/[\w-]+)?)['"]?$/gm)].map(match => match[1]!)

/** Resolves a specifier through this package's own exports, as dsh does after installation. */
const resolve = (specifier: string): string => fileURLToPath(import.meta.resolve(specifier))

test('the patch inserts at least the root row', () => {
  assert.ok(rows.includes(manifest.name))
})

for (const row of rows) {
  test(`${row} is a loadable plugin with a title, a description and an icon`, async () => {
    assert.equal(typeof (await import(row)).apply, 'function')

    const { meta } = JSON.parse(readFileSync(resolve(`${row}/locale/en.json`), 'utf8'))
    assert.ok(meta.title.trim())
    assert.match(meta.description, /\.$/)

    const icon = row === manifest.name ? read(manifest.icon) : readFileSync(resolve(`${row}/icon`), 'utf8')
    assert.match(icon, /^<svg /)
    assert.ok(Buffer.byteLength(icon) <= 256 * 1024)
  })
}

test('the detail document is one self-contained 640x300 image', () => {
  const { detail } = JSON.parse(read('locale/en.json')).meta
  const image = /^!\[[^\]]+\]\(([\w.-]+)\)\n$/.exec(read(detail))?.[1]
  assert.ok(image)
  const svg = read(`docs/${image}`)
  assert.match(svg, /width="640" height="300" viewBox="0 0 640 300"/)
  assert.doesNotMatch(svg, /<(text|style|script|image|foreignObject)|href=/)
})
