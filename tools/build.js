// Glues the page, the physics engine, the source files and the trained brain into one index.html.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
// "crew" files are also copied to the background helpers, so they must not touch the page.
const crew = ['vendor/planck.min.js', ...['physics', 'brain', 'scoring', 'sandbox', 'trial', 'evolution', 'story', 'training'].map(n => `src/${n}.js`)];
const page = ['memory', 'crew', 'drawing', 'game', 'lines', 'pick', 'play'].map(n => `src/${n}.js`);
const safe = (code, f) => { if (/<\/script/i.test(code)) throw new Error(f + ' contains a closing script tag'); return code; };
let scripts = [...crew, ...page].map(f => `<!-- ${f} -->\n<script${crew.includes(f) ? ' data-crew' : ''}>\n${safe(read(f), f)}\n${f.startsWith('vendor') ? 'globalThis.CM = { planck: globalThis.planck };\n' : ''}</script>`);
if (fs.existsSync(path.join(root, 'trained-dummy.json'))) scripts.unshift(`<script type="application/json" id="trained-data">${safe(read('trained-dummy.json'), 'trained-dummy.json')}</script>`);
scripts.unshift(`<script type="application/json" id="knock-data">${read('brains/before-the-knock.json')}</script>`);
fs.writeFileSync(path.join(root, 'index.html'), read('src/page.html').replace('<!--SCRIPTS-->', () => scripts.join('\n')));
console.log('Built index.html,', Math.round(fs.statSync(path.join(root, 'index.html')).size / 1024), 'KB');
