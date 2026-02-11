"""
Utility modules for the backend.
"""

from .aws_clients import (
    get_bedrock,
    get_polly,
    get_transcribe,
    get_translate,
    get_s3,
    get_dynamodb_table,
    get_secretsmanager,
    get_elevenlabs_api_key,
    get_anthropic_client
)

from .response import (
    make_response,
    success_response,
    error_response,
    set_runtime_context,
    clear_runtime_context
)

from .time_utils import (
    get_now,
    get_ttl,
    get_kst_date
)

from .validation import (
    validate_required,
    get_user_id,
    validate_user_id,
    validate_action_payload,
    estimate_base64_size
)

from .cache import (
    make_cache_key,
    get_tts_cache,
    get_hint_cache,
    get_summary_cache,
    SlidingWindowRateLimiter
)
