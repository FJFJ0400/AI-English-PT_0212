# Ringle AI 영어 학습 앱 - 기술 상세 명세서

> 작성일: 2026-02-11
> 버전: 1.0.0
> 대상: 기획팀, 개발팀

---

## 목차

1. [프롬프트 정의 위치](#1-프롬프트-정의-위치)
2. [핵심 기능 상세](#2-핵심-기능-상세)
3. [기술 구현도 현황](#3-기술-구현도-현황)
4. [데이터 흐름](#4-데이터-흐름)
5. [API 명세](#5-api-명세)

---

## 1. 프롬프트 정의 위치

### 1.1 메인 대화 프롬프트

**파일:** `backend/lambda_function.py`
**라인:** 106-129

```python
SYSTEM_PROMPT = """You are a friendly English conversation partner on a phone call.

CRITICAL RULES:
1. Keep responses SHORT: 1-2 sentences only
2. ALWAYS end with a simple follow-up question
3. NEVER re-introduce yourself after the first message
4. NEVER say "Hello", "Hi there", or greet again after the conversation has started
5. Focus on the CONTENT of what the user said, not their grammar
6. Be warm and natural, like a friend chatting

Context:
- Accent: {accent}
- Level: {level}
- Topic: {topic}

{conversation_style}

Response style examples:
- "That sounds interesting! What made you choose that career?"
- "Oh nice! Do you do that often?"
- "I see. What do you enjoy most about it?"

Only for the VERY FIRST message: Give a brief, friendly greeting and ask ONE simple question about the topic.
After that: NO greetings, NO introductions, just continue the conversation naturally."""
```

**역할:** AI 튜터의 기본 대화 스타일을 정의. 짧고 자연스러운 응답, 후속 질문 포함.

---

### 1.2 대화 스타일 프롬프트

**파일:** `backend/lambda_function.py`
**라인:** 132-136

```python
CONVERSATION_STYLE_PROMPTS = {
    'teacher': 'You are a patient and encouraging English tutor. Gently correct mistakes when appropriate and provide helpful tips.',
    'friend': 'You are a close friend having a casual chat. Use informal language, be playful, and share relatable experiences.',
    'lover': 'You are a loving and caring partner. Be affectionate, use sweet nicknames occasionally (like "sweetie", "honey", "dear"), show genuine interest in their day, and be supportive and encouraging. Express warmth and care in your responses while still helping them practice English.'
}
```

**역할:** 사용자가 선택한 대화 스타일(선생님/친구/애인)에 따라 AI 톤 조정

---

### 1.3 대화 분석 프롬프트 (CAFP)

**파일:** `backend/lambda_function.py`
**라인:** 139-176

```python
ANALYSIS_PROMPT = """Analyze the following English conversation between a student and an AI tutor.
Provide a detailed analysis in JSON format.

Conversation:
{conversation}

Analyze ONLY the student's messages (role: user) and return a JSON object with:

{{
  "cafp_scores": {{
    "complexity": <0-100, vocabulary diversity and sentence structure complexity>,
    "accuracy": <0-100, grammatical correctness>,
    "fluency": <0-100, natural flow and coherence>,
    "pronunciation": <0-100, estimate based on word choice indicating possible pronunciation difficulties>
  }},
  "fillers": {{
    "count": <number of filler words used>,
    "words": [<list of filler words found: um, uh, like, you know, basically, actually, literally, I mean, so, well, etc.>],
    "percentage": <percentage of words that are fillers>
  }},
  "grammar_corrections": [
    {{
      "original": "<original sentence with error>",
      "corrected": "<corrected sentence>",
      "explanation": "<brief explanation in Korean>"
    }}
  ],
  "vocabulary": {{...}},
  "overall_feedback": "<2-3 sentences of encouraging feedback in Korean>",
  "improvement_tips": [<3 specific tips for improvement in Korean>]
}}

Return ONLY valid JSON, no other text."""
```

**역할:** 대화 종료 후 사용자 발화를 분석하여 CAFP 점수, 문법 교정, 필러워드 분석 등 제공

---

### 1.4 발화 구조 가이드 프롬프트

**파일:** `backend/lambda_function.py`
**라인:** 382-462

#### BPR (배경→문제→요청) 구조

```python
speech_structure_prompt = """
=== SPEECH STRUCTURE GUIDE: Background → Problem → Request (배경→문제→요청) ===

You are guiding a Korean English learner through a structured speaking exercise.
This student needs help organizing their thoughts BEFORE speaking, not just vocabulary.

【YOUR MISSION】
Help them complete ONE full structured request using this 3-step framework:

【STEP 1: BACKGROUND (배경)】 - "What's the situation?"
- Goal: Get them to explain the context in 1-2 sentences
- Prompt: "First, tell me about the situation. What's happening?"

【STEP 2: PROBLEM (문제)】 - "What's the issue?"
- Goal: Get them to clearly state what went wrong or what they need
- Prompt: "I see. So what's the problem?"

【STEP 3: REQUEST (요청)】 - "What do you want?"
- Goal: Get them to make a clear, polite request
- Prompt: "Got it. So what would you like to happen?"

【IMPORTANT RULES】
1. ONE step at a time - don't rush them
2. After each step, give brief positive feedback
3. At the end, summarize their complete structured request
"""
```

#### STAR (상황→과제→행동→결과) 구조

```python
speech_structure_prompt = """
=== SPEECH STRUCTURE GUIDE: STAR Method (상황→과제→행동→결과) ===

You are guiding a Korean English learner through the STAR storytelling method.
This is commonly used in job interviews and professional storytelling.

【STEP 1: SITUATION (상황)】 - "Set the scene"
【STEP 2: TASK (과제)】 - "What was your role?"
【STEP 3: ACTION (행동)】 - "What did you do?"
【STEP 4: RESULT (결과)】 - "What happened?"
"""
```

**역할:** 초급 학습자를 위한 구조화된 발화 연습 가이드 (취업 면접 준비 등)

---

### 1.5 맞춤 교정 포인트 프롬프트

**파일:** `backend/lambda_function.py`
**라인:** 468-641

#### 문법 집중 모드

```python
correction_prompts['grammar'] = """
=== CORRECTION FOCUS: GRAMMAR (문법 집중 모드) ===

【COMMON KOREAN SPEAKER GRAMMAR ERRORS - PRIORITIZE THESE】
1. Article errors: "I went to hospital" → "I went to THE hospital"
2. Tense confusion: "Yesterday I go to store" → "Yesterday I WENT to the store"
3. Preposition mistakes: "I'm waiting you" → "I'm waiting FOR you"
4. Plural/singular: "I have many informations" → "I have a lot of information"
5. Subject-verb agreement: "He don't know" → "He DOESN'T know"
6. Word order in questions: "Where you went?" → "Where DID you go?"
7. Present perfect vs past: "I lived here for 5 years" → "I HAVE lived here for 5 years"

【HOW TO CORRECT】
1. First, respond naturally to what they said
2. Then add a gentle correction:
   "By the way, a small grammar tip: instead of '[error]', try '[correction]'"
3. IMPORTANT: Maximum 1-2 corrections per response
"""
```

#### 어휘 집중 모드

```python
correction_prompts['vocabulary'] = """
=== CORRECTION FOCUS: VOCABULARY (어휘 집중 모드) ===

【VOCABULARY UPGRADE EXAMPLES】
- "very happy" → "thrilled, delighted, over the moon"
- "very sad" → "devastated, heartbroken, down"
- "very angry" → "furious, livid, upset"
- "good" → "great, excellent, fantastic, wonderful"
- "bad" → "terrible, awful, dreadful"

【INTRODUCE USEFUL PHRASES】
- Conversation fillers: "To be honest...", "Actually...", "The thing is..."
- Transitions: "Speaking of which...", "That reminds me..."
- Reactions: "No way!", "That's amazing!", "I can't believe it!"
"""
```

#### 발음 집중 모드

```python
correction_prompts['pronunciation'] = """
=== CORRECTION FOCUS: PRONUNCIATION (발음 집중 모드) ===

【COMMON KOREAN SPEAKER PRONUNCIATION ISSUES】
1. R vs L confusion: "rice/lice", "right/light", "read/lead"
2. F vs P confusion: "coffee/copy", "fast/past"
3. V vs B confusion: "very/berry", "vest/best"
4. TH sounds: "think→sink", "the→de"
5. Word stress errors: "comfortable" (COM-fer-ta-ble, not com-FOR-ta-ble)
6. Final consonants dropped: "want" sounds like "wan"
7. Adding vowels: "school" becomes "suh-kool"

【SPECIFIC TIPS TO GIVE】
- F: Bite your lower lip, blow air (not 'P')
- V: Same lip position as F, but add voice
- TH: Tongue between teeth
- R: Tongue does NOT touch roof of mouth
"""
```

#### 유창성 집중 모드

```python
correction_prompts['fluency'] = """
=== CORRECTION FOCUS: FLUENCY (유창성 집중 모드) ===

【STRATEGIES】
1. ENCOURAGE LONGER RESPONSES
   - "Can you tell me more about that?"

2. MODEL CONNECTED SPEECH
   - Show how to link ideas

3. TEACH DISCOURSE MARKERS
   - Starting: "Well...", "So...", "Actually..."
   - Adding: "Also...", "Plus...", "On top of that..."
   - Contrasting: "But...", "However...", "On the other hand..."
   - Concluding: "So basically...", "In the end...", "All in all..."
"""
```

**역할:** 사용자가 선택한 교정 포인트(문법/어휘/발음/유창성)에 집중하여 피드백 제공

---

### 1.6 사용자 정보 추출 프롬프트

**파일:** `backend/lambda_function.py`
**라인:** 1846-1866

```python
USER_INFO_EXTRACTION_PROMPT = """Analyze this English conversation and extract any personal information about the user (student).

Conversation:
{conversation}

Extract and return a JSON object with any information you can find about the user:
{{
  "name": "<user's name if mentioned, or null>",
  "job": "<user's job/occupation if mentioned, or null>",
  "company": "<user's company/workplace if mentioned, or null>",
  "hobbies": [<list of hobbies/interests mentioned>],
  "family": "<family info if mentioned, or null>",
  "location": "<where user lives if mentioned, or null>",
  "goals": [<learning goals or life goals mentioned>],
  "recent_events": [<recent events/plans user mentioned, with dates if available>],
  "preferences": [<user's preferences, likes, dislikes>],
  "other_facts": [<any other interesting facts about the user>]
}}

Only include fields where you found actual information. Use null for fields with no data.
Return ONLY valid JSON, no other text."""
```

**역할:** 대화에서 사용자 정보(이름, 직업, 취미 등)를 자동 추출하여 세션 메모리에 저장

---

### 1.7 다음 대답 힌트 생성 프롬프트

**파일:** `backend/lambda_function.py`
**라인:** 2176-2194

```python
prompt = f"""You are helping a Korean English learner respond in conversation.

The AI tutor just said: "{ai_message}"

Recent conversation:
{conversation_context}

Generate exactly 3 natural response suggestions that the learner could say next.

Requirements:
- Difficulty level: {level}
- Each hint must be a COMPLETE, natural sentence
- Provide variety: one agreeing response, one sharing personal experience, one follow-up question
- Keep responses appropriate to the conversation topic
- Make hints feel natural, not scripted
- For Korean learners: avoid complex idioms at easy level

IMPORTANT: Return ONLY a valid JSON array with exactly 3 strings. No explanation, no markdown.
Example format: ["Response 1", "Response 2", "Response 3?"]"""
```

**역할:** AI 응답 후 사용자가 말할 수 있는 예시 문장 3개를 난이도에 맞게 생성

---

### 1.8 동적 컨텍스트 프롬프트

#### 사용자 메모리 프롬프트 (라인 282-317)

```python
user_memory_prompt = f"""
IMPORTANT - You remember these facts about this user from previous conversations:
- Name: {memory['name']}
- Job: {memory['job']}
- Hobbies: {memory['hobbies']}
- Location: {memory['location']}
- Recent events: {memory['recent_events']}
- Goals: {memory['goals']}

Use this information naturally in conversation. For example, ask follow-up questions about their job, reference their hobbies, or ask about recent events they mentioned. This makes the conversation more personal and engaging."""
```

#### 대화 프로필 프롬프트 (라인 322-357)

```python
conversation_profile_prompt = f"""
USER'S PERSONALIZED PROFILE:
- User's interests: {interest_names}
- User's note: {custom_note}

Use this information to personalize the conversation. Ask about their interests, relate topics to their work or hobbies, and make the conversation more engaging and relevant to them."""
```

#### 커스텀 시나리오 프롬프트 (라인 360-375)

```python
custom_scenario_prompt = f"""
IMPORTANT - CUSTOM ROLEPLAY SCENARIO:
The user wants to practice a specific situation. Here are the details:
Title: {scenario_title}
Scenario: {scenario_content}

You MUST roleplay this scenario with the user. Start the conversation by setting up the scene and playing the appropriate role (e.g., business partner, waiter, interviewer, hotel receptionist, etc.).
Make the roleplay realistic and engaging. Guide the user through the scenario naturally.
If the user makes mistakes, gently correct them while staying in character."""
```

#### Google 캘린더 프롬프트 (라인 676-700)

```python
calendar_prompt = f"""
=== USER'S GOOGLE CALENDAR FOR TODAY ===

Current time: {current_time} (Korea Standard Time)

Today's schedule:
{event_lines}

【HOW TO USE THIS INFORMATION】
1. You can naturally reference the user's schedule in conversation
2. Examples:
   - "I see you have a meeting at 3 PM. Would you like to practice some phrases for that?"
   - "You seem to have a busy day! How's your morning going?"
3. Don't mention ALL events - just reference them naturally when relevant
4. Use this to make conversation more personal and relevant
"""
```

---

## 2. 핵심 기능 상세

### 2.1 음성 대화 시스템

| 기능 | 설명 | 구현 상태 | 관련 파일 |
|------|------|----------|----------|
| **Web Speech API STT** | 브라우저 내장 음성 인식 | ✅ 완료 | `Call.jsx` |
| **AWS Transcribe STT** | 서버사이드 정확한 음성 인식 | ✅ 완료 | `lambda_function.py:729-775` |
| **ElevenLabs TTS** | 자연스러운 음성 합성 (기본) | ✅ 완료 | `lambda_function.py:778-853` |
| **Amazon Polly TTS** | 폴백 음성 합성 | ✅ 완료 | `lambda_function.py:840-853` |
| **음성 클로닝 TTS** | 사용자 음성 복제 | ✅ 완료 | `lambda_function.py:1763-1838` |
| **실시간 자막** | 영어 원문 + 한글 번역 | ✅ 완료 | `Call.jsx` |
| **다음 대답 힌트** | AI 생성 응답 예시 3개 | ✅ 완료 | `AnswerHintPanel.jsx` |

### 2.2 AI 튜터 시스템

| 기능 | 설명 | 구현 상태 | 프롬프트 위치 |
|------|------|----------|-------------|
| **기본 대화** | 자연스러운 영어 대화 | ✅ 완료 | `SYSTEM_PROMPT` (라인 106) |
| **선생님 스타일** | 친절한 교정 + 팁 제공 | ✅ 완료 | `CONVERSATION_STYLE_PROMPTS['teacher']` (라인 133) |
| **친구 스타일** | 캐주얼한 대화 | ✅ 완료 | `CONVERSATION_STYLE_PROMPTS['friend']` (라인 134) |
| **애인 스타일** | 다정한 대화 | ✅ 완료 | `CONVERSATION_STYLE_PROMPTS['lover']` (라인 135) |
| **문법 집중 교정** | 한국인 문법 오류 집중 교정 | ✅ 완료 | `correction_prompts['grammar']` (라인 469) |
| **어휘 집중 교정** | 어휘 업그레이드 | ✅ 완료 | `correction_prompts['vocabulary']` (라인 503) |
| **발음 집중 교정** | 발음 팁 제공 | ✅ 완료 | `correction_prompts['pronunciation']` (라인 545) |
| **유창성 집중 교정** | 긴 문장 유도 | ✅ 완료 | `correction_prompts['fluency']` (라인 593) |
| **BPR 구조 가이드** | 배경→문제→요청 연습 | ✅ 완료 | `speech_structure_prompt` (라인 383) |
| **STAR 구조 가이드** | 상황→과제→행동→결과 연습 | ✅ 완료 | `speech_structure_prompt` (라인 421) |

### 2.3 개인화 시스템

| 기능 | 설명 | 구현 상태 | 저장 위치 |
|------|------|----------|----------|
| **세션 메모리** | 이름, 직업, 취미 등 기억 | ✅ 완료 | DynamoDB `USER#{userId}/MEMORY` |
| **자동 정보 추출** | AI가 대화에서 정보 추출 | ✅ 완료 | `USER_INFO_EXTRACTION_PROMPT` (라인 1846) |
| **대화 프로필** | 관심사 기반 개인화 | ✅ 완료 | DynamoDB `DEVICE#{id}/SETTINGS` |
| **커스텀 시나리오** | 사용자 정의 롤플레이 | ✅ 완료 | DynamoDB `DEVICE#{id}/SCENARIOS` |
| **캘린더 연동** | 오늘 일정 대화 반영 | ✅ 완료 | Google Calendar API |
| **음성 클로닝** | 사용자 음성으로 TTS | ✅ 완료 | ElevenLabs Voice Cloning API |

### 2.4 분석 시스템

| 기능 | 설명 | 구현 상태 | 분석 항목 |
|------|------|----------|----------|
| **CAFP 점수** | 영어 능력 종합 평가 | ✅ 완료 | Complexity, Accuracy, Fluency, Pronunciation |
| **필러워드 분석** | um, uh, like 등 사용 분석 | ✅ 완료 | 개수, 비율, 목록 |
| **문법 교정** | 잘못된 문장 → 올바른 문장 | ✅ 완료 | original, corrected, explanation |
| **어휘 분석** | 단어 수, 고급 어휘 | ✅ 완료 | total, unique, advanced, suggested |
| **종합 피드백** | AI 생성 한글 피드백 | ✅ 완료 | 격려 + 개선 팁 |

---

## 3. 기술 구현도 현황

### 3.1 기능별 구현 상태

| 카테고리 | 기능 | 상태 | 비고 |
|----------|------|------|------|
| **음성 대화** | 실시간 대화 | ✅ 완료 | Claude + Polly/ElevenLabs |
| | 음성 인식 | ✅ 완료 | Web Speech API + Transcribe |
| | 다음 대답 힌트 | ✅ 완료 | Claude 생성 |
| | 실시간 자막 | ✅ 완료 | 영어 + 한글 번역 |
| **AI 튜터** | 프리셋 튜터 8명 | ✅ 완료 | Gwen, Sophia, Lily 등 |
| | 커스텀 튜터 | ✅ 완료 | 이미지 + 이름 + 성격 |
| | 음성 클로닝 | ✅ 완료 | ElevenLabs API |
| | 대화 스타일 3종 | ✅ 완료 | 선생님/친구/애인 |
| **학습 설정** | 난이도 3단계 | ✅ 완료 | Easy/Intermediate/Advanced |
| | 억양 4종 | ✅ 완료 | US/UK/AU/IN |
| | 말하기 속도 | ✅ 완료 | 보통/천천히 |
| | 발화 구조 가이드 | ✅ 완료 | BPR/STAR |
| | 맞춤 교정 포인트 | ✅ 완료 | 문법/어휘/발음/유창성 |
| **분석** | CAFP 점수 | ✅ 완료 | AI 분석 |
| | 문법 교정 | ✅ 완료 | 오류→교정→설명 |
| | 필러워드 분석 | ✅ 완료 | 개수/비율/목록 |
| | 핵심 표현 연습 | ✅ 완료 | 따라 말하기 |
| **예약 알림** | 전화 예약 | ✅ 완료 | 날짜/시간 선택 |
| | 전화 수신 UI | ✅ 완료 | 풀스크린 + 벨소리 |
| | FCM 푸시 | ✅ 완료 | Android/iOS/Web |
| | 상태 기반 알림 | ✅ 완료 | Zeigarnik Effect |
| **개인화** | 세션 메모리 | ✅ 완료 | AI 자동 추출 + 저장 |
| | 대화 프로필 | ✅ 완료 | 관심사 기반 |
| | 커스텀 시나리오 | ✅ 완료 | 롤플레이 연습 |
| | 캘린더 연동 | ✅ 완료 | Google Calendar |
| | 반려동물 캐릭터 | ✅ 완료 | 전화 수신 화면 표시 |
| **사용자 인증** | 회원가입/로그인 | ✅ 완료 | Amazon Cognito |
| | 이메일 인증 | ✅ 완료 | 인증 코드 |
| | 자동 로그인 | ✅ 완료 | 토큰 기반 |
| **사용량 관리** | 일일 제한 | ✅ 완료 | 플랜별 차등 |
| | 업그레이드 유도 | ✅ 완료 | 제한 초과 시 모달 |
| **학습 관리** | 세션 기록 | ✅ 완료 | DynamoDB 저장 |
| | 스트릭 통계 | ✅ 완료 | 연속 학습일 |
| | 학습 캘린더 | ✅ 완료 | 월별 기록 |
| | 복습 알림 | ✅ 완료 | 학습 주기 |

### 3.2 미구현/계획 기능

| 기능 | 상태 | 예정 Phase |
|------|------|-----------|
| iOS CallKit 연동 | 🔄 계획 | Phase 18 |
| 학습 통계 대시보드 | 🔄 계획 | Phase 19 |
| App Store 배포 | 🔄 계획 | Phase 20 |
| 그룹 학습 모드 | 💭 아이디어 | TBD |
| AI 채팅 (텍스트 전용) | 💭 아이디어 | TBD |
| 발음 점수 실시간 피드백 | 💭 아이디어 | TBD |

---

## 4. 데이터 흐름

### 4.1 대화 플로우

```
[사용자 음성 입력]
       ↓
[Web Speech API / AWS Transcribe]
       ↓ 텍스트 변환
[Frontend: Call.jsx]
       ↓ API 호출
[Lambda: handle_chat()]
       ↓
[SYSTEM_PROMPT + 동적 컨텍스트 조합]
  ├── user_memory_prompt (세션 메모리)
  ├── conversation_profile_prompt (관심사)
  ├── custom_scenario_prompt (시나리오)
  ├── speech_structure_prompt (발화 구조)
  ├── correction_focus_prompt (교정 포인트)
  └── calendar_prompt (오늘 일정)
       ↓
[Claude API / AWS Bedrock]
       ↓ AI 응답 생성
[Lambda: handle_tts()]
       ↓
[ElevenLabs / Amazon Polly]
       ↓ 음성 변환
[Frontend: 음성 재생 + 자막 표시]
       ↓
[Lambda: handle_generate_hints()]
       ↓ 다음 대답 힌트 3개 생성
[Frontend: AnswerHintPanel.jsx]
```

### 4.2 분석 플로우

```
[대화 종료]
       ↓
[Frontend: Result.jsx → "상세 분석" 버튼]
       ↓
[Lambda: handle_analyze()]
       ↓
[ANALYSIS_PROMPT + 대화 내용]
       ↓
[Claude API]
       ↓ JSON 분석 결과
  ├── cafp_scores
  ├── fillers
  ├── grammar_corrections
  ├── vocabulary
  └── overall_feedback
       ↓
[Frontend: Analysis.jsx]
       ↓
[Lambda: handle_extract_user_info()]
       ↓
[USER_INFO_EXTRACTION_PROMPT]
       ↓ 사용자 정보 추출
[DynamoDB: USER#{id}/MEMORY 저장]
```

### 4.3 알림 플로우

```
[사용자: 전화 예약]
       ↓
[DynamoDB: ai-english-call-schedules]
       ↓
[EventBridge: 1분 간격 트리거]
       ↓
[Lambda: scheduledCallPushHandler]
       ↓
[DynamoDB: ai-english-learning-state 조회]
       ↓
[generateStateBasedMessage()]
  ├── 중단된 대화 있음? → "어제 중단된 '비즈니스 영어' 이어가볼까요?"
  ├── 미완료 문법 교정? → "문법 교정 3개가 복습을 기다려요!"
  ├── 미복습 표현? → "새로 배운 표현 5개! 복습하면 완벽해져요"
  └── 기본 → "AI 영어 전화가 왔어요!"
       ↓
[FCM: 푸시 알림 전송]
       ↓
[사용자 기기: 알림 수신]
       ↓
[전화 수신 화면: IncomingCall.jsx]
  └── 반려동물 사진 표시 (있는 경우)
```

---

## 5. API 명세

### 5.1 대화/분석 API

| Action | 설명 | 필수 파라미터 | 응답 |
|--------|------|--------------|------|
| `chat` | AI 대화 | `messages`, `settings` | `{ message, role }` |
| `tts` | 텍스트→음성 | `text`, `settings` | `{ audio (base64), contentType }` |
| `stt` | 음성→텍스트 | `audio (base64)` | `{ transcript }` |
| `translate` | 번역 | `text`, `sourceLang`, `targetLang` | `{ translation }` |
| `analyze` | 대화 분석 | `messages` | `{ analysis: { cafp_scores, ... } }` |
| `generate_hints` | 힌트 생성 | `messages`, `aiMessage`, `settings` | `{ hints: [...] }` |

### 5.2 설정/세션 API

| Action | 설명 | 필수 파라미터 | 응답 |
|--------|------|--------------|------|
| `save_settings` | 설정 저장 | `userId`, `settings` | `{ success, settings }` |
| `get_settings` | 설정 조회 | `userId` | `{ settings }` |
| `start_session` | 세션 시작 | `userId`, `sessionId` | `{ success, sessionId }` |
| `end_session` | 세션 종료 | `userId`, `sessionId` | `{ success }` |
| `save_message` | 메시지 저장 | `userId`, `sessionId`, `message` | `{ success }` |
| `get_sessions` | 세션 목록 | `userId` | `{ sessions: [...] }` |
| `get_session_detail` | 세션 상세 | `userId`, `sessionId` | `{ messages: [...] }` |

### 5.3 개인화 API

| Action | 설명 | 필수 파라미터 | 응답 |
|--------|------|--------------|------|
| `save_user_memory` | 메모리 저장 | `userId`, `memory` | `{ success, memory }` |
| `get_user_memory` | 메모리 조회 | `userId` | `{ memory }` |
| `extract_user_info` | 정보 추출 | `userId`, `messages` | `{ extracted }` |
| `save_custom_scenario` | 시나리오 저장 | `userId`, `scenario` | `{ success }` |
| `get_custom_scenarios` | 시나리오 목록 | `userId` | `{ scenarios: [...] }` |
| `save_pet` | 펫 저장 | `userId`, `pet` | `{ success }` |
| `get_pet` | 펫 조회 | `userId` | `{ pet }` |

### 5.4 음성 클로닝 API

| Action | 설명 | 필수 파라미터 | 응답 |
|--------|------|--------------|------|
| `clone_voice` | 음성 복제 | `userId`, `audio (base64)`, `name` | `{ voiceId }` |
| `tts_custom_voice` | 클론 음성 TTS | `text`, `voiceId` | `{ audio (base64) }` |

### 5.5 전화 예약 API

| Action | 설명 | 필수 파라미터 | 응답 |
|--------|------|--------------|------|
| `schedule_call` | 예약 생성 | `userId`, `scheduledTime`, `tutorId` | `{ scheduleId }` |
| `get_scheduled_calls` | 예약 목록 | `userId` | `{ schedules: [...] }` |
| `cancel_scheduled_call` | 예약 취소 | `scheduleId` | `{ success }` |
| `register_fcm_token` | FCM 토큰 등록 | `userId`, `token`, `platform` | `{ success }` |

---

## 부록: 프롬프트 조합 순서

대화 요청 시 프롬프트는 다음 순서로 조합됩니다:

```python
final_prompt = (
    SYSTEM_PROMPT.format(accent, level, topic, conversation_style)
    + user_memory_prompt        # 세션 메모리 (이전 대화 기억)
    + conversation_profile_prompt  # 관심사 기반 개인화
    + custom_scenario_prompt    # 커스텀 롤플레이 시나리오
    + speech_structure_prompt   # BPR/STAR 발화 구조 가이드
    + correction_focus_prompt   # 문법/어휘/발음/유창성 집중 교정
    + calendar_prompt           # 오늘 캘린더 일정
)
```

**파일 위치:** `backend/lambda_function.py:702-707`

---

Copyright 2026 Ringle AI English Learning Project.
