<?php
/** Offline tests: php tests/test_jobs_contact.php (no mail, network or permanent uploads). */
declare(strict_types=1);
define('NETSTIM_CONTACT_LIBRARY_ONLY', true);
require __DIR__ . '/../server/contact/jobs.php';

function check($condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

$root = sys_get_temp_dir() . '/netstim-contact-tests-' . bin2hex(random_bytes(8));
mkdir($root, 0700);
$server = ['REQUEST_METHOD' => 'POST', 'HTTP_ORIGIN' => 'https://www.netstim.org',
    'CONTENT_TYPE' => 'multipart/form-data; boundary=test', 'CONTENT_LENGTH' => '1024',
    'REMOTE_ADDR' => '192.0.2.123'];
$post = ['name' => 'A Test Applicant', 'email' => 'applicant@example.org', 'interest' => 'student',
    'message' => 'I would like to discuss a thesis project.', 'privacy' => '1', 'website' => ''];
$sent = [];
$number = 0;
$options = function () use (&$number, &$sent, $root): array {
    return ['rate_dir' => $root . '/case-' . ++$number, 'now' => 1800000000,
        'mailer' => function (array $mail) use (&$sent): bool { $sent[] = $mail; return true; }];
};

try {
    $result = netstim_jobs_handle($server, $post, [], $options());
    check($result['status'] === 200 && count($sent) === 1, 'Valid inquiry must send exactly once');
    $mail = $sent[0];
    check($mail['to'] === NETSTIM_JOBS_RECIPIENT, 'Recipient must be fixed');
    check($mail['headers']['From'] === 'Netstim Website <website@netstim.org>', 'From must be fixed');
    check($mail['headers']['Reply-To'] === $post['email'], 'Reply-To must use validated email');
    check($mail['subject'] === '[Netstim] Jobs inquiry' && $mail['envelope'] === '-fwebsite@netstim.org', 'Subject/envelope must be fixed');
    check(strpos(base64_decode($mail['body']), $post['message']) !== false, 'Text body must preserve message');

    foreach (['GET', 'HEAD', 'PUT'] as $method) {
        $request = $server; $request['REQUEST_METHOD'] = $method;
        check(netstim_jobs_handle($request, $post, [], $options())['status'] === 405, 'Only POST is allowed');
    }
    foreach (['', 'https://evil.example', 'https://netstim.org.evil.example', 'http://www.netstim.org', 'http://localhost:8000'] as $origin) {
        $request = $server; $request['HTTP_ORIGIN'] = $origin;
        check(netstim_jobs_handle($request, $post, [], $options())['status'] === 403, 'Invalid origin must fail');
    }
    check(netstim_jobs_origin_allowed('http://127.0.0.1:8000', true), 'Local PHP server test origin should work');
    check(!netstim_jobs_origin_allowed('http://127.0.0.1.evil.example', true), 'Lookalike local origin must fail');

    foreach (['name' => '', 'email' => "victim@example.org\r\nBcc: other@example.org", 'interest' => 'arbitrary',
        'message' => '', 'privacy' => '', 'website' => ['array']] as $field => $value) {
        $bad = $post; $bad[$field] = $value;
        check(netstim_jobs_handle($server, $bad, [], $options())['status'] === 400, 'Invalid ' . $field . ' must fail');
    }
    foreach ([19 => 400, 20 => 200, 8000 => 200, 8001 => 400] as $length => $status) {
        $unicode = $post; $unicode['message'] = str_repeat('é', $length);
        check(netstim_jobs_handle($server, $unicode, [], $options())['status'] === $status, 'Message limits must count Unicode characters');
    }
    foreach ([120 => 200, 121 => 400] as $length => $status) {
        $unicode = $post; $unicode['name'] = str_repeat('é', $length);
        check(netstim_jobs_handle($server, $unicode, [], $options())['status'] === $status, 'Name limit must count Unicode characters');
    }
    $invalidUtf8 = $post; $invalidUtf8['message'] = str_repeat('x', 30) . "\xC3\x28";
    check(netstim_jobs_handle($server, $invalidUtf8, [], $options())['status'] === 400, 'Invalid UTF-8 must fail');
    $extra = $post; $extra['to'] = 'attacker@example.org'; $extra['subject'] = 'attacker subject';
    check(netstim_jobs_handle($server, $extra, [], $options())['ok'], 'Extra fields cannot control routing');
    check(end($sent)['to'] === NETSTIM_JOBS_RECIPIENT && end($sent)['subject'] === '[Netstim] Jobs inquiry', 'User routing must be ignored');
    $before = count($sent); $bot = $post; $bot['website'] = 'spam';
    check(netstim_jobs_handle($server, $bot, [], $options())['ok'] && count($sent) === $before, 'Honeypot must not send');
    $failed = $options(); $failed['mailer'] = function (): bool { return false; };
    check(netstim_jobs_handle($server, $post, [], $failed)['status'] === 503, 'Mail failure cannot report success');

    $limited = $options();
    for ($i = 0; $i < 5; ++$i) {
        check(netstim_jobs_handle($server, $post, [], $limited)['ok'], 'First five attempts should be allowed');
    }
    $blocked = netstim_jobs_handle($server, $post, [], $limited);
    check($blocked['status'] === 429 && $blocked['headers']['Retry-After'] === '3600', 'Sixth attempt must be rate limited');
    $limited['now'] += 3600;
    check(netstim_jobs_handle($server, $post, [], $limited)['ok'], 'Expired counter must reset');
    $stored = file_get_contents(glob($limited['rate_dir'] . '/*.json')[0]);
    check(strpos($stored, $server['REMOTE_ADDR']) === false && strpos($stored, $post['email']) === false, 'Rate storage must contain no raw IP/applicant data');
    $old = $limited['rate_dir'] . '/' . str_repeat('a', 64) . '.json';
    file_put_contents($old, '{}'); touch($old, $limited['now'] - 7201);
    netstim_jobs_handle($server, $post, [], $limited);
    check(!file_exists($old), 'Expired counters must be cleaned');
    $globalDirectory = $root . '/global-test';
    for ($i = 0; $i < 60; ++$i) {
        check(netstim_jobs_rate_limit('global-contact-attempts', $globalDirectory, 1800000000, 60)['allowed'], 'Global first sixty attempts should work');
    }
    check(!netstim_jobs_rate_limit('global-contact-attempts', $globalDirectory, 1800000000, 60)['allowed'], 'Global sixty-first attempt must fail');

    $pdf = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n";
    $pdfPath = $root . '/upload.pdf'; file_put_contents($pdfPath, $pdf);
    $upload = ['cv' => ['error' => UPLOAD_ERR_OK, 'tmp_name' => $pdfPath, 'name' => "bad\r\nfilename.pdf", 'size' => strlen($pdf)]];
    $uploadOptions = $options(); $uploadOptions['is_uploaded_file'] = function (string $path): bool { return is_file($path); };
    check(netstim_jobs_handle($server, $post, $upload, $uploadOptions)['ok'], 'Valid PDF must send');
    $attached = end($sent);
    check(strpos($attached['headers']['Content-Type'], 'multipart/mixed;') === 0, 'Attachment must use multipart MIME');
    check(strpos($attached['body'], 'filename="CV.pdf"') !== false && strpos($attached['body'], 'filename="bad') === false, 'Attachment name must be fixed');
    check(strpos(str_replace("\r\n", '', $attached['body']), base64_encode($pdf)) !== false, 'PDF bytes must be attached');
    check(file_get_contents($pdfPath) === $pdf, 'Handler must not move or persist uploaded file');
    $unverified = $options();
    check(netstim_jobs_handle($server, $post, $upload, $unverified)['status'] === 400, 'Non-upload paths must fail without test override');
    file_put_contents($pdfPath, '<html>not a PDF</html>');
    $uploadOptions = $options(); $uploadOptions['is_uploaded_file'] = function (): bool { return true; };
    check(netstim_jobs_handle($server, $post, $upload, $uploadOptions)['status'] === 400, 'Non-PDF bytes must fail');
    file_put_contents($pdfPath, '%PDF-' . str_repeat('a', NETSTIM_JOBS_MAX_PDF));
    $oversized = $options(); $oversized['is_uploaded_file'] = function (): bool { return true; };
    check(netstim_jobs_handle($server, $post, $upload, $oversized)['status'] === 400, 'Oversized PDF must fail');
    $request = $server; $request['CONTENT_LENGTH'] = (string) (NETSTIM_JOBS_MAX_PDF + 65537);
    check(netstim_jobs_handle($request, $post, [], $options())['status'] === 413, 'Oversized request must fail early');

    ob_start(); netstim_jobs_respond(netstim_jobs_result(400, '<unsafe>'), ['HTTP_ACCEPT' => 'application/json']);
    $json = json_decode(ob_get_clean(), true);
    check($json['ok'] === false && $json['message'] === '<unsafe>', 'JSON response must retain structured error');
    ob_start(); netstim_jobs_respond(netstim_jobs_result(400, '<unsafe>'), []);
    $html = ob_get_clean();
    check(strpos($html, '&lt;unsafe&gt;') !== false && strpos($html, '<unsafe>') === false, 'HTML errors must be escaped');
    check(strpos($html, '../jobs/#contact-lab') !== false, 'Non-JS errors need a form backlink');
    echo "Jobs contact tests passed (validation, routing, rate limits, MIME and response safety).\n";
} finally {
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($files as $file) {
        $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
    }
    rmdir($root);
}
