# Phase 12: Session Memory & Cross-Session Context

**Timeline:** 2026-02-11
**Status:** Completed
**Branch:** `feature/session-summary` → `main`
**Commit:** `e974a22`
**Impact:** AI가 이전 대화 내용을 기억하여 개인화된 영어 학습 경험 제공

---

## Overview

세션 종료 시 AI가 대화를 자동 요약하고 저장하여, 다음 대화에서 이전 내용을 참조할 수 있는 기능 구현. 사용자가 같은 이야기를 반복할 필요 없이 연속적인 학습 경험 제공.

**Key Objectives:**
- 세션 종료 시 AI 자동 요약 생성
- 요약 데이터 DynamoDB 저장 (최대 10개 유지)
- 새 대화 시작 시 이전 요약을 컨텍스트로 제공
- 배운 표현 및 주제 추적

---

## Implementation Details

### 1. 세션 요약 생성 (backend/handlers/session.py)

```python
SESSION_SUMMARY_PROMPT = """다음 영어 대화를 분석하여 JSON 형식으로 요약해주세요.

대화:
{conversation}

다음 JSON 형식으로 응답해주세요:
{{
  "summary": "한글로 1-2문장 요약 (무슨 주제로 대화했는지)",
  "learned_expressions": ["새로 배운 영어 표현 1-3개"],
  "topics": ["대화 주제 키워드 1-2개"]
}}
"""

def generate_session_summary(messages):
    """AI로 세션 요약 생성"""
    # Claude Direct API 또는 Bedrock 사용
    conversation = "\n".join([
        f"{msg['role'].upper()}: {msg['content']}"
        for msg in messages if msg.get('content')
    ])

    # Claude API 호출하여 요약 생성
    return {
        'summary': '...',
        'learned_expressions': [...],
        'topics': [...]
    }
```

### 2. 요약 저장 구조 (DynamoDB)

| 속성 | 값 |
|------|-----|
| PK | `USER#{userId}` |
| SK | `SUMMARY#{timestamp}` |
| summary | 한글 요약 텍스트 |
| learned_expressions | 배운 표현 목록 |
| topics | 주제 키워드 |
| tutor_name | 튜터 이름 |
| duration | 대화 시간(초) |
| turn_count | 대화 턴 수 |
| TTL | 90일 후 자동 삭제 |

### 3. 대화 컨텍스트 주입 (backend/handlers/chat.py)

```python
def _get_session_history_prompt(user_id):
    """최근 대화 기록 요약 프롬프트 생성"""
    response = get_dynamodb_table().query(
        KeyConditionExpression=Key('PK').eq(f'USER#{user_id}') &
                              Key('SK').begins_with('SUMMARY#'),
        ScanIndexForward=False,
        Limit=5
    )

    # 시스템 프롬프트에 추가될 히스토리 정보
    return f"""
=== RECENT CONVERSATION HISTORY ===
These are summaries of your recent conversations with this user:

{history_lines}

Use this context naturally in conversation. Don't repeat information
unless asked. Reference previous topics when relevant.
===================================
"""
```

### 4. API 엔드포인트

#### end_session (수정)
```javascript
// src/utils/api.js
export async function endSession(sessionId, duration, turnCount, wordCount, messages = []) {
  return apiRequest({
    action: 'end_session',
    sessionId,
    duration,
    turnCount,
    wordCount,
    messages,  // 세션 요약 생성용
  }, 'EndSession')
}
```

#### get_session_summaries (신규)
```javascript
export async function getSessionSummaries(limit = 5) {
  return apiRequest({
    action: 'get_session_summaries',
    limit,
  }, 'GetSessionSummaries')
}
```

---

## Data Flow

```
[사용자 통화 종료]
        ↓
[Call.jsx: endSession(messages)]
        ↓
[Lambda: handle_end_session]
        ↓
[turnCount >= 4?] ──No──→ [세션만 저장]
        ↓ Yes
[generate_session_summary(messages)]
        ↓
[Claude API로 요약 생성]
        ↓
[save_session_summary(userId, summary)]
        ↓
[DynamoDB 저장 (최대 10개 유지)]


[다음 대화 시작]
        ↓
[handle_chat: _get_session_history_prompt]
        ↓
[최근 5개 요약 조회]
        ↓
[시스템 프롬프트에 컨텍스트 추가]
        ↓
[AI가 이전 대화 참조하여 응답]
```

---

## Files Modified

| 파일 | 변경 내용 |
|------|----------|
| `backend/handlers/session.py` | 요약 생성/저장/조회 함수 추가 (+222줄) |
| `backend/handlers/chat.py` | 세션 히스토리 컨텍스트 주입 (+54줄) |
| `backend/handlers/__init__.py` | 새 액션 핸들러 매핑 추가 |
| `backend/utils/aws_clients.py` | Anthropic 클라이언트 추가 (+19줄) |
| `src/utils/api.js` | endSession 수정, getSessionSummaries 추가 (+29줄) |
| `src/pages/Call.jsx` | messages 전달하도록 수정 |

---

## Memory Approaches Comparison

| 방식 | 장점 | 단점 | 비용 | 구현 |
|------|------|------|------|------|
| **Full History** | 완벽한 기억 | 토큰 과다 | 높음 | 단순 |
| **Sliding Window** | 최근 맥락 유지 | 과거 손실 | 중간 | 단순 |
| **Summary (채택)** | 효율적 | 세부사항 손실 | 낮음 | 중간 |
| **Key Extraction** | 핵심만 | 맥락 손실 | 낮음 | 복잡 |
| **RAG** | 정확한 검색 | 인프라 필요 | 높음 | 복잡 |
| **Hybrid** | 최적 균형 | 복잡도 | 중간 | 복잡 |

**선택 이유:** Summary 방식이 MVP에 적합한 비용-효과 균형 제공

---

## Test Results

### 요약 생성 테스트
```json
{
  "success": true,
  "summaries": [{
    "date": "2026-02-11",
    "summary": "사용자가 내일 있을 발표를 위해 비즈니스 영어 연습을 하고자 함. AI가 발표할 때 사용할 수 있는 표현들을 제시함.",
    "learnedExpressions": [
      "Let me walk you through",
      "I'd like to highlight",
      "Moving on to the next point",
      "As you can see from the data"
    ],
    "topics": ["비즈니스 영어", "프레젠테이션"],
    "tutorName": "Gwen",
    "duration": 300,
    "turnCount": 6
  }]
}
```

### 컨텍스트 참조 테스트
```
User: (새 세션 시작)
AI: "Great, let's get started! How have you been preparing for your big presentation this week?"
```
→ AI가 이전 대화의 "발표 준비" 주제를 자연스럽게 참조

---

## Future Enhancements (v2)

| 기능 | 설명 | 우선순위 |
|------|------|----------|
| 캘린더 연동 | Google Calendar 일정 참조 | 높음 |
| 감정 분석 | 사용자 기분 추적 | 중간 |
| 학습 진도 | 표현 숙련도 추적 | 중간 |
| 장기 목표 | 학습 목표 설정/추적 | 낮음 |
| RAG 검색 | 과거 대화 벡터 검색 | 낮음 |

---

## Current Data Status

| 항목 | 수치 |
|------|------|
| 총 세션 수 | 123 |
| 총 메시지 수 | 761 |
| 사용자 메모리 | 1 (테스트) |
| 세션 요약 | 1 (테스트) |

---

## API Actions Count

**Before:** 35개
**After:** 36개 (`get_session_summaries` 추가)
