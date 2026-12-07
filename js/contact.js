/* LabChem Supply - CONTACT PAGE
 * Client-side validation and demonstration confirmation only.
 * No message is transmitted because this project has no backend service.
 */
(function () {
  'use strict';

  var form = document.getElementById('contact-form');
  var feedback = document.getElementById('contact-feedback');
  var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  document.getElementById('current-year').textContent = new Date().getFullYear();

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    event.stopPropagation();
    form.classList.add('was-validated');
    feedback.innerHTML = '';

    var values = {
      name: form.elements.name.value.trim(),
      email: form.elements.email.value.trim(),
      subject: form.elements.subject.value,
      message: form.elements.message.value.trim()
    };
    var valid = form.checkValidity() && values.name.length >= 2 &&
      emailPattern.test(values.email) && values.message.length >= 10;

    if (!valid) {
      feedback.innerHTML = '<div class="alert alert-danger" role="alert">Please correct the highlighted fields and try again.</div>';
      return;
    }

    var alert = document.createElement('div');
    alert.className = 'alert alert-success';
    alert.setAttribute('role', 'status');
    alert.textContent = 'Thank you, ' + values.name + '. Your message has passed validation. This demonstration website does not send messages to a server.';
    feedback.appendChild(alert);
    form.reset();
    form.classList.remove('was-validated');
  });
})();
