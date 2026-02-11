# Phase 18: Backend Code Refactoring & Audio Cleanup

**Timeline:** 2026-02-11
**Status:** ✅ Completed
**Impact:** 코드 유지보수성 향상 및 팀 협업 효율화

---

## Overview

이 Phase에서는 두 가지 핵심 작업을 수행했습니다:

1. **백엔드 코드 리팩토링** - 2,499줄 단일 파일을 22개 모듈로 분리
2. **오디오 정리 버그 수정** - 전화 종료 시 음성이 계속 재생되는 문제 해결

### 리팩토링 목표

- 팀원들이 쉽게 유지보수할 수 있는 구조
- 기능별 모듈 분리로 코드 충돌 최소화
- Lambda 배포 호환성 유지

---

## 1. 백엔드 코드 리팩토링

### Before vs After

| 항목 | Before | After |
|------|--------|-------|
| 파일 수 | 1개 | 22개 |
| 메인 파일 크기 | 2,499줄 | 88줄 |
| 가장 큰 핸들러 | - | 483줄 (chat.py) |
| 코드 탐색 시간 | 높음 | 낮음 |
| 협업 충돌 가능성 | 높음 | 낮음 |

### 새로운 디렉토리 구조

```
backend/
├── lambda_function.py          # 메인 진입점 (88줄) - 라우팅만 담당
├── lambda_function_backup.py   # 원본 백업 (2,499줄)
├── config.py                   # 설정 및 상수 (37줄)
├── handlers/                   # API 핸들러 (기능별 분리)
│   ├── __init__.py             # ACTION_HANDLERS 매핑 (88줄)
│   ├── chat.py                 # AI 대화/분석 (483줄)
│   ├── tts_stt.py              # 음성 처리 (392줄)
│   ├── session.py              # 세션 관리 (288줄)
│   ├── settings.py             # 사용자 설정 (67줄)
│   ├── memory.py               # 사용자 메모리 (197줄)
│   ├── pet.py                  # 펫 관리 (175줄)
│   ├── tutor.py                # 커스텀 튜터 (148줄)
│   ├── scenario.py             # 대화 시나리오 (126줄)
│   ├── schedule.py             # 전화 예약 (121줄)
│   └── usage.py                # 사용량 관리 (98줄)
├── utils/                      # 공통 유틸리티
│   ├── __init__.py             # 모듈 export
│   ├── aws_clients.py          # AWS 클라이언트 (78줄)
│   ├── response.py             # API 응답 헬퍼 (26줄)
│   ├── time_utils.py           # 시간 유틸 (32줄)
│   └── validation.py           # 입력 검증 (38줄)
└── prompts/                    # AI 프롬프트
    ├── __init__.py             # 모듈 export
    ├── system.py               # 시스템 프롬프트 (60줄)
    ├── analysis.py             # 분석 프롬프트 (96줄)
    └── correction.py           # 교정 프롬프트 (264줄)
```

### 핵심 파일 설명

#### lambda_function.py (Entry Point)

```python
"""
Ringle AI English Learning Backend
메인 Lambda 핸들러 - 라우팅만 담당
"""
import json
from utils.response import make_response, error_response
from handlers import ACTION_HANDLERS

def lambda_handler(event, context):
    if event.get('httpMethod') == 'OPTIONS':
        return make_response(200, '')

    try:
        body = json.loads(event.get('body', '{}'))
        action = body.get('action', 'chat')

        handler = ACTION_HANDLERS.get(action)
        if handler:
            return handler(body)

        return error_response(f'Invalid action: {action}')
    except Exception as e:
        return error_response(str(e), 500)
```

#### handlers/__init__.py (Action Mapping)

```python
from handlers.chat import handle_chat, handle_translate, handle_analyze, handle_generate_hints
from handlers.tts_stt import handle_tts, handle_stt, handle_get_transcribe_url, handle_clone_voice, handle_tts_custom_voice
from handlers.session import handle_start_session, handle_end_session, handle_save_message, handle_get_sessions, handle_get_session_detail, handle_delete_session
# ... 기타 import

ACTION_HANDLERS = {
    'chat': handle_chat,
    'tts': handle_tts,
    'stt': handle_stt,
    'translate': handle_translate,
    'analyze': handle_analyze,
    # ... 35개 액션 매핑
}
```

#### utils/aws_clients.py (Lazy Loading)

```python
"""AWS 클라이언트 - 지연 로딩 패턴"""
import boto3

_clients = {}

def get_bedrock():
    if 'bedrock' not in _clients:
        _clients['bedrock'] = boto3.client('bedrock-runtime', region_name='us-east-1')
    return _clients['bedrock']

def get_dynamodb_table():
    if 'table' not in _clients:
        dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
        _clients['table'] = dynamodb.Table('eng-learning-conversations')
    return _clients['table']

# polly, transcribe, translate, s3, secretsmanager 동일 패턴
```

### Lambda 배포

```bash
# 배포 패키지 생성
cd backend
zip -r lambda_modular.zip lambda_function.py config.py handlers/ utils/ prompts/ \
    -x "*__pycache__*" -x "*.pyc"

# Lambda 업데이트
aws lambda update-function-code \
    --function-name eng-learning-api \
    --zip-file fileb://lambda_modular.zip \
    --region us-east-1
```

### 테스트 결과

```bash
# 모듈 임포트 테스트
python3 -c "from handlers import ACTION_HANDLERS; print(f'✅ {len(ACTION_HANDLERS)}개 액션 로드')"
# ✅ 35개 액션 로드

# Lambda 호출 테스트
aws lambda invoke --function-name eng-learning-api \
    --payload '{"body":"{\"action\":\"chat\",\"messages\":[{\"role\":\"user\",\"content\":\"Hello\"}]}"}' \
    response.json
# StatusCode: 200 ✅
```

---

## 2. 오디오 정리 버그 수정

### 문제

전화 종료 버튼 클릭 후에도 AI 음성(TTS)이 계속 재생되는 현상

### 원인 분석

1. 통화 종료 중 새 오디오가 재생될 수 있음
2. 비동기 TTS 응답이 cleanup 후에 도착
3. `audioRef` 정리가 불완전

### 해결 방법

#### isEndingCallRef 플래그 추가

```javascript
// src/pages/Call.jsx
const isEndingCallRef = useRef(false) // 통화 종료 중 플래그

const speakText = async (text) => {
  // 통화 종료 중이면 재생하지 않음
  if (isEndingCallRef.current) {
    console.log('[TTS] Blocked - call is ending')
    return
  }
  // ... TTS 로직
}

const startListening = () => {
  if (isEndingCallRef.current) {
    console.log('[STT] startListening blocked - call is ending')
    return
  }
  // ... STT 로직
}

const handleUserSpeech = async (text) => {
  if (isEndingCallRef.current) return
  // ... 음성 처리 로직
}
```

#### handleEndCall 정리 순서 개선

```javascript
const handleEndCall = async () => {
  // 중복 호출 방지
  if (isEndingCallRef.current) return
  isEndingCallRef.current = true

  // 1. 상태 플래그 초기화 (새 오디오 재생 방지)
  setIsSpeaking(false)
  setIsListening(false)
  setIsLoading(false)

  // 2. 전역 오디오 중지 (api.js)
  stopAllAudio()

  // 3. 로컬 오디오 ref 정리
  if (audioRef.current) {
    audioRef.current.pause()
    audioRef.current.currentTime = 0
    audioRef.current.src = ''  // 강제 정지
    audioRef.current = null
  }

  // 4. Web Speech API 중지
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel()
  }

  // 5. 자막 스트리밍 중지
  if (subtitleStreamRef.current) {
    clearInterval(subtitleStreamRef.current)
    subtitleStreamRef.current = null
  }

  // 6. 모든 audio 태그 강제 중지 (안전장치)
  document.querySelectorAll('audio').forEach(audio => {
    audio.pause()
    audio.currentTime = 0
    audio.src = ''
  })

  // 7. cleanupAudio 호출 (STT, VAD 등 정리)
  cleanupAudio()

  // ... 세션 종료 및 네비게이션
}
```

---

## 수정된 파일 목록

### Backend (신규)

| 파일 | 설명 |
|------|------|
| `backend/config.py` | 설정 및 상수 |
| `backend/handlers/__init__.py` | 핸들러 export 및 ACTION_HANDLERS |
| `backend/handlers/chat.py` | AI 대화/분석 핸들러 |
| `backend/handlers/tts_stt.py` | TTS/STT 핸들러 |
| `backend/handlers/session.py` | 세션 관리 핸들러 |
| `backend/handlers/settings.py` | 설정 핸들러 |
| `backend/handlers/memory.py` | 메모리 핸들러 |
| `backend/handlers/pet.py` | 펫 관리 핸들러 |
| `backend/handlers/tutor.py` | 커스텀 튜터 핸들러 |
| `backend/handlers/scenario.py` | 시나리오 핸들러 |
| `backend/handlers/schedule.py` | 전화 예약 핸들러 |
| `backend/handlers/usage.py` | 사용량 핸들러 |
| `backend/utils/__init__.py` | 유틸리티 export |
| `backend/utils/aws_clients.py` | AWS 클라이언트 |
| `backend/utils/response.py` | 응답 헬퍼 |
| `backend/utils/time_utils.py` | 시간 유틸 |
| `backend/utils/validation.py` | 입력 검증 |
| `backend/prompts/__init__.py` | 프롬프트 export |
| `backend/prompts/system.py` | 시스템 프롬프트 |
| `backend/prompts/analysis.py` | 분석 프롬프트 |
| `backend/prompts/correction.py` | 교정 프롬프트 |
| `backend/.gitignore` | Python 캐시 제외 |

### Backend (수정)

| 파일 | 변경 내용 |
|------|----------|
| `backend/lambda_function.py` | 2,499줄 → 88줄 (라우팅만) |

### Frontend (수정)

| 파일 | 변경 내용 |
|------|----------|
| `src/pages/Call.jsx` | 오디오 정리 로직 강화 |

---

## API 액션 매핑 (35개)

| 카테고리 | 액션 | 핸들러 |
|----------|------|--------|
| **AI 대화** | chat, translate, analyze, generate_hints | chat.py |
| **음성 처리** | tts, stt, get_transcribe_url, clone_voice, tts_custom_voice | tts_stt.py |
| **세션** | start_session, end_session, save_message, get_sessions, get_session_detail, delete_session | session.py |
| **설정** | save_settings, get_settings | settings.py |
| **메모리** | save_user_memory, get_user_memory, extract_user_info | memory.py |
| **펫** | upload_pet_image, save_pet, get_pet, delete_pet | pet.py |
| **튜터** | save_custom_tutor, get_custom_tutor, delete_custom_tutor | tutor.py |
| **시나리오** | save_custom_scenario, get_custom_scenarios, delete_custom_scenario | scenario.py |
| **예약** | schedule_call, get_scheduled_calls, cancel_scheduled_call | schedule.py |
| **사용량** | get_usage, increment_usage, check_usage_limit, upgrade_plan | usage.py |

---

## 성과

| 항목 | Before | After |
|------|--------|-------|
| 메인 파일 크기 | 2,499줄 | 88줄 |
| 파일 수 | 1개 | 22개 |
| 가장 큰 핸들러 | 2,499줄 | 483줄 |
| 협업 용이성 | 낮음 | 높음 |
| 오디오 버그 | 종료 후 재생 | 즉시 정지 |

---

## 커밋 이력

```
a6697db fix: Stop all audio when ending call to prevent audio leak
b745e62 refactor: Split monolithic lambda_function.py into modular structure
f45f9f0 refactor: Split monolithic lambda_function.py into modular structure (feature branch)
```

---

## 다음 단계

- [ ] iOS CallKit 연동 (Phase 19)
- [ ] 학습 통계 대시보드 (Phase 20)
- [ ] 단위 테스트 추가

---

## 참고 사항

### Lambda 배포 주의점

1. 모든 모듈이 같은 디렉토리에 있어야 함
2. 상대 경로 import 사용 (`from utils.response import ...`)
3. 순환 참조 방지: utils는 handlers를 import하지 않음
4. `__pycache__` 디렉토리 제외

### 기존 기능 호환성

- 모든 35개 API 엔드포인트 동일하게 동작
- 프론트엔드 변경 불필요
- API Gateway 설정 변경 불필요

---

Copyright 2026 Ringle AI English Learning Project.
