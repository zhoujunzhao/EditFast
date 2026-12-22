import { unlink } from 'node:fs/promises'

const rawArgs = Bun.argv.slice(2)
const shouldBuildWin = rawArgs.includes('--build-win')
const shouldTag = rawArgs.includes('--tag')
const shouldPush = rawArgs.includes('--push')

const flagSet = new Set(['--build-win', '--tag', '--push', '--version', '-v'])
const versionArgs = rawArgs.filter(arg => !flagSet.has(arg))
const rawArg = versionArgs.pop()

function runCmd(cmd: string[], errorMsg: string) {
  const proc = Bun.spawnSync(cmd, {
    stdout: 'inherit',
    stderr: 'inherit',
    stdin: 'inherit'
  })
  if ((proc.exitCode ?? 1) !== 0) {
    console.error(`❌ ${errorMsg}`)
    process.exit(proc.exitCode ?? 1)
  }
}

function buildGroupedChangelog(rawSubjects: string[]): string {
  const groups = {
    added: [] as string[],
    fixed: [] as string[],
    optimized: [] as string[],
    other: [] as string[]
  }

  for (const raw of rawSubjects) {
    const line = raw.trim()
    if (!line || /^chore:\s*release\s+v/i.test(line)) continue

    // 匹配 增加 / 新增 / feat
    const addMatch = line.match(/^(?:增加|新增|feat)(?:\([^)]+\))?[:：]\s*(.+)$/i)
    if (addMatch) {
      groups.added.push(`- ${addMatch[1].trim()}`)
      continue
    }

    // 匹配 修复 / 修正 / fix / bugfix
    const fixMatch = line.match(/^(?:修复|修正|fix|bugfix)(?:\([^)]+\))?[:：]\s*(.+)$/i)
    if (fixMatch) {
      groups.fixed.push(`- ${fixMatch[1].trim()}`)
      continue
    }

    // 匹配 优化 / 改进 / perf / refactor / style
    const optMatch = line.match(/^(?:优化|改进|perf|refactor|style)(?:\([^)]+\))?[:：]\s*(.+)$/i)
    if (optMatch) {
      groups.optimized.push(`- ${optMatch[1].trim()}`)
      continue
    }

    groups.other.push(`- ${line}`)
  }

  const sections: string[] = []
  if (groups.added.length > 0) {
    sections.push(`### ✨ 增加\n${groups.added.join('\n')}`)
  }
  if (groups.fixed.length > 0) {
    sections.push(`### 🐛 修复\n${groups.fixed.join('\n')}`)
  }
  if (groups.optimized.length > 0) {
    sections.push(`### ⚡ 优化\n${groups.optimized.join('\n')}`)
  }
  if (groups.other.length > 0) {
    sections.push(`### 📝 其他\n${groups.other.join('\n')}`)
  }

  return sections.length > 0 ? sections.join('\n\n') : '- 常规维护与细节优化'
}

let targetVersion = ''

if (rawArg) {
  const pkg = await Bun.file('package.json').json()
  const currentVersion = String(pkg.version || '0.1.0')
  const parts = currentVersion.split('.').map(n => parseInt(n, 10) || 0)
  const minor = parts[1] ?? 0
  const patch = parts[2] ?? 0

  let nextVersion = ''

  if (/^\d+\.\d+\.\*$/.test(rawArg)) {
    const [inMajor, inMinor] = rawArg.split('.')
    nextVersion = `${inMajor}.${inMinor}.${patch + 1}`
  } else if (/^\d+\.\*\.[0*]$/.test(rawArg)) {
    const [inMajor] = rawArg.split('.')
    nextVersion = `${inMajor}.${minor + 1}.0`
  } else if (/^\d+\.\d+\.\d+$/.test(rawArg)) {
    nextVersion = rawArg
  } else {
    console.error('用法: bun run version [0.1.7 | 0.1.* | 0.*.0 | 0.*.*] [--tag] [--push] [--build-win]')
    process.exit(1)
  }

  pkg.version = nextVersion
  await Bun.write('package.json', JSON.stringify(pkg, null, 2) + '\n')

  const tauriConf = await Bun.file('src-tauri/tauri.conf.json').json()
  tauriConf.version = nextVersion
  await Bun.write('src-tauri/tauri.conf.json', JSON.stringify(tauriConf, null, 2) + '\n')

  const cargoToml = await Bun.file('src-tauri/Cargo.toml').text()
  const updatedCargo = cargoToml.replace(/^version\s*=\s*"[^"]+"/m, `version = "${nextVersion}"`)
  await Bun.write('src-tauri/Cargo.toml', updatedCargo)

  targetVersion = nextVersion
  console.log(`✅ 版本号已从 ${currentVersion} 更新为: ${nextVersion}`)
} else if (shouldTag) {
  const pkg = await Bun.file('package.json').json()
  targetVersion = String(pkg.version || '')
}

if (shouldTag) {
  if (!targetVersion) {
    console.error('❌ 无法确定要打标签的版本号')
    process.exit(1)
  }
  const tagName = `v${targetVersion}`

  // 提取自上一个版本标签以来的所有提交记录并自动分组
  const prevTagProc = Bun.spawnSync(['git', 'describe', '--tags', '--abbrev=0', '--match', 'v*.*.*'], {
    stdout: 'pipe',
    stderr: 'ignore'
  })
  const prevTag = prevTagProc.exitCode === 0 ? prevTagProc.stdout.toString().trim() : ''
  const logRange = prevTag ? `${prevTag}..HEAD` : 'HEAD'
  const logProc = Bun.spawnSync(['git', 'log', logRange, '--no-merges', '--pretty=format:%s'], {
    stdout: 'pipe',
    stderr: 'ignore'
  })
  const rawLogs = logProc.exitCode === 0 ? logProc.stdout.toString().trim() : ''
  const subjects = rawLogs ? rawLogs.split(/\r?\n/) : []

  const changelogBody = buildGroupedChangelog(subjects)
  const tagMessage = `Release ${tagName}\n\n${changelogBody}`

  console.log(`📝 本次发版更新日志：\n${changelogBody}\n`)

  if (await Bun.file('src-tauri/Cargo.lock').exists()) {
    Bun.spawnSync(['cargo', 'check', '--manifest-path', 'src-tauri/Cargo.toml'], {
      stdout: 'ignore',
      stderr: 'ignore'
    })
  }

  console.log(`📦 正在提交版本变更并创建标签 ${tagName}...`)
  runCmd(['git', 'add', 'package.json', 'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml'], 'git add 失败')
  if (await Bun.file('src-tauri/Cargo.lock').exists()) {
    Bun.spawnSync(['git', 'add', 'src-tauri/Cargo.lock'])
  }
  runCmd(['git', 'commit', '-m', `chore: release ${tagName}`], 'git commit 失败（请确认工作区有变更或已配置 git 用户信息）')

  const tagMsgFile = '.git/TAG_RELEASE_MSG'
  await Bun.write(tagMsgFile, tagMessage)
  try {
    runCmd(
      ['git', 'tag', '-a', tagName, '--cleanup=verbatim', '-F', tagMsgFile],
      `创建标签 ${tagName} 失败（可能标签已存在）`
    )
  } finally {
    await unlink(tagMsgFile).catch(() => {})
  }
  console.log(`🏷️  已创建 Git 标签: ${tagName}`)

  if (shouldPush) {
    console.log('☁️  正在推送代码与标签到远程仓库...')
    runCmd(['git', 'push'], 'git push 失败')
    runCmd(['git', 'push', 'origin', tagName], `推送标签 ${tagName} 失败`)
    console.log(`🚀 已推送 ${tagName}，GitHub Actions 将自动开始构建发布！`)
  } else {
    console.log(`💡 提示: 执行 git push && git push origin ${tagName} 即可触发 GitHub 自动发版`)
  }
}

if (shouldBuildWin) {
  console.log('🚀 开始执行 Windows 单文件打包...')
  runCmd(
    ['bun', 'run', 'tauri', 'build', '--target', 'x86_64-pc-windows-msvc', '--no-bundle'],
    'Windows 单文件打包失败'
  )
}

export {}
