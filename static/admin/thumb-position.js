// "Picture thumbnails" field: a small picture of the product page's main
// image with its strip of thumbnails. Drag the strip to the top, bottom,
// left or right of the picture and it locks into that side. Clicking a side
// (or arrow keys on the strip) does the same. Stores "top", "bottom", "left"
// or "right".
// On a shop item, dragging the thumbnails in the preview (preview.js) sends
// the side here as an "arielsdoodles:thumbnails" event, which saves it.
// Field options (static/admin/config.yml):
//   allowDefault: true  - the value may be empty, meaning "use the shop's
//                         setting" (shop items); a button clears it.
(function () {
  if (!window.CMS || !window.h || !window.createClass) return;
  const h = window.h;

  const SIDES = ['top', 'bottom', 'left', 'right'];
  const LABELS = { top: 'Above the picture', bottom: 'Under the picture', left: 'Left of the picture', right: 'Right of the picture' };
  // Older value from the first version of this setting
  const normalize = (v) => (v === 'side' ? 'left' : SIDES.includes(v) ? v : '');

  // Stage layout (px): the main picture in the middle, a drop zone each side
  const STAGE = 240;
  const GAP = 8;
  const BAND = 44; // thickness of each side's drop zone
  const MAIN = STAGE - 2 * (BAND + GAP);
  const zoneRect = {
    top: { left: BAND + GAP, top: 0, width: MAIN, height: BAND },
    bottom: { left: BAND + GAP, top: STAGE - BAND, width: MAIN, height: BAND },
    left: { left: 0, top: BAND + GAP, width: BAND, height: MAIN },
    right: { left: STAGE - BAND, top: BAND + GAP, width: BAND, height: MAIN },
  };
  const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const nearestSide = (x, y) => {
    let best = 'bottom';
    let bestD = Infinity;
    SIDES.forEach((s) => {
      const c = center(zoneRect[s]);
      const d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d < bestD) { bestD = d; best = s; }
    });
    return best;
  };

  const CSS = `
    .tp-wrap { display: flex; gap: 1.25rem; align-items: center; flex-wrap: wrap; }
    .tp-stage { position: relative; width: ${STAGE}px; height: ${STAGE}px; flex-shrink: 0;
                user-select: none; -webkit-user-select: none; touch-action: none; }
    .tp-main { position: absolute; left: ${BAND + GAP}px; top: ${BAND + GAP}px;
               width: ${MAIN}px; height: ${MAIN}px; border-radius: 6px;
               background: linear-gradient(135deg, #c9d6ea, #8fa6c9); color: #fff;
               display: flex; align-items: center; justify-content: center;
               font-size: 0.8rem; font-weight: 600; text-align: center; line-height: 1.3; }
    .tp-zone { position: absolute; box-sizing: border-box; border: 2px dashed #c4c4c4;
               border-radius: 6px; background: transparent; cursor: pointer; padding: 0;
               transition: border-color .15s, background-color .15s; }
    .tp-zone:hover, .tp-zone.tp-near { border-color: #2f9bd6; background: #eef7fc; }
    .tp-zone.tp-current { border-style: solid; border-color: #2f9bd6; }
    .tp-strip { position: absolute; box-sizing: border-box; display: flex; gap: 4px; padding: 4px;
                border-radius: 6px; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.25);
                cursor: grab; outline: none; z-index: 2; }
    .tp-strip:focus-visible { box-shadow: 0 0 0 3px #2f9bd6; }
    .tp-strip.tp-dragging { cursor: grabbing; box-shadow: 0 6px 16px rgba(0,0,0,.3); }
    .tp-strip.tp-snap { transition: left .18s ease-out, top .18s ease-out, width .18s, height .18s; }
    .tp-strip.tp-default { opacity: .45; }
    .tp-thumb { flex: 1; border-radius: 3px; background: #8fa6c9; min-width: 0; min-height: 0; }
    .tp-thumb:first-child { background: #2f9bd6; }
    .tp-side { margin: 0 0 .5rem; font-weight: 600; }
    .tp-help { margin: 0 0 .5rem; font-size: .85rem; color: #666; max-width: 22rem; }
    .tp-reset { font: inherit; font-size: .85rem; padding: .3rem .7rem; border-radius: 5px;
                border: 1px solid #999; background: #fff; cursor: pointer; }
  `;

  const ThumbPositionControl = createClass({
    getInitialState() {
      return { drag: null, near: null };
    },
    componentDidMount() {
      // Only the shop item's field: the preview of a shop item sends these
      if (!this.allowDefault()) return;
      this.onPreviewDrop = (e) => {
        const side = normalize(e.detail && e.detail.side);
        if (!side) return;
        if (e.detail) e.detail.handled = true;
        this.set(side);
      };
      window.addEventListener('arielsdoodles:thumbnails', this.onPreviewDrop);
    },
    componentWillUnmount() {
      this.stopListening();
      if (this.onPreviewDrop) window.removeEventListener('arielsdoodles:thumbnails', this.onPreviewDrop);
    },
    allowDefault() {
      const f = this.props.field;
      const v = f && typeof f.get === 'function' ? f.get('allowDefault') : f && f.allowDefault;
      return v === true;
    },
    value() {
      return normalize(this.props.value);
    },
    shown() {
      // An empty value (use the shop's setting) shows faded, under the picture
      return this.value() || 'bottom';
    },
    set(side) {
      if (side !== this.value()) this.props.onChange(side);
    },
    stagePoint(e) {
      const r = this.stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    },
    onPointerDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      const p = this.stagePoint(e);
      const r = zoneRect[this.shown()];
      this.setState({ drag: { x: p.x, y: p.y, dx: p.x - r.left, dy: p.y - r.top }, near: this.shown() });
      this.move = (ev) => {
        const q = this.stagePoint(ev);
        this.setState({ drag: { ...this.state.drag, x: q.x, y: q.y }, near: nearestSide(q.x, q.y) });
      };
      this.up = (ev) => {
        const q = this.stagePoint(ev);
        const side = nearestSide(q.x, q.y);
        this.stopListening();
        this.setState({ drag: null, near: null });
        this.set(side);
      };
      window.addEventListener('pointermove', this.move);
      window.addEventListener('pointerup', this.up);
      window.addEventListener('pointercancel', this.up);
    },
    stopListening() {
      if (this.move) window.removeEventListener('pointermove', this.move);
      if (this.up) {
        window.removeEventListener('pointerup', this.up);
        window.removeEventListener('pointercancel', this.up);
      }
      this.move = this.up = null;
    },
    onKeyDown(e) {
      const keys = { ArrowUp: 'top', ArrowDown: 'bottom', ArrowLeft: 'left', ArrowRight: 'right' };
      if (keys[e.key]) {
        e.preventDefault();
        this.set(keys[e.key]);
      }
    },
    render() {
      const value = this.value();
      const shown = this.shown();
      const { drag, near } = this.state;
      const vertical = (drag ? near : shown) === 'left' || (drag ? near : shown) === 'right';

      // While dragging the strip follows the pointer, keeping the size of the
      // side it's nearest; otherwise it sits exactly in its side's zone.
      let style;
      if (drag) {
        const r = zoneRect[near];
        style = {
          left: `${Math.max(-10, Math.min(STAGE - r.width + 10, drag.x - Math.min(drag.dx, r.width / 2)))}px`,
          top: `${Math.max(-10, Math.min(STAGE - r.height + 10, drag.y - Math.min(drag.dy, r.height / 2)))}px`,
          width: `${r.width}px`,
          height: `${r.height}px`,
        };
      } else {
        const r = zoneRect[shown];
        style = { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` };
      }

      const stripClass = ['tp-strip', drag ? 'tp-dragging' : 'tp-snap', !value && !drag ? 'tp-default' : '']
        .filter(Boolean).join(' ');

      return h('div', { id: this.props.forID, className: this.props.classNameWrapper },
        h('style', null, CSS),
        h('div', { className: 'tp-wrap' },
          h('div', { className: 'tp-stage', ref: (el) => { this.stage = el; } },
            SIDES.map((s) => h('button', {
              key: s,
              type: 'button',
              className: ['tp-zone', drag && near === s ? 'tp-near' : '', value === s ? 'tp-current' : ''].filter(Boolean).join(' '),
              style: { left: `${zoneRect[s].left}px`, top: `${zoneRect[s].top}px`, width: `${zoneRect[s].width}px`, height: `${zoneRect[s].height}px` },
              title: LABELS[s],
              'aria-label': `Put the thumbnails ${LABELS[s].toLowerCase()}`,
              onClick: () => this.set(s),
            })),
            h('div', { className: 'tp-main', 'aria-hidden': 'true' }, 'Main', h('br'), 'picture'),
            h('div', {
              className: stripClass,
              style: { ...style, flexDirection: vertical ? 'column' : 'row' },
              tabIndex: 0,
              role: 'slider',
              'aria-label': 'Thumbnails position. Use the arrow keys to move them.',
              'aria-valuetext': value ? LABELS[value] : "Shop's setting",
              onPointerDown: (e) => this.onPointerDown(e),
              onKeyDown: (e) => this.onKeyDown(e),
            }, [0, 1, 2].map((i) => h('span', { key: i, className: 'tp-thumb' }))),
          ),
          h('div', null,
            h('p', { className: 'tp-side' }, value ? LABELS[value] : "Using the shop's setting"),
            h('p', { className: 'tp-help' },
              (value
                ? 'Drag the strip of thumbnails to another side of the picture, or click a side.'
                : 'Drag the strip of thumbnails to a side (or click one) to choose a different spot for this item.')
              + (this.allowDefault() ? ' You can also drag the thumbnails in the preview.' : '')),
            this.allowDefault() && value
              ? h('button', { type: 'button', className: 'tp-reset', onClick: () => this.props.onChange('') }, "Use the shop's setting")
              : null,
          ),
        ),
      );
    },
  });

  CMS.registerWidget('thumbPosition', ThumbPositionControl);
})();
