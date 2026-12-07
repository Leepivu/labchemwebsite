/*
 * LabChem Supply - CHECKOUT
 * Dedicated checkout controller, preserving the original order schema and rules.
 */
(function () {
  'use strict';

  var S = window.Store;
  var app = document.getElementById('app');
  var params = new URLSearchParams(window.location.search);
  var PHONE_RE = /^[0-9 +().-]{8,20}$/;
  var formValues = {};
  var formErrors = [];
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
      if (!p) { delete cart[key]; changed = true; return; }
      var qty = Number(cart[key]);
      if (!Number.isInteger(qty) || qty < 1) { delete cart[key]; changed = true; return; }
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
  function canBuy(product, user) {
    return product.hazard_level !== 'moderate' || Number(user.verified) === 1;
  }
  function value(name, fallback) {
    return esc(formValues[name] !== undefined ? formValues[name] : (fallback || ''));
  }
  function errorBox() {
    if (!formErrors.length) return '';
    return '<div class="alert alert-danger" role="alert"><strong>Please correct the following:</strong><ul class="mb-0 mt-1">' +
      formErrors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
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
  function checkoutSummary(items) {
    var rows = items.map(function (item) {
      return '<li class="list-group-item d-flex justify-content-between align-items-start px-0">' +
        '<span class="me-3">' + esc(item.p.name) + '<span class="text-body-secondary d-block small">' +
        esc(item.p.pack_size) + ' &times; ' + item.qty + '</span></span><span class="text-nowrap">' + money(item.line) + '</span></li>';
    }).join('');
    return '<div class="card shadow-sm"><div class="card-body"><h2 class="h5">Order summary</h2>' +
      '<ul class="list-group list-group-flush mb-3">' + rows + '</ul>' +
      '<div class="d-flex justify-content-between fw-bold fs-5"><span>Total</span><span class="text-labchem">' + money(cartTotal(items)) + '</span></div>' +
      '<a href="cart.html" class="small">Edit cart</a></div></div>';
  }
  function checkoutForm(user) {
    return '<form data-form="checkout" class="card card-body shadow-sm" novalidate>' +
      '<h2 class="h5 mb-3">Delivery details</h2>' +
      '<div class="mb-3"><label for="shipping_name" class="form-label">Receiver name</label>' +
      '<input class="form-control" id="shipping_name" name="shipping_name" maxlength="100" value="' + value('shipping_name', user.full_name) + '" required></div>' +
      '<div class="mb-3"><label for="shipping_phone" class="form-label">Phone</label>' +
      '<input class="form-control" id="shipping_phone" name="shipping_phone" maxlength="20" inputmode="tel" value="' + value('shipping_phone', user.phone) + '" required></div>' +
      '<div class="mb-3"><label for="shipping_address" class="form-label">Delivery address</label>' +
      '<input class="form-control" id="shipping_address" name="shipping_address" maxlength="255" value="' + value('shipping_address', '') + '" required></div>' +
      '<div class="mb-3"><label for="payment_method" class="form-label">Payment method</label><select class="form-select" id="payment_method" name="payment_method">' +
      '<option value="cod"' + (value('payment_method', 'cod') === 'cod' ? ' selected' : '') + '>Cash on delivery</option>' +
      '<option value="bank_transfer"' + (value('payment_method', 'cod') === 'bank_transfer' ? ' selected' : '') + '>Bank transfer</option></select>' +
      '<div class="form-text">This is a student project: no real payment is taken.</div></div>' +
      '<div class="mb-3"><label for="note" class="form-label">Note <span class="text-body-secondary">(optional)</span></label>' +
      '<textarea class="form-control" id="note" name="note" rows="2" maxlength="255">' + value('note', '') + '</textarea></div>' +
      '<div class="d-flex flex-wrap gap-2"><a href="cart.html" class="btn btn-outline-secondary">Back to cart</a>' +
      '<button class="btn btn-labchem flex-grow-1" type="submit">Place order</button></div></form>';
  }
  function render() {
    var user = currentUser();
    if (!user) {
      addFlash('warning', 'Please log in to continue.');
      redirect('index.html');
      return;
    }
    if (user.role !== 'user') {
      redirect(user.role === 'admin' ? 'admin/index.html' : 'shop.html');
      return;
    }
    var items = cartItems(user);
    if (!items.length) {
      addFlash('info', 'Your cart is empty.');
      redirect('cart.html');
      return;
    }
    app.innerHTML = navbar(user) + '<main class="container py-4 flex-grow-1"><div id="flash-messages"></div>' +
      '<h1 class="h3 mb-3">Checkout</h1>' + errorBox() +
      '<div class="row g-4"><div class="col-lg-7">' + checkoutForm(user) + '</div>' +
      '<div class="col-lg-5">' + checkoutSummary(items) + '</div></div></main>' + footer();
    showFlashes();
    document.title = 'Checkout | LabChem Supply';
  }
  function readForm(form) {
    var out = {};
    new FormData(form).forEach(function (v, k) { out[k] = typeof v === 'string' ? v.trim() : v; });
    return out;
  }
  function commit() {
    if (S.save()) return true;
    S.reload();
    addFlash('danger', 'The browser storage is full or blocked, so the order was not saved.');
    return false;
  }
  function validate(values, user, items) {
    var errors = [];
    if (values.shipping_name.length < 2 || values.shipping_name.length > 100) {
      errors.push('Enter the receiver name (2 to 100 characters).');
    }
    if (!PHONE_RE.test(values.shipping_phone)) errors.push('Enter a valid phone number.');
    if (values.shipping_address.length < 5 || values.shipping_address.length > 255) {
      errors.push('Enter the delivery address (5 to 255 characters).');
    }
    if (values.payment_method !== 'cod' && values.payment_method !== 'bank_transfer') {
      errors.push('Choose a payment method.');
    }
    if ((values.note || '').length > 255) errors.push('The note is too long (255 characters maximum).');
    if (!items.length) errors.push('Your cart is empty.');
    items.forEach(function (item) {
      var p = item.p;
      if (!p.is_active) errors.push('A product in your cart is no longer available.');
      else if (!canBuy(p, user)) errors.push('"' + p.name + '" can only be bought by verified institutions.');
      else if (!Number.isInteger(item.qty) || item.qty < 1 || p.stock < item.qty) {
        errors.push('Not enough stock for "' + p.name + '" (only ' + p.stock + ' left).');
      }
    });
    return errors;
  }
  function placeOrder(values, user) {
    var items = cartItems(user);
    var errors = validate(values, user, items);
    if (errors.length) {
      formValues = values;
      formErrors = errors;
      render();
      return;
    }

    var order = {
      id: S.nextId('orders'),
      user_id: user.id,
      total: cartTotal(items),
      status: 'pending',
      payment_method: values.payment_method,
      shipping_name: values.shipping_name,
      shipping_phone: values.shipping_phone,
      shipping_address: values.shipping_address,
      note: values.note || '',
      created_at: new Date().toISOString(),
      items: items.map(function (item) {
        return {
          product_id: item.p.id,
          product_name: item.p.name,
          pack_size: item.p.pack_size,
          unit_price: item.p.price,
          quantity: item.qty
        };
      })
    };

    // Revalidate and decrement stock in the same synchronous transaction-like operation.
    items.forEach(function (item) { item.p.stock -= item.qty; });
    S.db.orders.push(order);
    if (!commit()) {
      render();
      return;
    }

    // Cart is stored separately from the database, so clear it only after the order saves.
    S.cartSet(user.id, {});
    addFlash('success', 'Thank you! Your order #' + order.id + ' has been placed.');
    formValues = {};
    formErrors = [];
    redirect('order-detail.html?id=' + encodeURIComponent(order.id));
  }

  document.addEventListener('submit', function (event) {
    var form = event.target.closest('form[data-form="checkout"]');
    if (!form) return;
    event.preventDefault();
    var user = currentUser();
    if (!user) { redirect('index.html'); return; }
    var values = readForm(form);
    placeOrder(values, user);
  });
  document.addEventListener('click', function (event) {
    if (event.target.closest('#logout-button')) {
      try { sessionStorage.removeItem('labchem_uid'); } catch (err) {}
      addFlash('success', 'You have been logged out.');
      redirect('index.html');
    }
  });

  render();
})();
