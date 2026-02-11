# Backend Upgrade Notes (2026-02-12)

This upgrade is based on the attached MVP stack/TDD direction, with focus on:
- lower latency for real-time calls
- better cost efficiency for AI/TTS calls
- safer session-end UX by decoupling heavy summary work

## What Was Implemented

### 1. Warm-cache for expensive AI/TTS paths
- Added `backend/utils/cache.py`
- Added process-local TTL caches:
  - `TTS cache`
  - `Answer hints cache`
  - `Session summary cache`
- Added deterministic key generation via `make_cache_key(...)`

### 2. TTS optimization (`handlers/tts_stt.py`)
- `handle_tts` now:
  - checks cache first
  - returns cached audio when available
  - stores successful ElevenLabs/Polly results in cache
  - returns `cached` and `latencyMs` metadata
- `handle_tts_custom_voice` now:
  - checks cache first
  - stores successful custom-voice TTS in cache
  - returns `cached` and `latencyMs`

### 3. Hint generation optimization (`handlers/chat.py`)
- `handle_generate_hints` now:
  - caches hints by `aiMessage + difficulty + recent context`
  - returns `cached` and `latencyMs`
- `handle_chat` now returns `latencyMs` metadata

### 4. Session summary decoupling (`handlers/session.py`)
- Added `deferSummary` option to `end_session`
  - if `true`, session ends immediately and summary work is deferred
  - response now includes:
    - `summaryGenerated`
    - `summaryDeferred`
    - `latencyMs`
- Added new action: `generate_session_summary`
  - runs summary generation as a separate API call
  - validates ownership and minimum turn count
  - returns generation result + latency
- Added summary cache and role normalization (`role` or `speaker`) for stable parsing

### 5. Configurable cache settings (`backend/config.py`)
- Added:
  - `TTS_CACHE_TTL_SECONDS`
  - `HINT_CACHE_TTL_SECONDS`
  - `SUMMARY_CACHE_TTL_SECONDS`
  - `CACHE_MAX_ITEMS`
  - `SUMMARY_MIN_TURNS`

## API Additions/Changes

### Existing action changed
- `end_session`
  - new request field: `deferSummary: boolean`
  - new response fields: `summaryDeferred`, `latencyMs`

### New action
- `generate_session_summary`
  - request: `sessionId`, `messages`, optional `duration`, optional `turnCount`
  - response: `summaryGenerated`, optional `skipped/reason`, `latencyMs`

## Frontend API client updates

- `src/utils/api.js`
  - `endSession(...)` now supports `options.deferSummary`
  - added `generateSessionSummary(...)`

## Validation

- Python syntax validation passed for changed backend files via:
  - `py -3 -m py_compile ...`

