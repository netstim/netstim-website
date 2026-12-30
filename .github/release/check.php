<?php
$root = realpath('.');
$home = realpath(getenv('HOME'));
function check($ok, $what) {
    if (!$ok) {echo "Failed check $what\n"; exit(1);}
}
check($root && $home && $root !== $home && is_file('dev/.htaccess') && is_file('dev/index.html'), 'site layout');
check(strpos(file_get_contents('dev/.htaccess'), 'AuthType Basic') !== false, 'protected preview');
check(strpos(file_get_contents('dev/index.html'), 'The Adaptive Times') !== false, 'preview title');
check(strpos(file_get_contents('dev/jobs/index.html'), 'data-jobs-form') === false, 'preview form removed');
echo "Preview site confirmed\n";
$targets = [
    'index.html' => '02f2a7a61aed36af4d1c48b76a9d4ad233d43924661d7d6fb294f52c183d4fd8',
    'jobs/index.html' => 'f066446b8c9a15b6555c8ce1d4d52b07f9c39027419022a496d8743f56e14f7c',
    'story/index.html' => 'e8f45423690af44b0cd0dd3e1acf99b524a70a1ae6413fed36be3c2c41bcffdd',
    'privacy/index.html' => '600265869471b03fc31f5fc6017c7bb0be52e182ec7b91de935ff726cedcaa0a',
    'search-index.json' => '3b56446b47a967329a4b4e9008c7b686f97c6db58f89e17672159e70801d1341',
    'contact/jobs.php' => 'a2cb5b00169abd67d753ab03b15061fb1e52d9c992fe54ceeb9c0c560d731e3c'
];
foreach($targets as $name => $digest) {
    check(is_file($name) && !is_link($name) && hash_file('sha256',$name) === $digest, "production match $name");
}
echo "All five public pages and original mailer match.\n";
check(is_file('.htaccess') && !is_link('.htaccess') && strpos(file_get_contents('.htaccess'),'https://www.netstim.org')!==false, 'production .htaccess');
echo 'Production .htaccess digest ',hash_file('sha256','.htaccess'),"\n";
echo 'Web path under home public_html ',(strpos($root.'/',$home.'/public_html/')===0?'yes':'no'),"\n";
echo 'Production in own subdirectory ',(basename($root)==='public_html'?'no':'yes'),"\n";
echo 'Can write backup under home ',is_writable($home)?'yes':'no',"\n";
echo 'Space available in MiB ', floor(disk_free_space($home)/1048576),"\n";
echo 'Can write production ', is_writable('.') && is_writable('contact') ?'yes':'no',"\n";
echo 'PHP ',PHP_VERSION,"\n";
