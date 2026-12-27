/* CREW — background helpers. Uses the computer's spare processor cores to run attempts out of sight.
   Each helper gets a copy of the same physics, brain and scoring code that is in this page. */
(function (CM) {
  'use strict';
  class Crew {
    constructor() {
      const code = [...document.querySelectorAll('script[data-crew]')].map(s => s.textContent).join('\n;\n') +
        '\n;onmessage = e => postMessage({ id: e.data.id, result: CM.runJob(e.data.job, CM.CHALLENGES[e.data.challenge]) });';
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      this.size = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
      this.waiting = new Map(); this.next = 0; this.queue = [];
      this.free = Array.from({ length: this.size }, () => {
        const w = new Worker(url);
        w.onmessage = e => { const done = this.waiting.get(e.data.id); this.waiting.delete(e.data.id); this.free.push(w); this.done = (this.done || 0) + 1; this._feed(); done.ok(e.data.result); };
        w.onerror = () => { for (const d of this.waiting.values()) d.no(new Error('helper failed')); this.waiting.clear(); };
        return w;
      });
    }
    /* rate: the most tries a second to hand out. Infinity = as fast as the computer can. */
    setRate(rate) { this.rate = rate; this.nextAt = 0; clearTimeout(this.timer); this._feed(); }
    _feed() {
      clearTimeout(this.timer);
      while (this.free.length && this.queue.length) {
        const now = performance.now(), wait = (this.nextAt || 0) - now;
        if (wait > 1) { this.timer = setTimeout(() => this._feed(), wait); return; }
        this.nextAt = Math.max(this.nextAt || 0, now - 50) + 1000 / (this.rate || Infinity);
        this.free.pop().postMessage(this.queue.shift());
      }
    }
    run(jobs, challenge) {
      return Promise.all(jobs.map(job => new Promise((ok, no) => { const id = this.next++; this.waiting.set(id, { ok, no }); this.queue.push({ id, job, challenge }); this._feed(); })));
    }
  }
  CM.Crew = Crew;
})(globalThis.CM);
