import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { agentRoots, install, pstackHome, status, stubFiles, uninstall } from '../skill-placement.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TREE = join(ROOT, 'tree')
const DOCTOR = join(ROOT, 'scripts', 'doctor.mjs')
const PLACE = join(ROOT, 'scripts', 'place.mjs')

function makeScratchHome(agents = ['claude', 'codex', 'antigravity', 'cursor', 'grok']) {
  const home = mkdtempSync(join(tmpdir(), 'pstack-orca-test-'))
  for (const entry of agentRoots(home)) {
    if (agents.includes(entry.agent)) mkdirSync(entry.agentHome, { recursive: true })
  }
  return home
}

function runDoctor(home) {
  try {
    const stdout = execFileSync(process.execPath, [DOCTOR, '--home', home], { encoding: 'utf8' })
    return { code: 0, stdout }
  } catch (error) {
    return { code: error.status ?? 1, stdout: error.stdout ?? '', stderr: error.stderr ?? '' }
  }
}

function extractFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  assert.ok(match, 'expected YAML frontmatter')
  return match[1]
}

test('listed entrypoints are visible across all five agents while remaining manual skills stay manual', () => {
  const home = makeScratchHome()
  try {
    const res = install({ home })
    const totalSkills = readdirSync(join(TREE, 'skills')).length
    assert.equal(res.agents.length, 5)
    for (const agent of res.agents) {
      assert.equal(agent.status, 'ok')
      assert.equal(agent.placed, totalSkills)
      assert.equal(agent.added, totalSkills)
    }

    const listed = ['poteto-mode', 'interrogate', 'poteto-help']
    const sampleManual = ['unslop', 'correct', 'benchmark-checklist', 'maintain-formal-verification-skill', 'tdd', 'principle-prove-it-works']
    const sampleAlwaysListed = ['setup-pstack', 'deslop', 'grilling']

    for (const { agent, skills: root } of agentRoots(home)) {
      for (const name of listed) {
        const stubMd = readFileSync(join(root, name, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.doesNotMatch(fm, /^disable-model-invocation:/m, `${agent}/${name} should not disable model invocation`)
        assert.equal(
          existsSync(join(root, name, 'agents', 'openai.yaml')),
          false,
          `${agent}/${name} should not write Codex implicit-invocation block`
        )
      }

      for (const name of sampleManual) {
        const stubMd = readFileSync(join(root, name, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.match(fm, /^disable-model-invocation:\s*true\s*$/m, `${agent}/${name} must remain manual`)
        const hasPolicy = existsSync(join(root, name, 'agents', 'openai.yaml'))
        assert.equal(hasPolicy, agent === 'codex', `${agent}/${name} Codex policy presence`)
      }

      for (const name of sampleAlwaysListed) {
        const stubMd = readFileSync(join(root, name, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.doesNotMatch(fm, /^disable-model-invocation:/m, `${agent}/${name} stays auto-listed`)
        assert.equal(existsSync(join(root, name, 'agents', 'openai.yaml')), false)
      }
    }

    // tree/ keeps upstream frontmatter untouched
    for (const name of listed) {
      const upstream = readFileSync(join(TREE, 'skills', name, 'SKILL.md'), 'utf8')
      assert.match(extractFrontmatter(upstream), /^disable-model-invocation:\s*true\s*$/m)
    }

    const doc = runDoctor(home)
    assert.equal(doc.code, 0, doc.stdout + (doc.stderr ?? ''))
    assert.match(doc.stdout, /antigravity: \d+ stubs, 0 broken, 0 stale, 0 outdated/)
    assert.match(doc.stdout, /codex: \d+ stubs, 0 broken, 0 stale, 0 outdated/)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('poteto-help stub acts as compact routing catalog for remaining manual skills under 1024 chars', () => {
  const home = makeScratchHome(['antigravity', 'codex'])
  try {
    install({ home })
    const target = pstackHome(home).split('\\').join('/')
    for (const root of [join(home, '.gemini', 'config', 'skills'), join(home, '.agents', 'skills')]) {
      const md = readFileSync(join(root, 'poteto-help', 'SKILL.md'), 'utf8')
      const fm = extractFrontmatter(md)
      const descMatch = fm.match(/^description:\s*(".*")$/m)
      assert.ok(descMatch, 'poteto-help stub description must be valid double-quoted YAML')
      const desc = JSON.parse(descMatch[1])
      assert.ok(desc.length <= 1024, `description length ${desc.length} exceeds 1024-char Agent Skills limit`)
      for (const skill of ['/unslop', '/correct', '/benchmark-checklist', '/maintain-formal-verification-skill', '/tdd', '/principle-*']) {
        assert.ok(desc.includes(skill), `poteto-help description should name ${skill}`)
      }
      const tail = desc.split('Also locates manual pstack skills when the user names one: ')[1] ?? ''
      assert.ok(!tail.includes('/poteto-mode'), 'poteto-mode is directly listed, not duplicated in manual tail')
      assert.ok(!tail.includes('/interrogate'), 'interrogate is directly listed, not duplicated in manual tail')
      assert.ok(!tail.includes('/poteto-help'), 'poteto-help is directly listed, not duplicated in manual tail')
      assert.ok(md.includes(`This is a stub. pstack is installed at \`${target}\`.`))
      assert.ok(md.includes(`\`${target}/skills/<name>/SKILL.md\``))
    }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('poteto-help description truncates cleanly at <= 1024 chars when a tree has many manual skills', () => {
  const fakeTree = mkdtempSync(join(tmpdir(), 'pstack-orca-many-'))
  try {
    mkdirSync(join(fakeTree, 'skills', 'poteto-help'), { recursive: true })
    writeFileSync(
      join(fakeTree, 'skills', 'poteto-help', 'SKILL.md'),
      '---\nname: poteto-help\ndescription: Helps pick a pstack skill.\ndisable-model-invocation: true\n---\n\n# Poteto help\n'
    )
    for (let i = 0; i < 120; i += 1) {
      const name = `very-long-manual-skill-name-${String(i).padStart(3, '0')}`
      mkdirSync(join(fakeTree, 'skills', name), { recursive: true })
      writeFileSync(
        join(fakeTree, 'skills', name, 'SKILL.md'),
        `---\nname: ${name}\ndescription: Manual skill ${i}.\ndisable-model-invocation: true\n---\n\n# ${name}\n`
      )
    }
    const files = stubFiles('poteto-help', '/tmp/fake-pstack', { listed: ['poteto-help'] }, fakeTree)
    const fm = extractFrontmatter(files['SKILL.md'])
    const descMatch = fm.match(/^description:\s*(".*")$/m)
    assert.ok(descMatch)
    const desc = JSON.parse(descMatch[1])
    assert.ok(desc.length <= 1024, `expected <= 1024, got ${desc.length}`)
    assert.match(desc, /, and \d+ more\.$/)
  } finally {
    rmSync(fakeTree, { recursive: true, force: true })
  }
})

test('upgrade from legacy stubs removes stale Codex openai.yaml on listed skills and passes doctor', () => {
  const home = makeScratchHome(['antigravity', 'codex'])
  try {
    install({ home })
    // Simulate a pre-fix install: antigravity had disable-model-invocation: true on poteto-mode,
    // and codex had agents/openai.yaml on poteto-mode and interrogate.
    const agStub = join(home, '.gemini', 'config', 'skills', 'poteto-mode', 'SKILL.md')
    writeFileSync(agStub, readFileSync(agStub, 'utf8').replace('icon: crown', 'disable-model-invocation: true\nicon: crown'))
    const codexPolicyDir = join(home, '.agents', 'skills', 'poteto-mode', 'agents')
    mkdirSync(codexPolicyDir, { recursive: true })
    writeFileSync(join(codexPolicyDir, 'openai.yaml'), 'policy:\n  allow_implicit_invocation: false\n')

    const before = runDoctor(home)
    assert.equal(before.code, 1)
    assert.match(before.stdout, /antigravity: \d+ stubs, 0 broken, 0 stale, 1 outdated/)
    assert.match(before.stdout, /codex: \d+ stubs, 0 broken, 0 stale, 1 outdated/)
    assert.match(before.stdout, /agents\/openai\.yaml should not be there: poteto-mode/)

    install({ home })
    assert.equal(existsSync(join(codexPolicyDir, 'openai.yaml')), false)
    assert.equal(existsSync(codexPolicyDir), false, 'empty agents/ directory should be removed')
    assert.doesNotMatch(readFileSync(agStub, 'utf8'), /^disable-model-invocation:/m)

    const after = runDoctor(home)
    assert.equal(after.code, 0, after.stdout)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('dropping a manual skill updates poteto-help catalog and passes doctor', () => {
  const home = makeScratchHome(['antigravity'])
  const treeCopy = mkdtempSync(join(tmpdir(), 'pstack-orca-tree-'))
  try {
    cpSync(TREE, treeCopy, { recursive: true })
    install({ home })
    const helpPath = join(home, '.gemini', 'config', 'skills', 'poteto-help', 'SKILL.md')
    assert.ok(readFileSync(helpPath, 'utf8').includes('/tdd'))

    rmSync(join(treeCopy, 'skills', 'tdd'), { recursive: true, force: true })
    const updated = install({ home, tree: treeCopy })
    const ag = updated.agents.find((a) => a.agent === 'antigravity')
    assert.equal(ag.orphans.length, 1)
    assert.equal(ag.orphans[0].skill, 'tdd')
    assert.equal(ag.orphans[0].outcome, 'removed')
    assert.ok(!readFileSync(helpPath, 'utf8').includes('/tdd'))

    const doc = runDoctor(home)
    assert.equal(doc.code, 0, doc.stdout)
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(treeCopy, { recursive: true, force: true })
  }
})

test('CLI place.mjs round-trip preserves pstack-models.md and user-owned skills', () => {
  const home = makeScratchHome(['claude', 'antigravity'])
  try {
    const userSkillDir = join(home, '.gemini', 'config', 'skills', 'tdd')
    mkdirSync(userSkillDir, { recursive: true })
    writeFileSync(join(userSkillDir, 'SKILL.md'), 'user owned skill\n')

    const installOut = execFileSync(process.execPath, [PLACE, 'install', '--home', home], { encoding: 'utf8' })
    assert.match(installOut, /kept your own tdd/)

    const modelsPath = join(pstackHome(home), 'pstack-models.md')
    writeFileSync(modelsPath, 'bug-fix: antigravity gemini-4-neon xhigh\n')

    const st = status({ home })
    assert.equal(st.agents.find((a) => a.agent === 'antigravity').placed, readdirSync(join(TREE, 'skills')).length - 1)

    const doc = runDoctor(home)
    assert.equal(doc.code, 0, doc.stdout)

    const uninstallOut = execFileSync(process.execPath, [PLACE, 'uninstall', '--home', home], { encoding: 'utf8' })
    assert.match(uninstallOut, /kept your model choices/)
    assert.equal(readFileSync(modelsPath, 'utf8'), 'bug-fix: antigravity gemini-4-neon xhigh\n')
    assert.equal(readFileSync(join(userSkillDir, 'SKILL.md'), 'utf8'), 'user owned skill\n')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
