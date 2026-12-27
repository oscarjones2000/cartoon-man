/* MEMORY — keeps his progress in the browser between visits, and checks that saved data is sound before using it. */
(function (CM) {
  'use strict';
  const KIND = 'crash-dummy-brain', VERSION = 1, SLOT = 'crash-test-dummy/autosave';

  const num = v => typeof v === 'number' && isFinite(v), list = (v, n) => Array.isArray(v) && v.length === n && v.every(num);
  const whole = v => Number.isInteger(v) && v >= 0, genes = v => list(v, CM.BrainSpec.GENES);
  const ability = a => !!a && whole(a.steps) && num(a.distance) && Object.keys(CM.Story.ENDINGS).includes(a.ending) && whole(a.times) && whole(a.runs);
  const family = f => !!f && num(f.tweak) && f.tweak > 0 && ['recipe', 'spread', 'pathS', 'pathC'].every(k => genes(f[k])) && f.spread.every(v => v > 0);
  const chapter = c => !!c && whole(c.generation) && whole(c.from) && genes(c.genes) && ability(c.ability);

  /* Returns the data if it really is one of his brains, otherwise null. Brains from the
     old cartoon man are politely refused, because his body was different. */
  function check(d) {
    const ok = d && d.kind === KIND && d.version === VERSION && genes(d.genes) && [d.generation, d.reached].every(whole) && [d.score, d.distance, d.record, d.help].every(num)
      && Array.isArray(d.history) && d.history.every(p => p && whole(p.generation) && [p.best, p.average, p.score].every(num))
      && (d.ability == null || ability(d.ability)) && (d.family == null || family(d.family)) && (d.story == null || (Array.isArray(d.story) && d.story.every(chapter)));
    return ok ? d : null;
  }
  const pack = training => JSON.stringify(Object.assign({ kind: KIND, version: VERSION }, training.save()));
  const unpack = text => { try { return check(JSON.parse(text)); } catch (e) { return null; } };

  /* Browsers can refuse storage (private windows, full disk), so every call reports whether it worked. */
  const attempt = f => { try { return f(); } catch (e) { return false; } };
  const store = training => attempt(() => { localStorage.setItem(SLOT, pack(training)); return true; });
  const recall = () => attempt(() => { const text = localStorage.getItem(SLOT); return text ? unpack(text) : null; }) || null;
  const forget = () => attempt(() => { localStorage.removeItem(SLOT); return true; });

  CM.Memory = { pack, unpack, store, recall, forget };
})(globalThis.CM);
