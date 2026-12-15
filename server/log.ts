// Server-side logging to stderr, which Docker collects as the container log.
// The browser's debug() helper is gated by localStorage and can't run here.
export function logError(context: string, err: unknown): void {
  const detail = err instanceof Error ? (err.stack ?? err.message) : String(err)
  process.stderr.write(`[couloir] ${context}: ${detail}\n`)
}

/**
 * Text from a request, made safe to log: control, formatting and line
 * separator characters removed (so it can't forge a log line), and capped.
 */
export function forLog(text: string, maxLength: number): string {
  const clean = text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
  return clean.length > maxLength ? `${clean.slice(0, maxLength)}…` : clean
}

/**
 * One line per sign-in attempt. The address comes before the username, which is
 * quoted, so nothing typed as a username can pass for an address.
 */
export function logSignIn(status: number, ip: string, username: string | null): void {
  const outcome = status < 300 ? 'ok' : status === 429 ? 'rate-limited' : 'failed'
  const who = username === null ? '' : ` user ${JSON.stringify(forLog(username, 30))}`
  // Node reports IPv4 clients on a dual-stack socket as ::ffff:192.0.2.7.
  const address = forLog(ip, 64).replace(/^::ffff:(?=\d+\.)/i, '')
  process.stderr.write(`couloir sign-in ${outcome} (${status}) from ${address}${who}\n`)
}
