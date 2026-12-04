import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const pdfjsDirs = ['cmaps', 'standard_fonts'];
          for (const sub of pdfjsDirs) {
            const srcSub = path.resolve(__dirname, 'node_modules/pdfjs-dist', sub);
            const distSub = path.resolve(distDir, 'pdfjs', sub);
            if (fs.existsSync(distDir) && fs.existsSync(srcSub)) {
              fs.cpSync(srcSub, distSub, {recursive: true, force: true});
            }
          }
        },
      },
      {
        name: 'serve-local-pdfjs-assets',
        configureServer(server) {
          server.middlewares.use('/pdfjs', (req, res, next) => {
            const urlPath = (req.url || '').split('?')[0].replace(/^\/+/, '');
            if (!urlPath || urlPath.includes('..')) {
              return next();
            }
            const filePath = path.resolve(__dirname, 'node_modules/pdfjs-dist', urlPath);
            if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
              if (filePath.endsWith('.bcmap')) {
                res.setHeader('Content-Type', 'application/octet-stream');
              } else if (filePath.endsWith('.pfb') || filePath.endsWith('.ttf')) {
                res.setHeader('Content-Type', 'font/opentype');
              }
              fs.createReadStream(filePath).pipe(res);
              return;
            }
            next();
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
