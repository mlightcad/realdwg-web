import strip from 'vite-plugin-strip-comments'
import peerDepsExternal from 'rollup-plugin-peer-deps-external'
import { visualizer } from 'rollup-plugin-visualizer'
import { defineConfig, type PluginOption } from 'vite'

/** Keep OLE metafile rasterization out of the CJS bundle (~400KB+ lite). */
function isEmfConverterId(id: string): boolean {
  return (
    id === 'emf-converter' ||
    id === 'emf-converter/lite' ||
    id.startsWith('emf-converter/')
  )
}

export default defineConfig(({ mode }) => {
  const plugins: PluginOption[] = [
    strip({ type: 'none' }),
    peerDepsExternal() as PluginOption
  ]

  if (mode === 'analyze') {
    plugins.push(visualizer())
  }

  return {
    esbuild: {
      drop: ['console'],
      legalComments: 'none'
    },
    build: {
      emptyOutDir: false,
      outDir: 'dist',
      lib: {
        entry: 'src/index.ts',
        // CJS for require(). ESM consumers use lib/ (NodeNext + .js specifiers).
        fileName: 'data-model',
        formats: ['cjs']
      },
      minify: 'esbuild',
      rollupOptions: {
        // Dynamic `import('emf-converter/lite')` stays a runtime load so hosts
        // without OLE frames never download the converter with data-model.
        // Full `emf-converter` is Node-only via createRequire (no import()) so
        // browser bundlers cannot emit an ~800KB full-converter chunk.
        // `node:module` / `node:path` are only used for optional host canvas.
        external: (id: string) =>
          isEmfConverterId(id) ||
          id === 'node:module' ||
          id === 'node:path' ||
          id.startsWith('node:'),
        output: {
          inlineDynamicImports: true,
          compact: true
        }
      }
    },
    plugins
  }
})
