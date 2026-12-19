# app/__init__.py
# Pabrik aplikasi (application factory): merakit Flask app, koneksi database, routes,
# dan penanganan error umum dalam satu fungsi create_app().

from dotenv import load_dotenv
from flask import Flask, jsonify
from app.database import init_db
from app.observability import install
from app.routes.review_routes import review_bp
from flask_cors import CORS


def create_app():
    # .env dibaca lebih dulu supaya FLASK_DEBUG sudah terbaca saat Flask dibuat.
    load_dotenv()

    app = Flask(__name__)
    CORS(app, expose_headers=["X-Request-Id"])

    init_db()

    app.register_blueprint(review_bp)

    # Endpoint cek hidup, dipakai juga untuk healthcheck nanti.
    @app.get("/health")
    def health():
        return jsonify({"status": "ok", "service": "review-service"})

    # Pasang observability setelah /health terdaftar agar tidak bentrok nama endpoint Flask.
    install(app, "review-service")

    # Flask membalas 404 dan 405 dengan halaman HTML. Kita ubah jadi JSON seperti service lain.
    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({"message": "Endpoint tidak ditemukan"}), 404

    @app.errorhandler(405)
    def method_not_allowed(_error):
        return jsonify({"message": "Method tidak diizinkan untuk endpoint ini"}), 405

    return app
