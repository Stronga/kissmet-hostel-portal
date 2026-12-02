/* Environment-specific resident portal links.
   Staging hostnames never point at the production portal. */
(function () {
  var host = location.hostname;
  var portal = "http://127.0.0.1:5174";
  var api = "http://127.0.0.1:8787";
  if (host === "kissmetgroup.org" || host === "www.kissmetgroup.org") {
    portal = "https://portal.kissmetgroup.org";
    api = "https://api.kissmetgroup.org";
  } else if (host.indexOf("staging") !== -1) {
    portal = "https://staging-portal.kissmetgroup.org";
    api = "https://staging-api.kissmetgroup.org";
  }
  var apply = document.getElementById("apply-now");
  var enquire = document.getElementById("make-enquiry");
  if (apply) apply.href = portal + "/register";
  if (enquire) enquire.href = portal + "/enquire";
  var note = document.getElementById("application-note");
  if (!note || !window.fetch) return;
  fetch(api + "/public/application-availability", { headers: { Accept: "application/json" } })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (payload) {
      var data = payload && payload.data;
      if (!data || data.canStart !== false) return;
      note.hidden = false;
      note.textContent = data.note || (data.status === "upcoming"
        ? "Applications open on " + (data.opensOn || "a later date") + ". You can still make an enquiry."
        : "Applications are closed. You can still make an enquiry.");
    })
    .catch(function () { /* The resident portal enforces availability if this read fails. */ });
})();
