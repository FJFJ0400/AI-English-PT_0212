"""
API response helper functions.
"""

import json

from config import CORS_HEADERS


_runtime_headers = dict(CORS_HEADERS)
_runtime_request_id = None


def set_runtime_context(headers=None, request_id=None):
    """Set request-scoped response metadata."""
    global _runtime_headers, _runtime_request_id
    if headers is not None:
        _runtime_headers = dict(headers)
    _runtime_request_id = request_id


def clear_runtime_context():
    """Reset request-scoped response metadata to defaults."""
    global _runtime_headers, _runtime_request_id
    _runtime_headers = dict(CORS_HEADERS)
    _runtime_request_id = None


def make_response(status_code, body):
    """Create API response payload."""
    headers = dict(_runtime_headers)
    if _runtime_request_id:
        headers['X-Request-Id'] = _runtime_request_id

    response_body = ''
    if body not in (None, ''):
        response_body = json.dumps(body, ensure_ascii=False)

    return {
        'statusCode': status_code,
        'headers': headers,
        'body': response_body
    }


def success_response(data):
    """Success response (200)."""
    return make_response(200, data)


def error_response(message, status_code=400, extra=None):
    """Error response."""
    payload = {'error': message}
    if extra:
        payload.update(extra)
    return make_response(status_code, payload)
