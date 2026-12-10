// SushiYou site settings. Edit this file only; no other code needs to change.
window.SUSHIYOU_CONFIG = {
  // Meta Pixel ID from Events Manager (digits only), e.g. '123456789012345'. Leave empty to load no pixel.
  metaPixelId: '29378453461813170',
  // true = print every tracked event in the browser console (for testing).
  debug: false,
};

// Meta Pixel: loads only when metaPixelId is set, then maps the page's own events to standard Meta events.
(function () {
  const config = window.SUSHIYOU_CONFIG || {};
  const pixelId = String(config.metaPixelId || '').trim();

  document.addEventListener('sushiyou:analytics', (event) => {
    if (config.debug) console.info('[SushiYou event]', event.detail);
  });

  if (!/^\d{6,20}$/.test(pixelId)) return;

  /* Standard Meta Pixel base code */
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', pixelId);

  let menuViewed = false;
  document.addEventListener('sushiyou:analytics', ({ detail = {} }) => {
    const fbq = window.fbq;
    switch (detail.event) {
      case 'page_view':
        fbq('track', 'PageView');
        break;
      case 'menu_view':
        if (!menuViewed) { menuViewed = true; fbq('track', 'ViewContent', { content_name: 'Menu', content_category: 'Sushi boxes' }); }
        break;
      case 'product_add':
        fbq('track', 'AddToCart', { content_ids: [detail.source_id], contents: [{ id: detail.source_id, quantity: detail.quantity, item_price: detail.price }], content_name: detail.product, content_type: 'product', num_items: detail.quantity, value: detail.price * detail.quantity, currency: 'MAD' });
        break;
      case 'whatsapp_checkout_click':
        if (detail.item_count > 0 && detail.contents?.length) {
          fbq('track', 'InitiateCheckout', { content_ids: detail.source_ids, contents: detail.contents, content_type: 'product', num_items: detail.item_count, value: detail.value, currency: 'MAD' });
        }
        break;
      case 'whatsapp_click':
        if (detail.source === 'page_cta' || detail.source === 'floating_button') fbq('track', 'Contact', { content_name: detail.source === 'floating_button' ? 'WhatsApp floating button' : 'WhatsApp button' });
        break;
      case 'product_search':
        fbq('track', 'Search', { search_string: '' });
        break;
      default:
        break;
    }
  });
})();
