// @vitest-environment node
import { Readable } from 'node:stream'
import { applyKeys, lineReader, type KeyState } from './passwordPrompt'

const empty: KeyState = { typed: '', done: false, cancelled: false }

function typeKeys(...chunks: string[]): KeyState {
  return chunks.reduce(applyKeys, empty)
}

describe('applyKeys', () => {
  it('collects typed and pasted characters until Enter', () => {
    expect(typeKeys('a', 'b', 'cd')).toEqual({ typed: 'abcd', done: false, cancelled: false })
    expect(typeKeys('pass', 'word\r')).toEqual({ typed: 'password', done: true, cancelled: false })
    expect(typeKeys('pasted line\n')).toMatchObject({ typed: 'pasted line', done: true })
  })

  it('handles backspace, including over a character outside the BMP', () => {
    expect(typeKeys('abc', '\u007f', 'd\r').typed).toBe('abd')
    expect(typeKeys('a⛷️', '\b', '\b', '\r').typed).toBe('a')
    expect(typeKeys('a😀', '\u007f', '\r').typed).toBe('a')
    expect(typeKeys('\u007f', 'x\r').typed).toBe('x')
  })

  it('cancels on Ctrl-C, and on Ctrl-D with nothing typed', () => {
    expect(typeKeys('abc', '\u0003')).toEqual({ typed: '', done: false, cancelled: true })
    expect(typeKeys('\u0004').cancelled).toBe(true)
    expect(typeKeys('a', '\u0004').cancelled).toBe(false)
  })

  it('drops other control characters', () => {
    expect(typeKeys('a\u0001\tb\r').typed).toBe('ab')
  })
})

describe('lineReader', () => {
  it('hands out piped lines in order, then null', async () => {
    const next = lineReader(Readable.from(['first pass', 'word\r\nsecond\n']))
    expect(await next()).toBe('first password')
    expect(await next()).toBe('second')
    expect(await next()).toBeNull()
  })

  it('returns null for empty input', async () => {
    expect(await lineReader(Readable.from([]))()).toBeNull()
  })
})
