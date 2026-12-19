// "Pictures" field for shop items: every picture of the item as a tile.
// Drag tiles to reorder them; the first one is the main picture (shown in
// the shop and the cart). "+ Add pictures" opens the usual picture picker,
// × takes a picture off the item (the file itself stays in Assets).
//
// The files keep the same two fields as before, so the site and the cart
// need no changes: the first picture is saved as `image` (Primary Image),
// the rest as `images` (Additional Images). This field is the `images`
// field; `image` uses the small "mainPicture" field below, which the admin
// page hides (admin/index.html) and which saves whatever this one sends it.
(function () {
  if (!window.CMS || !window.h || !window.createClass) return;
  const h = window.h;

  const MAIN_EVENT = 'arielsdoodles:main-picture';
  const MAX = 11; // the main picture + up to 10 more
  const TILE = 104;
  const GAP = 10;

  // Values may come as plain arrays or Immutable lists
  const plain = (v) => (v != null && typeof v.toJS === 'function' ? v.toJS() : v);
  const asList = (v) => (Array.isArray(plain(v)) ? plain(v) : []).filter((p) => typeof p === 'string' && p);
  const move = (list, from, to) => {
    const out = list.slice();
    const [item] = out.splice(from, 1);
    out.splice(to, 0, item);
    return out;
  };

  // ---- Primary Image (hidden): saves what the Pictures field sends ----
  const MainPictureControl = createClass({
    componentDidMount() {
      this.onSet = (e) => {
        if (!e.detail) return;
        e.detail.handled = true;
        const path = e.detail.path || '';
        if (path !== (this.props.value || '')) this.props.onChange(path);
      };
      window.addEventListener(MAIN_EVENT, this.onSet);
    },
    componentWillUnmount() {
      window.removeEventListener(MAIN_EVENT, this.onSet);
    },
    render() {
      return h('span', { id: this.props.forID, className: 'pg-main-store', hidden: true });
    },
  });

  const CSS = `
    .pg-grid { position: relative; display: flex; flex-wrap: wrap; gap: ${GAP}px; user-select: none; -webkit-user-select: none; }
    .pg-tile { position: relative; width: ${TILE}px; height: ${TILE}px; border-radius: 8px; overflow: hidden;
               background: #2a2d33; cursor: grab; touch-action: none; outline: none;
               box-shadow: 0 0 0 1px rgba(255,255,255,.12); }
    .pg-tile:focus-visible { box-shadow: 0 0 0 3px #2f9bd6; }
    .pg-tile img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
    .pg-tile.pg-main { box-shadow: 0 0 0 3px #2f9bd6; }
    .pg-tile.pg-placeholder { background: transparent; box-shadow: none; border: 2px dashed #2f9bd6; box-sizing: border-box; }
    .pg-tile.pg-placeholder > * { visibility: hidden; }
    .pg-ghost { position: absolute; z-index: 10; pointer-events: none; cursor: grabbing; opacity: .9;
                box-shadow: 0 8px 22px rgba(0,0,0,.45); transform: scale(1.05); }
    .pg-badge { position: absolute; left: 6px; top: 6px; background: #2f9bd6; color: #fff; font-size: 11px;
                font-weight: 700; line-height: 1; padding: 4px 6px; border-radius: 4px; }
    .pg-num { position: absolute; left: 6px; top: 6px; background: rgba(0,0,0,.6); color: #fff; font-size: 11px;
              line-height: 1; padding: 4px 6px; border-radius: 4px; }
    .pg-remove { all: unset; position: absolute; right: 5px; top: 5px; width: 22px; height: 22px; border-radius: 50%;
                 background: rgba(0,0,0,.65); color: #fff; font-size: 15px; line-height: 22px; text-align: center;
                 cursor: pointer; }
    .pg-remove:hover { background: #c62828; }
    .pg-remove:focus-visible { outline: 2px solid #2f9bd6; }
    .pg-add { all: unset; box-sizing: border-box; width: ${TILE}px; height: ${TILE}px; border-radius: 8px;
              border: 2px dashed rgba(255,255,255,.35); color: inherit; font-size: 13px; text-align: center;
              display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; cursor: pointer; }
    .pg-add:hover, .pg-add:focus-visible { border-color: #2f9bd6; color: #2f9bd6; }
    .pg-add span { font-size: 26px; line-height: 1; }
    .pg-help { margin: .6rem 0 0; font-size: .85rem; opacity: .75; }
    .pg-error { margin: .5rem 0 0; font-size: .85rem; color: #ef5350; }
  `;

  // ---- Pictures (the Additional Images field) ----
  const PicturesControl = createClass({
    getInitialState() {
      return { drag: null, error: '' };
    },
    componentWillUnmount() {
      if (this.stopDrag) this.stopDrag();
    },
    mainPath() {
      if (this.pendingMain !== undefined) return this.pendingMain;
      const e = this.props.entry;
      const v = e && typeof e.getIn === 'function' ? e.getIn(['data', 'image']) : '';
      return typeof v === 'string' ? v : '';
    },
    pictures() {
      return [this.mainPath(), ...asList(this.props.value)].filter(Boolean);
    },
    // Save a new list: first -> Primary Image, the rest -> this field
    save(list) {
      const [first = '', ...rest] = list;
      const detail = { path: first, handled: false };
      window.dispatchEvent(new CustomEvent(MAIN_EVENT, { detail }));
      if (!detail.handled) {
        this.setState({ error: "Couldn't change the main picture. Reload the page and try again." });
        return;
      }
      this.pendingMain = first; // until the entry shows the new main picture
      this.setState({ error: '' });
      this.props.onChange(rest);
    },
    componentDidUpdate() {
      const e = this.props.entry;
      const v = e && typeof e.getIn === 'function' ? e.getIn(['data', 'image']) : undefined;
      if (this.pendingMain !== undefined && (v || '') === this.pendingMain) this.pendingMain = undefined;
    },
    src(path) {
      if (!path) return '';
      try {
        const a = this.props.getAsset ? this.props.getAsset(path) : null;
        return a ? String(a.url || a) : path;
      } catch (err) {
        return path;
      }
    },
    async add() {
      const list = this.pictures();
      if (list.length >= MAX) return;
      if (typeof this.props.pickFile !== 'function') {
        this.setState({ error: 'Adding pictures needs a newer admin. Reload the page and try again.' });
        return;
      }
      let picked;
      try {
        picked = await this.props.pickFile({ kind: 'image', multiple: true });
      } catch (err) {
        this.setState({ error: "Couldn't add the picture. Try again." });
        return;
      }
      if (!picked) return; // closed without choosing
      const values = (Array.isArray(picked) ? picked : [picked])
        .map((f) => (typeof f === 'string' ? f : f && f.value))
        .filter(Boolean);
      const now = this.pictures();
      const added = values.filter((v) => !now.includes(v));
      const next = now.concat(added).slice(0, MAX);
      if (now.length + added.length > MAX) {
        this.setState({ error: `An item can have up to ${MAX} pictures, so only the first ones were added.` });
      }
      if (next.length !== now.length) this.save(next);
    },
    remove(i) {
      const list = this.pictures();
      list.splice(i, 1);
      this.save(list);
    },
    onKeyDown(e, i) {
      const list = this.pictures();
      const to = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0 }[e.key];
      if (to === undefined || to < 0 || to >= list.length || to === i) return;
      e.preventDefault();
      this.save(move(list, i, to));
      this.refocus = to;
    },
    // Slot n's position in the grid (all tiles are the same size)
    slotCenters(count) {
      const tiles = this.grid ? Array.from(this.grid.querySelectorAll('.pg-tile')) : [];
      const box = this.grid.getBoundingClientRect();
      return tiles.slice(0, count).map((t) => {
        const r = t.getBoundingClientRect();
        return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, left: r.left - box.left, top: r.top - box.top };
      });
    },
    onPointerDown(e, i) {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest && e.target.closest('.pg-remove')) return;
      const tile = e.currentTarget;
      const list = this.pictures();
      const box = this.grid.getBoundingClientRect();
      const start = { x: e.clientX, y: e.clientY };
      const slots = this.slotCenters(list.length);
      let active = false;
      const doc = tile.ownerDocument;
      const onMove = (ev) => {
        if (!active && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
        if (!active) {
          active = true;
          try { tile.setPointerCapture(ev.pointerId); } catch (err) { /* ok */ }
        }
        ev.preventDefault();
        const x = ev.clientX - box.left;
        const y = ev.clientY - box.top;
        let over = i;
        let best = Infinity;
        slots.forEach((s, n) => {
          const d = (s.x - x) ** 2 + (s.y - y) ** 2;
          if (d < best) { best = d; over = n; }
        });
        this.setState({ drag: { from: i, over, x: x - TILE / 2, y: y - TILE / 2 } });
      };
      const finish = (drop) => {
        doc.removeEventListener('pointermove', onMove);
        doc.removeEventListener('pointerup', onUp);
        doc.removeEventListener('pointercancel', onCancel);
        this.stopDrag = null;
        const d = this.state.drag;
        this.setState({ drag: null });
        if (active && drop && d && d.over !== d.from) this.save(move(list, d.from, d.over));
      };
      const onUp = () => finish(true);
      const onCancel = () => finish(false);
      this.stopDrag = () => finish(false);
      doc.addEventListener('pointermove', onMove);
      doc.addEventListener('pointerup', onUp);
      doc.addEventListener('pointercancel', onCancel);
    },
    render() {
      const list = this.pictures();
      const { drag, error } = this.state;
      // While dragging, show the order it would have if dropped now
      const order = drag ? move(list.map((p, n) => n), drag.from, drag.over) : list.map((p, n) => n);

      const tiles = order.map((n, pos) => {
        const path = list[n];
        const dragging = drag && n === drag.from;
        return h('div', {
          key: path + '|' + n,
          className: ['pg-tile', pos === 0 ? 'pg-main' : '', dragging ? 'pg-placeholder' : ''].filter(Boolean).join(' '),
          tabIndex: 0,
          role: 'listitem',
          'aria-label': `${pos === 0 ? 'Main picture' : `Picture ${pos + 1}`}. Drag, or use the arrow keys, to move it.`,
          title: 'Drag to change the order',
          ref: (el) => { if (el && this.refocus === pos) { this.refocus = undefined; el.focus(); } },
          onPointerDown: (e) => this.onPointerDown(e, n),
          onKeyDown: (e) => this.onKeyDown(e, n),
          onDragStart: (e) => e.preventDefault(),
        },
        h('img', { src: this.src(path), alt: '', draggable: false }),
        pos === 0 ? h('span', { className: 'pg-badge' }, 'Main') : h('span', { className: 'pg-num' }, String(pos + 1)),
        h('button', {
          type: 'button',
          className: 'pg-remove',
          title: 'Remove from this item',
          'aria-label': `Remove ${pos === 0 ? 'the main picture' : `picture ${pos + 1}`} from this item`,
          onClick: () => this.remove(n),
        }, '×'));
      });

      const ghost = drag
        ? h('div', { className: 'pg-tile pg-ghost', style: { left: `${drag.x}px`, top: `${drag.y}px` } },
          h('img', { src: this.src(list[drag.from]), alt: '' }))
        : null;

      return h('div', { id: this.props.forID, className: this.props.classNameWrapper },
        h('style', null, CSS),
        h('div', { className: 'pg-grid', role: 'list', ref: (el) => { this.grid = el; } },
          tiles,
          list.length < MAX
            ? h('button', { type: 'button', className: 'pg-add', onClick: () => this.add() },
              h('span', { 'aria-hidden': 'true' }, '+'), list.length ? 'Add pictures' : 'Add a picture')
            : null,
          ghost),
        h('p', { className: 'pg-help' },
          list.length > 1
            ? 'Drag the pictures to change their order. The first one is the main picture, shown in the shop and the cart.'
            : 'The first picture is the main one, shown in the shop and the cart. Add more to show them on the item\'s page.'),
        error ? h('p', { className: 'pg-error', role: 'alert' }, error) : null,
      );
    },
  });

  CMS.registerWidget('mainPicture', MainPictureControl);
  CMS.registerWidget('pictureGallery', PicturesControl);
})();
