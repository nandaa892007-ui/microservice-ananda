<?php

// bootstrap/app.php
// Titik konfigurasi utama aplikasi Laravel: route, middleware, dan penanganan error.

use App\Http\Middleware\AssignRequestId;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__ . '/../routes/api.php',
        apiPrefix: '', // endpoint tanpa awalan /api
        commands: __DIR__ . '/../routes/console.php',
        health: '/up', // endpoint /health sudah didefinisikan oleh HealthController di routes/api.php
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Paling depan, supaya semua yang berjalan sesudahnya sudah punya request ID.
        $middleware->prepend(AssignRequestId::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Semua error yang lolos dari controller (validasi, 404 route, 500) dibalas JSON, bukan HTML.
        $exceptions->shouldRenderJsonWhen(fn (Request $request, Throwable $e) => true);
    })
    ->create();