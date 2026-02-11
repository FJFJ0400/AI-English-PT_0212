"""
Input validation utility functions.
"""

import json
import re
from datetime import datetime

from config import (
    MAX_AUDIO_BYTES,
    MAX_IMAGE_BYTES,
    MAX_MESSAGES_PER_REQUEST,
    MAX_MESSAGE_CHARS,
    MAX_SETTINGS_BYTES,
    MAX_TEXT_CHARS,
    MAX_TRANSLATE_TEXT_CHARS,
    MAX_USER_ID_LENGTH
)
from .response import error_response


USER_ID_PATTERN = re.compile(r'^[A-Za-z0-9._:@+-]{1,128}$')
ALLOWED_USAGE_TYPES = {'chat', 'tts', 'analyze'}

MESSAGE_ACTIONS = {
    'chat',
    'analyze',
    'generate_hints',
    'extract_user_info',
    'generate_session_summary',
    'end_session'
}

TEXT_ACTION_LIMITS = {
    'tts': MAX_TEXT_CHARS,
    'tts_custom_voice': MAX_TEXT_CHARS,
    'translate': MAX_TRANSLATE_TEXT_CHARS
}

BASE64_FIELD_LIMITS = {
    ('stt', 'audio'): MAX_AUDIO_BYTES,
    ('clone_voice', 'audio'): MAX_AUDIO_BYTES,
    ('upload_pet_image', 'image'): MAX_IMAGE_BYTES
}


def validate_required(body, *fields):
    """Validate required fields in request body."""
    missing = [f for f in fields if not body.get(f)]
    if missing:
        return error_response(
            f'{", ".join(missing)} {"is" if len(missing) == 1 else "are"} required'
        )
    return None


def get_user_id(body):
    """Return userId from body, falling back to deviceId."""
    return body.get('userId') or body.get('deviceId')


def is_valid_user_id(value):
    """Basic user id format check to block malformed identifiers."""
    if not value or not isinstance(value, str):
        return False
    if len(value) > MAX_USER_ID_LENGTH:
        return False
    return bool(USER_ID_PATTERN.match(value))


def validate_user_id(body):
    """Validate user id and return tuple(user_id, error_response_or_none)."""
    user_id = get_user_id(body)
    if not user_id:
        return None, error_response('userId or deviceId is required')
    if not is_valid_user_id(user_id):
        return None, error_response('Invalid userId/deviceId format')
    return user_id, None


def estimate_base64_size(base64_value):
    """Estimate decoded byte length from base64 string without decoding."""
    if not base64_value or not isinstance(base64_value, str):
        return 0

    raw = base64_value.split(',', 1)[1] if ',' in base64_value else base64_value
    raw = ''.join(raw.split())
    if not raw:
        return 0

    padding = 0
    if raw.endswith('=='):
        padding = 2
    elif raw.endswith('='):
        padding = 1

    return max(0, (len(raw) * 3) // 4 - padding)


def validate_action_payload(action, body):
    """Central request-shape validation before handler execution."""
    if not isinstance(body, dict):
        return error_response('Request body must be a JSON object')

    user_id = get_user_id(body)
    if user_id and not is_valid_user_id(user_id):
        return error_response('Invalid userId/deviceId format')

    settings = body.get('settings')
    if settings is not None:
        try:
            settings_size = len(json.dumps(settings, ensure_ascii=False).encode('utf-8'))
            if settings_size > MAX_SETTINGS_BYTES:
                return error_response(f'settings is too large (max {MAX_SETTINGS_BYTES} bytes)')
        except (TypeError, ValueError):
            return error_response('settings must be JSON serializable')

    if action in MESSAGE_ACTIONS:
        msg_error = _validate_messages(body.get('messages', []))
        if msg_error:
            return msg_error

    text_limit = TEXT_ACTION_LIMITS.get(action)
    if text_limit:
        text = body.get('text', '')
        if not isinstance(text, str):
            return error_response('text must be a string')
        if len(text.strip()) > text_limit:
            return error_response(f'text is too long (max {text_limit} chars)')

    for (target_action, field_name), byte_limit in BASE64_FIELD_LIMITS.items():
        if action == target_action:
            payload = body.get(field_name, '')
            size_bytes = estimate_base64_size(payload)
            if size_bytes > byte_limit:
                return error_response(f'{field_name} is too large (max {byte_limit} bytes)')

    if action == 'increment_usage':
        usage_type = body.get('usageType', 'chat')
        if usage_type not in ALLOWED_USAGE_TYPES:
            return error_response('usageType must be one of: chat, tts, analyze')

    if action in {'start_session', 'end_session', 'save_message', 'get_session_detail', 'delete_session', 'generate_session_summary'}:
        session_id = body.get('sessionId')
        if session_id is not None:
            if not isinstance(session_id, str) or len(session_id) > 128:
                return error_response('Invalid sessionId format')

    if action in {'schedule_call', 'cancel_scheduled_call'}:
        scheduled_at = body.get('scheduledAt')
        if scheduled_at is not None:
            if not isinstance(scheduled_at, str) or len(scheduled_at) > 64:
                return error_response('Invalid scheduledAt format')
            try:
                datetime.fromisoformat(scheduled_at.replace('Z', '+00:00'))
            except ValueError:
                return error_response('scheduledAt must be a valid ISO8601 datetime')

    if action == 'cancel_scheduled_call':
        schedule_id = body.get('scheduleId')
        if schedule_id is not None:
            if not isinstance(schedule_id, str) or len(schedule_id) > 128:
                return error_response('Invalid scheduleId format')

    return None


def _validate_messages(messages):
    if not isinstance(messages, list):
        return error_response('messages must be a list')

    if len(messages) > MAX_MESSAGES_PER_REQUEST:
        return error_response(f'messages can contain up to {MAX_MESSAGES_PER_REQUEST} items')

    for idx, message in enumerate(messages):
        if not isinstance(message, dict):
            return error_response(f'messages[{idx}] must be an object')

        content = message.get('content', message.get('en', ''))
        if content is None:
            content = ''
        if not isinstance(content, str):
            return error_response(f'messages[{idx}].content must be a string')
        if len(content) > MAX_MESSAGE_CHARS:
            return error_response(
                f'messages[{idx}].content is too long (max {MAX_MESSAGE_CHARS} chars)'
            )

        role = message.get('role')
        speaker = message.get('speaker')
        if role is not None and role not in {'user', 'assistant', 'system'}:
            return error_response(f'messages[{idx}].role is invalid')
        if speaker is not None and speaker not in {'user', 'ai', 'assistant'}:
            return error_response(f'messages[{idx}].speaker is invalid')

    return None
