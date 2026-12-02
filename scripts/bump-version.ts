const rawArg = Bun.argv.slice(2).pop()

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
    console.error('用法: bun run build-windows [0.1.4 | 0.1.* | 0.*.0 | 0.*.*]')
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

  console.log(`✅ 版本号已从 ${currentVersion} 更新为: ${nextVersion}`)
}

export {}
