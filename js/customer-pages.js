/*
 * LabChem Supply - CUSTOMER SHOP PAGES
 * Dedicated controller for shop.html and product.html.
 * Uses the shared Store data layer for products, users and carts.
 */
(function () {
  'use strict';

  var S = window.Store;
  var app = document.getElementById('app');
  var route = document.body.getAttribute('data-route');
  var params = new URLSearchParams(window.location.search);
  var flashes = [];
  try { flashes = JSON.parse(sessionStorage.getItem('labchem_flashes') || '[]'); } catch (err) { flashes = []; }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(v) {
    return Math.round(Number(v) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' \u20AB';
  }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function currentUser() {
    var id = 0;
    try { id = Number(sessionStorage.getItem('labchem_uid')); } catch (err) {}
    return S.db.users.find(function (u) { return u.id === id; }) || null;
  }
  function homeFor(user) { return user.role === 'admin' ? 'admin/index.html' : 'shop.html'; }
  function redirect(url) { window.location.replace(url); }
  function addFlash(type, msg) {
    flashes.push({ type: type, msg: msg });
    try { sessionStorage.setItem('labchem_flashes', JSON.stringify(flashes)); } catch (err) {}
  }
  function showFlashes() {
    var host = document.getElementById('flash-messages');
    host.innerHTML = flashes.map(function (f) {
      var type = ['success', 'danger', 'warning', 'info'].indexOf(f.type) >= 0 ? f.type : 'info';
      return '<div class="alert alert-' + type + ' alert-dismissible fade show" role="alert">' +
        esc(f.msg) + '<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button></div>';
    }).join('');
    flashes = [];
    try { sessionStorage.removeItem('labchem_flashes'); } catch (err) {}
  }
  function cartCount(user) {
    var cart = S.cartGet(user.id);
    return Object.keys(cart).reduce(function (sum, key) { return sum + Number(cart[key] || 0); }, 0);
  }
  function navbar(user, section) {
    var left = '<li class="nav-item"><a class="nav-link' + (section === 'shop' ? ' active' : '') + '" href="shop.html">Shop</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="orders.html">My orders</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="profile.html">My profile</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="contact.html">Contact</a></li>';
    var right = '<li class="nav-item"><a class="nav-link' + (section === 'cart' ? ' active' : '') +
      '" href="cart.html">Cart <span class="badge rounded-pill text-bg-light">' + cartCount(user) + '</span></a></li>' +
      '<li class="nav-item"><span class="navbar-text small">' + esc(user.full_name) + ' (user)</span></li>';
    right += '<li class="nav-item"><button class="btn btn-outline-light btn-sm" type="button" id="logout-button">Log out</button></li>';
    return '<nav class="navbar navbar-expand-lg navbar-dark bg-labchem shadow-sm"><div class="container">' +
      '<a class="navbar-brand fw-bold" href="shop.html">&#9879; LabChem Supply</a>' +
      '<button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>' +
      '<div class="collapse navbar-collapse" id="mainNav"><ul class="navbar-nav me-auto mb-2 mb-lg-0">' + left + '</ul>' +
      '<ul class="navbar-nav align-items-lg-center gap-lg-2">' + right + '</ul></div></div></nav>';
  }
  function footer() {
    return '<footer class="bg-dark py-3 mt-auto"><div class="container small text-center text-white-50">&copy; ' +
      new Date().getFullYear() + ' LabChem Supply &middot; Laboratory and educational chemicals. Student project for Unit 13: Website Design &amp; Development.</div></footer>';
  }
  function categoryName(id) {
    var c = S.db.categories.find(function (x) { return x.id === Number(id); });
    return c ? c.name : '-';
  }
  function findProduct(id) {
    return S.db.products.find(function (p) { return p.id === Number(id); }) || null;
  }
  function canBuy(product, user) {
    return product.hazard_level !== 'moderate' || Number(user.verified) === 1;
  }
  var PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><rect width="200" height="160" fill="#f4f8f9"/>' +
    '<path d="M85 30h30v6h-4v32l30 52a10 10 0 0 1-9 15H68a10 10 0 0 1-9-15l30-52V36h-4z" fill="#d7eef2" stroke="#0b5d6b" stroke-width="4" stroke-linejoin="round"/>' +
    '<path d="M70 108h60l8 14a4 4 0 0 1-3 6H65a4 4 0 0 1-3-6z" fill="#1b8a9c" opacity=".55"/></svg>');
  function imgSrc(product) { return product && product.image ? product.image : PLACEHOLDER; }
  function hazardBadge(level) {
    var colour = { none: 'success', low: 'warning', moderate: 'danger' }[level] || 'secondary';
    return '<span class="badge text-bg-' + colour + '">' + esc(S.HAZARDS[level] || level) + '</span>';
  }
  function qs(obj) {
    return Object.keys(obj).filter(function (k) {
      return obj[k] !== '' && obj[k] !== null && obj[k] !== undefined && obj[k] !== 0 && obj[k] !== '0';
    }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]); }).join('&');
  }
  function pager(page, pages, query) {
    if (pages <= 1) return '';
    var html = '<nav aria-label="Pages"><ul class="pagination justify-content-center">';
    for (var i = 1; i <= pages; i++) {
      var q = Object.assign({}, query, { page: i });
      html += '<li class="page-item' + (i === page ? ' active' : '') + '"><a class="page-link" href="shop.html?' + esc(qs(q)) + '">' + i + '</a></li>';
    }
    return html + '</ul></nav>';
  }
  function productCard(p, user) {
    var buyable = canBuy(p, user), inStock = p.stock > 0;
    var stockClass = inStock ? (p.stock <= S.LOW_STOCK_LIMIT ? 'text-warning-emphasis' : 'text-success') : 'text-danger';
    var stockText = inStock ? (p.stock <= S.LOW_STOCK_LIMIT ? 'Only ' + p.stock + ' left' : 'In stock') : 'Out of stock';
    var footerHtml;
    if (!inStock) footerHtml = '<button class="btn btn-outline-secondary btn-sm w-100" disabled>Out of stock</button>';
    else if (!buyable) footerHtml = '<button class="btn btn-outline-danger btn-sm w-100" disabled title="Ask an admin to verify your institution">Verified institutions only</button>';
    else footerHtml = '<form data-form="add-cart" class="d-flex gap-2"><input type="hidden" name="product_id" value="' + p.id + '">' +
      '<input type="number" name="qty" value="1" min="1" max="' + p.stock + '" class="form-control form-control-sm qty-input" style="max-width:5rem" aria-label="Quantity">' +
      '<button class="btn btn-labchem btn-sm flex-grow-1" type="submit">Add to cart</button></form>';
    return '<div class="col"><div class="card h-100 shadow-sm product-card">' +
      '<img src="' + esc(imgSrc(p)) + '" class="card-img-top product-img" alt="' + esc(p.name) + '">' +
      '<div class="card-body d-flex flex-column"><div class="mb-2 d-flex flex-wrap gap-1">' + hazardBadge(p.hazard_level) +
      '<span class="badge text-bg-light border">' + esc(p.grade) + '</span></div>' +
      '<h2 class="h6 card-title mb-1"><a class="text-decoration-none text-dark stretched-link" href="product.html?id=' + p.id + '">' + esc(p.name) + '</a></h2>' +
      '<p class="small text-body-secondary mb-2">' + (p.formula ? esc(p.formula) + ' &middot; ' : '') + (p.cas_number ? 'CAS ' + esc(p.cas_number) : '') + '</p>' +
      '<p class="mb-0 mt-auto"><span class="fw-bold text-labchem fs-5">' + money(p.price) + '</span> <span class="text-body-secondary small">/ ' + esc(p.pack_size) + '</span></p>' +
      '<p class="small mb-0 ' + stockClass + '">' + stockText + '</p></div>' +
      '<div class="card-footer bg-white border-0 pt-0 position-relative" style="z-index:2">' + footerHtml + '</div></div></div>';
  }
  function viewShop(user) {
    var q = {};
    params.forEach(function (value, key) { q[key] = value; });
    var text = (q.q || '').trim(), cat = parseInt(q.category, 10) || 0;
    var hazard = S.HAZARDS[q.hazard] ? q.hazard : '', sort = q.sort || 'name';
    var page = Math.max(1, parseInt(q.page, 10) || 1);
    var list = S.db.products.filter(function (p) { return p.is_active; });
    if (text) {
      var t = text.toLowerCase();
      list = list.filter(function (p) {
        return [p.name, p.cas_number, p.formula].some(function (x) { return String(x || '').toLowerCase().indexOf(t) !== -1; });
      });
    }
    if (cat) list = list.filter(function (p) { return p.category_id === cat; });
    if (hazard) list = list.filter(function (p) { return p.hazard_level === hazard; });
    var byName = function (a, b) { return a.name.localeCompare(b.name); };
    var sorters = {
      name: byName,
      price_asc: function (a, b) { return a.price - b.price || byName(a, b); },
      price_desc: function (a, b) { return b.price - a.price || byName(a, b); },
      newest: function (a, b) { return b.created_at.localeCompare(a.created_at) || b.id - a.id; }
    };
    if (!sorters[sort]) sort = 'name';
    list.sort(sorters[sort]);
    var total = list.length, pages = Math.max(1, Math.ceil(total / 12));
    page = Math.min(page, pages);
    var items = list.slice((page - 1) * 12, page * 12);
    var catOptions = S.db.categories.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (c) {
      return '<option value="' + c.id + '"' + (cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var hazardOptions = Object.keys(S.HAZARDS).map(function (k) {
      return '<option value="' + k + '"' + (hazard === k ? ' selected' : '') + '>' + esc(S.HAZARDS[k]) + '</option>';
    }).join('');
    var sortLabels = { name: 'Name (A-Z)', price_asc: 'Price: low to high', price_desc: 'Price: high to low', newest: 'Newest' };
    var sortOptions = Object.keys(sortLabels).map(function (k) {
      return '<option value="' + k + '"' + (sort === k ? ' selected' : '') + '>' + sortLabels[k] + '</option>';
    }).join('');
    var html = '<div class="hero p-4 p-md-5 mb-4"><h1 class="display-6 fw-bold">Laboratory &amp; educational chemicals</h1>' +
      '<p class="lead mb-0">Low-hazard reagents, solutions and consumables for schools and universities. Hello, ' + esc(user.full_name) + '!</p></div>' +
      '<form data-form="shop-filter" class="card card-body shadow-sm mb-4"><div class="row g-2 align-items-end">' +
      '<div class="col-12 col-lg-4"><label for="q" class="form-label small mb-1">Search (name, formula or CAS number)</label>' +
      '<input type="search" id="q" name="q" class="form-control" value="' + esc(text) + '" placeholder="e.g. sodium chloride or 7647-14-5"></div>' +
      '<div class="col-6 col-lg-2"><label for="category" class="form-label small mb-1">Category</label><select id="category" name="category" class="form-select"><option value="0">All</option>' + catOptions + '</select></div>' +
      '<div class="col-6 col-lg-2"><label for="hazard" class="form-label small mb-1">Hazard level</label><select id="hazard" name="hazard" class="form-select"><option value="">All</option>' + hazardOptions + '</select></div>' +
      '<div class="col-6 col-lg-2"><label for="sort" class="form-label small mb-1">Sort by</label><select id="sort" name="sort" class="form-select">' + sortOptions + '</select></div>' +
      '<div class="col-6 col-lg-2 d-flex gap-2"><button class="btn btn-labchem flex-grow-1" type="submit">Search</button><a class="btn btn-outline-secondary" href="shop.html" title="Clear filters">Reset</a></div></div></form>';
    if (Number(user.verified) !== 1) html += '<div class="alert alert-info small">Moderate-hazard chemicals can only be bought by verified institution accounts. Contact the shop administrator to have your school or university verified.</div>';
    html += '<p class="text-body-secondary">' + plural(total, 'product') + ' found</p>';
    if (!items.length) html += '<div class="alert alert-warning">No products match your search.</div>';
    else html += '<div class="row row-cols-1 row-cols-sm-2 row-cols-lg-3 row-cols-xl-4 g-3 mb-4">' +
      items.map(function (p) { return productCard(p, user); }).join('') + '</div>' +
      pager(page, pages, { q: text, category: cat, hazard: hazard, sort: sort === 'name' ? '' : sort });
    return html;
  }
  function viewProduct(user, id) {
    var p = findProduct(id);
    if (!p || !p.is_active) { addFlash('warning', 'That product is not available.'); redirect('shop.html'); return null; }
    var buyable = canBuy(p, user), inStock = p.stock > 0, action;
    if (inStock && buyable) action = '<form data-form="add-cart" class="d-flex gap-2 mb-3" style="max-width:22rem"><input type="hidden" name="product_id" value="' + p.id + '">' +
      '<input type="number" name="qty" value="1" min="1" max="' + p.stock + '" class="form-control qty-input" aria-label="Quantity">' +
      '<button class="btn btn-labchem flex-grow-1" type="submit">Add to cart</button></form>';
    else if (!buyable) action = '<div class="alert alert-danger">This chemical can only be bought by verified institution accounts.</div>';
    else action = '<div class="alert alert-secondary">This product is currently out of stock.</div>';
    function row(label, value) { return '<tr><th scope="row" class="pe-4">' + label + '</th><td>' + esc(value || '-') + '</td></tr>'; }
    var sds = p.sds_url ? '<a href="' + esc(p.sds_url) + '" target="_blank" rel="noopener noreferrer">Safety data sheet (SDS)</a>' : '';
    return '<nav aria-label="breadcrumb"><ol class="breadcrumb"><li class="breadcrumb-item"><a href="shop.html">Shop</a></li>' +
      '<li class="breadcrumb-item"><a href="shop.html?category=' + p.category_id + '">' + esc(categoryName(p.category_id)) + '</a></li>' +
      '<li class="breadcrumb-item active" aria-current="page">' + esc(p.name) + '</li></ol></nav>' +
      '<div class="row g-4"><div class="col-md-5"><img src="' + esc(imgSrc(p)) + '" class="img-fluid rounded border w-100 product-img-lg" alt="' + esc(p.name) + '"></div>' +
      '<div class="col-md-7"><div class="mb-2 d-flex flex-wrap gap-1">' + hazardBadge(p.hazard_level) + '<span class="badge text-bg-light border">' + esc(p.grade) + '</span></div>' +
      '<h1 class="h3">' + esc(p.name) + '</h1><p class="fs-3 fw-bold text-labchem mb-1">' + money(p.price) +
      ' <span class="fs-6 text-body-secondary fw-normal">/ ' + esc(p.pack_size) + '</span></p>' +
      '<p class="' + (inStock ? 'text-success' : 'text-danger') + '">' + (inStock ? p.stock + ' in stock' : 'Out of stock') + '</p>' +
      '<table class="table table-sm w-auto">' + row('Formula', p.formula) + row('CAS number', p.cas_number) + row('Grade', p.grade) +
      row('Purity', p.purity) + row('Pack size', p.pack_size) + row('Category', categoryName(p.category_id)) + '</table>' + action + '</div></div>' +
      '<div class="row g-4 mt-1"><div class="col-md-6"><h2 class="h5">Description</h2><p>' + esc(p.description || 'No description yet.').replace(/\n/g, '<br>') + '</p></div>' +
      '<div class="col-md-6"><div class="card border-warning"><div class="card-body"><h2 class="h5">Safety information</h2>' +
      '<p class="mb-2">' + esc(p.safety_notes || 'No special safety notes.').replace(/\n/g, '<br>') + '</p>' + sds +
      '<p class="small text-body-secondary mt-2 mb-0">Always follow your school or laboratory safety rules.</p></div></div></div></div>';
  }
  function addToCart(user, productId, qty) {
    var p = findProduct(productId), cart = S.cartGet(user.id), already = Number(cart[productId] || 0);
    if (!p || !p.is_active) addFlash('danger', 'That product is not available.');
    else if (!canBuy(p, user)) addFlash('danger', 'Only verified institution accounts can buy this chemical.');
    else if (!(qty >= 1 && qty <= 999)) addFlash('danger', 'Enter a quantity between 1 and 999.');
    else if (already + qty > p.stock) addFlash('warning', 'Only ' + p.stock + ' of "' + p.name + '" are in stock.');
    else {
      cart[productId] = already + qty;
      S.cartSet(user.id, cart);
      addFlash('success', '"' + p.name + '" added to your cart.');
    }
    window.location.reload();
  }
  function render() {
    var user = currentUser();
    if (!user) { addFlash('warning', 'Please log in to continue.'); redirect('index.html'); return; }
    if (user.role !== 'user') { redirect(homeFor(user)); return; }
    var html = route === 'shop' ? viewShop(user) : viewProduct(user, Number(params.get('id')));
    if (html === null) return;
    app.innerHTML = navbar(user, route === 'shop' ? 'shop' : 'product') +
      '<main class="container py-4 flex-grow-1"><div id="flash-messages"></div>' + html + '</main>' + footer();
    showFlashes();
    document.title = (route === 'shop' ? 'Shop' : 'Product details') + ' | LabChem Supply';
  }

  document.addEventListener('submit', function (event) {
    var form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    var values = {};
    new FormData(form).forEach(function (value, key) { values[key] = typeof value === 'string' ? value.trim() : value; });
    if (form.getAttribute('data-form') === 'shop-filter') {
      var query = qs({ q: values.q, category: values.category, hazard: values.hazard, sort: values.sort === 'name' ? '' : values.sort });
      redirect('shop.html' + (query ? '?' + query : ''));
    } else if (form.getAttribute('data-form') === 'add-cart') {
      addToCart(currentUser(), Number(values.product_id), parseInt(values.qty, 10));
    }
  });
  document.addEventListener('click', function (event) {
    if (event.target.closest('#logout-button')) {
      try { sessionStorage.removeItem('labchem_uid'); } catch (err) {}
      addFlash('success', 'You have been logged out.');
      redirect('index.html');
    }
  });
  document.addEventListener('change', function (event) {
    var input = event.target;
    if (input.matches && input.matches('input.qty-input')) {
      var min = parseInt(input.min || '1', 10), max = parseInt(input.max || '999', 10), val = parseInt(input.value, 10);
      if (isNaN(val) || val < min) val = min;
      if (val > max) val = Math.max(max, min);
      input.value = val;
    }
  });
  render();
})();
