(function () {
  'use strict';

  var form = document.querySelector('.contact-form');
  if (!form) return;

  var fields = form.querySelector('.contact-fields');
  var button = form.querySelector('button[type="submit"]');
  var status = form.querySelector('.contact-status');
  var sending = false;

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (sending) return;

    var data = new FormData(form);
    sending = true;
    fields.disabled = true;
    button.textContent = 'Sending...';
    status.textContent = 'Sending your message...';

    try {
      var response = await fetch(form.action, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' }
      });
      var result = await response.json();
      if (!response.ok || result.success !== true) throw new Error('Submission failed');
      form.reset();
      status.textContent = 'Your message has been sent. Thank you!';
    } catch (error) {
      status.textContent = 'Your message could not be sent. Please try again.';
    } finally {
      fields.disabled = false;
      button.textContent = 'Send message';
      sending = false;
    }
  });
}());
