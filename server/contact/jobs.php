<?php
// Replace the deployed mailer even on hosts that do not apply the Apache rule.
http_response_code(410);
header('Content-Type: text/plain; charset=UTF-8');
echo "The Jobs inquiry form is closed. No message was sent.\n";
