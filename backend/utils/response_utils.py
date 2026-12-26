from flask import jsonify, current_app

def api_success(data=None, message="Berhasil", status_code=200, **kwargs):
    """
    Standarisasi format respons JSON berhasil.
    Mempertahankan kunci 'success': True, 'message', dan 'data'.
    """
    payload = {
        "success": True,
        "message": message
    }
    if data is not None:
        payload["data"] = data
    if kwargs:
        payload.update(kwargs)
    return jsonify(payload), status_code


def api_error(message="Terjadi kesalahan", status_code=400, error_code=None, **kwargs):
    """
    Standarisasi format respons JSON error/gagal.
    Mempertahankan kunci 'success': False dan 'message'.
    """
    payload = {
        "success": False,
        "message": message
    }
    if error_code:
        payload["error_code"] = error_code
    if kwargs:
        payload.update(kwargs)
    return jsonify(payload), status_code


def api_internal_error(exc, message="Terjadi kesalahan internal pada server. Silakan coba beberapa saat lagi.", status_code=500):
    """
    Mencatat detail exception secara internal di log server tanpa membocorkan str(exc) ke klien (AUD-14).
    """
    try:
        current_app.logger.error("Unhandled route exception: %s", exc, exc_info=True)
    except Exception:
        pass
    return jsonify({
        "success": False,
        "message": message
    }), status_code

