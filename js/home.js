/* LabChem Supply - HOME PAGE
 * Handles the landing-page year and adapts the calls to action for signed-in users.
 */
(function () {
  'use strict';

  var year = document.getElementById('current-year');
  if (year) year.textContent = new Date().getFullYear();

  // Keep the hero area tidy if the image file is missing or cannot be read.
  var heroImage = document.querySelector('.home-hero-image');
  if (heroImage) {
    heroImage.addEventListener('error', function () {
      heroImage.classList.add('image-load-failed');
      heroImage.alt = 'Laboratory image could not be loaded. Check assets/images/lab-hero.jpg.';
    }, { once: true });
  }

  // A signed-in customer can go straight to the shop.
  var userId = 0;
  try {
    userId = Number(sessionStorage.getItem('labchem_uid')) || 0;
  } catch (err) {
    userId = 0;
  }

  var Store = window.Store;
  var user = Store && Store.db && userId
    ? Store.db.users.find(function (item) { return item.id === userId; })
    : null;

  if (user) {
    var shopUrl = user.role === 'admin' ? 'admin/index.html' : 'shop.html';
    var browse = document.getElementById('browse-shop');
    var create = document.getElementById('create-account');
    var ctaMessage = document.getElementById('cta-message');
    var login = document.getElementById('cta-login');
    var signup = document.getElementById('cta-signup');

    if (browse) { browse.href = shopUrl; browse.textContent = user.role === 'admin' ? 'Open dashboard' : 'Browse the shop'; }
    if (create) create.classList.add('d-none');
    if (ctaMessage) ctaMessage.textContent = 'Welcome back, ' + (user.full_name || 'customer') + '.';
    if (login) { login.href = shopUrl; login.textContent = 'Continue'; }
    if (signup) { signup.href = 'profile.html'; signup.textContent = 'My profile'; }
  }
})();
