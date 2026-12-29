import assert from 'node:assert/strict'
import test from 'node:test'
import type { LaunchOptions } from 'playwright'

const { default: windowsChromeQA } = await import(new URL('../tools/windowsChromeQA.mjs', import.meta.url).href) as {
  default: (options: LaunchOptions, platform: NodeJS.Platform) => LaunchOptions
}
const prefix = '--disable-features='
const features = (args: string[]) => {
  const flags = args.filter(flag => flag.startsWith(prefix))
  assert.equal(flags.length, 1)
  return flags[0].slice(prefix.length).split(',')
}

test('Windows test profiles replace the pinned Playwright list with one complete list', () => {
  const opts = windowsChromeQA({ channel: 'chrome', headless: true }, 'win32')
  assert(Array.isArray(opts.ignoreDefaultArgs))
  const previous = features(opts.ignoreDefaultArgs)
  assert.equal(previous.length, 17)
  const active = features(opts.args!)
  assert.deepEqual(active, [...previous, 'AutofillAiWalletPrivatePasses', 'AutofillAmbientAutofill'])
  assert.equal(new Set(active).size, 19)
  assert.equal(opts.channel, 'chrome')
  assert.equal(opts.headless, true)
})

test('Windows background tests retain cache options and merge extra switches once', () => {
  const overrides = ['--disable-back-forward-cache']
  const args = ['--example', prefix + 'ExampleOne,AutofillAmbientAutofill', prefix + 'ExampleTwo,ExampleOne']
  const input = { channel: 'msedge', args, ignoreDefaultArgs: overrides }
  const result = windowsChromeQA(input, 'win32')
  assert.equal(result.channel, 'msedge')
  assert(Array.isArray(result.ignoreDefaultArgs))
  assert(result.ignoreDefaultArgs.includes(overrides[0]))
  assert.deepEqual(features(result.args!).slice(19), ['ExampleOne', 'ExampleTwo'])
  assert.equal(result.args![0], '--example')
  assert.deepEqual(windowsChromeQA(result, 'win32'), result)
  assert.deepEqual(overrides, ['--disable-back-forward-cache'])
  assert.equal(args.length, 3)
  assert.equal(windowsChromeQA({ ignoreDefaultArgs: true }, 'win32').ignoreDefaultArgs, true)
})

test('Chromium launch options outside Windows pass through untouched', () => {
  const input = { channel: 'chrome', headless: true, args: ['--example'] }
  for (const platform of ['linux', 'darwin'] as const) {
    assert.equal(windowsChromeQA(input, platform), input)
  }
})
