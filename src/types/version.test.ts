import pkg from '../../package.json'
import { APP_VERSION } from '.'

// The version is kept in two places: package.json and APP_VERSION (shown in
// the About dialog and written into backups). AGENTS.md asks for both to be
// bumped, by semantic versioning, with every change.
describe('APP_VERSION', () => {
  it('matches package.json', () => {
    expect(APP_VERSION).toBe(pkg.version)
  })

  it('is a semantic version', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
