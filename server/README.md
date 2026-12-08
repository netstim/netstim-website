# Jobs contact form

The Jobs page posts to `contact/jobs.php` on the same origin. The recipient is fixed in the PHP handler
and is never included in the rendered Jobs page or its JavaScript. Replies go to the validated applicant
email. The server uses PHP's local mail transport with a fixed netstim.org sender.

`deploy-dev.yml` copies `server/contact/` into the built site's `contact/` directory only for
Hetzner, which executes PHP. A production deployment must also include this handler. Never copy PHP into
GitHub Pages: Pages cannot execute it. Its build sets `HUGO_PARAMS_JOBSFORM=false`, replacing the form
with a link to the form on Hetzner.

The per-directory `.user.ini` allows a 5 MB upload inside a 6 MB POST and suppresses public PHP errors.
The accompanying `.htaccess` prevents direct downloads of that settings file.

The handler validates required fields, consent, request origin and the optional PDF CV (5 MB maximum).
It uses a honeypot and rate limits. Uploads are read from PHP's temporary upload directory and attached
to the email without creating a stored applicant record. Only expiring hashed identifiers and counters
are kept for abuse prevention, outside the document root. Messages and CVs are not written to application logs.

Run the backend tests with `php tests/test_jobs_contact.php`; tests inject a fake mail transport and
never send email. The `Deploy preview to Hetzner (/dev)` workflow has an optional `test_jobs_mail` input
for a deliberate, single delivery test without rebuilding or redeploying the site. Leave it off for normal deployments. Success means the server
accepted the test for delivery; inbox receipt still depends on the recipient mail system.
