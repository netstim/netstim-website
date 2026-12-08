<?php
/** Same-origin jobs inquiries. Deployed only to the PHP-capable Hetzner host. */
declare(strict_types=1);

const NETSTIM_JOBS_RECIPIENT = 'andreas.horn@uni-koeln.de';
const NETSTIM_JOBS_SENDER = 'website@netstim.org';
const NETSTIM_JOBS_MAX_PDF = 5242880;
const NETSTIM_JOBS_INTERESTS = [
    'postdoc' => 'Postdocs and fellows',
    'student' => 'PhD, MD and Master\'s students',
    'visitor' => 'Visiting researcher',
    'other' => 'Other inquiry',
];

function netstim_jobs_result(int $status, string $message, array $headers = []): array
{
    return ['status' => $status, 'ok' => $status >= 200 && $status < 300,
        'message' => $message, 'headers' => $headers];
}

function netstim_jobs_origin_allowed(string $origin, bool $local = false): bool
{
    if (in_array($origin, ['https://www.netstim.org', 'https://netstim.org'], true)) {
        return true;
    }
    return $local && preg_match('~^http://(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$~D', $origin) === 1;
}

/** Count Unicode code points without depending on the optional mbstring extension. */
function netstim_jobs_length(string $value): int
{
    $count = preg_match_all('/./us', $value, $unused);
    return $count === false ? -1 : $count;
}

/** Private, short-lived HMAC/IP counters only; no messages, names or CVs are saved. */
function netstim_jobs_rate_limit(string $ip, string $directory, int $now, int $maximum = 5): array
{
    if (is_link($directory) || (!is_dir($directory) && !@mkdir($directory, 0700, true))) {
        throw new RuntimeException('Rate limit storage unavailable');
    }
    if ((fileperms($directory) & 0077) !== 0) {
        throw new RuntimeException('Rate limit storage is not private');
    }
    $saltPath = $directory . '/salt';
    $new = @fopen($saltPath, 'x');
    if ($new !== false) {
        @chmod($saltPath, 0600);
        $salt = bin2hex(random_bytes(32));
        if (fwrite($new, $salt) !== strlen($salt)) {
            fclose($new);
            throw new RuntimeException('Rate limit storage unavailable');
        }
        fflush($new);
        fclose($new);
    }
    if (is_link($saltPath)) {
        throw new RuntimeException('Rate limit storage unavailable');
    }
    $salt = @file_get_contents($saltPath);
    if (!is_string($salt) || preg_match('/^[a-f0-9]{64}$/D', $salt) !== 1) {
        throw new RuntimeException('Rate limit storage unavailable');
    }
    $path = $directory . '/' . hash_hmac('sha256', $ip, $salt) . '.json';
    if (is_link($path)) {
        throw new RuntimeException('Rate limit storage unavailable');
    }
    $file = @fopen($path, 'c+');
    if ($file === false || !flock($file, LOCK_EX)) {
        if (is_resource($file)) {
            fclose($file);
        }
        throw new RuntimeException('Rate limit storage unavailable');
    }
    try {
        @chmod($path, 0600);
        $raw = stream_get_contents($file, 4096);
        $counter = $raw === '' ? ['start' => $now, 'count' => 0] : json_decode($raw, true);
        if (!is_array($counter) || !isset($counter['start'], $counter['count'])
            || !is_int($counter['start']) || !is_int($counter['count'])
            || $counter['count'] < 0) {
            throw new RuntimeException('Rate limit storage unavailable');
        }
        if ($now >= $counter['start'] + 3600) {
            $counter = ['start' => $now, 'count' => 0];
        }
        $allowed = $counter['count'] < $maximum;
        if ($allowed) {
            ++$counter['count'];
            $encoded = json_encode($counter);
            rewind($file);
            if (!ftruncate($file, 0) || fwrite($file, $encoded) !== strlen($encoded) || !fflush($file)) {
                throw new RuntimeException('Rate limit storage unavailable');
            }
            @touch($path, $now);
        }
        $retry = max(1, $counter['start'] + 3600 - $now);
    } finally {
        flock($file, LOCK_UN);
        fclose($file);
    }
    foreach (glob($directory . '/*.json') ?: [] as $old) {
        if (!is_link($old) && @filemtime($old) < $now - 7200) {
            @unlink($old);
        }
    }
    return ['allowed' => $allowed, 'retry_after' => $retry];
}

/** Fixed routing and envelope; applicant content never becomes a subject or sender. */
function netstim_jobs_build_mail(array $fields, ?string $pdf = null): array
{
    $email = $fields['email'] ?? '';
    if (!is_string($email) || strlen($email) > 254 || preg_match('/[\r\n\x00]/', $email)
        || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        throw new InvalidArgumentException('Invalid reply address');
    }
    $id = 'netstim-jobs-' . bin2hex(random_bytes(12)) . '@netstim.org';
    $text = "Jobs inquiry from the Netstim website\n\n"
        . 'Name: ' . $fields['name'] . "\n"
        . 'Email: ' . $email . "\n"
        . 'Interest: ' . (NETSTIM_JOBS_INTERESTS[$fields['interest']] ?? 'Other inquiry') . "\n\n"
        . $fields['message'] . "\n\n"
        . "The sender agreed to processing this inquiry and any attached CV.\n";
    $headers = [
        'From' => 'Netstim Website <' . NETSTIM_JOBS_SENDER . '>',
        'Reply-To' => $email,
        'MIME-Version' => '1.0',
        'Message-ID' => '<' . $id . '>',
    ];
    if ($pdf === null) {
        $headers['Content-Type'] = 'text/plain; charset=UTF-8';
        $headers['Content-Transfer-Encoding'] = 'base64';
        $body = chunk_split(base64_encode($text), 76, "\r\n");
    } else {
        $boundary = 'netstim_' . bin2hex(random_bytes(18));
        $headers['Content-Type'] = 'multipart/mixed; boundary="' . $boundary . '"';
        $body = '--' . $boundary . "\r\nContent-Type: text/plain; charset=UTF-8\r\n"
            . "Content-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($text), 76, "\r\n")
            . '--' . $boundary . "\r\nContent-Type: application/pdf; name=\"CV.pdf\"\r\n"
            . "Content-Disposition: attachment; filename=\"CV.pdf\"\r\n"
            . "Content-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($pdf), 76, "\r\n")
            . '--' . $boundary . "--\r\n";
    }
    return ['to' => NETSTIM_JOBS_RECIPIENT, 'subject' => '[Netstim] Jobs inquiry',
        'body' => $body, 'headers' => $headers, 'envelope' => '-f' . NETSTIM_JOBS_SENDER,
        'id' => $id];
}

function netstim_jobs_send_mail(array $mail): bool
{
    // Error details stay out of responses and no applicant payload is logged here.
    return @mail($mail['to'], $mail['subject'], $mail['body'], $mail['headers'], $mail['envelope']);
}

/** Injectable dependencies allow validation/MIME/rate tests without sending email. */
function netstim_jobs_handle(array $server, array $post, array $files, array $options = []): array
{
    if (($server['REQUEST_METHOD'] ?? '') !== 'POST') {
        return netstim_jobs_result(405, 'Please send your inquiry using the contact form.', ['Allow' => 'POST']);
    }
    $local = $options['cli_server'] ?? (PHP_SAPI === 'cli-server');
    if (!netstim_jobs_origin_allowed((string) ($server['HTTP_ORIGIN'] ?? ''), $local)) {
        return netstim_jobs_result(403, 'Please submit this form from the Netstim website.');
    }
    if ((int) ($server['CONTENT_LENGTH'] ?? 0) > NETSTIM_JOBS_MAX_PDF + 65536) {
        return netstim_jobs_result(413, 'Your submission is too large. A CV must be a PDF no larger than 5 MB.');
    }
    $type = strtolower(explode(';', (string) ($server['CONTENT_TYPE'] ?? ''))[0]);
    if (!in_array(trim($type), ['multipart/form-data', 'application/x-www-form-urlencoded'], true)) {
        return netstim_jobs_result(415, 'Please use the contact form to send your inquiry.');
    }
    try {
        $ip = (string) ($server['REMOTE_ADDR'] ?? 'unknown');
        $directory = $options['rate_dir'] ?? sys_get_temp_dir() . '/netstim-jobs-' . substr(hash('sha256', __DIR__), 0, 20);
        $now = $options['now'] ?? time();
        $rate = netstim_jobs_rate_limit($ip, $directory, $now);
        if ($rate['allowed']) {
            $global = netstim_jobs_rate_limit('global-contact-attempts', $directory, $now, 60);
            if (!$global['allowed']) {
                $rate = $global;
            }
        }
    } catch (Throwable $error) {
        return netstim_jobs_result(503, 'The form is temporarily unavailable. Please try again later.');
    }
    if (!$rate['allowed']) {
        return netstim_jobs_result(429, 'Too many attempts. Please try again later.',
            ['Retry-After' => (string) $rate['retry_after']]);
    }
    foreach (['name', 'email', 'interest', 'message', 'privacy', 'website'] as $field) {
        if (isset($post[$field]) && !is_string($post[$field])) {
            return netstim_jobs_result(400, 'Please check the form fields and try again.');
        }
    }
    if (trim($post['website'] ?? '') !== '') {
        return netstim_jobs_result(200, 'Your message has been submitted. Thank you for your interest in Netstim.');
    }
    $fields = [];
    foreach (['name', 'email', 'interest', 'message'] as $field) {
        $fields[$field] = trim($post[$field] ?? '');
    }
    if ($fields['name'] === '' || strlen($fields['name']) > 480
        || netstim_jobs_length($fields['name']) < 1 || netstim_jobs_length($fields['name']) > 120
        || preg_match('/[\x00-\x1f\x7f]/', $fields['name'])) {
        return netstim_jobs_result(400, 'Please enter your name (up to 120 characters).');
    }
    if (strlen($fields['email']) > 254 || preg_match('/[\r\n\x00]/', $fields['email'])
        || filter_var($fields['email'], FILTER_VALIDATE_EMAIL) === false) {
        return netstim_jobs_result(400, 'Please enter a valid email address.');
    }
    if (!array_key_exists($fields['interest'], NETSTIM_JOBS_INTERESTS)) {
        return netstim_jobs_result(400, 'Please select the type of inquiry.');
    }
    if (strlen($fields['message']) > 32000 || strpos($fields['message'], "\0") !== false) {
        return netstim_jobs_result(400, 'Please enter a message between 20 and 8,000 characters.');
    }
    $length = netstim_jobs_length($fields['message']);
    if ($length < 20 || $length > 8000) {
        return netstim_jobs_result(400, 'Please enter a message between 20 and 8,000 characters.');
    }
    if (!in_array($post['privacy'] ?? '', ['1', 'on', 'yes'], true)) {
        return netstim_jobs_result(400, 'Please agree to processing your inquiry before sending it.');
    }
    $fields['message'] = str_replace(["\r\n", "\r"], "\n", $fields['message']);
    $pdf = null;
    if (isset($files['cv']) && is_array($files['cv']) && ($files['cv']['error'] ?? null) === UPLOAD_ERR_NO_FILE) {
        unset($files['cv']);
    }
    if (isset($files['cv'])) {
        $upload = $files['cv'];
        if (!is_array($upload) || !isset($upload['error']) || $upload['error'] !== UPLOAD_ERR_OK) {
            return netstim_jobs_result(400, 'The CV could not be uploaded. Please choose a PDF no larger than 5 MB.');
        }
        $temporary = $upload['tmp_name'] ?? null;
        $verify = $options['is_uploaded_file'] ?? 'is_uploaded_file';
        if (!is_string($temporary) || !$verify($temporary)) {
            return netstim_jobs_result(400, 'The CV upload is invalid. Please select the file again.');
        }
        $size = @filesize($temporary);
        if ($size === false || $size < 5 || $size > NETSTIM_JOBS_MAX_PDF) {
            return netstim_jobs_result(400, 'A CV must be a PDF no larger than 5 MB.');
        }
        if (!class_exists('finfo')) {
            return netstim_jobs_result(503, 'CV uploads are temporarily unavailable. Please try again later.');
        }
        $info = new finfo(FILEINFO_MIME_TYPE);
        $pdf = @file_get_contents($temporary, false, null, 0, NETSTIM_JOBS_MAX_PDF + 1);
        if (!is_string($pdf) || strlen($pdf) !== $size || substr($pdf, 0, 5) !== '%PDF-'
            || $info->buffer($pdf) !== 'application/pdf') {
            return netstim_jobs_result(400, 'Please attach a valid PDF file.');
        }
    }
    try {
        $mail = netstim_jobs_build_mail($fields, $pdf);
        $send = $options['mailer'] ?? 'netstim_jobs_send_mail';
        if (!$send($mail)) {
            return netstim_jobs_result(503, 'Your message could not be sent. Please try again later.');
        }
    } catch (Throwable $error) {
        return netstim_jobs_result(503, 'Your message could not be sent. Please try again later.');
    }
    return netstim_jobs_result(200, 'Your message has been submitted. Thank you for your interest in Netstim.');
}

function netstim_jobs_respond(array $result, array $server): void
{
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    foreach ($result['headers'] as $name => $value) {
        header($name . ': ' . $value);
    }
    if (stripos((string) ($server['HTTP_ACCEPT'] ?? ''), 'application/json') !== false) {
        http_response_code($result['status']);
        header('Content-Type: application/json; charset=UTF-8');
        echo json_encode(['ok' => $result['ok'], 'message' => $result['message']], JSON_UNESCAPED_UNICODE);
        return;
    }
    if ($result['ok']) {
        header('Location: ../jobs/#message-sent', true, 303);
        return;
    }
    http_response_code($result['status']);
    header('Content-Type: text/html; charset=UTF-8');
    header("Content-Security-Policy: default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'self'");
    $message = htmlspecialchars($result['message'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>Contact Netstim</title><link rel="stylesheet" href="../css/contact-response.css">'
        . '<main><h1>Your message was not sent</h1><p>' . $message
        . '</p><p><a href="../jobs/#contact-lab">Return to the contact form</a></p></main></html>';
}

if (!defined('NETSTIM_CONTACT_LIBRARY_ONLY')) {
    if (PHP_SAPI === 'cli') {
        if (count($argv) !== 2 || $argv[1] !== '--delivery-test') {
            fwrite(STDERR, "Usage: php jobs.php --delivery-test (sends one delivery test)\n");
            exit(2);
        }
        try {
            if (!function_exists('mail') || !class_exists('finfo')
                || !is_writable(ini_get('upload_tmp_dir') ?: sys_get_temp_dir())) {
                throw new RuntimeException('Contact form runtime is unavailable');
            }
            $mail = netstim_jobs_build_mail(['name' => 'Netstim website delivery test',
                'email' => NETSTIM_JOBS_SENDER, 'interest' => 'other',
                'message' => 'This is the explicitly requested jobs-form delivery test. Please verify that it arrived.']);
            $mail['subject'] = '[Netstim] Jobs form delivery test';
            if (!netstim_jobs_send_mail($mail)) {
                fwrite(STDERR, "Delivery test was not accepted by the local mail transport.\n");
                exit(1);
            }
            fwrite(STDOUT, "Delivery test accepted by the local mail transport. Verify receipt or the mail log. Message-ID: <" . $mail['id'] . ">\n");
            exit(0);
        } catch (Throwable $error) {
            fwrite(STDERR, "Delivery test failed.\n");
            exit(1);
        }
    }
    netstim_jobs_respond(netstim_jobs_handle($_SERVER, $_POST, $_FILES), $_SERVER);
}
