/* MEMORY — keeps his progress in the browser between visits, and checks that saved data is sound before using it. */
(function (CM) {
  'use strict';
  const KIND = 'crash-dummy-brain', VERSION = 1, SLOT = 'crash-test-dummy/autosave', EARLIER = 'crash-test-dummy/earlier';

  const num = v => typeof v === 'number' && isFinite(v), list = (v, n) => Array.isArray(v) && v.length === n && v.every(num);
  const whole = v => Number.isInteger(v) && v >= 0, genes = v => list(v, CM.BrainSpec.GENES);
  const ability = a => !!a && whole(a.steps) && num(a.distance) && Object.keys(CM.Story.ENDINGS).includes(a.ending) && whole(a.times) && whole(a.runs);
  const family = f => !!f && num(f.tweak) && f.tweak > 0 && ['recipe', 'spread', 'pathS', 'pathC'].every(k => genes(f[k])) && f.spread.every(v => v > 0);
  const chapter = c => !!c && whole(c.generation) && whole(c.from) && genes(c.genes) && ability(c.ability);

  const coach = c => !!c && Object.keys(CM.Scoring.COACH).every(k => num(c[k]) && c[k] >= 0 && c[k] <= 1);
  const world = w => !!w && num(w.gravity) && w.gravity >= 0.1 && w.gravity <= 2 && num(w.grip) && w.grip >= 0.05 && w.grip <= 1.5;
  const lesson = l => !!l && ['shove', 'ramp', 'box', 'ball'].includes(l.kind) && num(l.level) && l.level > 0 && l.level <= 1 && (l.kind !== 'shove' || (num(l.left) && num(l.right) && l.left >= 0 && l.right >= 0 && l.left <= 200 && l.right <= 200));
  const find = f => !!f && whole(f.generation) && typeof f.text === 'string' && f.text.length < 200;

  /* Returns the data if it really is one of his brains, otherwise null. Brains from the
     old cartoon man are politely refused, because his body was different. */
  function openEyes(d) { // brains saved before he could see ahead
    const w = CM.BrainSpec.widen; if (!d || !Array.isArray(d.genes)) return d;
    d.genes = w(d.genes); if (d.family) for (const k of ['recipe', 'spread', 'pathS', 'pathC']) if (Array.isArray(d.family[k])) d.family[k] = w(d.family[k], k === 'spread' ? 1 : 0);
    if (Array.isArray(d.story)) for (const c of d.story) if (c && Array.isArray(c.genes)) c.genes = w(c.genes);
    return d;
  }
  function check(d) {
    const ok = d && d.kind === KIND && d.version === VERSION && genes(d.genes) && [d.generation, d.reached].every(whole) && [d.score, d.distance, d.record, d.help].every(num)
      && Array.isArray(d.history) && d.history.every(p => p && whole(p.generation) && [p.best, p.average, p.score].every(num))
      && (d.ability == null || ability(d.ability)) && (d.family == null || family(d.family)) && (d.coach == null || coach(d.coach)) && (d.world == null || world(d.world)) && (d.lessons == null || (Array.isArray(d.lessons) && d.lessons.length <= 4 && d.lessons.every(lesson))) && (d.finds == null || (Array.isArray(d.finds) && d.finds.every(find))) && (d.story == null || (Array.isArray(d.story) && d.story.every(chapter)));
    return ok ? d : null;
  }
  const pack = training => JSON.stringify(Object.assign({ kind: KIND, version: VERSION }, training.save()));
  const unpack = text => { try { return check(openEyes(JSON.parse(text))); } catch (e) { return null; } };

  /* Browsers can refuse storage (private windows, full disk), so every call reports whether it worked. */
  const attempt = f => { try { return f(); } catch (e) { return false; } };
  const store = training => attempt(() => { localStorage.setItem(SLOT, pack(training)); return true; });
  const forget = () => attempt(() => { localStorage.removeItem(SLOT); localStorage.removeItem(EARLIER); return true; });
  /* Every visit starts from zero, but last time's learner is set aside first so that he can be brought back.
     The one who got furthest is kept, so a quick look at the page never costs you a good walker. */
  function setAside() {
    const read = slot => attempt(() => unpack(localStorage.getItem(slot) || '')) || null, last = read(SLOT), old = read(EARLIER);
    const keep = last && (!old || last.reached >= old.reached) ? last : old;
    if (keep && keep === last) attempt(() => { localStorage.setItem(EARLIER, localStorage.getItem(SLOT)); return true; });
    return keep;
  }

  CM.Memory = { pack, unpack, store, setAside, forget };
})(globalThis.CM);
