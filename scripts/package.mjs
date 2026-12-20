import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { join, relative, resolve } from "node:path"

const root = resolve(process.cwd())
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"))
const releaseDir = join(root, "release")
const stagingDir = join(releaseDir, "suk-tab")
const zipPath = join(releaseDir, `suk-tab-v${manifest.version}.zip`)

const required = [
  "manifest.json",
  "rules.json",
  ...Object.values(manifest.icons || {}),
  manifest.chrome_url_overrides?.newtab
].filter(Boolean)

for (const file of required) {
  if (!existsSync(join(root, file))) {
    console.error(`缺少打包所需文件: ${file}`)
    process.exit(1)
  }
}

rmSync(stagingDir, { recursive: true, force: true })
rmSync(zipPath, { force: true })
mkdirSync(stagingDir, { recursive: true })

cpSync(join(root, "manifest.json"), join(stagingDir, "manifest.json"))
cpSync(join(root, "rules.json"), join(stagingDir, "rules.json"))

for (const icon of Object.values(manifest.icons || {})) {
  const dest = join(stagingDir, icon)
  mkdirSync(join(dest, ".."), { recursive: true })
  cpSync(join(root, icon), dest)
}

// 只拷贝构建产物，且不携带 source map 和 Chrome 加载非打包扩展时生成的 _metadata
cpSync(join(root, "dist"), join(stagingDir, "dist"), {
  recursive: true,
  filter: src => {
    const name = src.split("/").pop() || ""
    return !name.endsWith(".map") && name !== "_metadata" && name !== ".DS_Store"
  }
})

execFileSync("zip", ["-r", "-X", "-q", zipPath, "."], { cwd: stagingDir })

const walk = dir => readdirSync(dir).flatMap(name => {
  const full = join(dir, name)
  return statSync(full).isDirectory() ? walk(full) : [full]
})

const files = walk(stagingDir)
const size = statSync(zipPath).size / 1024 / 1024
console.log(`打包完成: ${relative(root, zipPath)} (${size.toFixed(2)} MB)`)
console.log(`包含 ${files.length} 个文件，解压目录: ${relative(root, stagingDir)}`)
