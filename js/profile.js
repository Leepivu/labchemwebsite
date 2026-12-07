/* LabChem Supply - CUSTOMER PROFILE PAGE
 * Reads and updates the signed-in customer's profile through the shared Store API.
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
  function currentUser() {
    var id = 0;
    try { id = Number(sessionStorage.getItem('labchem_uid')); } catch (err) {}
    return S.db.users.find(function (user) { return user.id === id; }) || null;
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
      '<li class="nav-item"><a class="nav-link" href="orders.html">My orders</a></li>' +
      '<li class="nav-item"><a class="nav-link active" aria-current="page" href="profile.html">My profile</a></li>' +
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
  function profileView(user) {
    return '<h1 class="h3 mb-1">My profile</h1>' +
      '<p class="text-body-secondary mb-4">View and update the contact details associated with your account.</p>' +
      '<div id="flash-messages" aria-live="polite"></div>' +
      '<div class="row g-4"><div class="col-lg-7"><section class="card shadow-sm"><div class="card-body p-4">' +
      '<h2 class="h5 mb-3">Personal information</h2><div id="profile-errors" aria-live="polite"></div>' +
      '<form id="profile-form" class="needs-validation" novalidate>' +
      '<div class="mb-3"><label for="full_name" class="form-label">Full name</label><input class="form-control" id="full_name" name="full_name" minlength="2" maxlength="100" value="' + esc(user.full_name) + '" required><div class="invalid-feedback">Enter a name between 2 and 100 characters.</div></div>' +
      '<div class="mb-3"><label for="email" class="form-label">Email address</label><input class="form-control" id="email" value="' + esc(user.email) + '" readonly><div class="form-text">Email addresses cannot be changed from this page.</div></div>' +
      '<div class="mb-3"><label for="institution" class="form-label">School / institution</label><input class="form-control" id="institution" name="institution" maxlength="150" value="' + esc(user.institution || '') + '"><div class="form-text">Institution verification is managed by an administrator.</div></div>' +
      '<div class="mb-3"><label for="phone" class="form-label">Phone number</label><input class="form-control" id="phone" name="phone" type="tel" maxlength="20" value="' + esc(user.phone || '') + '"><div class="form-text">Use digits, spaces and + ( ) . - characters.</div></div>' +
      '<button class="btn btn-labchem" type="submit">Save profile</button></form></div></section></div>' +
      '<div class="col-lg-5"><section class="card shadow-sm"><div class="card-body p-4"><h2 class="h5 mb-3">Change password</h2>' +
      '<div id="password-errors" aria-live="polite"></div><form id="password-form" class="needs-validation" novalidate>' +
      '<div class="mb-3"><label for="current_password" class="form-label">Current password</label><input type="password" class="form-control" id="current_password" name="current_password" autocomplete="current-password" required><div class="invalid-feedback">Enter your current password.</div></div>' +
      '<div class="mb-3"><label for="new_password" class="form-label">New password</label><input type="password" class="form-control" id="new_password" name="new_password" minlength="8" pattern="(?=.*[A-Za-z])(?=.*\\d).{8,}" autocomplete="new-password" required><div class="invalid-feedback">Use at least 8 characters with letters and numbers.</div></div>' +
      '<div class="mb-3"><label for="confirm_password" class="form-label">Confirm new password</label><input type="password" class="form-control" id="confirm_password" name="confirm_password" autocomplete="new-password" required><div class="invalid-feedback">Passwords must match.</div></div>' +
      '<button class="btn btn-outline-labchem" type="submit">Update password</button></form></div></section>' +
      '<div class="alert alert-info mt-3 mb-0"><strong>Institution status:</strong> ' + (Number(user.verified) === 1 ? 'Verified' : 'Not verified') + '</div></div></div>';
  }
  function showErrors(hostId, messages) {
    var host = document.getElementById(hostId);
    host.innerHTML = '';
    if (!messages.length) return;
    var box = document.createElement('div');
    box.className = 'alert alert-danger';
    var list = document.createElement('ul');
    list.className = 'mb-0';
    messages.forEach(function (message) {
      var item = document.createElement('li');
      item.textContent = message;
      list.appendChild(item);
    });
    box.appendChild(list);
    host.appendChild(box);
  }
  function saveProfile(form, user) {
    var name = form.elements.full_name.value.trim();
    var institution = form.elements.institution.value.trim();
    var phone = form.elements.phone.value.trim();
    var errors = [];
    if (name.length < 2 || name.length > 100) errors.push('Full name must be 2 to 100 characters.');
    if (institution.length > 150) errors.push('Institution name must not exceed 150 characters.');
    if (phone && !/^[0-9 +().-]{8,20}$/.test(phone)) errors.push('Enter a valid phone number (8–20 permitted characters).');
    if (errors.length) { showErrors('profile-errors', errors); return; }

    var previous = { full_name: user.full_name, institution: user.institution, phone: user.phone };
    user.full_name = name;
    user.institution = institution;
    user.phone = phone;
    if (!S.save()) {
      user.full_name = previous.full_name;
      user.institution = previous.institution;
      user.phone = previous.phone;
      S.reload();
      showErrors('profile-errors', ['The browser could not save your changes. Please check storage availability and try again.']);
      return;
    }
    addFlash('success', 'Your profile has been updated.');
    window.location.reload();
  }
  function changePassword(form, user) {
    var current = form.elements.current_password.value;
    var next = form.elements.new_password.value;
    var confirm = form.elements.confirm_password.value;
    var errors = [];
    if (S.hashPassword(current, user.salt) !== user.password_hash) errors.push('Your current password is incorrect.');
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) errors.push('The new password must be at least 8 characters and contain letters and numbers.');
    if (next !== confirm) errors.push('The new password and confirmation do not match.');
    if (current && next === current) errors.push('Choose a password different from your current password.');
    if (errors.length) { showErrors('password-errors', errors); return; }

    var oldSalt = user.salt, oldHash = user.password_hash;
    var salt = S.newSalt();
    user.salt = salt;
    user.password_hash = S.hashPassword(next, salt);
    if (!S.save()) {
      user.salt = oldSalt;
      user.password_hash = oldHash;
      S.reload();
      showErrors('password-errors', ['The browser could not save your new password. Please try again.']);
      return;
    }
    addFlash('success', 'Your password has been changed.');
    window.location.reload();
  }

  var user = currentUser();
  if (!user) {
    addFlash('warning', 'Please log in to view your profile.');
    redirect('index.html');
    return;
  }
  if (user.role !== 'user') { redirect('admin/index.html'); return; }

  app.innerHTML = navbar(user) + '<main class="container py-4 flex-grow-1">' + profileView(user) + '</main>' + footer();
  showFlashes();
  document.title = 'My profile | LabChem Supply';

  document.getElementById('profile-form').addEventListener('submit', function (event) {
    event.preventDefault();
    event.stopPropagation();
    this.classList.add('was-validated');
    if (this.checkValidity()) saveProfile(this, user);
  });
  document.getElementById('password-form').addEventListener('submit', function (event) {
    event.preventDefault();
    event.stopPropagation();
    this.classList.add('was-validated');
    if (this.checkValidity()) changePassword(this, user);
  });
  document.getElementById('logout-button').addEventListener('click', function () {
    try { sessionStorage.removeItem('labchem_uid'); } catch (err) {}
    addFlash('success', 'You have been logged out.');
    redirect('index.html');
  });
})();
