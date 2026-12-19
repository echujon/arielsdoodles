// Shop item preview in the admin: shows the item the way the product page
// (layouts/shop/item.html) does, instead of a list of every field.
// Keep it in step with that layout. Styles come from the same CSS files.
(function () {
  if (!window.CMS || !window.html) return;
  const html = window.html;

  CMS.registerPreviewStyle('https://fonts.googleapis.com/css?family=Source+Sans+Pro:300,300i,400,400i&display=swap');
  CMS.registerPreviewStyle('/css/arielsdoodles.css');
  CMS.registerPreviewStyle('/css/product-detail.css');
  CMS.registerPreviewStyle(`
    body { margin: 0; background: #fff; color: #000; font-family: 'Source Sans Pro', Helvetica, sans-serif;
           font-weight: 300; font-size: 16.5pt; line-height: 1.75; }
    h1 { font-weight: 300; line-height: 1.2; font-size: 2.5rem; margin: 0 0 1rem; }
    img { max-width: 100%; }
    .preview-note { margin: 0; padding: .6rem 1rem; background: #fff4d6; color: #6b4e00;
                    font-size: .85rem; text-align: center; }
    /* Dragging the thumbnails to a side of the picture (admin preview only) */
    .product-detail-image { position: relative; }
    .product-detail-thumbnails.pv-draggable { cursor: grab; touch-action: none;
                                              user-select: none; -webkit-user-select: none; }
    .product-detail-thumbnails.pv-dragging { cursor: grabbing; position: relative; z-index: 5;
                                             opacity: .6; background: #fff;
                                             box-shadow: 0 6px 18px rgba(0,0,0,.3); border-radius: 6px; }
    .product-detail-thumbnails.pv-dragging .thumbnail { pointer-events: none; }
    .pv-dock { position: absolute; z-index: 6; pointer-events: none; }
    .pv-dock-edge { position: absolute; box-sizing: border-box; border: 3px dashed rgba(255,255,255,.9);
                    background: rgba(47,155,214,.18); border-radius: 6px; transition: background-color .12s; }
    .pv-dock-edge.pv-near { background: rgba(47,155,214,.6); border-style: solid; border-color: #2f9bd6; }
    .pv-dock-top { left: 0; right: 0; top: 0; height: 24%; }
    .pv-dock-bottom { left: 0; right: 0; bottom: 0; height: 24%; }
    .pv-dock-left { top: 24%; bottom: 24%; left: 0; width: 24%; }
    .pv-dock-right { top: 24%; bottom: 24%; right: 0; width: 24%; }
    .pv-dock-label { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
                     background: rgba(0,0,0,.7); color: #fff; font-size: .8rem; line-height: 1.3;
                     padding: .35rem .7rem; border-radius: 5px; white-space: nowrap; }
  `, { raw: true });

  // Values may come as plain arrays/objects or Immutable lists/maps
  const plain = (v) => (v != null && typeof v.toJS === 'function' ? v.toJS() : v);
  const assetURL = (getAsset, path) => {
    if (!path) return '';
    const asset = getAsset(path);
    return asset ? String(asset.url || asset) : path;
  };

  // Picture thumbnails setting -> class suffix on the picture (as item.html);
  // under the picture (bottom) needs none. "side" is the older name for left.
  const thumbClass = (v) => ({ side: 'left', left: 'left', right: 'right', top: 'top' })[v] || '';

  // Sveltia renders previews with React; its copy provides the state hook
  const React = globalThis.__SVELTIA_CMS_REACT__;

  // Dragging the thumbnails to a side of the picture: the preview can't save,
  // so it tells the item's "Picture thumbnails" field (thumb-position.js),
  // which saves the side like any edit. The preview then redraws with it.
  const THUMBS_EVENT = 'arielsdoodles:thumbnails';
  const SIDE_NAMES = { top: 'Above the picture', bottom: 'Under the picture', left: 'Left of the picture', right: 'Right of the picture' };
  // The part of the main picture that's on screen. In the admin the picture
  // is often taller than the preview, so the drop areas go on what can be
  // seen, not on the whole picture (whose top may be scrolled out of view).
  const visibleBox = (img) => {
    const r = img.getBoundingClientRect();
    const doc = img.ownerDocument.documentElement;
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, doc.clientHeight);
    const left = Math.max(r.left, 0);
    const right = Math.min(r.right, doc.clientWidth);
    const seen = bottom - top >= 80 && right - left >= 80;
    const v = seen ? { top, bottom, left, right } : { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    // Client box (for the side) and box within the picture's container (to draw)
    return {
      client: v,
      draw: (() => {
        // Relative to .product-detail-image, where the drop areas are drawn
        const box = img.closest('.product-detail-image').getBoundingClientRect();
        return { left: v.left - box.left, top: v.top - box.top, width: v.right - v.left, height: v.bottom - v.top };
      })(),
    };
  };
  // Which side of the (visible) picture the pointer is on, from its centre
  const sideOf = (v, e) => {
    const nx = (e.clientX - (v.left + v.right) / 2) / ((v.right - v.left) / 2 || 1);
    const ny = (e.clientY - (v.top + v.bottom) / 2) / ((v.bottom - v.top) / 2 || 1);
    if (Math.abs(nx) > Math.abs(ny)) return nx < 0 ? 'left' : 'right';
    return ny < 0 ? 'top' : 'bottom';
  };

  const ShopItemPreview = ({ entry, widgetFor, getAsset }) => {
    const get = (key) => plain(entry.getIn(['data', key]));
    const title = get('title') || 'Untitled item';
    const image = get('image');
    const images = (Array.isArray(get('images')) ? get('images') : []).filter(Boolean);
    // Clicking a thumbnail shows it as the main image (0 = the primary image)
    const [selected, setSelected] = React.useState(0);
    // Thumbnail strip being dragged: { dx, dy, side, box } (box = visible picture)
    const [drag, setDrag] = React.useState(null);
    const press = React.useRef(null); // stops following a drag in progress
    React.useEffect(() => () => { if (press.current) press.current(); }, []);
    const dragged = React.useRef(false);
    const mainImg = React.useRef(null);
    const gallery = [image, ...images];
    const shown = selected < gallery.length ? selected : 0;
    const mainImage = gallery[shown];
    const price = get('price');
    // Hidden when the item's "Show size & weight" switch is off, like the live page
    const showSpecs = get('showSpecs') !== false;
    const dims = showSpecs ? get('dimensions') : null;
    const weight = showSpecs ? get('weightOz') : null;
    const canBuy = Number(price) > 0;

    // The strip only gets the press; moves and the release are followed on
    // the whole preview, so a quick drag that leaves the strip still counts.
    const onStripDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      dragged.current = false;
      const strip = e.currentTarget;
      const doc = strip.ownerDocument;
      const p = { x: e.clientX, y: e.clientY, active: false, side: null };
      const stop = () => {
        doc.removeEventListener('pointermove', onMove);
        doc.removeEventListener('pointerup', onUp);
        doc.removeEventListener('pointercancel', onCancel);
        press.current = null;
      };
      const onMove = (ev) => {
        if (!mainImg.current) return;
        const dx = ev.clientX - p.x;
        const dy = ev.clientY - p.y;
        // A small wobble is still a click on a thumbnail
        if (!p.active && Math.hypot(dx, dy) < 6) return;
        if (!p.active) {
          p.active = true;
          // Keep getting the pointer even when it leaves the preview
          try { strip.setPointerCapture(ev.pointerId); } catch (err) { /* ok */ }
        }
        ev.preventDefault();
        const v = visibleBox(mainImg.current);
        p.side = sideOf(v.client, ev); // the side that's lit up is the one dropped on
        setDrag({ dx, dy, side: p.side, box: v.draw });
      };
      const finish = (drop) => {
        stop();
        if (!p.active) return;
        dragged.current = true; // so the click that follows doesn't pick a thumbnail
        setDrag(null);
        if (drop && p.side) sendSide(p.side);
      };
      const onUp = () => finish(true);
      const onCancel = () => finish(false);
      if (press.current) press.current();
      press.current = stop;
      doc.addEventListener('pointermove', onMove);
      doc.addEventListener('pointerup', onUp);
      doc.addEventListener('pointercancel', onCancel);
    };
    const sendSide = (side) => {
      const detail = { side, handled: false };
      window.dispatchEvent(new CustomEvent(THUMBS_EVENT, { detail }));
      if (!detail.handled) console.warn('Picture thumbnails field not found; the position was not changed.');
    };

    return html`
      <div>
        ${get('draft') ? html`<p class="preview-note">Draft: not in the shop yet. Click Add to Shop, then Save, when it’s ready to sell.</p>` : null}
        <section><div class="inner"><h1 class="titlebar doodles-font">${title}</h1></div></section>
        <div class="product-detail">
          <div class="product-detail-inner">
            ${image ? html`
              <div class=${'product-detail-image' + (images.length > 0 && thumbClass(get('thumbnails')) ? ` thumbs-${thumbClass(get('thumbnails'))}` : '')}>
                <div class="product-main">
                  <img id="productMainImage" ref=${mainImg} src=${assetURL(getAsset, mainImage)} alt=${title} />
                  ${images.length > 0 ? html`
                    <button type="button" class="product-main-arrow product-main-prev" aria-label="Previous picture"
                      onClick=${() => setSelected((shown - 1 + gallery.length) % gallery.length)}>
                      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    <button type="button" class="product-main-arrow product-main-next" aria-label="Next picture"
                      onClick=${() => setSelected((shown + 1) % gallery.length)}>
                      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>` : null}
                </div>
                ${images.length > 0 ? html`
                  <div class=${'product-detail-thumbnails pv-draggable' + (drag ? ' pv-dragging' : '')}
                    title="Drag the thumbnails to any side of the picture"
                    style=${drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : null}
                    onPointerDown=${onStripDown}
                    onDragStart=${(e) => e.preventDefault()}>
                    ${gallery.map((p, i) => html`<img key=${i} src=${assetURL(getAsset, p)} alt=${title} draggable="false"
                      class=${i === shown ? 'thumbnail active' : 'thumbnail'}
                      onClick=${() => { if (dragged.current) { dragged.current = false; return; } setSelected(i); }} />`)}
                  </div>` : null}
                ${drag ? html`
                  <div class="pv-dock" style=${{ left: `${drag.box.left}px`, top: `${drag.box.top}px`, width: `${drag.box.width}px`, height: `${drag.box.height}px` }}>
                    ${['top', 'bottom', 'left', 'right'].map((s) => html`<div key=${s} class=${'pv-dock-edge pv-dock-' + s + (drag.side === s ? ' pv-near' : '')}></div>`)}
                    <div class="pv-dock-label">${SIDE_NAMES[drag.side]}</div>
                  </div>` : null}
              </div>` : null}
            <div class="product-detail-info">
              <h1>${title}</h1>
              ${price ? html`<p class="product-detail-price">$${price}</p>` : null}
              <div class="product-detail-description">${widgetFor('body')}</div>
              ${dims || weight ? html`
                <ul class="product-detail-specs">
                  ${dims ? html`<li><strong>Size:</strong> ${dims.length} × ${dims.width} × ${dims.height} in</li>` : null}
                  ${weight ? html`<li><strong>Weight:</strong> ${weight} oz</li>` : null}
                </ul>` : null}
              ${canBuy
                ? html`
                  <div class="product-detail-actions">
                    <div class="quantity-selector">
                      <button type="button" class="qty-decrease">−</button>
                      <input type="number" class="qty-input" value="1" min="1" readOnly />
                      <button type="button" class="qty-increase">+</button>
                    </div>
                    <button type="button" class="add-to-cart-btn">Add to Cart</button>
                  </div>`
                : html`<p class="product-error">This product is not yet configured for purchase.</p>`}
            </div>
          </div>
        </div>
      </div>`;
  };

  CMS.registerPreviewTemplate('shop', ShopItemPreview);
})();
