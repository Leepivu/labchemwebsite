/*
 * LabChem Supply - AUTHENTICATION
 * ---------------------------------------------------------------
 * Dedicated controller for index.html (login) and signup.html.
 * Handles authentication and registration for the standalone HTML pages.
 */
(function () {
  'use strict';

  var Store = window.Store;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PHONE_RE = /^[0-9 +().-]{8,20}$/;

  var formErrors = document.getElementById('form-errors');
  var flashMessages = document.getElementById('flash-messages');

  document.getElementById('current-year').textContent = new Date().getFullYear();

  function currentUser() {
    var id = 0;
    try {
      id = Number(sessionStorage.getItem('labchem_uid'));
    } catch (err) {
      id = 0;
    }
    return Store.db.users.find(function (user) {
      return user.id === id;
    }) || null;
  }

  function homeFor(user) {
    return user.role === 'admin' ? 'admin/index.html' : 'shop.html';
  }

  function showFlashMessages() {
    var messages = [];
    try {
      messages = JSON.parse(sessionStorage.getItem('labchem_flashes') || '[]');
    } catch (err) {
      messages = [];
    }

    flashMessages.innerHTML = messages.map(function (message) {
      var type = ['success', 'danger', 'warning', 'info'].indexOf(message.type) !== -1
        ? message.type : 'info';
      var wrapper = document.createElement('div');
      wrapper.className = 'alert alert-' + type + ' alert-dismissible fade show';
      wrapper.setAttribute('role', 'alert');
      wrapper.textContent = message.msg || '';

      var close = document.createElement('button');
      close.type = 'button';
      close.className = 'btn-close';
      close.setAttribute('data-bs-dismiss', 'alert');
      close.setAttribute('aria-label', 'Close');
      wrapper.appendChild(close);
      return wrapper.outerHTML;
    }).join('');

    try {
      sessionStorage.removeItem('labchem_flashes');
    } catch (err) {
      // Session storage may be unavailable; the page can still function.
    }
  }

  function addFlash(type, message) {
    var messages = [];
    try {
      messages = JSON.parse(sessionStorage.getItem('labchem_flashes') || '[]');
    } catch (err) {
      messages = [];
    }
    messages.push({ type: type, msg: message });
    try {
      sessionStorage.setItem('labchem_flashes', JSON.stringify(messages));
    } catch (err) {
      // Redirect can still proceed without a flash message.
    }
  }

  function showErrors(errors) {
    formErrors.innerHTML = '';
    if (!errors || !errors.length) return;

    var alert = document.createElement('div');
    alert.className = 'alert alert-danger';
    var list = document.createElement('ul');
    list.className = 'mb-0';

    errors.forEach(function (message) {
      var item = document.createElement('li');
      item.textContent = message;
      list.appendChild(item);
    });

    alert.appendChild(list);
    formErrors.appendChild(alert);
  }

  function readForm(form) {
    var values = {};
    new FormData(form).forEach(function (value, key) {
      if (typeof value === 'string') {
        values[key] = key.indexOf('password') !== -1 ? value : value.trim();
      }
    });
    return values;
  }

  function restoreValues(form, values) {
    Object.keys(values || {}).forEach(function (name) {
      var field = form.elements.namedItem(name);
      if (field && field.type !== 'password') field.value = values[name];
    });
  }

  function setSession(userId) {
    try {
      sessionStorage.setItem('labchem_uid', String(userId));
    } catch (err) {
      showErrors(['Your browser is blocking session storage. Please enable it and try again.']);
      return false;
    }
    return true;
  }

  function commit() {
    if (Store.save()) return true;

    Store.reload();
    showErrors(['The browser storage is full or blocked, so your account could not be created.']);
    return false;
  }

  function strongPassword(password) {
    return password.length >= 8 &&
      /[A-Za-z]/.test(password) &&
      /\d/.test(password);
  }

  function emailTaken(email) {
    return Store.db.users.some(function (user) {
      return user.email.toLowerCase() === email.toLowerCase();
    });
  }

  function handleLogin(form, values) {
    var email = (values.email || '').toLowerCase();
    var user = Store.db.users.find(function (item) {
      return item.email.toLowerCase() === email;
    });

    if (user && Store.hashPassword(values.password || '', user.salt) === user.password_hash) {
      if (!setSession(user.id)) return;
      window.location.href = homeFor(user);
      return;
    }

    // Keep the email so the user does not need to type it again.
    form.elements.email.value = values.email || '';
    showErrors(['Incorrect email or password.']);
  }

  function handleSignup(form, values) {
    var errors = [];

    if ((values.full_name || '').length < 2 || values.full_name.length > 100) {
      errors.push('Full name must be 2 to 100 characters.');
    }
    if (!EMAIL_RE.test(values.email || '') || values.email.length > 150) {
      errors.push('Enter a valid email address.');
    }
    if ((values.institution || '').length > 150) {
      errors.push('Institution name is too long.');
    }
    if (values.phone && !PHONE_RE.test(values.phone)) {
      errors.push('Phone number can only contain digits, spaces and + ( ) . -');
    }
    if (!strongPassword(values.password || '')) {
      errors.push('Password must be at least 8 characters and contain letters and numbers.');
    }
    if (values.password !== values.confirm_password) {
      errors.push('The two passwords do not match.');
    }
    if (!errors.length && emailTaken(values.email)) {
      errors.push('An account with this email already exists.');
    }

    if (errors.length) {
      restoreValues(form, {
        full_name: values.full_name,
        email: values.email,
        institution: values.institution,
        phone: values.phone
      });
      showErrors(errors);
      return;
    }

    var salt = Store.newSalt();
    Store.db.users.push({
      id: Store.nextId('users'),
      full_name: values.full_name,
      email: values.email.toLowerCase(),
      salt: salt,
      password_hash: Store.hashPassword(values.password, salt),
      role: 'user',
      institution: values.institution,
      phone: values.phone,
      verified: 0,
      created_at: new Date().toISOString()
    });

    if (!commit()) return;

    addFlash('success', 'Account created. You can log in now.');
    window.location.href = 'index.html';
  }

  // If a user is already authenticated, do not leave them on an auth page.
  var signedInUser = currentUser();
  if (signedInUser) {
    window.location.replace(homeFor(signedInUser));
    return;
  }

  showFlashMessages();

  var loginForm = document.getElementById('login-form');
  var signupForm = document.getElementById('signup-form');

  if (loginForm) {
    loginForm.addEventListener('submit', function (event) {
      event.preventDefault();
      event.stopPropagation();

      if (!loginForm.checkValidity()) {
        loginForm.classList.add('was-validated');
        return;
      }

      showErrors([]);
      handleLogin(loginForm, readForm(loginForm));
    });
  }

  if (signupForm) {
    var password = signupForm.elements.password;
    var confirmation = signupForm.elements.confirm_password;

    function validatePasswordMatch() {
      confirmation.setCustomValidity(
        password.value === confirmation.value ? '' : 'Passwords do not match'
      );
    }

    password.addEventListener('input', validatePasswordMatch);
    confirmation.addEventListener('input', validatePasswordMatch);

    signupForm.addEventListener('submit', function (event) {
      event.preventDefault();
      event.stopPropagation();
      validatePasswordMatch();

      if (!signupForm.checkValidity()) {
        signupForm.classList.add('was-validated');
        return;
      }

      showErrors([]);
      handleSignup(signupForm, readForm(signupForm));
    });
  }
})();
