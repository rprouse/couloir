import { createInterface } from 'node:readline/promises'
import { runCli, type CliIo } from './cli'
import { logError } from './log'
import { lineReader, readHidden } from './passwordPrompt'

// Entry for dist-server/cli.js (and `npm run cli`). No top-level await: the
// bundle inlines BetterAuth's dynamic imports as module namespaces placed
// after the entry code, and a top-level await would pause evaluation before
// they're initialized (see the Phase 23 plan, 23.0 findings).

const interactive = Boolean(process.stdin.isTTY)
const nextPipedLine = lineReader(process.stdin)

const io: CliIo = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
  async confirm(question) {
    if (!interactive) return false
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    try {
      return /^y(es)?$/i.test((await rl.question(question)).trim())
    } finally {
      rl.close()
    }
  },
  async readPassword(prompt) {
    if (!interactive) return nextPipedLine()
    const typed = await readHidden(process.stdin, process.stdout, prompt)
    if (typed === null) {
      // Ctrl-C: stop as a shell would.
      process.stdout.write('Cancelled.\n')
      process.exit(130)
    }
    return typed
  },
  interactive,
  env: process.env,
}

runCli(process.argv.slice(2), io).then(
  (code) => process.exit(code),
  (err: unknown) => {
    logError('cli', err)
    process.exit(1)
  },
)
