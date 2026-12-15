// "Add to Shop" field for shop items. Stores the item's `draft` value
// (draft: true = not in the shop) and shows the setup progress reported by
// the cart worker: Stripe setup, then the product page going live.
// Field options (static/admin/config.yml): worker = cart worker URL.
(function () {
  if (!window.CMS || !window.h || !window.createClass) return;
  const h = window.h;

  // Sveltia tells us when a save finishes; the status line waits for that.
  let savedAt = 0;
  CMS.registerEventListener({ name: 'postSave', handler: () => { savedAt = Date.now(); } });

  const CHECK_EVERY_MS = 4000;
  const LOCAL_HINT_AFTER_MS = 90000;
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  const ICONS = { ok: '✓ ', error: '✗ ', wait: '⏳ ', info: '' };

  const plain = (v) => (v != null && typeof v.toJS === 'function' ? v.toJS() : v);
  const currentSlug = () => {
    const m = location.hash.match(/\/collections\/shop\/entries\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };

  // What the item still needs before it can be sold (empty list = ready).
  const missing = (data) => {
    const out = [];
    if (!String(data.title || '').trim()) out.push('a title');
    if (!(Number(data.price) > 0)) out.push('a price above $0');
    if (!(Number.isInteger(data.stock) && data.stock >= 1)) out.push('Stock of at least 1');
    return out;
  };

  const ShopStatusControl = createClass({
    getInitialState() {
      return { note: null, line: null, live: false, liveAt: 0, toggledAt: 0 };
    },
    componentDidMount() {
      this.check();
      // Re-render too, so "Click Save…" notes clear once a save happens.
      this.timer = setInterval(() => { this.forceUpdate(); this.check(); }, CHECK_EVERY_MS);
    },
    componentWillUnmount() {
      clearInterval(this.timer);
    },
    componentDidUpdate(prev) {
      if (prev.value !== this.props.value) this.setState({ live: false, line: null }, () => this.check());
    },
    data() {
      const entry = this.props.entry;
      const get = (k) => (entry && typeof entry.getIn === 'function' ? plain(entry.getIn(['data', k])) : undefined);
      return { title: get('title'), price: get('price'), stock: get('stock') };
    },
    worker() {
      const f = this.props.field;
      const w = f && typeof f.get === 'function' ? f.get('worker') : f && f.worker;
      return String(w || '').replace(/\/$/, '');
    },
    inShop() {
      return this.props.value === false;
    },
    async check() {
      if (!this.inShop() || this.busy) return;
      // Once it's in the shop, check again only after the next save.
      if (this.state.live && this.state.liveAt > savedAt) return;
      const slug = currentSlug();
      if (!slug || this.state.toggledAt > savedAt) {
        return this.setState({ line: { kind: 'wait', text: 'Click Save to add it to the shop.' } });
      }
      this.busy = true;
      try {
        const res = await fetch(`${this.worker()}/item-status?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' });
        const st = res.ok ? await res.json() : { state: 'unknown' };
        // A status from before this session's last save doesn't count.
        const fresh = Boolean(st.updatedAt) && (!savedAt || st.updatedAt > savedAt - 10000);
        const changes = (fresh && Array.isArray(st.changes) && st.changes) || [];
        const isNew = changes.includes('added to Stripe');
        const updated = changes.filter((c) => c !== 'added to Stripe');

        if (fresh && st.state === 'error') {
          return this.setState({ line: { kind: 'error', text: `Can't add it to the shop yet. ${st.message}` } });
        }
        if (fresh && st.state === 'ready') {
          const cents = st.unitAmountCents || Math.round(Number(this.data().price) * 100);
          if (await this.pageHas(slug, cents)) {
            const what = savedAt && updated.length ? ` Updated: ${updated.join(', ')}.` : '';
            const left = Number.isInteger(st.liveStock) ? ` ${st.liveStock} left.` : '';
            return this.setState({ live: true, liveAt: Date.now(), line: { kind: 'ok', text: `In the shop.${what}${left}`, slug } });
          }
          const done = isNew ? 'Set up in Stripe.' : updated.length ? `Updated in Stripe (${updated.join(', ')}).` : 'Stripe is up to date.';
          return this.setState({ line: { kind: 'wait', text: `${done} Waiting for the site to update (usually 1–2 minutes)…` } });
        }
        if (st.state === 'syncing') {
          // Queued by a push: set up one item at a time, so it can take a few minutes.
          const stuck = Date.now() - (st.updatedAt || 0) > 15 * 60 * 1000;
          return this.setState({ line: stuck
            ? { kind: 'error', text: 'Setting it up in Stripe didn’t finish. Click Save to try again.' }
            : { kind: 'wait', text: 'Being set up in Stripe (items are done one at a time)…' } });
        }
        if (!savedAt) {
          // Opened an item that isn't fully set up, and nothing saved yet.
          return this.setState({ line: { kind: 'error', text: 'Not set up for sale yet. Fill in what’s needed and click Save.' } });
        }
        const waited = Date.now() - savedAt;
        const text = isLocal && waited > LOCAL_HINT_AFTER_MS
          ? 'Still waiting. In the local admin, the change has to be pushed to GitHub before it can be set up in Stripe.'
          : this.state.liveAt || Number.isInteger(st.liveStock) ? 'Updating Stripe…' : 'Setting up in Stripe…';
        this.setState({ line: { kind: 'wait', text } });
      } catch (e) {
        this.setState({ line: { kind: 'error', text: 'Couldn’t check the shop status. Reload to try again.' } });
      } finally {
        this.busy = false;
      }
    },
    // True once the live product page shows the item's Add to Cart button at this price.
    async pageHas(slug, cents) {
      try {
        const res = await fetch(`/shop/${encodeURIComponent(slug)}/`, { cache: 'no-store' });
        if (!res.ok) return false;
        const page = await res.text();
        return page.includes(`data-slug="${slug}"`) && page.includes(`data-price="${cents}"`);
      } catch (e) {
        return false;
      }
    },
    addToShop() {
      const need = missing(this.data());
      if (need.length) {
        return this.setState({ note: { kind: 'error', text: `Can't add it to the shop yet. It needs ${need.join(', ')}.` } });
      }
      this.setState({ note: null, toggledAt: Date.now(), line: { kind: 'wait', text: 'Click Save to add it to the shop.' } });
      this.props.onChange(false);
    },
    removeFromShop() {
      this.setState({ note: { kind: 'wait', text: 'Click Save to remove it from the shop.' }, toggledAt: Date.now() });
      this.props.onChange(true);
    },
    render() {
      const inShop = this.inShop();
      // "Click Save…" notes only last until the next save; errors stay.
      const n = this.state.note;
      const note = n && (n.kind === 'error' || this.state.toggledAt > savedAt) ? n : null;
      const msg = (m) => m && h('p', { className: `shop-status shop-status-${m.kind}`, role: 'status' },
        ICONS[m.kind],
        m.text,
        m.slug ? h('span', null, ' ', h('a', { href: `/shop/${m.slug}/`, target: '_blank', rel: 'noopener' }, 'View page')) : null);

      return h('div', { id: this.props.forID, className: this.props.classNameWrapper },
        h('style', null, `
          .shop-status-btn { padding: .5rem 1.1rem; border-radius: 6px; border: 1px solid #888; cursor: pointer; font: inherit; background: transparent; color: inherit; }
          .shop-status-add { background: #2e7d32; border-color: #2e7d32; color: #fff; }
          .shop-status { margin: .6rem 0 0; font-size: .95em; }
          .shop-status-ok { color: #2e7d32; }
          .shop-status-error { color: #c62828; }
        `),
        inShop
          ? h('button', { type: 'button', className: 'shop-status-btn', onClick: () => this.removeFromShop() }, 'Remove from Shop')
          : h('button', { type: 'button', className: 'shop-status-btn shop-status-add', onClick: () => this.addToShop() }, 'Add to Shop'),
        !inShop && !note ? msg({ kind: 'info', text: 'Not in the shop (draft). You can save it like this until it’s ready.' }) : null,
        msg(note),
        inShop && !note ? msg(this.state.line) : null);
    },
  });

  CMS.registerWidget('shopStatus', ShopStatusControl);
})();
