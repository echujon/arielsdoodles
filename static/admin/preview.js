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
  `, { raw: true });

  // Values may come as plain arrays/objects or Immutable lists/maps
  const plain = (v) => (v != null && typeof v.toJS === 'function' ? v.toJS() : v);
  const assetURL = (getAsset, path) => {
    if (!path) return '';
    const asset = getAsset(path);
    return asset ? String(asset.url || asset) : path;
  };

  // Sveltia renders previews with React; its copy provides the state hook
  const React = globalThis.__SVELTIA_CMS_REACT__;

  const ShopItemPreview = ({ entry, widgetFor, getAsset }) => {
    const get = (key) => plain(entry.getIn(['data', key]));
    const title = get('title') || 'Untitled item';
    const image = get('image');
    const images = (Array.isArray(get('images')) ? get('images') : []).filter(Boolean);
    // Clicking a thumbnail shows it as the main image (0 = the primary image)
    const [selected, setSelected] = React.useState(0);
    const gallery = [image, ...images];
    const shown = selected < gallery.length ? selected : 0;
    const mainImage = gallery[shown];
    const price = get('price');
    // Hidden when the item's "Show size & weight" switch is off, like the live page
    const showSpecs = get('showSpecs') !== false;
    const dims = showSpecs ? get('dimensions') : null;
    const weight = showSpecs ? get('weightOz') : null;
    const canBuy = Number(price) > 0;

    return html`
      <div>
        ${get('draft') ? html`<p class="preview-note">Draft: not in the shop yet. Click Add to Shop, then Save, when it’s ready to sell.</p>` : null}
        <section><div class="inner"><h1 class="titlebar doodles-font">${title}</h1></div></section>
        <div class="product-detail">
          <div class="product-detail-inner">
            ${image ? html`
              <div class="product-detail-image">
                <img id="productMainImage" src=${assetURL(getAsset, mainImage)} alt=${title} />
                ${images.length > 0 ? html`
                  <div class="product-detail-thumbnails">
                    ${gallery.map((p, i) => html`<img key=${i} src=${assetURL(getAsset, p)} alt=${title}
                      class=${i === shown ? 'thumbnail active' : 'thumbnail'} onClick=${() => setSelected(i)} />`)}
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
