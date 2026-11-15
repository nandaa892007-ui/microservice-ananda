<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Endpoint order-service tidak memakai awalan /api, sehingga path-nya
    | perlu didaftarkan secara eksplisit agar dapat diakses dari browser
    | (aplikasi ecommerce-ui).
    |
    */

    'paths' => ['orders', 'orders/*', 'health'],

    'allowed_methods' => ['*'],

    'allowed_origins' => ['*'],

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,

];
