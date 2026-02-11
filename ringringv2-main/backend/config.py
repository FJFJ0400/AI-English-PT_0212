"""
Configuration and constants for the backend.
"""

import os


def _env_int(name, default):
    try:
        return int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return int(default)


# AWS core resources
AWS_REGION = os.getenv('AWS_REGION', 'us-east-1')
S3_BUCKET = os.getenv('S3_BUCKET', 'eng-learning-audio')
DYNAMODB_TABLE = os.getenv('DYNAMODB_TABLE', 'eng-learning-conversations')
TTL_DAYS = _env_int('TTL_DAYS', 90)

# LLM model settings
CLAUDE_MODEL = os.getenv('CLAUDE_MODEL', 'anthropic.claude-3-haiku-20240307-v1:0')

# CORS settings
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv('ALLOWED_ORIGINS', '').split(',')
    if origin.strip()
]
BASE_CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Api-Key, X-Request-Id',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
}


def get_cors_headers(request_origin=None):
    headers = dict(BASE_CORS_HEADERS)
    if ALLOWED_ORIGINS:
        if request_origin in ALLOWED_ORIGINS:
            headers['Access-Control-Allow-Origin'] = request_origin
        else:
            headers['Access-Control-Allow-Origin'] = ALLOWED_ORIGINS[0]
        headers['Vary'] = 'Origin'
    return headers


CORS_HEADERS = get_cors_headers()

# Optional API key auth for backend entrypoint.
# If empty, API key auth is disabled.
BACKEND_API_KEY = os.getenv('BACKEND_API_KEY', '').strip()
ELEVENLABS_API_KEY_SECRET_ID = os.getenv('ELEVENLABS_API_KEY_SECRET_ID', 'ElevenLabs/ApiKey')
ANTHROPIC_API_KEY_SECRET_ID = os.getenv('ANTHROPIC_API_KEY_SECRET_ID', 'Anthropic/ApiKey')

# Input safety limits
MAX_REQUEST_BODY_BYTES = _env_int('MAX_REQUEST_BODY_BYTES', 512 * 1024)
MAX_MESSAGES_PER_REQUEST = _env_int('MAX_MESSAGES_PER_REQUEST', 30)
MAX_MESSAGE_CHARS = _env_int('MAX_MESSAGE_CHARS', 1200)
MAX_TEXT_CHARS = _env_int('MAX_TEXT_CHARS', 600)
MAX_TRANSLATE_TEXT_CHARS = _env_int('MAX_TRANSLATE_TEXT_CHARS', 2000)
MAX_AUDIO_BYTES = _env_int('MAX_AUDIO_BYTES', 8 * 1024 * 1024)
MAX_IMAGE_BYTES = _env_int('MAX_IMAGE_BYTES', 4 * 1024 * 1024)
MAX_USER_ID_LENGTH = _env_int('MAX_USER_ID_LENGTH', 128)
MAX_SETTINGS_BYTES = _env_int('MAX_SETTINGS_BYTES', 16 * 1024)

# TTS settings
POLLY_VOICES = {
    'us': {'male': 'Matthew', 'female': 'Joanna'},
    'uk': {'male': 'Brian', 'female': 'Amy'},
    'au': {'male': 'Russell', 'female': 'Nicole'},
    'in': {'male': 'Aditi', 'female': 'Aditi'}
}
DEFAULT_SPEECH_RATE = 'medium'

# Cache settings (process-local warm Lambda optimization)
TTS_CACHE_TTL_SECONDS = _env_int('TTS_CACHE_TTL_SECONDS', 60 * 60)
HINT_CACHE_TTL_SECONDS = _env_int('HINT_CACHE_TTL_SECONDS', 5 * 60)
SUMMARY_CACHE_TTL_SECONDS = _env_int('SUMMARY_CACHE_TTL_SECONDS', 30 * 60)
CACHE_MAX_ITEMS = _env_int('CACHE_MAX_ITEMS', 64)

# Session summary generation
SUMMARY_MIN_TURNS = _env_int('SUMMARY_MIN_TURNS', 4)

# Request-rate controls (best effort, process-local)
GLOBAL_RATE_LIMIT_REQUESTS = _env_int('GLOBAL_RATE_LIMIT_REQUESTS', 120)
GLOBAL_RATE_LIMIT_WINDOW_SECONDS = _env_int('GLOBAL_RATE_LIMIT_WINDOW_SECONDS', 60)
RATE_LIMIT_KEY_MAX_ITEMS = _env_int('RATE_LIMIT_KEY_MAX_ITEMS', 2000)

ACTION_RATE_LIMITS = {
    'chat': {'max_requests': _env_int('RL_CHAT_PER_WINDOW', 20), 'window_seconds': 60},
    'tts': {'max_requests': _env_int('RL_TTS_PER_WINDOW', 40), 'window_seconds': 60},
    'tts_custom_voice': {'max_requests': _env_int('RL_TTS_CUSTOM_PER_WINDOW', 30), 'window_seconds': 60},
    'stt': {'max_requests': _env_int('RL_STT_PER_WINDOW', 20), 'window_seconds': 60},
    'analyze': {'max_requests': _env_int('RL_ANALYZE_PER_WINDOW', 8), 'window_seconds': 60},
    'translate': {'max_requests': _env_int('RL_TRANSLATE_PER_WINDOW', 50), 'window_seconds': 60},
    'extract_user_info': {'max_requests': _env_int('RL_EXTRACT_INFO_PER_WINDOW', 6), 'window_seconds': 60},
    'generate_hints': {'max_requests': _env_int('RL_HINTS_PER_WINDOW', 30), 'window_seconds': 60},
    'clone_voice': {'max_requests': _env_int('RL_CLONE_VOICE_PER_WINDOW', 2), 'window_seconds': 600}
}

# Daily usage limits (for free tier UX and cost guardrails)
DAILY_CHAT_LIMIT = _env_int('DAILY_CHAT_LIMIT', 50)
DAILY_TTS_LIMIT = _env_int('DAILY_TTS_LIMIT', 100)
DAILY_ANALYZE_LIMIT = _env_int('DAILY_ANALYZE_LIMIT', 10)
ENFORCE_DAILY_USAGE_LIMITS = os.getenv('ENFORCE_DAILY_USAGE_LIMITS', 'true').lower() in {'1', 'true', 'yes', 'on'}
