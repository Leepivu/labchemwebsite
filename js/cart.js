/*
 * LabChem Supply - SHOPPING CART
 * Dedicated page controller. Uses the existing Store cart API.
 */
(function () {
  'use strict';

  var S = window.Store;
  var app = document.getElementById('app');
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
  function findProduct(id) {
    return S.db.products.find(function (p) { return p.id === Number(id); }) || null;
  }
  function cartItems(user) {
    var cart = S.cartGet(user.id), items = [], changed = false;
    Object.keys(cart).forEach(function (key) {
      var p = findProduct(key);
      if (!p) {
        delete cart[key];
        changed = true;
        return;
      }
      var qty = Number(cart[key]);
      if (!Number.isFinite(qty) || qty < 1) {
        delete cart[key];
        changed = true;
        return;
      }
      items.push({ p: p, qty: qty, line: qty * Number(p.price || 0) });
    });
    if (changed) S.cartSet(user.id, cart);
    return items;
  }
  function cartCount(user) {
    var cart = S.cartGet(user.id);
    return Object.keys(cart).reduce(function (sum, key) { return sum + Number(cart[key] || 0); }, 0);
  }
  function cartTotal(items) {
    return items.reduce(function (sum, item) { return sum + item.line; }, 0);
  }
  var PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><rect width="200" height="160" fill="#f4f8f9"/>' +
    '<path d="M85 30h30v6h-4v32l30 52a10 10 0 0 1-9 15H68a10 10 0 0 1-9-15l30-52V36h-4z" fill="#d7eef2" stroke="#0b5d6b" stroke-width="4" stroke-linejoin="round"/>' +
    '<path d="M70 108h60l8 14a4 4 0 0 1-3 6H65a4 4 0 0 1-3-6z" fill="#1b8a9c" opacity=".55"/></svg>');
  function imgSrc(product) { return product && product.image ? product.image : PLACEHOLDER; }
  function hazardBadge(level) {
    var colour = { none: 'success', low: 'warning', moderate: 'danger' }[level] || 'secondary';
    return '<span class="badge text-bg-' + colour + '">' + esc(S.HAZARDS[level] || level || 'Unknown') + '</span>';
  }
  function navbar(user) {
    return '<nav class="navbar navbar-expand-lg navbar-dark bg-labchem shadow-sm"><div class="container">' +
      '<a class="navbar-brand fw-bold" href="shop.html">&#9879; LabChem Supply</a>' +
      '<button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>' +
      '<div class="collapse navbar-collapse" id="mainNav"><ul class="navbar-nav me-auto mb-2 mb-lg-0">' +
      '<li class="nav-item"><a class="nav-link" href="shop.html">Shop</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="orders.html">My orders</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="profile.html">My profile</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="contact.html">Contact</a></li></ul>' +
      '<ul class="navbar-nav align-items-lg-center gap-lg-2"><li class="nav-item"><a class="nav-link active" href="cart.html">Cart ' +
      '<span class="badge rounded-pill text-bg-light">' + cartCount(user) + '</span></a></li>' +
      '<li class="nav-item"><span class="navbar-text small">' + esc(user.full_name) + ' (user)</span></li>' +
      '<li class="nav-item"><button class="btn btn-outline-light btn-sm" type="button" id="logout-button">Log out</button></li>' +
      '</ul></div></div></nav>';
  }
  function footer() {
    return '<footer class="bg-dark py-3 mt-auto"><div class="container small text-center text-white-50">&copy; ' +
      new Date().getFullYear() + ' LabChem Supply &middot; Laboratory and educational chemicals. Student project for Unit 13: Website Design &amp; Development.</div></footer>';
  }
  function viewCart(user) {
    var items = cartItems(user), total = cartTotal(items);
    var html = '<h1 class="h3 mb-3">Your cart</h1>';
    if (!items.length) {
      return html + '<div class="alert alert-info">Your cart is empty. <a href="shop.html">Browse chemicals</a></div>';
    }
    html += '<form data-form="cart-update"><div class="table-responsive card shadow-sm"><table class="table align-middle mb-0">' +
      '<thead class="table-light"><tr><th>Product</th><th class="text-end">Price</th><th style="width:8rem">Quantity</th><th class="text-end">Subtotal</th><th></th></tr></thead><tbody>';
    items.forEach(function (item) {
      var p = item.p;
      var unavailable = !p.is_active || p.stock < 1;
      var overStock = item.qty > p.stock;
      html += '<tr><td><div class="d-flex align-items-center gap-2"><img src="' + esc(imgSrc(p)) + '" class="cart-thumb rounded border" alt="">' +
        '<div><a href="product.html?id=' + p.id + '" class="fw-semibold text-decoration-none">' + esc(p.name) + '</a>' +
        '<div class="small text-body-secondary">' + esc(p.pack_size) + ' ' + hazardBadge(p.hazard_level) + '</div>' +
        (unavailable ? '<div class="small text-danger">This product is no longer available. Remove it from your cart.</div>' :
          (overStock ? '<div class="small text-danger">Not enough stock - reduce the quantity or remove this item.</div>' : '')) +
        '</div></div></td><td class="text-end">' + money(p.price) + '</td>' +
        '<td><input type="number" name="qty_' + p.id + '" value="' + item.qty + '" min="0" max="' + Math.max(0, p.stock) +
        '" class="form-control form-control-sm qty-input" aria-label="Quantity for ' + esc(p.name) + '"></td>' +
        '<td class="text-end fw-semibold">' + money(item.line) + '</td>' +
        '<td class="text-end"><button type="button" class="btn btn-sm btn-outline-danger" data-action="cart-remove" data-id="' + p.id + '">Remove</button></td></tr>';
    });
    html += '</tbody><tfoot><tr class="table-light"><td colspan="3" class="text-end fw-bold">Total</td>' +
      '<td class="text-end fw-bold fs-5 text-labchem">' + money(total) + '</td><td></td></tr></tfoot></table></div>' +
      '<div class="d-flex flex-wrap gap-2 justify-content-between mt-3"><a href="shop.html" class="btn btn-outline-secondary">Continue shopping</a>' +
      '<div class="d-flex gap-2"><button class="btn btn-outline-primary" type="submit">Update quantities</button>' +
      '<a href="checkout.html" class="btn btn-labchem">Checkout</a></div></div></form>' +
      '<button type="button" class="btn btn-link text-danger p-0 mt-2" data-action="cart-clear">Empty cart</button>';
    return html;
  }
  function render() {
    var user = currentUser();
    if (!user) {
      addFlash('warning', 'Please log in to continue.');
      redirect('index.html');
      return;
    }
    if (user.role !== 'user') {
      redirect(homeFor(user));
      return;
    }
    app.innerHTML = navbar(user) +
      '<main class="container py-4 flex-grow-1"><div id="flash-messages"></div>' + viewCart(user) + '</main>' + footer();
    showFlashes();
    document.title = 'Shopping cart | LabChem Supply';
  }

  document.addEventListener('submit', function (event) {
    var form = event.target.closest('form[data-form="cart-update"]');
    if (!form) return;
    event.preventDefault();
    var user = currentUser();
    if (!user) { redirect('index.html'); return; }
    var cart = S.cartGet(user.id);
    Object.keys(cart).forEach(function (key) {
      var input = form.elements['qty_' + key], p = findProduct(key);
      if (!input || !p) return;
      var qty = parseInt(input.value, 10);
      if (isNaN(qty) || qty <= 0 || p.stock <= 0 || !p.is_active) {
        delete cart[key];
        return;
      }
      cart[key] = Math.max(1, Math.min(qty, p.stock, 999));
    });
    S.cartSet(user.id, cart);
    addFlash('success', 'Cart updated.');
    window.location.reload();
  });

  document.addEventListener('click', function (event) {
    var remove = event.target.closest('[data-action="cart-remove"]');
    if (remove) {
      var user = currentUser();
      if (!user) { redirect('index.html'); return; }
      var cart = S.cartGet(user.id);
      delete cart[remove.getAttribute('data-id')];
      S.cartSet(user.id, cart);
      addFlash('success', 'Item removed.');
      window.location.reload();
      return;
    }
    var clear = event.target.closest('[data-action="cart-clear"]');
    if (clear) {
      if (!window.confirm('Remove everything from your cart?')) return;
      var userForClear = currentUser();
      if (!userForClear) { redirect('index.html'); return; }
      S.cartSet(userForClear.id, {});
      addFlash('success', 'Cart emptied.');
      window.location.reload();
      return;
    }
    if (event.target.closest('#logout-button')) {
      try { sessionStorage.removeItem('labchem_uid'); } catch (err) {}
      addFlash('success', 'You have been logged out.');
      redirect('index.html');
    }
  });

  document.addEventListener('change', function (event) {
    var input = event.target;
    if (input.matches && input.matches('input.qty-input')) {
      var min = parseInt(input.min || '0', 10);
      var max = parseInt(input.max || '999', 10);
      var qty = parseInt(input.value, 10);
      if (isNaN(qty) || qty < min) qty = min;
      if (qty > max) qty = max;
      input.value = qty;
    }
  });

  render();
})();
