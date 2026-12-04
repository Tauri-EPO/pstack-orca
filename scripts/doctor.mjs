#!/usr/bin/env node
// Checks an install without writing: each stub must point at a pstack home that has its skill, carry the installed version,
// and hold what the installer would write now from that pstack home.
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { agentRoots, pstackHome, stubFiles } from '../skill-placement.mjs'

const USAGE = 'Usage: node scripts/doctor.mjs --home <dir>'
const MARKER = '.pstack-orca.json'
const SHOWN = 5

// Why 2: exit code 1 means a broken, stale or outdated stub.
function fail(message) {
  console.error(`${message}\n${USAGE}`)
  process.exit(2)
}

function attempt(read) {
  try {
    return read()
  } catch {
    return undefined
  }
}

const isFolder = (path) => attempt(() => statSync(path).isDirectory()) === true
// Why: a VERSION saved with CRLF is still the same version.
const clean = (version) => (typeof version === 'string' ? version.replace(/\r\n/g, '\n').trim() : '')

// Why lstat: same test as the installer, so a link the user made is never counted as a stub.
function stubs(root) {
  if (!isFolder(root)) return []
  return readdirSync(root).filter(
    (name) => attempt(() => lstatSync(join(root, name)).isDirectory() && lstatSync(join(root, name, MARKER)).isFile()) === true
  )
}

function broken(dir, skill) {
  const text = attempt(() => readFileSync(join(dir, 'SKILL.md'), 'utf8'))
  const pointed = text?.match(/^This is a stub\. pstack is installed at `([^`\r\n]+)`\./m)?.[1]
  if (!pointed) return 'names no pstack home'
  if (!isFolder(pointed)) return `points at ${pointed}, which does not exist`
  if (attempt(() => statSync(join(pointed, 'skills', skill, 'SKILL.md')).isFile()) !== true) return `${pointed} does not have this skill`
  return null
}

// Why the first differing line: VERSION has several lines, and the first one often still matches.
function stale(recorded, installed) {
  if (recorded === installed && installed) return null
  if (!recorded) return 'records no version'
  if (!installed) return 'pstack home has no VERSION'
  const [have, want] = [recorded.split('\n'), installed.split('\n')]
  let line = 0
  while (have[line] === want[line]) line += 1
  return `records "${have[line] ?? ''}", pstack home has "${want[line] ?? ''}"`
}

function outdated(dir, skill, target, shape) {
  // Why the pstack home as the tree: the check is about this install, not about how far the checkout has moved from it.
  const expected = attempt(() => stubFiles(skill, target, shape, target))
  // Why: a skill the pstack home lacks has no expected stub; a stub that points there is already reported as broken.
  if (!expected) return null
  const reasons = []
  for (const [file, want] of Object.entries(expected)) {
    const have = attempt(() => readFileSync(join(dir, file), 'utf8')) ?? null
    if (have === want) continue
    reasons.push(want === null ? `${file} should not be there` : have === null ? `${file} is missing` : `${file} differs from what the installer writes`)
  }
  return reasons.join(' and ') || null
}

// Why no default: a check must never land on the real home folder by accident.
const [flag, value, ...extra] = process.argv.slice(2)
if (flag !== '--home' || !value || value.startsWith('-') || extra.length) fail('--home needs a folder, and is the only option')
const home = resolve(value)
if (!isFolder(home)) fail(`Not a folder: ${home}`)

const target = pstackHome(home)
const installed = clean(attempt(() => readFileSync(join(target, 'VERSION'), 'utf8')))
console.log(`pstack home: ${target} (${installed.split('\n')[0] || 'no VERSION'})`)

let bad = 0
for (const { agent, skills: root, ...shape } of agentRoots(home)) {
  const counts = { broken: 0, stale: 0, outdated: 0 }
  const found = new Map()
  const note = (kind, reason, skill) => {
    if (!reason) return
    counts[kind] += 1
    found.set(`${kind}, ${reason}`, [...(found.get(`${kind}, ${reason}`) ?? []), skill])
  }
  const names = stubs(root)
  for (const skill of names) {
    const dir = join(root, skill)
    note('broken', broken(dir, skill), skill)
    note('stale', stale(clean(attempt(() => JSON.parse(readFileSync(join(dir, MARKER), 'utf8')).version)), installed), skill)
    note('outdated', outdated(dir, skill, target, shape), skill)
  }
  bad += counts.broken + counts.stale + counts.outdated
  console.log(`${agent}: ${names.length} stubs, ${counts.broken} broken, ${counts.stale} stale, ${counts.outdated} outdated`)
  // Why capped: one changed VERSION makes every stub stale, and sixty names say nothing the count does not.
  for (const [problem, skills] of found) {
    const all = skills.length === names.length && names.length > 1
    const more = skills.length > SHOWN ? `, +${skills.length - SHOWN} more` : ''
    console.log(`  ${problem}: ${all ? `all ${names.length}` : skills.slice(0, SHOWN).join(', ') + more}`)
  }
}
if (bad) {
  console.log('Run the installer again to fix broken, stale or outdated stubs.')
  process.exitCode = 1
}
