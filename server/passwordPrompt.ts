// Password input for the server CLI (cliMain.ts): typed without echo on a
// terminal, or read line by line from piped stdin. Node has no built-in
// hidden prompt, so the terminal is put in raw mode and keys are handled here.

export interface KeyState {
  typed: string
  /** Enter was pressed: `typed` is the password. */
  done: boolean
  /** Ctrl-C or Ctrl-D on an empty line. */
  cancelled: boolean
}

/** Applies one chunk of raw terminal input (one key, or a paste) to the state. */
export function applyKeys(state: KeyState, chunk: string): KeyState {
  let { typed } = state
  for (const ch of chunk) {
    if (ch === '\r' || ch === '\n') return { typed, done: true, cancelled: false }
    if (ch === '\u0003' || (ch === '\u0004' && typed === '')) return { typed: '', done: false, cancelled: true }
    if (ch === '\u007f' || ch === '\b') {
      typed = Array.from(typed).slice(0, -1).join('')
    } else if (ch >= ' ') {
      typed += ch
    }
    // Other control characters (arrows arrive as ESC sequences) are dropped;
    // their printable tails are rare enough not to matter for a password.
  }
  return { typed, done: false, cancelled: false }
}

interface RawInput extends NodeJS.ReadableStream {
  isTTY?: boolean
  setRawMode?(mode: boolean): unknown
}

/** Prompts on `output` and reads a line from the terminal without echoing it. Null on Ctrl-C. */
export function readHidden(input: RawInput, output: NodeJS.WritableStream, prompt: string): Promise<string | null> {
  return new Promise((resolve) => {
    output.write(prompt)
    let state: KeyState = { typed: '', done: false, cancelled: false }
    input.setRawMode?.(true)
    input.setEncoding('utf8')
    input.resume()
    const onData = (chunk: string | Buffer) => {
      state = applyKeys(state, String(chunk))
      if (!state.done && !state.cancelled) return
      input.removeListener('data', onData)
      input.setRawMode?.(false)
      input.pause()
      output.write('\n')
      resolve(state.cancelled ? null : state.typed)
    }
    input.on('data', onData)
  })
}

/** Successive lines of a piped stdin, read in full on first use. Null once they run out. */
export function lineReader(input: NodeJS.ReadableStream): () => Promise<string | null> {
  let lines: Promise<string[]> | null = null
  return async () => {
    lines ??= (async () => {
      let text = ''
      input.setEncoding('utf8')
      for await (const chunk of input) text += String(chunk)
      return text.split(/\r?\n/)
    })()
    const all = await lines
    // A trailing newline leaves an empty last element; that's "no more lines".
    if (all.length === 0 || (all.length === 1 && all[0] === '')) return null
    return all.shift() ?? null
  }
}
