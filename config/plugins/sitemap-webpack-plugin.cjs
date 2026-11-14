const fs = require('fs')
const path = require('path')

/**
 * 将 src/sitemap.json 发射到当前小程序的真实 outputRoot。
 * 不依赖固定的 dist 路径，兼容工具链的预览构建目录。
 */
class SitemapPlugin {
  apply(compiler) {
    const { Compilation, sources } = compiler.webpack || require('webpack')

    compiler.hooks.thisCompilation.tap('SitemapPlugin', (compilation) => {
      const candidates = [
        path.resolve(compiler.context || process.cwd(), 'src/sitemap.json'),
        path.resolve(process.cwd(), 'src/sitemap.json'),
      ]
      const file = candidates.find((candidate) => fs.existsSync(candidate))
      if (!file) return
      const content = fs.readFileSync(file, 'utf8')
      compilation.emitAsset('sitemap.json', new sources.RawSource(content))
    })
  }
}

module.exports = SitemapPlugin
