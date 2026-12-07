/*
 * LabChem Supply - CUSTOMER ORDER PAGES
 * Dedicated controller for orders.html and order-detail.html.
 * Preserves the original order schema, ownership checks and cancellation rules.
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
  function money(value) {
    return Math.round(Number(value) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' \u20AB';
  }
  function fmtDate(value) {
    var date = new Date(value);
    return isNaN(date.getTime()) ? '' : date.toLocaleString('en-GB');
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
    if (!host) return;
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
  function navbar(user) {
    return '<nav class="navbar navbar-expand-lg navbar-dark bg-labchem shadow-sm"><div class="container">' +
      '<a class="navbar-brand fw-bold" href="shop.html">&#9879; LabChem Supply</a>' +
      '<button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>' +
      '<div class="collapse navbar-collapse" id="mainNav"><ul class="navbar-nav me-auto mb-2 mb-lg-0">' +
      '<li class="nav-item"><a class="nav-link" href="shop.html">Shop</a></li>' +
      '<li class="nav-item"><a class="nav-link active" href="orders.html">My orders</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="profile.html">My profile</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="contact.html">Contact</a></li></ul>' +
      '<ul class="navbar-nav align-items-lg-center gap-lg-2"><li class="nav-item"><a class="nav-link" href="cart.html">Cart <span class="badge rounded-pill text-bg-light">' + cartCount(user) + '</span></a></li>' +
      '<li class="nav-item"><span class="navbar-text small">' + esc(user.full_name) + ' (user)</span></li>' +
      '<li class="nav-item"><button class="btn btn-outline-light btn-sm" type="button" id="logout-button">Log out</button></li>' +
      '</ul></div></div></nav>';
  }
  function footer() {
    return '<footer class="bg-dark py-3 mt-auto"><div class="container small text-center text-white-50">&copy; ' +
      new Date().getFullYear() + ' LabChem Supply &middot; Laboratory and educational chemicals. Student project for Unit 13: Website Design &amp; Development.</div></footer>';
  }
  function statusBadge(status) {
    var colour = { pending: 'secondary', confirmed: 'primary', shipped: 'info', completed: 'success', cancelled: 'danger' }[status] || 'secondary';
    var label = String(status || 'unknown');
    return '<span class="badge text-bg-' + colour + '">' + esc(label.charAt(0).toUpperCase() + label.slice(1)) + '</span>';
  }
  function findOrder(id) {
    return S.db.orders.find(function (o) { return o.id === Number(id); }) || null;
  }
  function findProduct(id) {
    return S.db.products.find(function (p) { return p.id === Number(id); }) || null;
  }
  function commit() {
    if (S.save()) return true;
    S.reload();
    addFlash('danger', 'The browser storage is full or blocked, so the change was not saved.');
    return false;
  }
  function viewOrders(user) {
    var orders = S.db.orders.filter(function (o) { return o.user_id === user.id; }).sort(function (a, b) { return b.id - a.id; });
    var html = '<h1 class="h3 mb-3">My orders</h1>';
    if (!orders.length) {
      return html + '<div class="alert alert-info">You have not placed any orders yet. <a href="shop.html">Start shopping</a></div>';
    }
    html += '<div class="table-responsive card shadow-sm"><table class="table table-hover align-middle mb-0"><thead class="table-light"><tr>' +
      '<th>Order</th><th>Date</th><th>Status</th><th class="text-end">Total</th><th></th></tr></thead><tbody>';
    orders.forEach(function (order) {
      html += '<tr><td>#' + esc(order.id) + '</td><td>' + esc(fmtDate(order.created_at)) + '</td><td>' + statusBadge(order.status) + '</td>' +
        '<td class="text-end">' + money(order.total) + '</td><td class="text-end"><a class="btn btn-sm btn-outline-secondary" href="order-detail.html?id=' + encodeURIComponent(order.id) + '">View</a></td></tr>';
    });
    return html + '</tbody></table></div>';
  }
  function orderLinesTable(order) {
    var rows = (Array.isArray(order.items) ? order.items : []).map(function (line) {
      var quantity = Number(line.quantity) || 0;
      var unitPrice = Number(line.unit_price) || 0;
      return '<tr><td>' + esc(line.product_name) + ' <span class="text-body-secondary small">(' + esc(line.pack_size) + ')</span>' +
        (!findProduct(line.product_id) ? ' <span class="badge text-bg-secondary">product deleted</span>' : '') + '</td>' +
        '<td class="text-end">' + money(unitPrice) + '</td><td class="text-end">' + quantity + '</td><td class="text-end">' + money(unitPrice * quantity) + '</td></tr>';
    }).join('');
    return '<div class="table-responsive card shadow-sm"><table class="table mb-0 align-middle"><thead class="table-light"><tr><th>Product</th>' +
      '<th class="text-end">Unit price</th><th class="text-end">Qty</th><th class="text-end">Subtotal</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr class="table-light"><td colspan="3" class="text-end fw-bold">Total</td><td class="text-end fw-bold text-labchem">' + money(order.total) + '</td></tr></tfoot></table></div>';
  }
  function viewOrderDetail(user, id) {
    var order = findOrder(id);
    if (!order || order.user_id !== user.id) {
      addFlash('warning', 'Order not found.');
      redirect('orders.html');
      return null;
    }
    var cancel = order.status === 'pending'
      ? '<button type="button" class="btn btn-outline-danger btn-sm" id="cancel-order-button" data-id="' + esc(order.id) + '">Cancel order</button>' : '';
    return '<a href="orders.html" class="small">&larr; All my orders</a>' +
      '<div class="d-flex flex-wrap justify-content-between align-items-center my-2"><h1 class="h3 mb-0">Order #' + esc(order.id) + ' ' + statusBadge(order.status) + '</h1>' + cancel + '</div>' +
      '<div class="row g-4"><div class="col-lg-8">' + orderLinesTable(order) + '</div>' +
      '<div class="col-lg-4"><div class="card shadow-sm"><div class="card-body"><h2 class="h6">Delivery</h2>' +
      '<p class="mb-1">' + esc(order.shipping_name) + '<br>' + esc(order.shipping_phone) + '<br>' + esc(order.shipping_address) + '</p>' +
      '<p class="small text-body-secondary mb-1">Payment: ' + (order.payment_method === 'cod' ? 'Cash on delivery' : 'Bank transfer') + '</p>' +
      (order.note ? '<p class="small mb-1">Note: ' + esc(order.note) + '</p>' : '') +
      '<p class="small text-body-secondary mb-0">Placed on ' + esc(fmtDate(order.created_at)) + '</p></div></div></div></div>';
  }
  function render() {
    var user = currentUser();
    if (!user) {
      addFlash('warning', 'Please log in to view your orders.');
      redirect('index.html');
      return;
    }
    if (user.role !== 'user') {
      redirect(user.role === 'admin' ? 'admin/index.html' : 'shop.html');
      return;
    }
    var html;
    if (route === 'orders') html = viewOrders(user);
    else html = viewOrderDetail(user, Number(params.get('id')));
    if (html === null) return;
    app.innerHTML = navbar(user) + '<main class="container py-4 flex-grow-1"><div id="flash-messages"></div>' + html + '</main>' + footer();
    showFlashes();
    document.title = (route === 'orders' ? 'My orders' : 'Order details') + ' | LabChem Supply';
  }

  document.addEventListener('click', function (event) {
    if (event.target.closest('#logout-button')) {
      try { sessionStorage.removeItem('labchem_uid'); } catch (err) {}
      addFlash('success', 'You have been logged out.');
      redirect('index.html');
      return;
    }
    var cancelButton = event.target.closest('#cancel-order-button');
    if (!cancelButton) return;
    var user = currentUser();
    var order = findOrder(cancelButton.getAttribute('data-id'));
    if (!user || !order || order.user_id !== user.id) {
      addFlash('warning', 'Order not found.');
      redirect('orders.html');
      return;
    }
    if (order.status !== 'pending') {
      addFlash('warning', 'Only pending orders can be cancelled.');
      window.location.reload();
      return;
    }
    if (!window.confirm('Cancel this order?')) return;
    order.status = 'cancelled';
    (order.items || []).forEach(function (line) {
      var product = findProduct(line.product_id);
      if (product) product.stock += Number(line.quantity) || 0;
    });
    if (commit()) addFlash('success', 'Order #' + order.id + ' was cancelled.');
    window.location.reload();
  });

  render();
})();
