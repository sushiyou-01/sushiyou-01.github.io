// All customer-facing paths use the same reversible editorial selection.
const products = window.SUSHIYOU_MENU.products.filter((product) => product.visible !== false);
const regularProducts = products.filter((product) => product.collection !== 'special');
const specialProducts = products.filter((product) => product.collection === 'special');
const i18n = window.SUSHIYOU_I18N || {};
const en = document.documentElement.lang === 'en';
const text = (key, fallback) => i18n[key] || fallback;
const productDetail = (product) => en ? (product.detailEn || product.detail) : product.detail;
const displayName = (product) => (en ? product.nameEn : product.nameFr) || product.name;
const orderLabel = (product) => displayName(product).includes(product.sourceId) ? displayName(product) : `${displayName(product)} (${product.sourceId})`;
const imagePath = (product) => `/assets/menu/${product.image}`;
const mojitoText = (product) => {
  const n = product.mojitos;
  if (!Number.isInteger(n) || n < 0) return ''; // Unknown inclusions stay unclaimed.
  if (n === 0) return en ? 'No mojito included' : 'Sans mojito inclus';
  return en ? (n > 1 ? `${n} free mojitos` : 'Free mojito') : (n > 1 ? `${n} mojitos offerts` : 'Mojito offert');
};
const orderDetail = (product) => [productDetail(product), mojitoText(product)].filter(Boolean).join(' · ');
const altText = (product) => product.count
  ? `${displayName(product)}, ${product.count} ${en ? 'pieces' : 'pièces'}, Sushi You Tanger`
  : `${displayName(product)} ${en ? 'with soup' : 'avec soupe'}, Sushi You Tanger`;
const productTag = (product) => product.tag || (product.categories[0] === 'crunchy' ? text('categoryCrunchy','Crunchy') : '');
const phone = '212638140708';
const storageKey = 'sushiyou-order-v4';
const productByName = (key) => products.find((product) => product.id === key || product.sourceId === key || product.name === key);
const cart = new Map();
let activeCategory = 'all';
let activeGroup = 'all';
// Moment cards ("Pour soi", "À deux", "En famille", "Entre amis") open the menu filtered by budget or size.
const moments = {
  self: { max: 149, label: en ? 'Just for you · under 150 DH' : 'Pour soi · moins de 150 DH' },
  couple: { min: 150, max: 200, label: en ? 'For two · 150 to 200 DH' : 'À deux · de 150 à 200 DH' },
  family: { min: 160, label: en ? 'Family · 160 DH and up' : 'En famille · à partir de 160 DH' },
  friends: { group: 'groupe', label: en ? 'With friends · boxes for 4' : 'Entre amis · box pour 4' },
};
let activeMoment = null;

// Motion: html.anim is set in <head> unless the visitor asked their device to reduce motion.
const motionOK = document.documentElement.classList.contains('anim');
const seenProducts = new Set();
const revealObserver = motionOK && 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  let i = 0;
  const show = (el) => {
    if (!el.classList.contains('rv') || el.classList.contains('is-in')) return;
    revealObserver.unobserve(el);
    el.style.setProperty('--rd', `${Math.min(i++, 5) * 90}ms`);
    el.classList.add('is-in');
    if (el.dataset.product) seenProducts.add(el.dataset.product);
    window.setTimeout(() => { el.classList.remove('rv', 'rv-pol', 'is-in'); el.style.removeProperty('--rd'); }, 1800);
  };
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    // Offer cards sit in a sideways swipe row on phones: reveal the whole row together.
    if (entry.target.classList.contains('offer-card')) entry.target.parentElement.querySelectorAll('.offer-card.rv').forEach(show);
    else show(entry.target);
  });
}, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }) : null;
function observeReveal(root = document) {
  if (!revealObserver) return;
  root.querySelectorAll('.rv:not([data-rv-watch])').forEach((el) => { el.dataset.rvWatch = '1'; revealObserver.observe(el); });
}
function markReveal(selector, polaroid = false) {
  if (!revealObserver) return;
  document.querySelectorAll(selector).forEach((el) => el.classList.add('rv', ...(polaroid ? ['rv-pol'] : [])));
}
let searchQuery = '';
let searchEventTimer;
let lastFocusedElement = null;

let cartUpdated = false;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  saved.forEach(([name, quantity]) => {
    const product = productByName(name);
    if (product && Number.isInteger(quantity) && quantity > 0) cart.set(product.id, quantity);
    else cartUpdated = true;
  });
} catch { /* A blocked or malformed local cart should not prevent ordering. */ }

// Order reference: one per order, kept across reloads, renewed after checkout or when the order is cleared.
const refKey = 'sushiyou-order-ref';
let memoryRef = '';
function newOrderRef() {
  const d = new Date();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `SY-${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}-${code}`;
}
function orderRef() {
  let ref = memoryRef;
  try { ref = localStorage.getItem(refKey) || ref; } catch { /* storage blocked */ }
  if (!ref) { ref = newOrderRef(); try { localStorage.setItem(refKey, ref); } catch { /* storage blocked */ } }
  memoryRef = ref;
  return ref;
}
function resetOrderRef() {
  memoryRef = '';
  try { localStorage.removeItem(refKey); } catch { /* storage blocked */ }
}

const whatsappUrl = (message) => `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
const money = (amount) => `${new Intl.NumberFormat('fr-MA').format(amount)} DH`;

function trackEvent(event, details = {}) {
  document.dispatchEvent(new CustomEvent('sushiyou:analytics', { detail: { event, ...details } }));
}

function productMessage(product, quantity = 1) {
  return en ? `Hello SushiYou 👋\n\nI'd like to place an order:\nBox: ${orderLabel(product)}\nUnit price: ${money(product.price)}\nQuantity: ${quantity}\nWhat's included: ${orderDetail(product)}\n\nSource: SushiYou website\nPlease confirm availability.\n\nThank you!` : `Bonjour SushiYou 👋\n\nJe souhaite commander :\nBox : ${orderLabel(product)}\nPrix unitaire : ${money(product.price)}\nQuantité : ${quantity}\nComposition : ${orderDetail(product)}\n\nSource : site SushiYou\nMerci de me confirmer la disponibilité.`;
}

function subtotal() {
  return [...cart.entries()].reduce((total, [name, quantity]) => total + productByName(name).price * quantity, 0);
}

function orderSummaryMessage() {
  const lines = [...cart.entries()].map(([name, quantity]) => {
    const product = productByName(name);
    return en ? `- ${orderLabel(product)} × ${quantity} — ${money(product.price)} each — ${money(product.price * quantity)} (${orderDetail(product)})` : `- ${orderLabel(product)} × ${quantity} — ${money(product.price)} / unité — ${money(product.price * quantity)} (${orderDetail(product)})`;
  });
  return en ? `Hello SushiYou 👋\n\nI'd like to place an order (Ref: ${orderRef()}):\n\n${lines.join('\n')}\n\nTotal: ${money(subtotal())}\nFree delivery in Tangier\nSource: SushiYou website\n\nPlease confirm availability.\n\nThank you!` : `Bonjour SushiYou 👋\n\nJe souhaite passer cette commande (Réf : ${orderRef()}) :\n\n${lines.join('\n')}\n\nTotal : ${money(subtotal())}\nLivraison gratuite à Tanger\nSource : site SushiYou\n\nMerci de me confirmer la disponibilité.`;
}

function slug(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function visibleProducts() {
  const query = searchQuery.trim().toLocaleLowerCase(en ? 'en' : 'fr');
  const list = (query ? products : regularProducts).filter((product) => {
    const categoryMatches = (activeCategory === 'all' || product.categories.includes(activeCategory)) && (activeGroup === 'all' || product.group === activeGroup);
    const categoryLabels = product.categories.map((category) => i18n.categories?.[category] || ({ mix: 'mix assortiments box', crunchy: 'crunchy frit', fry: 'friture sushi', special: 'offres spéciales' })[category] || category);
    const searchable = [product.name, displayName(product), product.detail, productDetail(product), product.sourceId, product.tag, productTag(product), ...product.categories, ...categoryLabels, ...product.keywords].join(' ').toLocaleLowerCase(en ? 'en' : 'fr');
    return categoryMatches && momentMatches(product) && (!query || searchable.includes(query));
  });
  const moment = moments[activeMoment];
  return moment && !moment.group ? [...list].sort((a, b) => a.price - b.price) : list;
}

function momentMatches(product) {
  const moment = moments[activeMoment];
  if (!moment) return true;
  return (moment.min == null || product.price >= moment.min)
    && (moment.max == null || product.price <= moment.max)
    && (!moment.group || product.group === moment.group);
}

function momentPill() {
  let pill = document.querySelector('#moment-filter');
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'moment-filter';
    pill.id = 'moment-filter';
    pill.hidden = true;
    pill.innerHTML = `<span class="moment-filter-label"></span><button type="button">${en ? 'Show all boxes' : 'Voir toutes les box'} <span aria-hidden="true">×</span></button>`;
    pill.querySelector('button').addEventListener('click', () => { activeMoment = null; renderProductsSmooth(); });
    document.querySelector('#menu-status').before(pill);
  }
  return pill;
}

function quantityControls(product) {
    const qty = cart.get(product.id) || 0;
    return qty
      ? `<div class="product-quantity-control" aria-label="${text('quantityOf','Quantité de')} ${displayName(product)}"><button type="button" data-product-quantity="decrease" data-product="${product.id}" aria-label="${text('removeOne','Retirer une unité de')} ${displayName(product)}">−</button><span aria-live="polite">${qty}</span><button type="button" data-product-quantity="increase" data-product="${product.id}" aria-label="${text('addOne','Ajouter une unité de')} ${displayName(product)}">+</button></div>`
      : `<button class="product-add" type="button" data-add-to-cart="${product.id}" aria-label="${text('addProduct','Ajouter')} ${displayName(product)} ${text('toOrder','à ma commande')}">${text('add','Ajouter')}</button>`;
}

function specialCard(product) {
  return `<article class="special-card" id="product-${slug(product.id)}" data-product="${product.id}">
    <div class="special-photo"><img src="${imagePath(product)}" alt="${altText(product)}" width="${product.imageWidth}" height="${product.imageHeight}" loading="lazy" decoding="async" /></div>
    <div class="special-info"><h3>${displayName(product)}</h3><p>${productDetail(product)}</p>
    <div class="special-actions"><strong>${product.price} <small>DH</small></strong>${quantityControls(product)}</div></div>
  </article>`;
}

function renderSpecials() {
  const section = document.querySelector('#special-boxes');
  const searching = Boolean(searchQuery.trim());
  section.hidden = searching;
  // Only one instance of each product exists, including during shared search.
  const grid = document.querySelector('#special-grid');
  if (searching) { grid.innerHTML = ''; return; }
  if (grid.children.length !== specialProducts.length) {
    grid.innerHTML = specialProducts.map(specialCard).join('');
  } else {
    // Keep photos mounted while quantities change so lazy images do not flash.
    specialProducts.forEach((product) => {
      const controls = grid.querySelector(`[data-product="${product.id}"] .special-actions`);
      controls.innerHTML = `<strong>${product.price} <small>DH</small></strong>${quantityControls(product)}`;
    });
  }
}

function renderProducts() {
  renderSpecials();
  const grid = document.querySelector('#product-grid');
  const shown = visibleProducts();
  grid.innerHTML = shown.map((product, index) => {
    if (product.collection === 'special') return specialCard(product);
    const quantityControl = quantityControls(product);
    const categoryText = i18n.categories?.[product.categories[0]] || ({ mix: 'Mix', crunchy: 'Crunchy', fry: 'Sushi Fry', special: 'Offres spéciales' })[product.categories[0]] || product.categories[0];
    const name = displayName(product);
    const badges = [
      product.promo ? `<span class="product-badge product-badge-promo">${product.promo}</span>` : '',
      product.nameToConfirm ? `<span class="product-badge product-badge-confirm">${text('nameToConfirm', 'Nom à confirmer')}</span>` : '',
    ].join('');
    return `
      <article class="product-card${product.promo ? ' is-promo' : ''}${revealObserver && !seenProducts.has(product.id) ? ' rv rv-pol' : ''}" id="product-${slug(product.id)}" data-product="${product.id}">
        <div class="product-image"><img src="${imagePath(product)}" alt="${altText(product)}" width="900" height="900" loading="${index < 4 ? 'eager' : 'lazy'}" decoding="async" /></div>
        <div class="product-info">
          <div class="product-meta"><span>${product.sourceId}</span><span>${categoryText}</span></div>
          ${badges ? `<div class="product-badges">${badges}</div>` : ''}
          <h3>${name}</h3>
          <p class="product-detail">${productDetail(product)}</p>
          <p class="product-mojito"><span aria-hidden="true">✳︎</span> ${mojitoText(product)}</p>
          <div class="product-actions"><div class="product-price-wrap"><strong class="product-price">${product.price} <small>DH</small></strong></div>${quantityControl}</div>
        </div>
      </article>`;
  }).join('');
  const pill = momentPill();
  pill.hidden = !moments[activeMoment];
  pill.querySelector('.moment-filter-label').textContent = moments[activeMoment]?.label || '';
  const status = document.querySelector('#menu-status');
  status.textContent = shown.length
    ? (en ? `${shown.length} box${shown.length === 1 ? '' : 'es'} shown${searchQuery.trim() ? '' : ' · 3 special boxes above' }.` : `${shown.length} box affichée${shown.length > 1 ? 's' : ''}${searchQuery.trim() ? '' : ' · 3 box spéciales ci-dessus' }.`)
    : text('noResults','Aucune box ne correspond à votre recherche. Essayez un autre nom ou une autre catégorie.');
  status.classList.toggle('menu-status-empty', shown.length === 0);
  document.querySelector('#menu-empty').hidden = shown.length > 0;
  observeReveal(grid);
}

// Smooth filtering: cards glide from their old place to the new one (FLIP).
function renderProductsSmooth() {
  if (!motionOK || !Element.prototype.animate) { renderProducts(); return; }
  const grid = document.querySelector('#product-grid');
  const before = new Map([...grid.children].map((card) => [card.dataset.product, card.getBoundingClientRect()]));
  renderProducts();
  [...grid.children].forEach((card) => {
    const old = before.get(card.dataset.product);
    if (card.classList.contains('rv')) return;
    if (!old) { card.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)' }); return; }
    const now = card.getBoundingClientRect();
    const dx = old.left - now.left; const dy = old.top - now.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    if (Math.abs(dy) > window.innerHeight * 1.5) return;
    card.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.7,.2,1)' });
  });
}

// Fly to cart: a copy of the box photo flies to the order counter, then the counter bounces.
function flyToCart(sourceImg) {
  if (!motionOK || !sourceImg || !Element.prototype.animate) return;
  const from = sourceImg.getBoundingClientRect();
  if (!from.width || from.bottom < 0 || from.top > window.innerHeight) return;
  const visible = (el) => el && el.getClientRects().length && getComputedStyle(el).display !== 'none' && !el.hidden;
  const mobileBar = document.querySelector('.mobile-order');
  const deskBar = document.querySelector('.desktop-order');
  const target = visible(mobileBar) ? mobileBar.querySelector('.wa-dot') || mobileBar
    : visible(deskBar) ? deskBar.querySelector('.cart-count')
    : document.querySelector('.cart-toggle .cart-count');
  if (!target) return;
  const to = target.getBoundingClientRect();
  const ghost = sourceImg.cloneNode();
  ghost.removeAttribute('loading');
  ghost.className = 'fly-ghost';
  Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.appendChild(ghost);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const end = Math.max(0.12, 30 / from.width);
  ghost.animate([
    { transform: 'translate(0,0) scale(1)', opacity: 1 },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) scale(${(1 + end) / 2})`, opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) scale(${end})`, opacity: 0.35 },
  ], { duration: 720, easing: 'cubic-bezier(.45,0,.3,1)' }).onfinish = () => {
    ghost.remove();
    document.querySelectorAll('.cart-count, .mobile-order .wa-dot').forEach((el) => {
      el.classList.remove('count-bump'); void el.offsetWidth; el.classList.add('count-bump');
    });
  };
}


function renderCart() {
  const items = document.querySelector('#cart-items');
  const empty = document.querySelector('#cart-empty');
  const checkout = document.querySelector('#cart-checkout');
  const count = [...cart.values()].reduce((sum, quantity) => sum + quantity, 0);
  const total = subtotal();
  document.querySelectorAll('.cart-count').forEach((node) => { node.textContent = count; });
  document.querySelectorAll('.order-subtotal').forEach((node) => { node.textContent = money(total); });
  document.querySelector('.mobile-order-count').textContent = en ? `${count} item${count === 1 ? '' : 's'}` : `${count} article${count > 1 ? 's' : ''}`;
  document.querySelector('.mobile-order-label').textContent = count ? text('viewOrder','Voir ma commande') : text('startOrder','Composer ma commande');
  document.querySelectorAll('.cart-toggle,.mobile-order,.desktop-order').forEach((button) => {
    button.setAttribute('aria-label', count ? (en ? `Open my order, ${count} item${count === 1 ? '' : 's'}, subtotal ${money(total)}` : `Ouvrir ma commande, ${count} article${count > 1 ? 's' : ''}, sous-total ${money(total)}`) : text('openOrder','Ouvrir ma commande'));
  });
  document.querySelector('.desktop-order').hidden = count === 0;
  document.querySelector('#cart-subtotal').textContent = money(total);
  empty.hidden = count > 0;
  items.hidden = count === 0;
  items.innerHTML = [...cart.entries()].map(([name, quantity]) => {
    const product = productByName(name);
    return `<article class="cart-line" data-cart-product="${name}">
      <img class="cart-line-thumb" src="${imagePath(product)}" alt="" width="${product.imageWidth || 900}" height="${product.imageHeight || 900}" loading="lazy" decoding="async" />
      <div><h3 class="cart-line-name">${displayName(product)}</h3><span class="cart-source-id">${product.sourceId}</span><p class="cart-line-detail">${productDetail(product)}${mojitoText(product) ? ` · <strong>${mojitoText(product)}</strong>` : ''}</p><div class="cart-line-price">${money(product.price)} / ${text('unit', en ? 'unit' : 'unité')} · ${money(product.price * quantity)} ${text('total', en ? 'total' : 'au total')}</div></div>
      <div class="cart-controls" aria-label="${text('quantityOf', en ? 'Quantity of' : 'Quantité de')} ${displayName(product)}"><button type="button" data-cart-action="decrease" data-cart-product="${name}" aria-label="${text('removeOne', en ? 'Remove one' : 'Retirer une unité de')} ${displayName(product)}">−</button><span aria-live="polite">${quantity}</span><button type="button" data-cart-action="increase" data-cart-product="${name}" aria-label="${text('addOne', en ? 'Add one' : 'Ajouter une unité de')} ${displayName(product)}">+</button><button type="button" data-cart-action="remove" data-cart-product="${name}" aria-label="${text('remove', en ? 'Remove' : 'Retirer')} ${displayName(product)}">${text('remove', en ? 'Remove' : 'Retirer')}</button></div>
    </article>`;
  }).join('');
  checkout.href = count ? whatsappUrl(orderSummaryMessage()) : '#';
  checkout.setAttribute('aria-disabled', count ? 'false' : 'true');
  checkout.tabIndex = count ? 0 : -1;
  document.querySelector('#clear-order').disabled = count === 0;
  document.querySelectorAll('.offer-card [data-add-to-cart]').forEach((button) => {
    const qty = cart.get(button.dataset.addToCart) || 0;
    button.classList.toggle('is-added', qty > 0);
    button.textContent = qty ? `${text('added', 'Ajouté')} · ${qty}` : text('add', 'Ajouter');
  });
  try { localStorage.setItem(storageKey, JSON.stringify([...cart.entries()])); } catch { /* Keep the live order usable when storage is unavailable. */ }
  renderProducts();
}

function setCategory(category, render = true) {
  activeCategory = category;
  activeMoment = null;
  document.querySelectorAll('.category-chip').forEach((button) => {
    const active = button.dataset.category === category;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (render) renderProductsSmooth();
}

function changeQuantity(key, delta) {
  const product = productByName(key); if (!product) return;
  const quantity = Math.max(0, (cart.get(product.id) || 0) + delta);
  if (quantity) cart.set(product.id, quantity); else cart.delete(product.id);
  renderCart();
  trackEvent('product_quantity_change', { product: product.name, source_id: product.sourceId, quantity });
  if (delta > 0) trackEvent('product_add', { product: product.name, source_id: product.sourceId, price: product.price, quantity: delta });
}

function openCart() {
  lastFocusedElement = document.activeElement;
  document.querySelector('#cart-shell').hidden = false;
  document.body.classList.add('cart-open');
  document.querySelectorAll('.cart-toggle,.mobile-order,.desktop-order').forEach((button) => button.setAttribute('aria-expanded', 'true'));
  document.querySelector('#cart-panel').focus();
  trackEvent('cart_view', { item_count: [...cart.values()].reduce((sum, quantity) => sum + quantity, 0) });
}

function closeCart() {
  document.querySelector('#cart-shell').hidden = true;
  document.body.classList.remove('cart-open');
  document.querySelectorAll('.cart-toggle,.mobile-order,.desktop-order').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  if (lastFocusedElement instanceof HTMLElement) lastFocusedElement.focus();
}

document.querySelectorAll('.category-chip,[data-group]').forEach((button) => {
  const category = button.dataset.category;
  const group = button.dataset.group;
  button.hidden = category ? category !== 'all' && !regularProducts.some((p) => p.categories.includes(category))
    : group !== 'all' && !regularProducts.some((p) => p.group === group);
});

document.querySelectorAll('[data-category-shortcut]').forEach((link) => {
  const count = regularProducts.filter((product) => product.categories.includes(link.dataset.categoryShortcut)).length;
  link.hidden = count === 0;
  const node = link.querySelector('.category-card-count');
  if (node) node.textContent = en ? `${count} offer${count === 1 ? '' : 's'}` : `${count} offre${count > 1 ? 's' : ''}`;
});

function setGroup(group) {
  activeGroup = group;
  document.querySelectorAll('[data-group]').forEach((chip) => {
    const active = chip.dataset.group === group;
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', String(active));
  });
}

function categoryName(product) {
  const key = product.categories[0];
  return i18n.categories?.[key] || ({ mix: 'Mix', crunchy: 'Crunchy', fry: 'Sushi Fry', special: 'Offres spéciales' })[key] || key;
}

function renderOffers() {
  const grid = document.querySelector('.offer-grid[data-featured]');
  if (!grid) return;
  const featured = grid.dataset.featured.split(',').map(productByName).filter(Boolean);
  grid.innerHTML = featured.map((product) => `
    <article class="offer-card${product.promo ? ' is-promo' : ''}"><div class="offer-image"><img src="${imagePath(product)}" alt="${altText(product)}" width="900" height="900" loading="lazy" decoding="async" /></div><div class="offer-content"><div class="offer-label"><span>${product.sourceId} · ${categoryName(product).toUpperCase()}</span>${product.promo ? `<span class="offer-badge">${product.promo}</span>` : '<span class="offer-spark" aria-hidden="true">✳︎</span>'}</div><h3>${displayName(product)}</h3><p>${productDetail(product)}</p><p class="offer-mojito"><span aria-hidden="true">✳︎</span> ${mojitoText(product)}</p><div class="offer-bottom"><strong>${product.price} <small>DH</small></strong><button type="button" data-add-to-cart="${product.id}" aria-label="${text('addProduct', 'Ajouter')} ${displayName(product)} ${text('toOrder', 'à ma commande')}">${text('add', 'Ajouter')}</button></div></div></article>`).join('');
}

renderOffers();
markReveal('.category-shortcuts-heading, .offers-heading, .section-heading, .menu-title-row, .steps-intro, .why-copy, .final-content, .visit-copy, .visit-visual, .category-card, .moment-card, .steps-list article');
markReveal('.offer-card', true);
renderCart();
if (cartUpdated) document.querySelector('#cart-update-status').textContent = en ? 'Your cart has been updated.' : 'Votre panier a été mis à jour.';
observeReveal();

document.querySelectorAll('[data-moment]').forEach((link) => link.addEventListener('click', (event) => {
  event.preventDefault();
  const key = link.dataset.moment;
  if (!moments[key]) return;
  searchQuery = '';
  document.querySelector('#product-search').value = '';
  setGroup('all');
  setCategory('all', false);
  activeMoment = key;
  renderProductsSmooth();
  trackEvent('moment_select', { moment: key, results_count: visibleProducts().length });
  const pill = momentPill();
  window.scrollTo({ top: pill.getBoundingClientRect().top + window.scrollY - (window.innerWidth <= 650 ? 140 : 110), behavior: 'smooth' });
}));

// Floating WhatsApp button follows the visitor; the back-to-top button appears after the first screen.
const toTop = document.querySelector('.to-top');
if (toTop) {
  const updateToTop = () => toTop.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.9);
  window.addEventListener('scroll', updateToTop, { passive: true });
  updateToTop();
  toTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    trackEvent('back_to_top');
  });
}

document.querySelectorAll('[data-whatsapp]').forEach((link) => {
  link.href = whatsappUrl(link.dataset.whatsapp);
  link.target = '_blank';
  link.rel = 'noreferrer';
});

document.querySelectorAll('.category-chip').forEach((button) => button.addEventListener('click', () => {
  setCategory(button.dataset.category);
  trackEvent('category_select', { category: button.dataset.category });
}));

document.querySelectorAll('[data-group]').forEach((button) => button.addEventListener('click', () => {
  setGroup(button.dataset.group);
  activeMoment = null;
  renderProductsSmooth();
  trackEvent('group_select', { group: activeGroup });
}));

document.querySelectorAll('[data-category-shortcut]').forEach((link) => link.addEventListener('click', () => {
  const category = link.dataset.categoryShortcut;
  setCategory(category);
  trackEvent('category_select', { category, source: 'category_shortcut' });
}));

document.querySelector('#product-search').addEventListener('input', (event) => {
  searchQuery = event.currentTarget.value;
  setCategory('all', false);
  setGroup('all');
  activeMoment = null;
  renderProductsSmooth();
  window.clearTimeout(searchEventTimer);
  searchEventTimer = window.setTimeout(() => trackEvent('product_search', { results_count: visibleProducts().length }), 250);
});

document.querySelector('#clear-search').addEventListener('click', () => {
  const input = document.querySelector('#product-search');
  input.value = '';
  searchQuery = '';
  renderProductsSmooth();
  input.focus();
});

document.querySelectorAll('[data-recommend]').forEach((link) => link.addEventListener('click', (event) => {
  event.preventDefault();
  const product = productByName(link.dataset.recommend);
  if (!product) return;
  activeMoment = null;
  setCategory(product.categories[0] || 'all', false);
  document.querySelector('#product-search').value = displayName(product);
  searchQuery = displayName(product);
  renderProductsSmooth();
  trackEvent('product_recommendation_select', { product: product.name });
  document.querySelector('#menu').scrollIntoView({ behavior: 'smooth', block: 'start' });
  window.setTimeout(() => {
    const card = document.querySelector(`#product-${slug(product.id)}`);
    card?.classList.add('product-highlight');
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => card?.classList.remove('product-highlight'), 1300);
  }, 220);
}));

document.addEventListener('click', (event) => {
  const addButton = event.target.closest('[data-add-to-cart]');
  if (addButton) {
    const name = addButton.dataset.addToCart;
    if (!productByName(name)) return; // Ignore stale buttons for hidden boxes.
    flyToCart(addButton.closest('.product-card, .offer-card, .special-card')?.querySelector('img'));
    changeQuantity(name, 1);
    return;
  }

  const productQuantity = event.target.closest('[data-product-quantity]');
  if (productQuantity) {
    const delta = productQuantity.dataset.productQuantity === 'increase' ? 1 : -1;
    if (delta > 0) flyToCart(productQuantity.closest('.product-card, .special-card')?.querySelector('img'));
    changeQuantity(productQuantity.dataset.product, delta);
    return;
  }

  const cartAction = event.target.closest('[data-cart-action]');
  if (cartAction) {
    const { cartAction: action, cartProduct: name } = cartAction.dataset;
    if (action === 'increase') changeQuantity(name, 1);
    if (action === 'decrease') changeQuantity(name, -1);
    if (action === 'remove') { cart.delete(name); renderCart(); trackEvent('product_quantity_change', { product: productByName(name)?.name || name, source_id: name, quantity: 0 }); }
    return;
  }

  if (event.target.closest('#clear-order')) {
    cart.clear();
    resetOrderRef();
    renderCart();
    trackEvent('order_cleared');
    return;
  }
  if (event.target.closest('.cart-toggle,.mobile-order,.desktop-order')) { openCart(); return; }
  if (event.target.closest('.cart-close,.cart-backdrop,[data-close-cart]')) { closeCart(); return; }
  if (event.target.closest('#cart-checkout')) {
    if (!cart.size) { event.preventDefault(); return; }
    const contents = [...cart.entries()].map(([id, quantity]) => ({ id, quantity, item_price: productByName(id).price }));
    trackEvent('whatsapp_checkout_click', { item_count: [...cart.values()].reduce((sum, quantity) => sum + quantity, 0), value: subtotal(), currency: 'MAD', source_ids: [...cart.keys()], contents, order_ref: orderRef() });
    // The WhatsApp link already carries this reference; the next order gets a new one.
    window.setTimeout(() => { resetOrderRef(); renderCart(); }, 0);
    trackEvent('whatsapp_click', { source: 'order_summary' });
    return;
  }
  const waLink = event.target.closest('[data-whatsapp]');
  if (waLink) trackEvent('whatsapp_click', { source: waLink.classList.contains('float-whatsapp') ? 'floating_button' : 'page_cta' });
});

document.addEventListener('keydown', (event) => {
  if (document.querySelector('#cart-shell').hidden) return;
  if (event.key === 'Escape') { closeCart(); return; }
  if (event.key === 'Tab') {
    const panel = document.querySelector('#cart-panel');
    const focusable = [...panel.querySelectorAll('a[href]:not([aria-disabled="true"]),button:not([disabled])')];
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
});

const menuSection = document.querySelector('#menu');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) { trackEvent('menu_view'); observer.disconnect(); }
  }, { threshold: 0 });
  observer.observe(menuSection);
}
trackEvent('page_view', { page: 'sushiyou_landing_page' });
