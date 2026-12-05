#!/usr/bin/env node
// Starts the plugin the way Orca's worker does, against a scratch home. Usage:
//   node activate.mjs <home> [install|status|uninstall] [--dry-run]
// Prints what the plugin logged while it started and the commands it registered, then runs the command if one is given.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const MARK = '.verify-pstack-orca-home'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')

function fail(message) {
  console.error(message)
  process.exit(1)
}

const [given, command, flag, ...extra] = process.argv.slice(2)
if (!given || (flag && flag !== '--dry-run') || extra.length) fail('Usage: node activate.mjs <home> [install|status|uninstall] [--dry-run]')
const home = resolve(given)
// Why: the plugin takes the home folder from the system, so a wrong one here would be the real one.
if (!existsSync(join(home, MARK))) fail(`Not a scratch home made by home.mjs: ${home}`)
process.env.HOME = home
process.env.USERPROFILE = home
if (resolve(homedir()) !== home) fail(`Could not point the home folder at ${home}: it is still ${homedir()}`)

const commands = new Map()
const orca = {
  commands: { register: (id, handler) => commands.set(id, handler) },
  panels: { handle: () => {} },
  log: (message) => console.log(`log: ${message}`)
}
const { default: activate } = await import(pathToFileURL(join(ROOT, 'main.mjs')).href)
await activate(orca)
console.log(`commands: ${[...commands.keys()].join(', ')}`)
if (command) {
  const handler = commands.get(`pstack.${command}`)
  if (!handler) fail(`No command pstack.${command}`)
  console.log(await handler({ dryRun: flag === '--dry-run' }))
}
