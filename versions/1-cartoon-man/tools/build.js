// Glues the page, the physics engine and the game's source files into one index.html.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['vendor/planck.min.js', ...['physics', 'brain', 'scoring', 'trial', 'evolution', 'story', 'training', 'memory', 'drawing', 'game'].map(n => `src/${n}.js`)];
const scripts = files.map(f => {
  const code = read(f);
  if (/<\/script/i.test(code)) throw new Error(f + ' contains a closing script tag');
  return `<!-- ${f} -->\n<script>\n${code}\n${f.startsWith('vendor') ? 'globalThis.CM = { planck: globalThis.planck };\n' : ''}</script>`;
}).join('\n');
fs.writeFileSync(path.join(root, 'index.html'), read('src/page.html').replace('<!--SCRIPTS-->', () => scripts));
console.log('Built index.html,', Math.round(fs.statSync(path.join(root, 'index.html')).size / 1024), 'KB');
