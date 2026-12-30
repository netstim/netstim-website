<?php
/** Offline check for old clients and direct submissions. */
declare(strict_types=1);

foreach (['GET', 'POST'] as $method) {
    $_SERVER['REQUEST_METHOD'] = $method;
    $_SERVER['HTTP_ORIGIN'] = 'https://www.netstim.org';
    $_SERVER['CONTENT_TYPE'] = 'application/x-www-form-urlencoded';
    $_POST = $method === 'POST' ? [
        'name' => 'Test Applicant', 'email' => 'applicant@example.org', 'interest' => 'student',
        'message' => 'I would like to discuss a thesis project.', 'privacy' => '1',
    ] : [];
    http_response_code(200);
    ob_start();
    require __DIR__ . '/../server/contact/jobs.php';
    $response = ob_get_clean();
    if (http_response_code() !== 410 || strpos($response, 'No message was sent.') === false) {
        throw new RuntimeException("The Jobs endpoint must reject $method with HTTP 410.");
    }
}
echo "Jobs endpoint rejects GET and POST with HTTP 410.\n";
