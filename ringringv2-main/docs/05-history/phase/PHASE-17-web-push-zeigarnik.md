# Phase 17: Web Push Notifications & State-based Alerts (Zeigarnik Effect)

**Timeline:** 2026-02-10 ~ 2026-02-11
**Status:** ✅ Completed
**Impact:** 사용자 참여율 향상을 위한 맞춤형 푸시 알림 시스템

---

## Overview

이 Phase에서는 두 가지 핵심 기능을 구현했습니다:

1. **웹 푸시 알림** - Firebase Cloud Messaging을 활용한 브라우저 푸시
2. **상태 기반 알림 (Zeigarnik Effect)** - 사용자 학습 상태를 반영한 맞춤 메시지
3. **반려동물 사진** - 전화 수신 화면에 펫 이미지 표시

### Zeigarnik Effect (자이가르닉 효과)

> "완료되지 않은 과제는 완료된 과제보다 더 잘 기억된다"

이 심리학적 원리를 활용하여, 단순 시간 알림 대신 **미완성 학습 내용**을 언급하는 알림으로 참여율을 높입니다.

---

## 구현 내용

### 1. 웹 푸시 알림 (Firebase Cloud Messaging)

#### 신규 파일

| 파일 | 설명 |
|------|------|
| `public/firebase-messaging-sw.js` | Service Worker - 백그라운드 푸시 수신 |
| `src/utils/firebase.js` | Firebase SDK 초기화 및 토큰 관리 |
| `src/pages/NotificationSettings.jsx` | 푸시 알림 설정 UI |

#### Firebase 설정

```javascript
// src/utils/firebase.js
const firebaseConfig = {
  apiKey: "AIzaSyBOMPjK4yvY5WiCwNRyjh-xJI96l6VGGNA",
  projectId: "ai-english-call",
  messagingSenderId: "1021379169564",
  appId: "1:1021379169564:web:8e95bd05ec96d9bf94c95c"
}
```

#### Service Worker

```javascript
// public/firebase-messaging-sw.js
messaging.onBackgroundMessage((payload) => {
  const { title, body, icon } = payload.notification
  self.registration.showNotification(title, {
    body,
    icon: icon || '/vite.svg',
    badge: '/vite.svg',
    tag: 'incoming-call',
    requireInteraction: true,
    vibrate: [200, 100, 200],
    actions: [
      { action: 'answer', title: '📞 전화 받기' },
      { action: 'decline', title: '❌ 거절' }
    ]
  })
})
```

---

### 2. 상태 기반 알림 시스템

#### 아키텍처

```
┌─────────────────────────────────────────────────────────┐
│  Frontend: learningStateService.js                       │
│  ├── 문법 교정 추적                                        │
│  ├── 표현 학습 추적                                        │
│  ├── 중단된 대화 추적                                      │
│  └── syncToServer() → DynamoDB 저장                      │
└─────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────┐
│  Lambda: scheduledCallPushHandler.js                     │
│  ├── getUserLearningState() ← DynamoDB 조회              │
│  ├── generateStateBasedMessage() ← 맞춤 메시지 생성       │
│  └── sendFcmNotification() → FCM 전송                    │
└─────────────────────────────────────────────────────────┘
```

#### 알림 메시지 비교

| 상태 | 기존 메시지 | 개선된 메시지 |
|------|------------|--------------|
| 중단된 대화 | AI 전화 영어 시간입니다 | 📞 어제 중단된 '비즈니스 영어' 대화를 이어가볼까요? |
| 문법 교정 | AI 전화 영어 시간입니다 | 📞 문법 교정 3개가 복습을 기다려요! |
| 표현 학습 | AI 전화 영어 시간입니다 | 📞 새로 배운 표현 5개! 복습하면 완벽해져요 |

#### 메시지 우선순위

1. **중단된 대화** - 가장 강력한 미완성 효과
2. **미완료 문법 교정** - 교정받은 내용 복습 유도
3. **미복습 표현** - 새로 배운 표현 정착 유도
4. **기본 메시지** - 위 항목이 없을 때

#### 핵심 코드

```javascript
// lambda/scheduledCallPushHandler.js
function generateStateBasedMessage(learningState) {
  const { incompleteGrammar, incompleteExpressions, interruptedConversations } = learningState

  // 1. 중단된 대화
  if (interruptedConversations?.length > 0) {
    const latest = interruptedConversations[0]
    return {
      title: '📞 미완성 대화가 있어요!',
      body: `${getTimeAgo(latest.createdAt)} 중단된 '${latest.topic}' 대화를 이어가볼까요?`
    }
  }

  // 2. 문법 교정
  if (incompleteGrammar?.length > 0) {
    return {
      title: '📞 문법 연습이 필요해요!',
      body: `문법 교정 ${incompleteGrammar.length}개가 복습을 기다려요!`
    }
  }

  // 3. 표현 학습
  if (incompleteExpressions?.length > 0) {
    return {
      title: '📞 새 표현 복습하기!',
      body: `새로 배운 표현 ${incompleteExpressions.length}개! 복습하면 완벽해져요`
    }
  }

  // 4. 기본
  return getDefaultMessage()
}
```

---

### 3. 학습 상태 API

#### 신규 API 엔드포인트

| Action | 설명 |
|--------|------|
| `save_learning_state` | 학습 상태 DynamoDB 저장 |
| `get_learning_state` | 학습 상태 조회 |

#### 프론트엔드 사용법

```javascript
// src/utils/api.js
import { saveLearningState, getLearningState } from './api'

// 저장
await saveLearningState({
  incompleteGrammar: [...],
  incompleteExpressions: [...],
  interruptedConversations: [...]
})

// 조회
const { learningState } = await getLearningState()
```

#### 자동 동기화

```javascript
// src/services/learningStateService.js
function updateLastModified() {
  setToStorage(STORAGE_KEYS.LEARNING_STATE_LAST_UPDATED, new Date().toISOString())
  scheduleSyncToServer()  // 2초 디바운스 후 서버 동기화
}

async function syncToServer() {
  const learningState = {
    incompleteGrammar: getIncompleteGrammar().slice(0, 10),
    incompleteExpressions: getIncompleteExpressions().slice(0, 10),
    interruptedConversations: getInterruptedConversations().slice(0, 5),
    lastUpdated: new Date().toISOString()
  }
  await saveLearningStateToServer(learningState)
}
```

---

### 4. 반려동물 전화 수신 화면

#### 변경 파일

| 파일 | 변경 내용 |
|------|----------|
| `src/pages/IncomingCall.jsx` | 펫 이미지 로드 및 표시 로직 |
| `src/pages/IncomingCall.css` | 아바타 크기 100px → 140px |

#### 구현 코드

```jsx
// src/pages/IncomingCall.jsx
const [petData, setPetData] = useState(null)

useEffect(() => {
  const loadPet = async () => {
    // 로컬 스토리지에서 먼저 로드 (빠른 표시)
    const localPet = getFromStorage(STORAGE_KEYS.PET_CHARACTER, null)
    if (localPet?.image) setPetData(localPet)

    // 서버에서 최신 정보 가져오기
    const response = await getPet()
    if (response.success && response.pet?.imageUrl) {
      setPetData({ image: response.pet.imageUrl, name: response.pet.name })
    }
  }
  loadPet()
}, [])

// 렌더링
{petData?.image ? (
  <img src={petData.image} className="incoming-call__avatar-image" />
) : (
  <div className="incoming-call__avatar-inner">{tutorName.charAt(0)}</div>
)}
```

#### CSS 스타일

```css
/* src/pages/IncomingCall.css */
.incoming-call__avatar {
  width: 140px;
  height: 140px;
}

.incoming-call__avatar-image {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  border: 4px solid #fff;
  box-shadow: 0 4px 20px rgba(255, 255, 255, 0.2);
}
```

---

## 수정된 파일 목록

### Frontend

| 파일 | 변경 유형 |
|------|----------|
| `src/services/learningStateService.js` | 서버 동기화 기능 추가 |
| `src/utils/api.js` | `saveLearningState`, `getLearningState` API 추가 |
| `src/utils/firebase.js` | 신규 - Firebase 초기화 |
| `src/pages/IncomingCall.jsx` | 펫 이미지 표시 기능 |
| `src/pages/IncomingCall.css` | 아바타 크기 증가 |
| `src/pages/NotificationSettings.jsx` | 웹 푸시 설정 UI |
| `public/firebase-messaging-sw.js` | 신규 - Service Worker |

### Backend (Lambda)

| 파일 | 변경 유형 |
|------|----------|
| `lambda/scheduledCallPushHandler.js` | 상태 기반 메시지 생성 로직 |
| `backend/lambda_function.py` | 학습 상태 API 핸들러 |

---

## DynamoDB 테이블

### ai-english-learning-state (신규)

| 속성 | 타입 | 설명 |
|-----|------|------|
| userId | String (PK) | 사용자 ID |
| incompleteGrammar | List | 미완료 문법 교정 (최대 10개) |
| incompleteExpressions | List | 미복습 표현 (최대 10개) |
| interruptedConversations | List | 중단된 대화 (최대 5개) |
| lastUpdated | String | 마지막 동기화 시간 (ISO) |

---

## 환경 변수

### Lambda (scheduledCallPushHandler)

```bash
LEARNING_STATE_TABLE=ai-english-learning-state
SCHEDULES_TABLE=ai-english-call-schedules
FCM_TOKENS_TABLE=ai-english-fcm-tokens
FIREBASE_PROJECT_ID=ai-english-call
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@ai-english-call.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n...
```

---

## 테스트 방법

### 1. 웹 푸시 알림 테스트

1. 브라우저에서 앱 접속
2. 설정 > 알림 설정 > 웹 푸시 허용
3. 전화 예약 (1분 후)
4. 푸시 알림 수신 확인

### 2. 상태 기반 메시지 테스트

브라우저 콘솔에서:

```javascript
// 테스트 데이터 추가
import { learningStateService } from './services/learningStateService'

learningStateService.addGrammarCorrection({
  original: "I go yesterday",
  corrected: "I went yesterday",
  explanation: "과거 시제"
})

// 상태 확인
console.log(learningStateService.getLearningStateSummary())
```

### 3. 반려동물 사진 테스트

1. 설정 > 반려동물 설정 > 사진 업로드
2. 전화 예약 후 수신 화면 확인
3. 펫 이미지가 크게 (140px) 표시되는지 확인

---

## 배포

### 프론트엔드

```bash
./deploy-frontend.sh
# 또는
npm run deploy:frontend
```

### 백엔드

```bash
./deploy-backend.sh
```

---

## 성과

| 항목 | Before | After |
|------|--------|-------|
| 알림 메시지 | 고정 메시지 | 개인화 메시지 |
| 플랫폼 지원 | Android/iOS | + Web |
| 참여 유도 | 시간 기반 | 학습 상태 기반 |
| 전화 수신 화면 | 튜터 이니셜 | 펫 사진 |

---

## 다음 단계

- [ ] 알림 클릭 시 해당 학습 내용으로 바로 이동
- [ ] A/B 테스트로 메시지 효과 분석
- [ ] iOS CallKit 연동 (Phase 18)
- [ ] 학습 통계 대시보드 (Phase 19)

---

## 참고 자료

- [Firebase Cloud Messaging 문서](https://firebase.google.com/docs/cloud-messaging)
- [Zeigarnik Effect - Wikipedia](https://en.wikipedia.org/wiki/Zeigarnik_effect)
- [Web Push API - MDN](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)

---

## 커밋 이력

```
85cdcbf feat: Add state-based notifications with Zeigarnik Effect
ac16736 feat: Add web push notifications for scheduled calls
```

---

Copyright 2026 Ringle AI English Learning Project.
