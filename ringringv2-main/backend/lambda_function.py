"""
Ringle AI English Learning Backend Lambda entrypoint.
"""

import base64
import json
import uuid

from config import (
    ACTION_RATE_LIMITS,
    BACKEND_API_KEY,
    ENFORCE_DAILY_USAGE_LIMITS,
    GLOBAL_RATE_LIMIT_REQUESTS,
    GLOBAL_RATE_LIMIT_WINDOW_SECONDS,
    MAX_REQUEST_BODY_BYTES,
    RATE_LIMIT_KEY_MAX_ITEMS,
    get_cors_headers
)
from handlers import ACTION_HANDLERS
from utils.cache import SlidingWindowRateLimiter
from utils.response import (
    clear_runtime_context,
    error_response,
    make_response,
    set_runtime_context
)
from utils.validation import get_user_id, validate_action_payload
from utils.usage_guard import enforce_usage_quota


_GLOBAL_RATE_LIMITER = SlidingWindowRateLimiter(
    max_requests=GLOBAL_RATE_LIMIT_REQUESTS,
    window_seconds=GLOBAL_RATE_LIMIT_WINDOW_SECONDS,
    max_keys=RATE_LIMIT_KEY_MAX_ITEMS
)

_ACTION_LIMITERS = {
    action: SlidingWindowRateLimiter(
        max_requests=limits['max_requests'],
        window_seconds=limits['window_seconds'],
        max_keys=RATE_LIMIT_KEY_MAX_ITEMS
    )
    for action, limits in ACTION_RATE_LIMITS.items()
}


def _normalize_headers(event):
    headers = event.get('headers') or {}
    normalized = {}
    if isinstance(headers, dict):
        for key, value in headers.items():
            if isinstance(key, str):
                normalized[key.lower()] = value
    return normalized


def _resolve_request_id(event, context):
    headers = _normalize_headers(event)
    incoming = headers.get('x-request-id')
    if incoming and isinstance(incoming, str):
        return incoming[:128]

    if context and getattr(context, 'aws_request_id', None):
        return str(context.aws_request_id)

    return str(uuid.uuid4())


def _extract_raw_body(event):
    body = event.get('body')
    if body is None:
        return '{}'

    if isinstance(body, dict):
        return json.dumps(body, ensure_ascii=False)

    if not isinstance(body, str):
        return str(body)

    if event.get('isBase64Encoded'):
        try:
            decoded = base64.b64decode(body)
            return decoded.decode('utf-8')
        except Exception as exc:
            raise ValueError('Invalid base64 encoded request body') from exc

    return body


def _body_size_bytes(raw_body):
    if raw_body is None:
        return 0
    if isinstance(raw_body, bytes):
        return len(raw_body)
    return len(str(raw_body).encode('utf-8'))


def _source_key(event, body):
    user_id = get_user_id(body)
    if user_id:
        return f'user:{user_id}'

    headers = _normalize_headers(event)
    forwarded_for = headers.get('x-forwarded-for')
    if isinstance(forwarded_for, str) and forwarded_for.strip():
        source_ip = forwarded_for.split(',')[0].strip()
        if source_ip:
            return f'ip:{source_ip}'

    request_context = event.get('requestContext') or {}
    identity = request_context.get('identity') or {}
    source_ip = identity.get('sourceIp')
    if source_ip:
        return f'ip:{source_ip}'

    return 'anonymous'


def _is_api_key_valid(headers, body):
    if not BACKEND_API_KEY:
        return True

    header_key = headers.get('x-api-key')
    body_key = body.get('apiKey') if isinstance(body, dict) else None
    return header_key == BACKEND_API_KEY or body_key == BACKEND_API_KEY


def _apply_rate_limit(action, source_key):
    allowed, retry_after = _GLOBAL_RATE_LIMITER.allow(source_key)
    if not allowed:
        return error_response(
            'Too many requests. Please retry later.',
            429,
            extra={'retryAfter': retry_after}
        )

    limiter = _ACTION_LIMITERS.get(action)
    if limiter:
        allowed, retry_after = limiter.allow(f'{action}:{source_key}')
        if not allowed:
            return error_response(
                f'Rate limit exceeded for action: {action}',
                429,
                extra={'retryAfter': retry_after}
            )

    return None


def lambda_handler(event, context):
    """Main Lambda handler for all backend actions."""
    headers = _normalize_headers(event)
    request_id = _resolve_request_id(event, context)
    set_runtime_context(headers=get_cors_headers(headers.get('origin')), request_id=request_id)

    try:
        if event.get('httpMethod') == 'OPTIONS':
            return make_response(200, '')

        try:
            raw_body = _extract_raw_body(event)
        except ValueError as exc:
            return error_response(str(exc), 400)

        if _body_size_bytes(raw_body) > MAX_REQUEST_BODY_BYTES:
            return error_response(
                f'Request body too large (max {MAX_REQUEST_BODY_BYTES} bytes)',
                413
            )

        body = json.loads(raw_body or '{}')

        if not _is_api_key_valid(headers, body):
            return error_response('Unauthorized', 401)

        action = body.get('action', 'chat')
        handler = ACTION_HANDLERS.get(action)
        if handler is None:
            return error_response(f'Invalid action: {action}')

        validation_error = validate_action_payload(action, body)
        if validation_error:
            return validation_error

        source_key = _source_key(event, body)
        rate_limit_error = _apply_rate_limit(action, source_key)
        if rate_limit_error:
            return rate_limit_error

        if ENFORCE_DAILY_USAGE_LIMITS:
            usage_error = enforce_usage_quota(action, body)
            if usage_error:
                return usage_error

        return handler(body)

    except json.JSONDecodeError as exc:
        print(f'[{request_id}] JSON parse error: {exc}')
        return error_response('Invalid JSON in request body', 400)

    except Exception as exc:
        print(f'[{request_id}] Lambda handler error: {exc}')
        return error_response('Internal server error', 500)

    finally:
        clear_runtime_context()


if __name__ == '__main__':
    test_event = {
        'httpMethod': 'POST',
        'body': json.dumps({
            'action': 'chat',
            'messages': [{'role': 'user', 'content': 'Hello!'}],
            'settings': {'accent': 'us', 'level': 'intermediate', 'topic': 'daily'}
        })
    }

    print(json.dumps(lambda_handler(test_event, None), indent=2, ensure_ascii=False))
