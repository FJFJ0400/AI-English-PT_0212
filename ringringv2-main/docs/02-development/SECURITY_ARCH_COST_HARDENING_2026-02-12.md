# Security, Architecture, Cost Hardening (2026-02-12)

## Summary
This update hardens backend operation across three areas:

- Security: stricter request validation, optional API key auth, origin-aware CORS.
- Architecture: request-scoped response context (`X-Request-Id`), centralized validation and cost guards.
- Cost control: process-local rate limiting and server-side daily usage quota reservation for expensive actions.

## Implemented Changes

1. API entrypoint hardening (`backend/lambda_function.py`)
- Request body max size enforcement (`MAX_REQUEST_BODY_BYTES`).
- Safe body decoding for base64 and JSON parsing.
- Action whitelist validation using `ACTION_HANDLERS`.
- Request-scoped CORS + `X-Request-Id` headers.
- Optional API key auth via `BACKEND_API_KEY`.
- Global and per-action sliding-window rate limiting.
- Daily usage quota enforcement (toggleable) before costly handlers.

2. Shared config controls (`backend/config.py`)
- Environment-variable-driven settings for CORS, limits, quotas, and rate limits.
- Secret IDs externalized:
  - `ELEVENLABS_API_KEY_SECRET_ID`
  - `ANTHROPIC_API_KEY_SECRET_ID`

3. Input validation centralization (`backend/utils/validation.py`)
- User/device ID format and length checks.
- Message list count/content limits.
- Text and base64 payload size checks.
- Schedule/session ID format checks.
- Safe usage type whitelist.

4. Rate limit utility (`backend/utils/cache.py`)
- Added `SlidingWindowRateLimiter`.

5. Usage quota guard (`backend/utils/usage_guard.py`)
- Cost-sensitive actions are atomically counted in DynamoDB with daily caps.
- Returns HTTP `429` on quota exceed.

6. AWS client resiliency (`backend/utils/aws_clients.py`)
- Unified retry/timeout/pool configuration.
- Bedrock gets longer read timeout.
- Secret value extraction normalized for string/binary forms.

7. Handler-level safety improvements
- `chat.py`: uses recent messages only for chat/analyze to reduce token and latency.
- `tts_stt.py`: TTS text length guard, STT/clone voice payload size guard, voice name validation.
- `pet.py`: image size guard.
- `usage.py`: limits sourced from config constants.

## New/Updated Environment Variables

### Security
- `ALLOWED_ORIGINS` (comma-separated)
- `BACKEND_API_KEY` (optional; if empty, disabled)
- `MAX_REQUEST_BODY_BYTES`

### Payload limits
- `MAX_MESSAGES_PER_REQUEST`
- `MAX_MESSAGE_CHARS`
- `MAX_TEXT_CHARS`
- `MAX_TRANSLATE_TEXT_CHARS`
- `MAX_AUDIO_BYTES`
- `MAX_IMAGE_BYTES`
- `MAX_SETTINGS_BYTES`
- `MAX_USER_ID_LENGTH`

### Rate limits
- `GLOBAL_RATE_LIMIT_REQUESTS`
- `GLOBAL_RATE_LIMIT_WINDOW_SECONDS`
- `RATE_LIMIT_KEY_MAX_ITEMS`
- `RL_CHAT_PER_WINDOW`
- `RL_TTS_PER_WINDOW`
- `RL_TTS_CUSTOM_PER_WINDOW`
- `RL_STT_PER_WINDOW`
- `RL_ANALYZE_PER_WINDOW`
- `RL_TRANSLATE_PER_WINDOW`
- `RL_EXTRACT_INFO_PER_WINDOW`
- `RL_HINTS_PER_WINDOW`
- `RL_CLONE_VOICE_PER_WINDOW`

### Daily quotas
- `ENFORCE_DAILY_USAGE_LIMITS` (`true`/`false`)
- `DAILY_CHAT_LIMIT`
- `DAILY_TTS_LIMIT`
- `DAILY_ANALYZE_LIMIT`

### Secret names
- `ELEVENLABS_API_KEY_SECRET_ID`
- `ANTHROPIC_API_KEY_SECRET_ID`

## Recommended Production Baseline

- Set `ALLOWED_ORIGINS` to exact frontend domains (no wildcard).
- Keep `ENFORCE_DAILY_USAGE_LIMITS=true` for free-tier traffic.
- Tune `RL_*` and `DAILY_*` with CloudWatch metrics after one week.
- Keep `MAX_REQUEST_BODY_BYTES` low unless mobile upload needs increase.

## Validation Done

- `py -3 -m compileall ringringv2-main/backend`
- `py -3 -m py_compile ringringv2-main/backend/lambda_function.py ringringv2-main/backend/utils/usage_guard.py ringringv2-main/backend/utils/validation.py`
- `npm run build` (frontend)

All checks passed.
