# API Reference

## Overview

Ringle AI English Learning API provides AI-powered English conversation practice capabilities.

| Property | Value |
|----------|-------|
| Base URL | `https://n4o7d3c14c.execute-api.us-east-1.amazonaws.com/prod` |
| Endpoint | `/chat` (single endpoint for all actions) |
| Method | `POST` |
| Content-Type | `application/json` |
| Authentication | AWS Cognito JWT Token (Bearer) |

---

## Quick Reference

### Core APIs

| Action | Description | Category |
|--------|-------------|----------|
| [`chat`](#1-chat---ai-conversation) | AI conversation | Conversation |
| [`tts`](#2-tts---text-to-speech) | Text to speech (Polly) | Speech |
| [`stt`](#3-stt---speech-to-text) | Speech to text | Speech |
| [`translate`](#14-translate---translation) | Text translation | Speech |
| [`analyze`](#4-analyze---conversation-analysis) | Analyze conversation | Conversation |
| [`generate_hints`](#15-generate_hints---answer-hints) | Generate answer hints | Conversation |

### Settings & Sessions

| Action | Description | Category |
|--------|-------------|----------|
| [`save_settings`](#5-save_settings---save-user-settings) | Save user settings | Settings |
| [`get_settings`](#6-get_settings---get-user-settings) | Get user settings | Settings |
| [`start_session`](#7-start_session---start-conversation) | Start session | Sessions |
| [`end_session`](#8-end_session---end-conversation) | End session | Sessions |
| [`save_message`](#9-save_message---save-chat-message) | Save message | Sessions |
| [`get_sessions`](#10-get_sessions---list-sessions) | List sessions | Sessions |
| [`get_session_detail`](#11-get_session_detail---get-session-detail) | Get session detail | Sessions |
| [`delete_session`](#12-delete_session---delete-session) | Delete session | Sessions |
| [`get_transcribe_url`](#13-get_transcribe_url---get-streaming-url) | Get streaming URL | Speech |

### Pet Character

| Action | Description | Category |
|--------|-------------|----------|
| [`upload_pet_image`](#16-upload_pet_image---upload-pet-image) | Upload pet image to S3 | Pet |
| [`save_pet`](#17-save_pet---save-pet-info) | Save pet info | Pet |
| [`get_pet`](#18-get_pet---get-pet-info) | Get pet info | Pet |
| [`delete_pet`](#19-delete_pet---delete-pet) | Delete pet | Pet |

### Custom Tutor

| Action | Description | Category |
|--------|-------------|----------|
| [`save_custom_tutor`](#20-save_custom_tutor---save-custom-tutor) | Save custom tutor | Tutor |
| [`get_custom_tutor`](#21-get_custom_tutor---get-custom-tutor) | Get custom tutor | Tutor |
| [`delete_custom_tutor`](#22-delete_custom_tutor---delete-custom-tutor) | Delete custom tutor | Tutor |

### Voice Cloning (ElevenLabs)

| Action | Description | Category |
|--------|-------------|----------|
| [`clone_voice`](#23-clone_voice---clone-voice) | Clone user voice | Voice |
| [`tts_custom_voice`](#24-tts_custom_voice---custom-voice-tts) | TTS with cloned voice | Voice |

### User Memory

| Action | Description | Category |
|--------|-------------|----------|
| [`save_user_memory`](#25-save_user_memory---save-user-memory) | Save user memory | Memory |
| [`get_user_memory`](#26-get_user_memory---get-user-memory) | Get user memory | Memory |
| [`extract_user_info`](#27-extract_user_info---extract-user-info) | AI extract user info | Memory |

### Usage & Limits

| Action | Description | Category |
|--------|-------------|----------|
| [`get_usage`](#28-get_usage---get-usage) | Get daily usage | Usage |
| [`increment_usage`](#29-increment_usage---increment-usage) | Increment usage count | Usage |

### Custom Scenarios

| Action | Description | Category |
|--------|-------------|----------|
| [`save_custom_scenario`](#30-save_custom_scenario---save-scenario) | Save custom scenario | Scenario |
| [`get_custom_scenarios`](#31-get_custom_scenarios---list-scenarios) | List scenarios | Scenario |
| [`delete_custom_scenario`](#32-delete_custom_scenario---delete-scenario) | Delete scenario | Scenario |

### Call Scheduling

| Action | Description | Category |
|--------|-------------|----------|
| [`schedule_call`](#33-schedule_call---schedule-call) | Schedule a call | Schedule |
| [`get_scheduled_calls`](#34-get_scheduled_calls---list-scheduled-calls) | List scheduled calls | Schedule |
| [`cancel_scheduled_call`](#35-cancel_scheduled_call---cancel-call) | Cancel scheduled call | Schedule |

---

## Common Types

### TutorSettings

```json
{
  "accent": "us",           // "us" | "uk" | "au" | "in"
  "gender": "female",       // "female" | "male"
  "level": "intermediate",  // "beginner" | "intermediate" | "advanced"
  "topic": "business",      // "business" | "daily" | "travel" | "interview"
  "speed": "normal",        // "slow" | "normal" | "fast"
  "tutorName": "Gwen"       // Display name
}
```

### Message

```json
{
  "role": "user",           // "user" | "assistant"
  "content": "Hello!"       // Message text
}
```

### Error Response

```json
{
  "error": "Error message here"
}
```

---

## API Endpoints

### 1. `chat` - AI Conversation

Sends a message to the AI tutor and receives a response.

**Request:**

```json
{
  "action": "chat",
  "messages": [
    { "role": "user", "content": "Hello!" },
    { "role": "assistant", "content": "Hi! How are you?" },
    { "role": "user", "content": "I'm great, thanks!" }
  ],
  "settings": {
    "accent": "us",
    "level": "intermediate",
    "topic": "business"
  }
}
```

**Response:**

```json
{
  "message": "That's wonderful! What do you do for work?",
  "role": "assistant"
}
```

**Notes:**
- Send empty `messages` array for initial greeting
- AI model: Claude 3 Haiku via AWS Bedrock
- Max tokens: 300

---

### 2. `tts` - Text-to-Speech

Converts text to speech audio using Amazon Polly.

**Request:**

```json
{
  "action": "tts",
  "text": "Hello, how are you doing today?",
  "settings": {
    "accent": "us",
    "gender": "female"
  }
}
```

**Response:**

```json
{
  "audio": "//uQxAAAAAANIAAAAAExBTUUzLjEwMFVV...",
  "contentType": "audio/mpeg",
  "voice": "Joanna",
  "engine": "neural"
}
```

**Voice Selection:**

| Accent | Female | Male | Engine |
|--------|--------|------|--------|
| `us` | Joanna | Matthew | Neural |
| `uk` | Amy | Brian | Neural |
| `au` | Nicole | Russell | Standard |
| `in` | Aditi | Aditi | Standard |

**Usage (JavaScript):**

```javascript
const audio = new Audio(`data:audio/mpeg;base64,${response.audio}`)
audio.play()
```

---

### 3. `stt` - Speech-to-Text

Converts audio to text using Amazon Transcribe.

**Request:**

```json
{
  "action": "stt",
  "audio": "GkXfo59ChoEBQveBAULygQRC84...",  // Base64 WebM
  "language": "en-US"
}
```

**Response:**

```json
{
  "transcript": "Hello, I'm learning English.",
  "success": true
}
```

**Notes:**
- Audio format: WebM (base64 encoded)
- Timeout: 30 seconds
- Temporary S3 storage (auto-deleted)

---

### 4. `analyze` - Conversation Analysis

Analyzes conversation for CAFP scores, grammar, and vocabulary.

**Request:**

```json
{
  "action": "analyze",
  "messages": [
    { "role": "assistant", "content": "How was your day?" },
    { "role": "user", "content": "It was good. I go to meeting yesterday." },
    { "role": "assistant", "content": "That sounds busy!" },
    { "role": "user", "content": "Yeah, um, it was like really busy." }
  ]
}
```

**Response:**

```json
{
  "analysis": {
    "cafp_scores": {
      "complexity": 65,
      "accuracy": 70,
      "fluency": 72,
      "pronunciation": 78
    },
    "fillers": {
      "count": 2,
      "words": ["um", "like"],
      "percentage": 8.3
    },
    "grammar_corrections": [
      {
        "original": "I go to meeting yesterday",
        "corrected": "I went to a meeting yesterday",
        "explanation": "과거 시제와 관사 'a'를 사용해야 합니다"
      }
    ],
    "vocabulary": {
      "total_words": 24,
      "unique_words": 18,
      "advanced_words": [],
      "suggested_words": ["conference", "hectic", "productive"]
    },
    "overall_feedback": "좋은 시작이에요! 과거 시제 사용에 조금 더 신경 쓰시면 좋겠어요.",
    "improvement_tips": [
      "과거 시제 사용에 주의하세요",
      "필러 단어(um, like) 사용을 줄여보세요",
      "관사(a, an, the) 사용을 연습하세요"
    ]
  },
  "success": true
}
```

**CAFP Scores:**

| Score | Description | Range |
|-------|-------------|-------|
| Complexity | Vocabulary diversity, sentence structure | 0-100 |
| Accuracy | Grammatical correctness | 0-100 |
| Fluency | Natural flow, coherence | 0-100 |
| Pronunciation | Estimated from word choices | 0-100 |

---

### 5. `save_settings` - Save User Settings

Saves user preferences to DynamoDB.

**Request:**

```json
{
  "action": "save_settings",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "settings": {
    "accent": "uk",
    "gender": "male",
    "level": "advanced",
    "topic": "interview"
  }
}
```

**Response:**

```json
{
  "success": true,
  "settings": {
    "accent": "uk",
    "gender": "male",
    "level": "advanced",
    "topic": "interview"
  },
  "updatedAt": "2026-01-13T10:00:00.000Z"
}
```

---

### 6. `get_settings` - Get User Settings

Retrieves user preferences from DynamoDB.

**Request:**

```json
{
  "action": "get_settings",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response (found):**

```json
{
  "success": true,
  "settings": {
    "accent": "uk",
    "gender": "male",
    "level": "advanced"
  },
  "updatedAt": "2026-01-13T10:00:00.000Z"
}
```

**Response (not found):**

```json
{
  "success": true,
  "settings": null,
  "message": "No settings found for this device"
}
```

---

### 7. `start_session` - Start Conversation

Starts a new conversation session.

**Request:**

```json
{
  "action": "start_session",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
  "settings": {
    "accent": "us",
    "level": "intermediate",
    "topic": "business"
  },
  "tutorName": "Gwen"
}
```

**Response:**

```json
{
  "success": true,
  "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
  "startedAt": "2026-01-13T10:00:00.000Z"
}
```

---

### 8. `end_session` - End Conversation

Ends a conversation session and saves statistics.

**Request:**

```json
{
  "action": "end_session",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
  "duration": 330,
  "turnCount": 8,
  "wordCount": 156
}
```

**Response:**

```json
{
  "success": true,
  "endedAt": "2026-01-13T10:05:30.000Z"
}
```

---

### 9. `save_message` - Save Chat Message

Saves a conversation message to DynamoDB.

**Request:**

```json
{
  "action": "save_message",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
  "message": {
    "role": "user",
    "content": "Hello, I'm learning English!",
    "translation": "안녕하세요, 저는 영어를 배우고 있어요!",
    "turnNumber": 1
  }
}
```

**Response:**

```json
{
  "success": true,
  "messageId": "MSG#2026-01-13T10:00:15.000Z"
}
```

---

### 10. `get_sessions` - List Sessions

Lists user's conversation sessions with pagination.

**Request:**

```json
{
  "action": "get_sessions",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "limit": 10,
  "lastKey": null
}
```

**Response:**

```json
{
  "sessions": [
    {
      "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
      "tutorName": "Gwen",
      "topic": "business",
      "accent": "us",
      "level": "intermediate",
      "startedAt": "2026-01-13T10:00:00.000Z",
      "endedAt": "2026-01-13T10:05:30.000Z",
      "duration": 330,
      "turnCount": 8,
      "wordCount": 156,
      "status": "completed"
    }
  ],
  "lastKey": { "PK": "...", "SK": "..." },
  "hasMore": true
}
```

---

### 11. `get_session_detail` - Get Session Detail

Gets session metadata with all messages.

**Request:**

```json
{
  "action": "get_session_detail",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321"
}
```

**Response:**

```json
{
  "session": {
    "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
    "tutorName": "Gwen",
    "startedAt": "2026-01-13T10:00:00.000Z",
    "endedAt": "2026-01-13T10:05:30.000Z",
    "duration": 330,
    "turnCount": 8,
    "wordCount": 156,
    "status": "completed"
  },
  "messages": [
    {
      "role": "assistant",
      "content": "Hello! I'm Gwen. How are you today?",
      "timestamp": "2026-01-13T10:00:01.000Z",
      "turnNumber": 0
    },
    {
      "role": "user",
      "content": "Hi Gwen! I'm doing great.",
      "translation": "안녕 그웬! 잘 지내고 있어.",
      "timestamp": "2026-01-13T10:00:15.000Z",
      "turnNumber": 1
    }
  ]
}
```

---

### 12. `delete_session` - Delete Session

Deletes a session and all its messages.

**Request:**

```json
{
  "action": "delete_session",
  "deviceId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sessionId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321"
}
```

**Response:**

```json
{
  "success": true,
  "deletedCount": 12
}
```

**Error (not found):**

```json
{
  "error": "Session not found"
}
```

**Error (access denied):**

```json
{
  "error": "Access denied"
}
```

---

### 13. `get_transcribe_url` - Get Streaming URL

Gets a presigned WebSocket URL for real-time speech recognition.

**Request:**

```json
{
  "action": "get_transcribe_url",
  "language": "en-US",
  "sampleRate": 16000
}
```

**Response:**

```json
{
  "url": "wss://transcribestreaming.us-east-1.amazonaws.com:8443/stream-transcription-websocket?X-Amz-Algorithm=AWS4-HMAC-SHA256&...",
  "region": "us-east-1",
  "language": "en-US",
  "sampleRate": 16000,
  "expiresIn": 300
}
```

**Usage:**

```javascript
const ws = new WebSocket(response.url)
ws.binaryType = 'arraybuffer'

ws.onopen = () => {
  // Send PCM audio chunks via AWS EventStream format
}

ws.onmessage = (event) => {
  // Receive transcript events
}
```

---

### 14. `translate` - Translation

Translates text between languages using Amazon Translate.

**Request:**

```json
{
  "action": "translate",
  "text": "Hello, how are you today?",
  "sourceLang": "en",
  "targetLang": "ko"
}
```

**Response:**

```json
{
  "translation": "안녕하세요, 오늘 기분이 어떠세요?",
  "sourceLang": "en",
  "targetLang": "ko",
  "success": true
}
```

**Supported Languages:**
- `en` - English
- `ko` - Korean
- Other languages supported by Amazon Translate

---

### 15. `generate_hints` - Answer Hints

Generates suggested responses for the learner based on conversation context.

**Request:**

```json
{
  "action": "generate_hints",
  "messages": [
    { "speaker": "assistant", "content": "What do you do for work?" }
  ],
  "aiMessage": "What do you do for work?",
  "settings": {
    "difficulty": "intermediate"
  }
}
```

**Response:**

```json
{
  "hints": [
    "I work as a software engineer at a tech company.",
    "Actually, I'm currently looking for a new job.",
    "That's a good question! What about you?"
  ],
  "success": true
}
```

**Difficulty Levels:**
- `easy` - Simple 5-10 word responses
- `intermediate` - Moderate 8-15 word responses
- `advanced` - Natural 10-20 word responses

---

### 16. `upload_pet_image` - Upload Pet Image

Uploads a pet character image to S3.

**Request:**

```json
{
  "action": "upload_pet_image",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

**Response:**

```json
{
  "success": true,
  "imageUrl": "https://eng-learning-audio.s3.amazonaws.com/pets/user123/1234567890.jpg",
  "s3Key": "pets/user123/1234567890.jpg",
  "uploadedAt": "2026-01-13T10:00:00.000+09:00"
}
```

---

### 17. `save_pet` - Save Pet Info

Saves pet character information to DynamoDB.

**Request:**

```json
{
  "action": "save_pet",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "petName": "Max",
  "imageUrl": "https://eng-learning-audio.s3.amazonaws.com/pets/user123/1234567890.jpg"
}
```

**Response:**

```json
{
  "success": true,
  "pet": {
    "name": "Max",
    "imageUrl": "https://eng-learning-audio.s3.amazonaws.com/pets/user123/1234567890.jpg",
    "updatedAt": "2026-01-13T10:00:00.000+09:00"
  }
}
```

---

### 18. `get_pet` - Get Pet Info

Retrieves pet character information with presigned URL.

**Request:**

```json
{
  "action": "get_pet",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response (found):**

```json
{
  "success": true,
  "pet": {
    "name": "Max",
    "imageUrl": "https://eng-learning-audio.s3.amazonaws.com/pets/...(presigned URL)",
    "updatedAt": "2026-01-13T10:00:00.000+09:00"
  }
}
```

**Response (not found):**

```json
{
  "success": true,
  "pet": null,
  "message": "No pet found for this device"
}
```

---

### 19. `delete_pet` - Delete Pet

Deletes pet character and associated S3 image.

**Request:**

```json
{
  "action": "delete_pet",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "deleted": true
}
```

---

### 20. `save_custom_tutor` - Save Custom Tutor

Saves custom tutor configuration.

**Request:**

```json
{
  "action": "save_custom_tutor",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "tutor": {
    "name": "My Tutor",
    "image": "https://example.com/tutor.jpg",
    "conversationStyle": "friend",
    "accent": "us",
    "gender": "female",
    "tags": ["친근한", "유머러스"],
    "voiceId": "EXAVITQu4vr4xnSDxMaL"
  }
}
```

**Response:**

```json
{
  "success": true,
  "tutor": {
    "name": "My Tutor",
    "imageUrl": "https://example.com/tutor.jpg",
    "updatedAt": "2026-01-13T10:00:00.000+09:00"
  }
}
```

**Conversation Styles:**
- `teacher` - Patient and encouraging tutor
- `friend` - Casual friend chat
- `lover` - Affectionate partner

---

### 21. `get_custom_tutor` - Get Custom Tutor

Retrieves custom tutor configuration.

**Request:**

```json
{
  "action": "get_custom_tutor",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response (found):**

```json
{
  "success": true,
  "tutor": {
    "id": "custom-tutor",
    "name": "My Tutor",
    "image": "https://...(presigned URL)",
    "conversationStyle": "friend",
    "accent": "us",
    "gender": "female",
    "genderLabel": "여성",
    "tags": ["친근한", "유머러스"],
    "voiceId": "EXAVITQu4vr4xnSDxMaL",
    "hasCustomVoice": true,
    "isCustom": true,
    "updatedAt": "2026-01-13T10:00:00.000+09:00"
  }
}
```

---

### 22. `delete_custom_tutor` - Delete Custom Tutor

Deletes custom tutor and associated S3 image.

**Request:**

```json
{
  "action": "delete_custom_tutor",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "deleted": true
}
```

---

### 23. `clone_voice` - Clone Voice

Clones user voice using ElevenLabs API.

**Request:**

```json
{
  "action": "clone_voice",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "audio": "data:audio/webm;base64,GkXfo59ChoEB...",
  "voiceName": "My Voice"
}
```

**Response:**

```json
{
  "success": true,
  "voiceId": "pNInz6obpgDQGcFmaJgB",
  "voiceName": "My Voice",
  "createdAt": "2026-01-13T10:00:00.000+09:00"
}
```

**Notes:**
- Audio format: WebM (base64 encoded)
- Minimum recommended: 30 seconds of clear speech
- Voice is stored in ElevenLabs account

---

### 24. `tts_custom_voice` - Custom Voice TTS

Generates TTS using cloned voice.

**Request:**

```json
{
  "action": "tts_custom_voice",
  "text": "Hello, this is my cloned voice!",
  "voiceId": "pNInz6obpgDQGcFmaJgB"
}
```

**Response:**

```json
{
  "audio": "//uQxAAAAAANIAAAAAExBTUUzLjEwMFVV...",
  "contentType": "audio/mpeg",
  "voiceId": "pNInz6obpgDQGcFmaJgB",
  "engine": "elevenlabs-custom"
}
```

---

### 25. `save_user_memory` - Save User Memory

Saves user information learned from conversations.

**Request:**

```json
{
  "action": "save_user_memory",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "memory": {
    "name": "John",
    "job": "Software Engineer",
    "company": "Tech Corp",
    "hobbies": ["gaming", "reading"],
    "location": "Seoul"
  }
}
```

**Response:**

```json
{
  "success": true,
  "memory": {
    "name": "John",
    "job": "Software Engineer",
    "company": "Tech Corp",
    "hobbies": ["gaming", "reading"],
    "location": "Seoul"
  },
  "updatedAt": "2026-01-13T10:00:00.000+09:00"
}
```

**Memory Fields:**
- `name` - User's name
- `job` - Occupation
- `company` - Workplace
- `hobbies` - List of hobbies (max 20)
- `family` - Family information
- `location` - Where user lives
- `goals` - Learning/life goals (max 20)
- `recent_events` - Recent events (max 20)
- `preferences` - User preferences (max 20)

---

### 26. `get_user_memory` - Get User Memory

Retrieves stored user memory.

**Request:**

```json
{
  "action": "get_user_memory",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "memory": {
    "name": "John",
    "job": "Software Engineer",
    "hobbies": ["gaming", "reading"]
  },
  "updatedAt": "2026-01-13T10:00:00.000+09:00"
}
```

---

### 27. `extract_user_info` - Extract User Info

AI-powered extraction of user information from conversation.

**Request:**

```json
{
  "action": "extract_user_info",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "messages": [
    { "role": "assistant", "content": "What do you do for work?" },
    { "role": "user", "content": "I work as a developer at Google." },
    { "role": "assistant", "content": "That sounds exciting! Do you enjoy coding?" },
    { "role": "user", "content": "Yes, especially Python. I also play guitar on weekends." }
  ]
}
```

**Response:**

```json
{
  "success": true,
  "extracted": {
    "job": "developer",
    "company": "Google",
    "hobbies": ["coding", "Python", "guitar"]
  }
}
```

**Notes:**
- Automatically saves extracted info to user memory
- Requires at least 2 messages
- Uses Claude AI for extraction

---

### 28. `get_usage` - Get Usage

Retrieves daily API usage counts.

**Request:**

```json
{
  "action": "get_usage",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response:**

```json
{
  "chatCount": 25,
  "ttsCount": 50,
  "analyzeCount": 3,
  "date": "2026-01-13",
  "plan": "free",
  "limits": {
    "dailyChatCount": 50,
    "dailyTtsCount": 100,
    "dailyAnalyzeCount": 10
  },
  "resetTime": "2026-01-13T00:00:00+09:00"
}
```

---

### 29. `increment_usage` - Increment Usage

Increments usage counter for a specific action type.

**Request:**

```json
{
  "action": "increment_usage",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "usageType": "chat"
}
```

**Response:**

```json
{
  "success": true,
  "chatCount": 26,
  "ttsCount": 50,
  "analyzeCount": 3,
  "date": "2026-01-13"
}
```

**Usage Types:**
- `chat` - AI conversation
- `tts` - Text-to-speech
- `analyze` - Conversation analysis

---

### 30. `save_custom_scenario` - Save Scenario

Saves a custom roleplay scenario.

**Request:**

```json
{
  "action": "save_custom_scenario",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "scenario": {
    "title": "Coffee Shop Order",
    "content": "I want to practice ordering coffee at a café. You are the barista.",
    "category": "daily"
  },
  "scenarioId": "scenario_1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "scenario": {
    "scenarioId": "scenario_1234567890",
    "title": "Coffee Shop Order",
    "content": "I want to practice ordering coffee at a café. You are the barista.",
    "category": "daily",
    "createdAt": "2026-01-13T10:00:00.000+09:00",
    "updatedAt": "2026-01-13T10:00:00.000+09:00"
  }
}
```

---

### 31. `get_custom_scenarios` - List Scenarios

Lists all user's custom scenarios.

**Request:**

```json
{
  "action": "get_custom_scenarios",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "scenarios": [
    {
      "scenarioId": "scenario_1234567890",
      "title": "Coffee Shop Order",
      "content": "I want to practice ordering coffee at a café...",
      "category": "daily",
      "createdAt": "2026-01-13T10:00:00.000+09:00",
      "updatedAt": "2026-01-13T10:00:00.000+09:00",
      "usageCount": 5
    }
  ],
  "count": 1
}
```

---

### 32. `delete_custom_scenario` - Delete Scenario

Deletes a custom scenario.

**Request:**

```json
{
  "action": "delete_custom_scenario",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "scenarioId": "scenario_1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "deleted": true,
  "scenarioId": "scenario_1234567890"
}
```

---

### 33. `schedule_call` - Schedule Call

Schedules a future call reminder.

**Request:**

```json
{
  "action": "schedule_call",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "scheduledAt": "2026-01-14T09:00:00+09:00"
}
```

**Response:**

```json
{
  "success": true,
  "scheduleId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
  "scheduledAt": "2026-01-14T09:00:00+09:00"
}
```

**Notes:**
- Schedules are auto-deleted 1 day after scheduled time
- Push notifications are sent via Firebase Cloud Messaging

---

### 34. `get_scheduled_calls` - List Scheduled Calls

Lists pending scheduled calls.

**Request:**

```json
{
  "action": "get_scheduled_calls",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

**Response:**

```json
{
  "success": true,
  "schedules": [
    {
      "scheduleId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
      "scheduledAt": "2026-01-14T09:00:00+09:00",
      "status": "pending",
      "createdAt": "2026-01-13T10:00:00.000Z"
    }
  ]
}
```

---

### 35. `cancel_scheduled_call` - Cancel Call

Cancels a scheduled call.

**Request:**

```json
{
  "action": "cancel_scheduled_call",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "scheduleId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321",
  "scheduledAt": "2026-01-14T09:00:00+09:00"
}
```

**Response:**

```json
{
  "success": true,
  "cancelled": true,
  "scheduleId": "f8e7d6c5-b4a3-2190-fedc-ba0987654321"
}
```

---

## Error Codes

| HTTP Status | Description |
|-------------|-------------|
| 200 | Success |
| 400 | Bad request (missing parameters) |
| 403 | Access denied (wrong deviceId) |
| 404 | Resource not found |
| 500 | Internal server error |

---

## Rate Limits

Currently no rate limits (MVP phase).

**Recommended limits for production:**
- Chat: 60 requests/minute
- TTS: 100 requests/minute
- STT: 30 requests/minute
- Analyze: 10 requests/minute

---

## cURL Examples

### Chat

```bash
curl -X POST https://n4o7d3c14c.execute-api.us-east-1.amazonaws.com/prod/chat \
  -H "Content-Type: application/json" \
  -d '{
    "action": "chat",
    "messages": [{"role": "user", "content": "Hello!"}],
    "settings": {"accent": "us", "level": "intermediate"}
  }'
```

### TTS

```bash
curl -X POST https://n4o7d3c14c.execute-api.us-east-1.amazonaws.com/prod/chat \
  -H "Content-Type: application/json" \
  -d '{
    "action": "tts",
    "text": "Hello, how are you?",
    "settings": {"accent": "us", "gender": "female"}
  }'
```

### Get Sessions

```bash
curl -X POST https://n4o7d3c14c.execute-api.us-east-1.amazonaws.com/prod/chat \
  -H "Content-Type: application/json" \
  -d '{
    "action": "get_sessions",
    "deviceId": "your-device-uuid",
    "limit": 10
  }'
```

---

## SDK Usage (JavaScript)

```javascript
import {
  sendMessage,
  textToSpeech,
  playAudioBase64,
  speechToText,
  analyzeConversation,
  startSession,
  endSession,
  saveMessage,
  getSessions,
  getSessionDetail,
  deleteSession
} from './utils/api'

// Chat
const response = await sendMessage(
  [{ role: 'user', content: 'Hello!' }],
  { accent: 'us', level: 'intermediate' }
)

// TTS
const ttsResponse = await textToSpeech('Hello!', settings)
await playAudioBase64(ttsResponse.audio)

// Analyze
const analysis = await analyzeConversation(messages)
console.log(analysis.cafp_scores)

// Session management
await startSession(deviceId, sessionId, settings, 'Gwen')
await saveMessage(deviceId, sessionId, { role: 'user', content: 'Hi!' })
await endSession(deviceId, sessionId, duration, turnCount, wordCount)
```

---

## OpenAPI Specification

Full OpenAPI 3.0 specification available at:
- [`docs/openapi.yaml`](./openapi.yaml)

Import into Swagger UI or Postman for interactive testing.

---

*Last Updated: 2026-02-10*
