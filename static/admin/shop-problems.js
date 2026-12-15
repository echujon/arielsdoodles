// A notice in the corner of the admin listing shop items that aren't for
// sale because their setup in Stripe failed or never finished (for example
// after a big push). Each name opens that item; clicking Save there tries again.
// Uses the cart worker's GET /item-status, which lists every item's last setup.
(function () {
  const WORKER = 'https://arielsdoodles-cart.arielsdoodles.workers.dev';
  // Each check costs the worker one KV "list" (1,000 a day on Cloudflare's
  // free plan), so no steady polling: check on load, after each save (when
  // the queued setup has had time to run), and on returning to the tab.
  const AFTER_SAVE_MS = [45000, 180000];
  const RECHECK_ON_RETURN_MS = 10 * 60 * 1000;
  let lastCheck = 0;
  const HIDDEN_KEY = 'arielsdoodles-shop-problems-hidden';

  const box = document.createElement('div');
  box.id = 'shop-problems';
  box.setAttribute('role', 'status');
  box.hidden = true;
  const style = document.createElement('style');
  style.textContent = `
    #shop-problems { position: fixed; right: 16px; bottom: 16px; z-index: 10000; max-width: min(380px, calc(100vw - 32px));
      max-height: 60vh; overflow: auto; background: #fff; color: #222; border: 1px solid #e0b4b4; border-left: 4px solid #c62828;
      border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,.18); padding: 12px 14px; font: 14px/1.45 system-ui, sans-serif; }
    #shop-problems h2 { font-size: 15px; margin: 0 28px 6px 0; color: #c62828; }
    #shop-problems ul { margin: 6px 0; padding-left: 18px; }
    #shop-problems li { margin: 2px 0; }
    #shop-problems a { color: #1a56b0; }
    #shop-problems .why { color: #666; font-size: 12.5px; }
    #shop-problems .note { margin: 6px 0 0; color: #444; }
    #shop-problems button { position: absolute; top: 6px; right: 8px; border: 0; background: none; font-size: 20px; line-height: 1; cursor: pointer; color: #666; }
  `;

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const why = (it) => it.stuck ? 'Setup started but didn’t finish.'
    : String(it.message || 'Setup failed.').replace(/^Stripe setup failed: Too many subrequests.*$/, 'Too many items in one push.');

  async function check() {
    lastCheck = Date.now();
    let items;
    try {
      const res = await fetch(`${WORKER}/item-status`, { cache: 'no-store' });
      if (!res.ok) return;
      ({ items } = await res.json());
    } catch (e) { return; }
    const problems = (items || []).filter((it) => it.state === 'error' || it.stuck)
      .sort((a, b) => a.slug.localeCompare(b.slug));
    const key = problems.map((p) => p.slug + ':' + (p.updatedAt || '')).join('|');
    let hidden = null;
    try { hidden = sessionStorage.getItem(HIDDEN_KEY); } catch (e) {}
    if (!problems.length || hidden === key) { box.hidden = true; return; }

    const n = problems.length;
    box.innerHTML = `<button type="button" aria-label="Hide">×</button>
      <h2>${n} shop item${n === 1 ? ' isn’t' : 's aren’t'} for sale</h2>
      <ul>${problems.map((p) => `<li><a href="#/collections/shop/entries/${encodeURIComponent(p.slug)}">${esc(p.slug)}</a><br><span class="why">${esc(why(p))}</span></li>`).join('')}</ul>
      <p class="note">Open each one and click <b>Save</b> to set it up again. Items already in the shop keep selling meanwhile.</p>`;
    box.querySelector('button').onclick = () => { try { sessionStorage.setItem(HIDDEN_KEY, key); } catch (e) {} box.hidden = true; };
    box.hidden = false;
  }

  function start() {
    document.head.appendChild(style);
    document.body.appendChild(box);
    check();
    if (window.CMS && CMS.registerEventListener) {
      CMS.registerEventListener({ name: 'postSave', handler: () => { AFTER_SAVE_MS.forEach((ms) => setTimeout(check, ms)); } });
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - lastCheck > RECHECK_ON_RETURN_MS) check();
    });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
