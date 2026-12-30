# Retired Jobs inquiry form

The Jobs page lists vacancies and links to external application portals. The former
`contact/jobs.php` address returns HTTP 410 (Gone) for all requests.

For Hetzner, copy `server/contact/` including dotfiles into the build's `contact/` directory.
This replaces the previous mailer with a fixed response. The directory's `.user.ini`
disables PHP parsing of submitted data and uploads. The generated root `.htaccess`
also blocks the old URL before PHP runs, even if a deployment leaves old files in place.
**Site checks** handles the production copy. The preview workflow does the same for
`/dev/`. GitHub Pages needs only the static build.

Run `php -d disable_functions=mail tests/test_jobs_contact.php` for the offline check.
After deployment, verify that `/jobs/` has no inquiry form and that an empty POST to
`/contact/jobs.php` returns 410.
