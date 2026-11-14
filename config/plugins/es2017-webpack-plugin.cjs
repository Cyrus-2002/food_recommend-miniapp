const esbuild = require('esbuild')

/**
 * 将最终 JS 产物降级到 ES2017。
 * 微信 CI 的内置解析器不接受 ?? / ?. 等较新语法，否则会报
 * invalid file: xxx.js ... SyntaxError: Unexpected token ?
 */
class Es2017Plugin {
  apply(compiler) {
    const webpack = compiler.webpack || require('webpack')
    const { Compilation, sources } = webpack

    compiler.hooks.thisCompilation.tap('Es2017Plugin', (compilation) => {
      compilation.hooks.processAssets.tapPromise(
        {
          name: 'Es2017Plugin',
          stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_TRANSFER
        },
        async () => {
          const assets = compilation.getAssets()
          for (const { name, source } of assets) {
            if (!name.endsWith('.js')) continue
            const raw = source.source()
            const code = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw)
            const result = await esbuild.transform(code, {
              target: 'es2017',
              format: 'cjs',
              loader: 'js',
              charset: 'utf8',
              legalComments: 'none',
              sourcefile: name
            })
            const output = result.code.replace(/\n?\/\/# sourceMappingURL=.*$/gm, '')
            compilation.updateAsset(name, new sources.RawSource(output))
            if (compilation.getAsset(`${name}.map`)) {
              compilation.deleteAsset(`${name}.map`)
            }
          }
        }
      )
    })
  }
}

module.exports = Es2017Plugin
