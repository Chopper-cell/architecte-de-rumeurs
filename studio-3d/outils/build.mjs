// Regroupe le studio en scripts classiques (format IIFE) dans dist/ :
// ils se chargent par une simple balise <script src>, donc la page fonctionne
// en double-cliquant sur index.html (file://), sans serveur.
import * as esbuild from 'esbuild';

const surveiller = process.argv.includes('--watch');
const options = {
  entryPoints: { studio: 'src/app/app.js', diagnostic: 'src/outils/diagnostic-page.js' },
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'edge110', 'firefox115', 'safari16'],
  outdir: 'dist',
  minify: true,
  legalComments: 'linked',
  logLevel: 'info'
};

if (surveiller) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
