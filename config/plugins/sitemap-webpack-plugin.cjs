const fs = require('fs')
const path = require('path')

/**
 * 将 src/sitemap.json、src/theme.json 发射到当前小程序的真实 outputRoot。
 * 不依赖固定的 dist 路径，兼容工具链的预览构建目录。
 */
const EMIT_FILES = ['sitemap.json', 'theme.json']

class SitemapPlugin {
  apply(compiler) {
    const { Compilation, sources } = compiler.webpack || require('webpack')

    compiler.hooks.thisCompilation.tap('SitemapPlugin', (compilation) => {
      for (const name of EMIT_FILES) {
        const candidates = [
          path.resolve(compiler.context || process.cwd(), `src/${name}`),
          path.resolve(process.cwd(), `src/${name}`),
        ]
        const file = candidates.find((candidate) => fs.existsSync(candidate))
        if (!file) continue
        const content = fs.readFileSync(file, 'utf8')
        compilation.emitAsset(name, new sources.RawSource(content))
      }
    })
  }
}

module.exports = SitemapPlugin
