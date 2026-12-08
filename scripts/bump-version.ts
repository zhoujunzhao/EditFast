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
  // 未传新版本号但单独传了 --tag 时，读取当前 package.json 版本号
  const pkg = await Bun.file('package.json').json()
  targetVersion = String(pkg.version || '')
}

if (shouldTag) {
  if (!targetVersion) {
    console.error('❌ 无法确定要打标签的版本号')
    process.exit(1)
  }
  const tagName = `v${targetVersion}`

  // 同步更新 Cargo.lock 中的版本号（如存在）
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
  runCmd(['git', 'tag', '-a', tagName, '-m', `Release ${tagName}`], `创建标签 ${tagName} 失败（可能标签已存在）`)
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