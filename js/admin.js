/*
 * LabChem Supply - ADMIN AREA
 * Dedicated controller for all admin pages. Uses the existing Store data layer.
 * Every page and every mutation is guarded by the current admin session.
 */
(function () {
  'use strict';

  var S = window.Store;
  var app = document.getElementById('app');
  var route = document.body.getAttribute('data-route') || '';
  var params = new URLSearchParams(window.location.search);
  var formState = null;
  var flashes = [];
  var ADMIN_PER_PAGE = 15;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PHONE_RE = /^[0-9 +().-]{8,20}$/;
  try { flashes = JSON.parse(sessionStorage.getItem('labchem_flashes') || '[]'); } catch (err) { flashes = []; }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(v) {
    return Math.round(Number(v) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' \u20AB';
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB');
  }
  function currentUser() {
    var id = 0;
    try { id = Number(sessionStorage.getItem('labchem_uid')); } catch (err) {}
    return S.db.users.find(function (u) { return u.id === id; }) || null;
  }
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
  function redirect(url) { window.location.href = url; }
  function qs(obj) {
    return Object.keys(obj).filter(function (k) {
      return obj[k] !== '' && obj[k] !== null && obj[k] !== undefined && obj[k] !== 0 && obj[k] !== '0';
    }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]); }).join('&');
  }
  function pageUrl(path, query) {
    var url = path;
    var q = qs(query || {});
    return url + (q ? '?' + q : '');
  }
  function findProduct(id) { return S.db.products.find(function (p) { return p.id === Number(id); }) || null; }
  function findUser(id) { return S.db.users.find(function (u) { return u.id === Number(id); }) || null; }
  function findOrder(id) { return S.db.orders.find(function (o) { return o.id === Number(id); }) || null; }
  function categoryName(id) {
    var c = S.db.categories.find(function (x) { return x.id === Number(id); });
    return c ? c.name : '-';
  }
  function imgSrc(p) { return p && p.image ? p.image : PLACEHOLDER; }
  var PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><rect width="200" height="160" fill="#f4f8f9"/>' +
    '<path d="M85 30h30v6h-4v32l30 52a10 10 0 0 1-9 15H68a10 10 0 0 1-9-15l30-52V36h-4z" fill="#d7eef2" stroke="#0b5d6b" stroke-width="4" stroke-linejoin="round"/>' +
    '<path d="M70 108h60l8 14a4 4 0 0 1-3 6H65a4 4 0 0 1-3-6z" fill="#1b8a9c" opacity=".55"/></svg>');
  function hazardBadge(level) {
    var colour = { none: 'success', low: 'warning', moderate: 'danger' }[level] || 'secondary';
    return '<span class="badge text-bg-' + colour + '">' + esc(S.HAZARDS[level] || level || 'Unknown') + '</span>';
  }
  function statusBadge(status) {
    var colour = { pending: 'secondary', confirmed: 'primary', shipped: 'info', completed: 'success', cancelled: 'danger' }[status] || 'secondary';
    var label = String(status || 'unknown');
    return '<span class="badge text-bg-' + colour + '">' + esc(label.charAt(0).toUpperCase() + label.slice(1)) + '</span>';
  }
  function commit() {
    if (S.save()) return true;
    S.reload();
    addFlash('danger', 'The browser storage is full or blocked, so the change was not saved.');
    return false;
  }
  function readForm(form) {
    var out = {};
    new FormData(form).forEach(function (v, k) {
      out[k] = typeof v === 'string' ? (k.indexOf('password') !== -1 ? v : v.trim()) : v;
    });
    return out;
  }
  function errorBox(errors) {
    if (!errors || !errors.length) return '';
    return '<div class="alert alert-danger"><ul class="mb-0">' +
      errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
  }
  function failForm(values, errors) {
    formState = { values: values, errors: errors };
    render();
  }
  function strongPassword(pw) { return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw); }
  function emailTaken(email, exceptId) {
    return S.db.users.some(function (u) { return u.email.toLowerCase() === email.toLowerCase() && u.id !== exceptId; });
  }
  function pager(page, pages, path, query) {
    if (pages <= 1) return '';
    var html = '<nav aria-label="Pages"><ul class="pagination justify-content-center">';
    for (var i = 1; i <= pages; i++) {
      var q = Object.assign({}, query, { page: i });
      html += '<li class="page-item' + (i === page ? ' active' : '') + '"><a class="page-link" href="' + esc(pageUrl(path, q)) + '">' + i + '</a></li>';
    }
    return html + '</ul></nav>';
  }
  function restockOrder(order) {
    (order.items || []).forEach(function (it) {
      var p = findProduct(it.product_id);
      if (p) p.stock += Number(it.quantity) || 0;
    });
  }
  function navbar(user, section) {
    var links = [
      ['dashboard', 'Dashboard', 'index.html'],
      ['products', 'Products', 'products.html'],
      ['categories', 'Categories', 'categories.html'],
      ['orders', 'Orders', 'orders.html'],
      ['users', 'Users', 'users.html']
    ];
    var nav = links.map(function (x) {
      return '<li class="nav-item"><a class="nav-link' + (section === x[0] ? ' active' : '') + '" href="' + x[2] + '">' + x[1] + '</a></li>';
    }).join('');
    return '<nav class="navbar navbar-expand-lg navbar-dark bg-labchem shadow-sm"><div class="container">' +
      '<a class="navbar-brand fw-bold" href="index.html">&#9879; LabChem Supply Admin</a>' +
      '<button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#adminNav" aria-controls="adminNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>' +
      '<div class="collapse navbar-collapse" id="adminNav"><ul class="navbar-nav me-auto mb-2 mb-lg-0">' + nav + '</ul>' +
      '<ul class="navbar-nav align-items-lg-center gap-lg-2"><li class="nav-item"><span class="navbar-text small">' + esc(user.full_name) + ' (admin)</span></li>' +
      '<li class="nav-item"><a class="btn btn-outline-light btn-sm" href="../shop.html">View shop</a></li>' +
      '<li class="nav-item"><button class="btn btn-outline-light btn-sm" type="button" id="logout-button">Log out</button></li></ul></div></div></nav>';
  }
  function footer() {
    return '<footer class="bg-dark py-3 mt-auto"><div class="container small text-center text-white-50">&copy; ' +
      new Date().getFullYear() + ' LabChem Supply &middot; Admin area.</div></footer>';
  }

  function viewDashboard() {
    var db = S.db;
    var activeProducts = db.products.filter(function (p) { return p.is_active; }).length;
    var customers = db.users.filter(function (u) { return u.role === 'user'; }).length;
    var pending = db.orders.filter(function (o) { return o.status === 'pending'; }).length;
    var sales = db.orders.filter(function (o) { return o.status !== 'cancelled'; }).reduce(function (sum, o) { return sum + Number(o.total || 0); }, 0);
    var stats = [['Active products', activeProducts], ['Customers', customers], ['Pending orders', pending], ['Sales (excl. cancelled)', money(sales)]];
    var low = db.products.filter(function (p) { return p.is_active && p.stock <= S.LOW_STOCK_LIMIT; })
      .sort(function (a, b) { return a.stock - b.stock || a.name.localeCompare(b.name); }).slice(0, 8);
    var recent = db.orders.slice().sort(function (a, b) { return b.id - a.id; }).slice(0, 6);
    var waiting = db.users.filter(function (u) { return u.role === 'user' && !u.verified && u.institution; }).length;
    var html = '<h1 class="h3 mb-3">Admin dashboard</h1><div class="row g-3 mb-4">' + stats.map(function (s) {
      return '<div class="col-6 col-lg-3"><div class="card stat-card shadow-sm h-100"><div class="card-body"><div class="text-body-secondary small">' +
        esc(s[0]) + '</div><div class="display-6">' + esc(s[1]) + '</div></div></div></div>';
    }).join('') + '</div>';
    if (waiting) html += '<div class="alert alert-info">' + waiting + (waiting > 1 ? ' institution accounts are' : ' institution account is') +
      ' waiting for verification. <a href="users.html">Review users</a></div>';
    html += '<div class="row g-4"><div class="col-lg-6"><div class="card shadow-sm h-100"><div class="card-header bg-white fw-semibold d-flex justify-content-between">' +
      'Low stock (' + S.LOW_STOCK_LIMIT + ' or fewer) <a href="products.html" class="small fw-normal">All products</a></div><ul class="list-group list-group-flush">' +
      (low.length ? low.map(function (p) {
        return '<li class="list-group-item d-flex justify-content-between align-items-center"><span>' + esc(p.name) + ' <span class="text-body-secondary small">(' + esc(p.pack_size) + ')</span></span>' +
          '<span class="d-flex align-items-center gap-2"><span class="badge text-bg-' + (p.stock === 0 ? 'danger' : 'warning') + '">' + p.stock + ' left</span>' +
          '<a class="btn btn-sm btn-outline-secondary" href="product-form.html?id=' + p.id + '">Edit</a></span></li>';
      }).join('') : '<li class="list-group-item text-body-secondary">All products are well stocked.</li>') +
      '</ul></div></div><div class="col-lg-6"><div class="card shadow-sm h-100"><div class="card-header bg-white fw-semibold d-flex justify-content-between">Recent orders ' +
      '<a href="orders.html" class="small fw-normal">All orders</a></div><ul class="list-group list-group-flush">' +
      (recent.length ? recent.map(function (o) {
        var u = findUser(o.user_id);
        return '<li class="list-group-item d-flex justify-content-between align-items-center"><a href="order-detail.html?id=' + o.id + '" class="text-decoration-none">#' + o.id +
          ' &middot; ' + esc(u ? u.full_name : 'Deleted user') + '</a><span class="d-flex align-items-center gap-2">' + statusBadge(o.status) + '<span>' + money(o.total) + '</span></span></li>';
      }).join('') : '<li class="list-group-item text-body-secondary">No orders yet.</li>') +
      '</ul></div></div></div><div class="d-flex flex-wrap gap-2 mt-4"><a class="btn btn-labchem" href="product-form.html">+ Add product</a>' +
      '<a class="btn btn-outline-secondary" href="categories.html">Manage categories</a><a class="btn btn-outline-secondary" href="users.html">Manage users</a>' +
      '<button type="button" class="btn btn-outline-danger ms-lg-auto" data-action="reset-demo">Reset demo data</button></div>' +
      '<p class="small text-body-secondary mt-2">Data is stored in this browser (localStorage). Reset demo data restores the original 20 products, 3 accounts and removes all orders.</p>';
    return html;
  }

  function viewProducts(q) {
    var text = (q.q || '').trim(), cat = parseInt(q.category, 10) || 0, page = Math.max(1, parseInt(q.page, 10) || 1);
    var list = S.db.products.slice();
    if (text) {
      var t = text.toLowerCase();
      list = list.filter(function (p) {
        return [p.name, p.cas_number, p.formula].some(function (x) { return String(x || '').toLowerCase().indexOf(t) !== -1; });
      });
    }
    if (cat) list = list.filter(function (p) { return p.category_id === cat; });
    list.sort(function (a, b) { return b.id - a.id; });
    var total = list.length, pages = Math.max(1, Math.ceil(total / ADMIN_PER_PAGE));
    page = Math.min(page, pages);
    var items = list.slice((page - 1) * ADMIN_PER_PAGE, page * ADMIN_PER_PAGE);
    var catOptions = S.db.categories.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (c) {
      return '<option value="' + c.id + '"' + (cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var rows = items.map(function (p) {
      return '<tr><td>' + p.id + '</td><td><img src="' + esc(imgSrc(p)) + '" class="cart-thumb rounded border" alt=""></td>' +
        '<td><div class="fw-semibold">' + esc(p.name) + '</div><div class="small text-body-secondary">' + esc(p.pack_size) +
        (p.cas_number ? ' &middot; CAS ' + esc(p.cas_number) : '') + '</div></td><td>' + esc(categoryName(p.category_id)) + '</td>' +
        '<td class="text-end">' + money(p.price) + '</td><td class="text-end"><span class="' + (p.stock <= S.LOW_STOCK_LIMIT ? 'text-danger fw-bold' : '') + '">' + p.stock + '</span></td>' +
        '<td>' + hazardBadge(p.hazard_level) + '</td><td>' + (p.is_active ? '<span class="badge text-bg-success">Active</span>' : '<span class="badge text-bg-secondary">Hidden</span>') + '</td>' +
        '<td class="text-end text-nowrap"><a class="btn btn-sm btn-outline-primary" href="product-form.html?id=' + p.id + '">Edit</a> ' +
        '<button type="button" class="btn btn-sm btn-outline-danger" data-action="product-delete" data-id="' + p.id + '">Delete</button></td></tr>';
    }).join('') || '<tr><td colspan="9" class="text-center text-body-secondary py-4">No products found.</td></tr>';
    return '<div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2"><h1 class="h3 mb-0">Products <span class="text-body-secondary fs-6">(' + total + ')</span></h1>' +
      '<a class="btn btn-labchem" href="product-form.html">+ Add product</a></div><form data-form="admin-products-filter" class="card card-body shadow-sm mb-3"><div class="row g-2">' +
      '<div class="col-md-6"><input type="search" name="q" class="form-control" placeholder="Search name, formula or CAS number" value="' + esc(text) + '"></div>' +
      '<div class="col-md-3"><select name="category" class="form-select"><option value="0">All categories</option>' + catOptions + '</select></div>' +
      '<div class="col-md-3 d-flex gap-2"><button class="btn btn-labchem flex-grow-1">Filter</button><a href="products.html" class="btn btn-outline-secondary">Reset</a></div></div></form>' +
      '<div class="table-responsive card shadow-sm"><table class="table table-hover align-middle mb-0"><thead class="table-light"><tr><th>ID</th><th></th><th>Name</th><th>Category</th>' +
      '<th class="text-end">Price</th><th class="text-end">Stock</th><th>Hazard</th><th>Status</th><th class="text-end">Actions</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="mt-3">' + pager(page, pages, 'products.html', { q: text, category: cat }) + '</div>';
  }

  function viewProductForm(id) {
    var isEdit = id !== null, p = isEdit ? findProduct(id) : null;
    if (isEdit && !p) { addFlash('warning', 'Product not found.'); redirect('products.html'); return null; }
    var d = p || { name: '', category_id: '', formula: '', cas_number: '', grade: 'Laboratory', purity: '', pack_size: '', price: '', stock: 0,
      hazard_level: 'none', description: '', safety_notes: '', sds_url: '', image: null, is_active: 1 };
    var v = formState && formState.values ? formState.values : {};
    function val(k) { return v[k] !== undefined ? v[k] : d[k]; }
    var active = v.is_active !== undefined ? v.is_active : d.is_active;
    var catOptions = '<option value="">Choose...</option>' + S.db.categories.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (c) {
      return '<option value="' + c.id + '"' + (Number(val('category_id')) === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var gradeOptions = S.GRADES.map(function (g) { return '<option' + (val('grade') === g ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('');
    var hazardOptions = Object.keys(S.HAZARDS).map(function (k) {
      return '<option value="' + k + '"' + (val('hazard_level') === k ? ' selected' : '') + '>' + esc(S.HAZARDS[k]) + '</option>';
    }).join('');
    function field(col, label, name, extra) {
      return '<div class="' + col + '"><label class="form-label" for="' + name + '">' + label + '</label><input class="form-control" id="' + name + '" name="' + name + '" ' +
        (extra || '') + ' value="' + esc(val(name)) + '"></div>';
    }
    return '<a href="products.html" class="small">&larr; Back to products</a><h1 class="h3 my-2">' + (isEdit ? 'Edit product #' + p.id : 'Add a product') + '</h1>' +
      errorBox(formState && formState.errors) + '<form data-form="product" class="card card-body shadow-sm"><input type="hidden" name="id" value="' + (isEdit ? p.id : '') + '"><div class="row g-3">' +
      field('col-md-8', 'Name', 'name', 'maxlength="150" required') +
      '<div class="col-md-4"><label class="form-label" for="category_id">Category</label><select class="form-select" id="category_id" name="category_id" required>' + catOptions + '</select></div>' +
      field('col-md-4', 'Chemical formula', 'formula', 'maxlength="60"') + field('col-md-4', 'CAS number', 'cas_number', 'maxlength="20" placeholder="7647-14-5"') +
      '<div class="col-md-4"><label class="form-label" for="grade">Grade</label><select class="form-select" id="grade" name="grade">' + gradeOptions + '</select></div>' +
      field('col-md-3', 'Purity', 'purity', 'maxlength="40"') + field('col-md-3', 'Pack size', 'pack_size', 'maxlength="40" placeholder="500 g" required') +
      field('col-md-3', 'Price (VND)', 'price', 'inputmode="numeric" required') + field('col-md-3', 'Stock', 'stock', 'inputmode="numeric" required') +
      '<div class="col-md-4"><label class="form-label" for="hazard_level">Hazard level</label><select class="form-select" id="hazard_level" name="hazard_level">' + hazardOptions + '</select>' +
      '<div class="form-text">Moderate-hazard items can only be bought by verified institutions.</div></div>' +
      field('col-md-8', 'Safety data sheet link <span class="text-body-secondary">(optional)</span>', 'sds_url', 'maxlength="255" placeholder="https://..."') +
      '<div class="col-12"><label class="form-label" for="description">Description</label><textarea class="form-control" id="description" name="description" rows="3" maxlength="2000">' + esc(val('description')) + '</textarea></div>' +
      '<div class="col-12"><label class="form-label" for="safety_notes">Safety notes</label><textarea class="form-control" id="safety_notes" name="safety_notes" rows="2" maxlength="1000">' + esc(val('safety_notes')) + '</textarea></div>' +
      '<div class="col-md-8"><label class="form-label" for="imageInput">Product image <span class="text-body-secondary">(JPG, PNG or WebP, max 5 MB; resized to save space)</span></label>' +
      '<input class="form-control" type="file" id="imageInput" name="image" accept="image/jpeg,image/png,image/webp">' +
      (isEdit && p.image ? '<div class="form-check mt-2"><input class="form-check-input" type="checkbox" id="remove_image" name="remove_image"><label class="form-check-label" for="remove_image">Remove the current image</label></div>' : '') +
      '</div><div class="col-md-4"><img id="imagePreview" class="cart-thumb rounded border" style="width:96px;height:96px" src="' + esc(imgSrc(p)) + '" alt="Image preview"></div>' +
      '<div class="col-12"><div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="is_active" name="is_active"' +
      (Number(active) ? ' checked' : '') + '><label class="form-check-label" for="is_active">Visible in the shop</label></div></div></div>' +
      '<div class="mt-4 d-flex gap-2"><button class="btn btn-labchem" type="submit">' + (isEdit ? 'Save changes' : 'Create product') +
      '</button><a class="btn btn-outline-secondary" href="products.html">Cancel</a></div></form>';
  }

  function viewCategories() {
    var cats = S.db.categories.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    var rows = cats.map(function (c) {
      var count = S.db.products.filter(function (p) { return p.category_id === c.id; }).length;
      return '<tr><td><input class="form-control form-control-sm" id="cat-name-' + c.id + '" maxlength="100" value="' + esc(c.name) + '" required></td>' +
        '<td><input class="form-control form-control-sm" id="cat-desc-' + c.id + '" maxlength="255" value="' + esc(c.description) + '"></td>' +
        '<td class="text-center">' + count + '</td><td class="text-end text-nowrap"><button type="button" class="btn btn-sm btn-outline-primary" data-action="category-save" data-id="' + c.id + '">Save</button> ' +
        '<button type="button" class="btn btn-sm btn-outline-danger" data-action="category-delete" data-id="' + c.id + '">Delete</button></td></tr>';
    }).join('');
    return '<h1 class="h3 mb-3">Categories</h1><form data-form="category-create" class="card card-body shadow-sm mb-4"><div class="row g-2 align-items-end">' +
      '<div class="col-md-4"><label class="form-label" for="new_name">New category name</label><input class="form-control" id="new_name" name="name" maxlength="100" required></div>' +
      '<div class="col-md-6"><label class="form-label" for="new_desc">Description (optional)</label><input class="form-control" id="new_desc" name="description" maxlength="255"></div>' +
      '<div class="col-md-2"><button class="btn btn-labchem w-100" type="submit">+ Add</button></div></div></form>' +
      '<div class="card shadow-sm"><div class="table-responsive"><table class="table align-middle mb-0"><thead class="table-light"><tr><th>Name</th><th>Description</th><th class="text-center">Products</th><th class="text-end">Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="text-center text-body-secondary py-4">No categories yet.</td></tr>') + '</tbody></table></div></div>';
  }

  function viewOrders(q) {
    var status = S.STATUSES.indexOf(q.status) !== -1 ? q.status : '', text = (q.q || '').trim().toLowerCase();
    var list = S.db.orders.filter(function (o) {
      if (status && o.status !== status) return false;
      if (text) {
        var u = findUser(o.user_id) || { full_name: '', email: '' };
        var num = text.replace(/^#/, '');
        return String(o.id) === num || String(u.full_name || '').toLowerCase().indexOf(text) !== -1 ||
          String(u.email || '').toLowerCase().indexOf(text) !== -1;
      }
      return true;
    }).sort(function (a, b) { return b.id - a.id; }).slice(0, 200);
    var statusOptions = S.STATUSES.map(function (s) {
      return '<option value="' + s + '"' + (status === s ? ' selected' : '') + '>' + s.charAt(0).toUpperCase() + s.slice(1) + '</option>';
    }).join('');
    var rows = list.map(function (o) {
      var u = findUser(o.user_id) || { full_name: 'Deleted user', email: '' };
      return '<tr><td>#' + o.id + '</td><td>' + esc(fmtDate(o.created_at)) + '</td><td>' + esc(u.full_name) +
        '<div class="small text-body-secondary">' + esc(u.email) + '</div></td><td>' + statusBadge(o.status) + '</td>' +
        '<td class="text-end">' + money(o.total) + '</td><td class="text-end"><a class="btn btn-sm btn-outline-primary" href="order-detail.html?id=' + o.id + '">Open</a></td></tr>';
    }).join('') || '<tr><td colspan="6" class="text-center text-body-secondary py-4">No orders found.</td></tr>';
    return '<h1 class="h3 mb-3">Orders</h1><form data-form="admin-orders-filter" class="card card-body shadow-sm mb-3"><div class="row g-2">' +
      '<div class="col-md-5"><input type="search" name="q" class="form-control" placeholder="Order number, customer name or email" value="' + esc(q.q || '') + '"></div>' +
      '<div class="col-md-4"><select name="status" class="form-select"><option value="">All statuses</option>' + statusOptions + '</select></div>' +
      '<div class="col-md-3 d-flex gap-2"><button class="btn btn-labchem flex-grow-1">Filter</button><a class="btn btn-outline-secondary" href="orders.html">Reset</a></div></div></form>' +
      '<div class="card shadow-sm"><div class="table-responsive"><table class="table table-hover align-middle mb-0"><thead class="table-light"><tr><th>Order</th><th>Date</th><th>Customer</th><th>Status</th><th class="text-end">Total</th><th></th></tr></thead><tbody>' +
      rows + '</tbody></table></div></div><p class="small text-body-secondary mt-2">Showing up to 200 most recent matching orders.</p>';
  }

  function orderLinesTable(o) {
    var rows = (o.items || []).map(function (l) {
      return '<tr><td>' + esc(l.product_name) + ' <span class="text-body-secondary small">(' + esc(l.pack_size) + ')</span>' +
        (!findProduct(l.product_id) ? ' <span class="badge text-bg-secondary">product deleted</span>' : '') + '</td>' +
        '<td class="text-end">' + money(l.unit_price) + '</td><td class="text-end">' + l.quantity + '</td>' +
        '<td class="text-end">' + money(l.unit_price * l.quantity) + '</td></tr>';
    }).join('');
    return '<div class="table-responsive card shadow-sm"><table class="table mb-0 align-middle"><thead class="table-light"><tr><th>Product</th><th class="text-end">Unit price</th>' +
      '<th class="text-end">Qty</th><th class="text-end">Subtotal</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="text-center text-body-secondary">No line items recorded.</td></tr>') +
      '</tbody><tfoot><tr class="table-light"><td colspan="3" class="text-end fw-bold">Total</td><td class="text-end fw-bold text-labchem">' + money(o.total) + '</td></tr></tfoot></table></div>';
  }
  function viewOrderDetail(id) {
    var o = findOrder(id);
    if (!o) { addFlash('warning', 'Order not found.'); redirect('orders.html'); return null; }
    var u = findUser(o.user_id) || { full_name: 'Deleted user', email: '', institution: '' };
    var cancelled = o.status === 'cancelled';
    var statusOptions = S.STATUSES.map(function (s) {
      return '<option value="' + s + '"' + (o.status === s ? ' selected' : '') + '>' + s.charAt(0).toUpperCase() + s.slice(1) + '</option>';
    }).join('');
    return '<a href="orders.html" class="small">&larr; All orders</a><h1 class="h3 my-2">Order #' + o.id + ' ' + statusBadge(o.status) + '</h1>' +
      '<div class="row g-4"><div class="col-lg-8">' + orderLinesTable(o) + '</div><div class="col-lg-4">' +
      '<div class="card shadow-sm mb-3"><div class="card-body"><h2 class="h6">Customer</h2><p class="mb-1">' + esc(u.full_name) + '<br>' + esc(u.email) +
      (u.institution ? '<br>' + esc(u.institution) : '') + '</p><h2 class="h6 mt-3">Delivery</h2><p class="mb-1">' + esc(o.shipping_name) + '<br>' +
      esc(o.shipping_phone) + '<br>' + esc(o.shipping_address) + '</p><p class="small text-body-secondary mb-0">Payment: ' +
      (o.payment_method === 'cod' ? 'Cash on delivery' : 'Bank transfer') + '<br>' + (o.note ? 'Note: ' + esc(o.note) + '<br>' : '') +
      'Placed on ' + esc(fmtDate(o.created_at)) + '</p></div></div><div class="card shadow-sm"><div class="card-body"><h2 class="h6">Update status</h2>' +
      '<form data-form="order-status" class="d-flex gap-2"' + (cancelled ? '' : ' data-confirm="Change the status of this order?"') + '>' +
      '<input type="hidden" name="id" value="' + o.id + '"><select name="status" class="form-select"' + (cancelled ? ' disabled' : '') + '>' +
      statusOptions + '</select><button class="btn btn-labchem"' + (cancelled ? ' disabled' : '') + '>Save</button></form>' +
      '<div class="form-text">Choosing "Cancelled" returns the items to stock.</div>' +
      (cancelled ? '<button type="button" class="btn btn-outline-danger btn-sm mt-3" data-action="order-delete" data-id="' + o.id + '">Delete order</button>' : '') +
      '</div></div></div></div>';
  }

  function viewUsers(q) {
    var text = (q.q || '').trim().toLowerCase(), me = currentUser();
    var list = S.db.users.filter(function (u) {
      return !text || [u.full_name, u.email, u.institution].some(function (x) { return String(x || '').toLowerCase().indexOf(text) !== -1; });
    }).sort(function (a, b) { return a.role.localeCompare(b.role) || a.full_name.localeCompare(b.full_name); });
    var rows = list.map(function (u) {
      var orders = S.db.orders.filter(function (o) { return o.user_id === u.id; }).length;
      return '<tr><td>' + esc(u.full_name) + '</td><td>' + esc(u.email) + '</td><td>' + esc(u.institution || '-') + '</td>' +
        '<td><span class="badge text-bg-' + (u.role === 'admin' ? 'dark' : 'secondary') + '">' + esc(u.role) + '</span></td>' +
        '<td>' + (u.verified ? '<span class="badge text-bg-success">Verified</span>' : '<span class="badge text-bg-light border">No</span>') + '</td>' +
        '<td class="text-center">' + orders + '</td><td class="text-end text-nowrap"><button type="button" class="btn btn-sm btn-outline-success" data-action="user-verify" data-id="' +
        u.id + '">' + (u.verified ? 'Unverify' : 'Verify') + '</button> <a class="btn btn-sm btn-outline-primary" href="user-form.html?id=' + u.id + '">Edit</a> ' +
        (u.id !== me.id ? '<button type="button" class="btn btn-sm btn-outline-danger" data-action="user-delete" data-id="' + u.id + '">Delete</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="text-center text-body-secondary py-4">No users found.</td></tr>';
    return '<div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2"><h1 class="h3 mb-0">Users</h1><a class="btn btn-labchem" href="user-form.html">+ Add user</a></div>' +
      '<form data-form="admin-users-filter" class="card card-body shadow-sm mb-3"><div class="row g-2"><div class="col-md-9"><input type="search" name="q" class="form-control" placeholder="Search name, email or institution" value="' +
      esc(q.q || '') + '"></div><div class="col-md-3 d-flex gap-2"><button class="btn btn-labchem flex-grow-1">Search</button><a class="btn btn-outline-secondary" href="users.html">Reset</a></div></div></form>' +
      '<div class="card shadow-sm"><div class="table-responsive"><table class="table table-hover align-middle mb-0"><thead class="table-light"><tr><th>Name</th><th>Email</th><th>Institution</th><th>Role</th><th>Verified</th><th class="text-center">Orders</th><th class="text-end">Actions</th></tr></thead><tbody>' +
      rows + '</tbody></table></div></div>';
  }

  function viewUserForm(id) {
    var isEdit = id !== null, u = isEdit ? findUser(id) : null;
    if (isEdit && !u) { addFlash('warning', 'User not found.'); redirect('users.html'); return null; }
    var d = u || { full_name: '', email: '', institution: '', phone: '', role: 'user', verified: 0 };
    var v = formState && formState.values ? formState.values : {};
    function val(k) { return v[k] !== undefined ? v[k] : d[k]; }
    var verified = v.verified !== undefined ? v.verified : d.verified;
    return '<a href="users.html" class="small">&larr; Back to users</a><h1 class="h3 my-2">' + (isEdit ? 'Edit user' : 'Add a user') + '</h1>' +
      errorBox(formState && formState.errors) + '<form data-form="user" class="card card-body shadow-sm" style="max-width:640px"><input type="hidden" name="id" value="' + (isEdit ? u.id : '') + '">' +
      '<div class="mb-3"><label class="form-label" for="full_name">Full name</label><input class="form-control" id="full_name" name="full_name" maxlength="100" value="' + esc(val('full_name')) + '" required></div>' +
      '<div class="mb-3"><label class="form-label" for="email">Email</label><input type="email" class="form-control" id="email" name="email" maxlength="150" value="' + esc(val('email')) + '" required></div>' +
      '<div class="row g-3 mb-3"><div class="col-md-7"><label class="form-label" for="institution">Institution</label><input class="form-control" id="institution" name="institution" maxlength="150" value="' + esc(val('institution')) + '"></div>' +
      '<div class="col-md-5"><label class="form-label" for="phone">Phone</label><input class="form-control" id="phone" name="phone" maxlength="20" value="' + esc(val('phone')) + '"></div></div>' +
      '<div class="mb-3"><label class="form-label" for="password">Password ' + (isEdit ? '<span class="text-body-secondary">(leave empty to keep the current one)</span>' : '') +
      '</label><input type="password" class="form-control" id="password" name="password" autocomplete="new-password"' + (isEdit ? '' : ' required') + '></div>' +
      '<div class="row g-3 mb-3"><div class="col-md-6"><label class="form-label" for="role">Role</label><select class="form-select" id="role" name="role">' +
      '<option value="user"' + (val('role') === 'user' ? ' selected' : '') + '>Customer</option><option value="admin"' + (val('role') === 'admin' ? ' selected' : '') + '>Administrator</option></select></div>' +
      '<div class="col-md-6 d-flex align-items-end"><div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="verified" name="verified"' +
      (Number(verified) ? ' checked' : '') + '><label class="form-check-label" for="verified">Verified institution</label></div></div></div>' +
      '<div class="d-flex gap-2"><button class="btn btn-labchem" type="submit">' + (isEdit ? 'Save changes' : 'Create user') +
      '</button><a class="btn btn-outline-secondary" href="users.html">Cancel</a></div></form>';
  }

  function requireAdmin() {
    var user = currentUser();
    if (!user) {
      addFlash('warning', 'Please log in to continue.');
      redirect('../index.html');
      return null;
    }
    if (user.role !== 'admin') {
      addFlash('danger', 'You do not have access to the admin area.');
      redirect(user.role === 'user' ? '../shop.html' : '../index.html');
      return null;
    }
    return user;
  }

  function render() {
    var user = requireAdmin();
    if (!user) return;
    var q = {};
    params.forEach(function (v, k) { q[k] = v; });
    var html = null, title = 'Admin', section = 'dashboard';
    if (route === 'admin-dashboard') { html = viewDashboard(); title = 'Admin dashboard'; section = 'dashboard'; }
    else if (route === 'admin-products') { html = viewProducts(q); title = 'Manage products'; section = 'products'; }
    else if (route === 'admin-product-form') {
      html = viewProductForm(params.has('id') ? Number(params.get('id')) : null);
      title = params.has('id') ? 'Edit product' : 'Add product'; section = 'products';
    }
    else if (route === 'admin-categories') { html = viewCategories(); title = 'Manage categories'; section = 'categories'; }
    else if (route === 'admin-orders') { html = viewOrders(q); title = 'Manage orders'; section = 'orders'; }
    else if (route === 'admin-order-detail') { html = viewOrderDetail(Number(params.get('id'))); title = 'Order details'; section = 'orders'; }
    else if (route === 'admin-users') { html = viewUsers(q); title = 'Manage users'; section = 'users'; }
    else if (route === 'admin-user-form') {
      html = viewUserForm(params.has('id') ? Number(params.get('id')) : null);
      title = params.has('id') ? 'Edit user' : 'Add user'; section = 'users';
    } else {
      addFlash('warning', 'Admin page not found.');
      redirect('index.html');
      return;
    }
    if (html === null) return;
    app.innerHTML = navbar(user, section) + '<main class="container py-4 flex-grow-1"><div id="flash-messages"></div>' + html + '</main>' + footer();
    showFlashes();
    document.title = title + ' | LabChem Supply';
  }

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error('Only JPG, PNG or WebP images are allowed.')); return; }
      if (file.size > 5 * 1024 * 1024) { reject(new Error('The image is larger than 5 MB.')); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('The image could not be read.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('That file is not a valid image.')); };
        img.onload = function () {
          var scale = Math.min(1, 500 / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function submitProduct(form, v) {
    var id = v.id ? Number(v.id) : null, existing = id ? findProduct(id) : null, errors = [];
    v.is_active = v.is_active ? 1 : 0;
    var catId = Number(v.category_id);
    if (v.name.length < 2 || v.name.length > 150) errors.push('Name must be 2 to 150 characters.');
    if (!S.db.categories.some(function (c) { return c.id === catId; })) errors.push('Choose a category.');
    if ((v.formula || '').length > 60) errors.push('Formula is too long (60 characters maximum).');
    if (v.cas_number && !/^\d{2,7}-\d{2}-\d$/.test(v.cas_number)) errors.push('CAS number must look like 7647-14-5 (leave empty for mixtures).');
    if (S.GRADES.indexOf(v.grade) === -1) errors.push('Choose a valid grade.');
    if ((v.purity || '').length > 40) errors.push('Purity is too long (40 characters maximum).');
    if (!v.pack_size || v.pack_size.length > 40) errors.push('Pack size is required (40 characters maximum), e.g. 500 g.');
    if (!/^\d+$/.test(v.price) || Number(v.price) < 1000 || Number(v.price) > 100000000) errors.push('Price must be a whole number of VND between 1,000 and 100,000,000.');
    if (!/^\d+$/.test(v.stock) || Number(v.stock) > 1000000) errors.push('Stock must be a whole number from 0 to 1,000,000.');
    if (!S.HAZARDS[v.hazard_level]) errors.push('Choose a hazard level.');
    if ((v.description || '').length > 2000) errors.push('Description is too long (2000 characters maximum).');
    if ((v.safety_notes || '').length > 1000) errors.push('Safety notes are too long (1000 characters maximum).');
    if (v.sds_url) {
      var okUrl = /^https?:\/\//i.test(v.sds_url) && v.sds_url.length <= 255;
      if (okUrl) { try { new URL(v.sds_url); } catch (err) { okUrl = false; } }
      if (!okUrl) errors.push('The safety data sheet link must be a valid http(s) address.');
    }
    var file = form.elements.image && form.elements.image.files && form.elements.image.files[0];
    var imageStep = Promise.resolve(null);
    if (!errors.length && file) imageStep = fileToDataUrl(file).catch(function (err) { errors.push(err.message); return null; });
    imageStep.then(function (dataUrl) {
      if (errors.length) { v.password = ''; failForm(v, errors); return; }
      // The record may have been removed while the file was being processed.
      if (id && !existing) { addFlash('warning', 'Product no longer exists.'); redirect('products.html'); return; }
      var image = existing ? existing.image : null;
      if (dataUrl) image = dataUrl;
      else if (v.remove_image) image = null;
      var data = {
        category_id: catId, name: v.name, formula: v.formula || '', cas_number: v.cas_number || '', grade: v.grade,
        purity: v.purity || '', pack_size: v.pack_size, price: Number(v.price), stock: Number(v.stock),
        hazard_level: v.hazard_level, description: v.description || '', safety_notes: v.safety_notes || '',
        sds_url: v.sds_url || '', image: image, is_active: v.is_active
      };
      if (existing) Object.assign(existing, data);
      else S.db.products.push(Object.assign({ id: S.nextId('products'), created_at: new Date().toISOString() }, data));
      if (!commit()) { render(); return; }
      formState = null;
      addFlash('success', existing ? 'Product updated.' : 'Product created.');
      redirect('products.html');
    });
  }

  function submitUser(v) {
    var me = currentUser(), id = v.id ? Number(v.id) : null, existing = id ? findUser(id) : null, errors = [];
    v.verified = v.verified ? 1 : 0;
    var password = v.password || '';
    if (v.full_name.length < 2 || v.full_name.length > 100) errors.push('Full name must be 2 to 100 characters.');
    if (!EMAIL_RE.test(v.email) || v.email.length > 150) errors.push('Enter a valid email address.');
    if (v.role !== 'user' && v.role !== 'admin') errors.push('Choose a role.');
    if (existing && existing.id === me.id && v.role !== 'admin') errors.push('You cannot remove your own admin role.');
    if ((v.institution || '').length > 150) errors.push('Institution name is too long.');
    if (v.phone && !PHONE_RE.test(v.phone)) errors.push('Enter a valid phone number.');
    if ((!existing || password !== '') && !strongPassword(password)) errors.push('Password must be at least 8 characters with letters and numbers.');
    if (!errors.length && emailTaken(v.email, existing ? existing.id : 0)) errors.push('Another account already uses this email.');
    if (errors.length) { v.password = ''; failForm(v, errors); return; }
    if (existing) {
      Object.assign(existing, {
        full_name: v.full_name, email: v.email.toLowerCase(), institution: v.institution || '',
        phone: v.phone || '', role: v.role, verified: v.verified
      });
      if (password !== '') {
        existing.salt = S.newSalt();
        existing.password_hash = S.hashPassword(password, existing.salt);
      }
    } else {
      var salt = S.newSalt();
      S.db.users.push({
        id: S.nextId('users'), full_name: v.full_name, email: v.email.toLowerCase(), salt: salt,
        password_hash: S.hashPassword(password, salt), role: v.role, institution: v.institution || '',
        phone: v.phone || '', verified: v.verified, created_at: new Date().toISOString()
      });
    }
    if (!commit()) { render(); return; }
    formState = null;
    addFlash('success', existing ? 'User updated.' : 'User created.');
    redirect('users.html');
  }

  var handlers = {
    'admin-products-filter': function (form, v) {
      redirect(pageUrl('products.html', { q: v.q, category: v.category }));
    },
    'admin-orders-filter': function (form, v) {
      redirect(pageUrl('orders.html', { q: v.q, status: v.status }));
    },
    'admin-users-filter': function (form, v) {
      redirect(pageUrl('users.html', { q: v.q }));
    },
    product: function (form, v) { submitProduct(form, v); },
    user: function (form, v) { submitUser(v); },
    'category-create': function (form, v) {
      if (v.name.length < 2 || v.name.length > 100) addFlash('danger', 'Category name must be 2 to 100 characters.');
      else if ((v.description || '').length > 255) addFlash('danger', 'Description is too long (255 characters maximum).');
      else if (S.db.categories.some(function (c) { return c.name.toLowerCase() === v.name.toLowerCase(); })) addFlash('danger', 'A category with this name already exists.');
      else {
        S.db.categories.push({ id: S.nextId('categories'), name: v.name, description: v.description || '' });
        if (commit()) addFlash('success', 'Category "' + v.name + '" created.');
      }
      render();
    },
    'order-status': function (form, v) {
      var o = findOrder(v.id);
      if (!o) { addFlash('warning', 'Order not found.'); redirect('orders.html'); return; }
      if (S.STATUSES.indexOf(v.status) === -1) addFlash('danger', 'Invalid status.');
      else if (o.status === 'cancelled' && v.status !== 'cancelled') addFlash('danger', 'A cancelled order cannot be reopened (its stock was already returned).');
      else {
        var old = o.status;
        o.status = v.status;
        if (v.status === 'cancelled' && old !== 'cancelled') restockOrder(o);
        if (commit()) addFlash('success', 'Order #' + o.id + ' is now ' + v.status + '.');
      }
      render();
    }
  };

  var actions = {
    'product-delete': function (id) {
      var p = findProduct(id);
      if (!p) { addFlash('warning', 'Product not found.'); render(); return; }
      if (!window.confirm('Delete "' + p.name + '"? This cannot be undone.')) return;
      S.db.products = S.db.products.filter(function (x) { return x.id !== p.id; });
      if (commit()) addFlash('success', '"' + p.name + '" was deleted.');
      render();
    },
    'category-save': function (id) {
      var c = S.db.categories.find(function (x) { return x.id === Number(id); });
      var nameInput = document.getElementById('cat-name-' + id), descInput = document.getElementById('cat-desc-' + id);
      var name = nameInput ? nameInput.value.trim() : '', desc = descInput ? descInput.value.trim() : '';
      if (!c) addFlash('warning', 'Category not found.');
      else if (name.length < 2 || name.length > 100) addFlash('danger', 'Category name must be 2 to 100 characters.');
      else if (desc.length > 255) addFlash('danger', 'Description is too long (255 characters maximum).');
      else if (S.db.categories.some(function (x) { return x.id !== c.id && x.name.toLowerCase() === name.toLowerCase(); })) addFlash('danger', 'A category with this name already exists.');
      else {
        c.name = name; c.description = desc;
        if (commit()) addFlash('success', 'Category updated.');
      }
      render();
    },
    'category-delete': function (id) {
      var c = S.db.categories.find(function (x) { return x.id === Number(id); });
      if (!c) { render(); return; }
      if (S.db.products.some(function (p) { return p.category_id === c.id; })) addFlash('danger', 'This category still contains products. Move or delete them first.');
      else if (window.confirm('Delete the category "' + c.name + '"?')) {
        S.db.categories = S.db.categories.filter(function (x) { return x.id !== c.id; });
        if (commit()) addFlash('success', 'Category deleted.');
      }
      render();
    },
    'order-delete': function (id) {
      var o = findOrder(id);
      if (!o) { redirect('orders.html'); return; }
      if (o.status !== 'cancelled') { addFlash('danger', 'Only cancelled orders can be deleted. Cancel the order first.'); render(); return; }
      if (!window.confirm('Delete this cancelled order permanently?')) return;
      S.db.orders = S.db.orders.filter(function (x) { return x.id !== o.id; });
      if (commit()) addFlash('success', 'Order #' + o.id + ' was deleted.');
      redirect('orders.html');
    },
    'user-verify': function (id) {
      var u = findUser(id);
      if (!u) { addFlash('warning', 'User not found.'); render(); return; }
      u.verified = u.verified ? 0 : 1;
      if (commit()) addFlash('success', 'Verification status changed.');
      render();
    },
    'user-delete': function (id) {
      var me = currentUser(), u = findUser(id);
      if (!u) { render(); return; }
      if (u.id === me.id) addFlash('danger', 'You cannot delete your own account.');
      else if (S.db.orders.some(function (o) { return o.user_id === u.id; })) addFlash('danger', 'This user has orders, so the account cannot be deleted.');
      else if (window.confirm('Delete the user "' + u.full_name + '"?')) {
        S.db.users = S.db.users.filter(function (x) { return x.id !== u.id; });
        if (commit()) addFlash('success', 'User deleted.');
      }
      render();
    },
    'reset-demo': function () {
      if (!window.confirm('Reset all data to the original demo data? Products, users and orders you added will be lost.')) return;
      if (S.reset()) addFlash('success', 'Demo data restored.');
      else addFlash('danger', 'The browser storage is blocked, so the data could not be reset.');
      redirect('index.html');
    }
  };

  document.addEventListener('submit', function (event) {
    var form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    var confirmMessage = form.getAttribute('data-confirm');
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    var handler = handlers[form.getAttribute('data-form')];
    if (handler) {
      var values = readForm(form);
      formState = null;
      handler(form, values);
    }
  });
  document.addEventListener('click', function (event) {
    var actionEl = event.target.closest('[data-action]');
    if (actionEl && actions[actionEl.getAttribute('data-action')]) {
      event.preventDefault();
      formState = null;
      actions[actionEl.getAttribute('data-action')](actionEl.getAttribute('data-id'));
      return;
    }
    if (event.target.closest('#logout-button')) {
      try { sessionStorage.removeItem('labchem_uid'); } catch (err) {}
      addFlash('success', 'You have been logged out.');
      redirect('../index.html');
    }
  });
  document.addEventListener('change', function (event) {
    var input = event.target;
    if (input.id === 'imageInput' && input.files && input.files[0]) {
      var preview = document.getElementById('imagePreview');
      if (preview && window.URL && URL.createObjectURL) preview.src = URL.createObjectURL(input.files[0]);
    }
  });

  render();
})();
