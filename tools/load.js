// Loads exactly the same source files the game uses, but without any graphics.
const path = require('path');
globalThis.CM = { planck: require('../vendor/planck.min.js') };
for (const f of ['physics', 'brain', 'scoring', 'trial', 'evolution', 'story', 'training']) require(path.join('..', 'src', f + '.js'));
module.exports = globalThis.CM;
