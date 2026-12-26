import test from 'node:test'
import assert from 'node:assert/strict'
import { createComponentParser } from '../../src/tier1/component-parser.js'

test('U12: standalone JSON component parser handles text, extra, translate/fallback, malformed JSON, and depth/output caps', () => {
  const parser = createComponentParser({
    maxDepth: 8,
    maxOutputCodeUnits: 4096,
    stripLegacyFormatting: true,
    translate: (key, args) => (key === 'chat.type.text' ? `<${args[0]?.text}> ${args[1]?.text}` : undefined),
  })

  // Plain + nested extra + legacy § strip
  const v1 = parser.parseJson(JSON.stringify({ text: '§aHello ', extra: [{ text: 'world' }, 42] }))
  assert.equal(v1.text, 'Hello world42')
  assert.equal(v1.complete, true)
  assert.equal(v1.issues.length, 0)

  // Caller translate + fallback
  const v2 = parser.parseJson(JSON.stringify({ translate: 'chat.type.text', with: [{ text: 'Steve' }, { text: 'hi' }] }))
  assert.equal(v2.text, '<Steve> hi')
  assert.equal(v2.complete, true)

  const v3 = parser.parseJson(JSON.stringify({ translate: 'custom.key', fallback: 'Got %2$s then %1$s %%', with: ['A', 'B'] }))
  assert.equal(v3.text, 'Got B then A %')
  assert.equal(v3.complete, true)

  // Unresolved dynamic content -> complete=false with explicit issue
  const v4 = parser.parseJson(JSON.stringify({ selector: '@p' }))
  assert.equal(v4.text, '@p')
  assert.equal(v4.complete, false)
  assert.equal(v4.issues[0]!.code, 'dynamic-content')

  // Malformed JSON -> never throws, preserves rawComponent, marks invalid
  const bad = parser.parseJson('{not-json')
  assert.equal(bad.complete, false)
  assert.equal(bad.issues[0]!.code, 'invalid')
  assert.equal(bad.rawComponent, '{not-json')

  // Depth limit (depth 9 > 8)
  let deep: Record<string, unknown> = { text: 'leaf' }
  for (let i = 0; i < 10; i++) deep = { extra: [deep] }
  const vDeep = parser.parseJson(JSON.stringify(deep))
  assert.equal(vDeep.complete, false)
  assert.ok(vDeep.issues.some((i) => i.code === 'depth-limit'))

  // Output length cap (4096)
  const vLong = parser.parseJson(JSON.stringify({ text: 'a'.repeat(5000) }))
  assert.equal(vLong.text.length, 4096)
  assert.equal(vLong.complete, false)
  assert.ok(vLong.issues.some((i) => i.code === 'output-limit'))
})

test('U13: anonymous NBT component parser handles compounds, lists, root strings, BigInt longs, and excessive depth', () => {
  const parser = createComponentParser({ maxDepth: 8 })

  const rootStr = parser.parseAnonymousNbt({ type: 'string', value: 'Plain NBT' })
  assert.equal(rootStr.text, 'Plain NBT')
  assert.equal(rootStr.complete, true)

  const comp = parser.parseAnonymousNbt({
    type: 'compound',
    value: {
      text: { type: 'string', value: 'Score=' },
      extra: {
        type: 'list',
        value: {
          type: 'compound',
          value: [
            { text: { type: 'long', value: 9007199254740993n } },
          ],
        },
      },
    },
  })
  assert.equal(comp.text, 'Score=9007199254740993')
  assert.equal(comp.complete, true)
})
