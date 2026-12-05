(function () {
  'use strict';
  var form = document.getElementById('enquiry-form');
  var fields = document.getElementById('enquiry-fields');
  var status = document.getElementById('enquiry-status');
  if (!form || !fields || !status) return;
  var saving = false;
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (saving || !form.reportValidity()) return;
    var data = new FormData(form);
    function value(name) { return String(data.get(name) || '').trim(); }
    var payload = { name: value('name'), email: value('email') || null, phone: value('phone') || null, preferredTerm: value('preferredTerm') || null, message: value('message'), website: value('website') };
    if (!payload.email && !payload.phone) { status.textContent = 'Enter an email or a phone number.'; return; }
    saving = true; fields.disabled = true; status.textContent = 'Sending…';
    try {
      var response = await fetch('https://staging-api.kissmetgroup.org/public/enquiries', { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) });
      if (!response.ok) {
        status.textContent = response.status === 503 ? 'Kissmet is temporarily unavailable for scheduled maintenance. Please try again shortly.' : response.status === 429 ? 'Too many enquiries. Please try again later.' : 'Unable to send. Check your details and try again later.';
        return;
      }
      var result = await response.json();
      if (!result.data || result.data.received !== true) throw new Error('Unexpected response');
      status.textContent = result.data.reference ? 'Received. Your reference is ' + result.data.reference + '.' : 'Your enquiry has been received.';
      form.reset(); form.hidden = true;
    } catch (_) { status.textContent = 'Unable to confirm receipt. Please try again later.'; }
    finally { saving = false; fields.disabled = false; }
  });
  fields.disabled = false;
})();
