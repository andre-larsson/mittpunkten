import { defineConfig } from 'vite'

// Built as one classic script, a leftover from when the game was also a Claude
// artifact. GitHub Pages does not need it. Paths are relative, so the same build works under any address.
const classic = {
  name: 'classic-script',
  enforce: 'post',
  apply: 'build',
  transformIndexHtml: (html) => {
    const tags = []
    html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>\s*/g, (_, src) => { tags.push(`<script src="${src}"></script>`); return '' })
    return tags.length ? html.replace('</body>', `${tags.join('\n')}\n</body>`) : html
  },
}

export default defineConfig({
  base: './',
  plugins: [classic],
  build: { modulePreload: false, chunkSizeWarningLimit: 1200, rollupOptions: { output: { format: 'iife', entryFileNames: 'assets/mittpunkten.js', assetFileNames: 'assets/mittpunkten[extname]' } } },
})
