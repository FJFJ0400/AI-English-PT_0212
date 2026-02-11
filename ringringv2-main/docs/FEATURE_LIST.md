# Ringle AI 영어 학습 앱 - 개발 완료 기능 목록

> 작성일: 2026-02-11
> 버전: 1.0.0

---

## 목차

1. [핵심 기능](#1-핵심-기능)
2. [AI 튜터 설정](#2-ai-튜터-설정)
3. [학습 분석 및 피드백](#3-학습-분석-및-피드백)
4. [전화 예약 및 알림](#4-전화-예약-및-알림)
5. [개인화 기능](#5-개인화-기능)
6. [학습 관리](#6-학습-관리)
7. [사용자 인증](#7-사용자-인증)
8. [플랫폼 지원](#8-플랫폼-지원)

---

## 1. 핵심 기능

### 1.1 AI 영어 전화 대화

| 기능 | 설명 | 파일 |
|------|------|------|
| **실시간 음성 대화** | 사용자가 마이크로 말하면 AI 튜터가 음성으로 응답 | `Call.jsx` |
| **음성 인식 (STT)** | Web Speech API + AWS Transcribe Streaming 지원 | `transcribeStreaming.js` |
| **음성 합성 (TTS)** | Amazon Polly로 자연스러운 음성 생성 | `api.js` |
| **실시간 자막** | 영어 원문 + 한글 번역 자막 동시 표시 | `Call.jsx` |
| **자막 모드** | 모두 보기 / 영어만 / 번역만 / 자막 끄기 선택 | `Call.jsx` |
| **다음 대답 힌트** | AI 응답 후 사용자가 말할 수 있는 예시 문장 3개 제시 | `AnswerHintPanel.jsx` |
| **통화 시간 표시** | 실시간 통화 시간 카운터 | `Call.jsx` |
| **스피커/음소거** | 스피커 on/off, 마이크 음소거 기능 | `Call.jsx` |

### 1.2 맞춤 대화 시나리오

| 기능 | 설명 | 파일 |
|------|------|------|
| **커스텀 시나리오 입력** | 사용자가 원하는 상황 직접 입력 | `CustomScenario.jsx` |
| **시나리오 저장** | 입력한 시나리오 DynamoDB에 저장 | `api.js` |
| **시나리오 목록 관리** | 저장된 시나리오 조회/삭제 | `CustomScenario.jsx` |
| **통화 전 미리보기** | 대화 시작 전 예상 질문/표현 미리보기 | `CallPreview.jsx` |

---

## 2. AI 튜터 설정

### 2.1 튜터 선택

| 기능 | 설명 | 파일 |
|------|------|------|
| **프리셋 튜터** | Gwen, Sophia, Lily 등 8명의 기본 튜터 | `TutorSettings.jsx` |
| **억양 필터** | 미국/영국/호주/인도 억양별 필터링 | `TutorSettings.jsx` |
| **튜터 상세 정보** | 튜터별 이름, 성별, 억양, 전문 분야 표시 | `constants/index.js` |

### 2.2 커스텀 튜터 (나만의 AI 튜터)

| 기능 | 설명 | 파일 |
|------|------|------|
| **튜터 이미지 업로드** | 원하는 이미지를 튜터 프로필로 설정 | `CustomTutorModal.jsx` |
| **튜터 이름 설정** | 원하는 이름 지정 | `CustomTutorModal.jsx` |
| **성격 태그** | 밝은/차분한/친절한 등 성격 태그 선택 | `CustomTutorModal.jsx` |
| **음성 클로닝** | ElevenLabs API로 사용자 음성 복제 | `VoiceRecordingSection.jsx` |
| **클로닝된 음성 TTS** | 복제된 음성으로 AI 튜터 응답 | `api.js` |

### 2.3 학습 설정

| 기능 | 설명 | 파일 |
|------|------|------|
| **난이도 설정** | Easy / Intermediate / Advanced | `TutorSettings.jsx` |
| **말하기 속도** | 보통(1.0x) / 천천히(0.8x) | `TutorSettings.jsx` |
| **통화 시간** | 5분 / 10분 / 15분 / 20분 | `TutorSettings.jsx` |
| **발화 구조 가이드** | 초급자용 BPR/PREP 구조 가이드 | `TutorSettings.jsx` |
| **맞춤 교정 포인트** | 문법/발음/어휘/유창성 중 집중 교정 영역 선택 | `TutorSettings.jsx` |
| **대화 스타일** | 선생님/친구/비즈니스 파트너 등 스타일 선택 | `Settings.jsx` |

---

## 3. 학습 분석 및 피드백

### 3.1 통화 결과

| 기능 | 설명 | 파일 |
|------|------|------|
| **통화 요약** | 통화 시간, 턴 수, 단어 수 표시 | `Result.jsx` |
| **스트릭 카운트** | 연속 학습일 표시 (🔥 아이콘) | `Result.jsx` |
| **단어 수 비교** | 이전 통화 대비 단어 수 증감 표시 | `Result.jsx` |
| **상세 분석 요청** | AI 분석 요청 버튼 | `Result.jsx` |

### 3.2 AI 분석 (Analysis)

| 기능 | 설명 | 파일 |
|------|------|------|
| **CAFP 점수** | Complexity, Accuracy, Fluency, Pronunciation 점수 | `Analysis.jsx` |
| **필러워드 분석** | um, uh, like 등 필러워드 사용 횟수 | `Analysis.jsx` |
| **문법 교정** | 잘못된 문장 → 올바른 문장 + 설명 | `Analysis.jsx` |
| **어휘 분석** | 사용된 어휘 수준, 반복 단어 | `Analysis.jsx` |
| **종합 피드백** | AI가 생성한 전체 피드백 메시지 | `Analysis.jsx` |

### 3.3 핵심 표현 연습 (Practice)

| 기능 | 설명 | 파일 |
|------|------|------|
| **교정 표현 확인** | 잘못된 표현 → 올바른 표현 비교 | `Practice.jsx` |
| **TTS 듣기** | 올바른 표현 음성 재생 | `Practice.jsx` |
| **따라 말하기** | 녹음 후 발음 비교 | `Practice.jsx` |
| **번역 표시** | 영어 표현의 한글 번역 | `Practice.jsx` |
| **정확도 계산** | Levenshtein 거리 알고리즘으로 발음 정확도 | `Practice.jsx` |

### 3.4 스크립트 확인

| 기능 | 설명 | 파일 |
|------|------|------|
| **전체 대화 스크립트** | 대화 전체 내용 시간순 표시 | `Script.jsx` |
| **역할별 색상 구분** | 사용자/AI 발화 색상 구분 | `Script.jsx` |
| **표현 재생** | 특정 문장 TTS 재생 | `Script.jsx` |

---

## 4. 전화 예약 및 알림

### 4.1 전화 예약

| 기능 | 설명 | 파일 |
|------|------|------|
| **날짜 선택** | 캘린더에서 날짜 선택 | `ScheduleCall.jsx` |
| **시간 선택** | 30분 단위 시간 선택 (06:00~23:30) | `ScheduleCall.jsx` |
| **예약 저장** | DynamoDB + 로컬 스토리지 동시 저장 | `api.js` |
| **예약 목록** | 예약된 전화 목록 조회 | `ScheduleCall.jsx` |
| **예약 취소** | 예약 삭제 기능 | `ScheduleCall.jsx` |

### 4.2 전화 수신 UI

| 기능 | 설명 | 파일 |
|------|------|------|
| **전화 수신 화면** | 전화 오는 것처럼 보이는 풀스크린 UI | `IncomingCall.jsx` |
| **전화벨 소리** | Web Audio API로 전화벨 패턴 재생 | `IncomingCall.jsx` |
| **진동 효과** | 1초 간격 진동 (Capacitor Haptics) | `IncomingCall.jsx` |
| **받기/거절 버튼** | 전화 받기 → 통화 시작, 거절 → 홈으로 | `IncomingCall.jsx` |
| **반려동물 사진** | 펫 등록 시 펫 이미지로 전화 수신 | `IncomingCall.jsx` |
| **펄스 애니메이션** | 배경 펄스 + 아바타 링 애니메이션 | `IncomingCall.css` |

### 4.3 푸시 알림

| 기능 | 설명 | 파일 |
|------|------|------|
| **FCM 푸시 (Android/iOS)** | Firebase Cloud Messaging 네이티브 푸시 | `notificationService.js` |
| **웹 푸시** | Service Worker 기반 브라우저 푸시 | `webPushService.js` |
| **상태 기반 메시지** | Zeigarnik Effect 기반 맞춤 알림 메시지 | `scheduledCallPushHandler.js` |
| **동기부여 메시지** | 15가지 동기부여 메시지 랜덤 표시 | `notificationService.js` |
| **10분 전 알림** | 예약 10분 전 리마인더 알림 | `notificationService.js` |

### 4.4 상태 기반 알림 (Zeigarnik Effect)

| 상태 | 알림 메시지 예시 |
|------|-----------------|
| 중단된 대화 | "어제 중단된 '비즈니스 영어' 대화를 이어가볼까요?" |
| 미완료 문법 교정 | "문법 교정 3개가 복습을 기다려요!" |
| 미복습 표현 | "새로 배운 표현 5개! 복습하면 완벽해져요" |
| 기본 | "AI 영어 전화가 왔어요! 지금 받아보세요!" |

---

## 5. 개인화 기능

### 5.1 반려동물 캐릭터

| 기능 | 설명 | 파일 |
|------|------|------|
| **펫 이미지 업로드** | 반려동물 사진 업로드 | `PetUploadModal.jsx` |
| **펫 이름 설정** | 반려동물 이름 지정 | `PetUploadModal.jsx` |
| **프로필 사용** | 펫을 앱 프로필로 사용 옵션 | `Settings.jsx` |
| **전화 수신 화면** | 펫 이미지로 전화 수신 표시 | `IncomingCall.jsx` |

### 5.2 대화 프로필

| 기능 | 설명 | 파일 |
|------|------|------|
| **관심사 설정** | 취미, 직업, 관심 주제 입력 | `ConversationProfile.jsx` |
| **맞춤 대화** | 프로필 기반 AI 대화 개인화 | `api.js` |

### 5.3 세션 메모리

| 기능 | 설명 | 파일 |
|------|------|------|
| **사용자 정보 기억** | 이름, 직업, 취미 등 세션 간 기억 | `api.js` |
| **자동 정보 추출** | AI가 대화에서 사용자 정보 자동 추출 | `api.js` |
| **이전 대화 참조** | 이전 대화 내용을 기반으로 대화 연속성 | `Call.jsx` |

---

## 6. 학습 관리

### 6.1 학습 기록

| 기능 | 설명 | 파일 |
|------|------|------|
| **세션 저장** | 모든 대화 세션 DynamoDB 저장 | `api.js` |
| **세션 목록** | 과거 대화 세션 목록 조회 | `Home.jsx` |
| **세션 상세** | 세션별 메시지 및 분석 결과 조회 | `api.js` |
| **세션 삭제** | 과거 세션 삭제 기능 | `api.js` |

### 6.2 학습 진행률

| 기능 | 설명 | 파일 |
|------|------|------|
| **오늘의 진행률** | 오늘 학습 완료 상태 표시 | `TodayProgress.jsx` |
| **주간 목표** | 주 N회 학습 목표 대비 진행률 | `Home.jsx` |
| **스트릭 통계** | 연속 학습일 통계 및 그래프 | `StreakStats.jsx` |
| **학습 캘린더** | 월별 학습 기록 캘린더 | `LearningCalendar.jsx` |

### 6.3 Google Calendar 연동

| 기능 | 설명 | 파일 |
|------|------|------|
| **캘린더 연결** | Google OAuth2로 캘린더 연동 | `googleCalendar.js` |
| **오늘 일정 조회** | 캘린더에서 오늘 일정 가져오기 | `googleCalendar.js` |
| **학습 완료 이벤트** | 학습 완료 시 캘린더에 자동 기록 | `Result.jsx` |
| **AI 컨텍스트** | 오늘 일정을 AI 대화에 반영 | `Call.jsx` |

### 6.4 학습 주기 기능

| 기능 | 설명 | 파일 |
|------|------|------|
| **모닝 퀴즈** | 아침 복습 퀴즈 | `MorningQuiz.jsx` |
| **복습 알림** | 학습 후 복습 시점 알림 | `learningCycle.js` |
| **자동 스케줄** | 요일/시간별 자동 기능 실행 | `featureScheduler.js` |

---

## 7. 사용자 인증

### 7.1 Amazon Cognito

| 기능 | 설명 | 파일 |
|------|------|------|
| **회원가입** | 이메일 기반 회원가입 | `Signup.jsx` |
| **이메일 인증** | 인증 코드 발송 및 확인 | `VerifyEmail.jsx` |
| **로그인** | 이메일/비밀번호 로그인 | `Login.jsx` |
| **비밀번호 찾기** | 이메일로 비밀번호 재설정 | `ForgotPassword.jsx` |
| **자동 로그인** | 토큰 기반 자동 로그인 | `cognitoService.js` |
| **로그아웃** | 토큰 삭제 및 로그아웃 | `cognitoService.js` |

### 7.2 사용량 제한

| 기능 | 설명 | 파일 |
|------|------|------|
| **플랜별 제한** | Free / Basic / Premium 플랜 | `api.js` |
| **일일 제한** | 대화 횟수, TTS 횟수, 분석 횟수 제한 | `UsageContext.jsx` |
| **사용량 표시** | 남은 횟수 UI 표시 | `UsageDisplay.jsx` |
| **업그레이드 모달** | 제한 초과 시 업그레이드 유도 | `UpgradeModal.jsx` |

---

## 8. 플랫폼 지원

### 8.1 웹

| 기능 | 설명 |
|------|------|
| **반응형 UI** | 모바일/데스크톱 반응형 디자인 |
| **웹 푸시** | Service Worker 기반 푸시 알림 |
| **PWA 지원** | 홈 화면 추가 가능 |

### 8.2 Android (Capacitor)

| 기능 | 설명 |
|------|------|
| **네이티브 푸시** | Firebase Cloud Messaging |
| **전화 수신 UI** | IncomingCallActivity (Full-screen Intent) |
| **Foreground Service** | 예약 시간 모니터링 |
| **진동/햅틱** | Capacitor Haptics API |

### 8.3 iOS (Capacitor)

| 기능 | 설명 |
|------|------|
| **네이티브 푸시** | APNs via Firebase |
| **Local Notifications** | 로컬 알림 지원 |

---

## 기술 스택 요약

| 영역 | 기술 |
|------|------|
| Frontend | React 19, Vite 7, React Router 7 |
| Mobile | Capacitor 8 (iOS/Android) |
| Backend | AWS Lambda (Python 3.11) |
| AI | Claude 4.5 Opus (Direct API) |
| TTS | Amazon Polly, ElevenLabs |
| STT | Web Speech API, AWS Transcribe |
| Database | DynamoDB |
| Auth | Amazon Cognito |
| Push | Firebase Cloud Messaging |
| Storage | Amazon S3 |
| CDN | CloudFront |

---

## API 엔드포인트

| Action | 설명 |
|--------|------|
| `chat` | AI 대화 |
| `tts` | 텍스트 → 음성 |
| `stt` | 음성 → 텍스트 |
| `analyze` | 대화 분석 |
| `translate` | 번역 |
| `generate_hints` | 다음 대답 힌트 생성 |
| `save_settings` / `get_settings` | 사용자 설정 |
| `start_session` / `end_session` | 세션 관리 |
| `save_message` / `get_session_detail` | 메시지 저장/조회 |
| `schedule_call` / `get_scheduled_calls` / `cancel_scheduled_call` | 전화 예약 |
| `save_learning_state` / `get_learning_state` | 학습 상태 (Zeigarnik) |
| `save_pet` / `get_pet` / `delete_pet` | 반려동물 |
| `save_custom_tutor` / `get_custom_tutor` | 커스텀 튜터 |
| `clone_voice` / `tts_custom_voice` | 음성 클로닝 |
| `save_user_memory` / `get_user_memory` | 세션 메모리 |
| `save_custom_scenario` / `get_custom_scenarios` | 맞춤 시나리오 |
| `get_usage` / `check_usage_limit` | 사용량 관리 |
| `register_fcm_token` | FCM 토큰 등록 |

---

## 문의

개발 관련 문의: [개발팀]

---

Copyright 2026 Ringle AI English Learning Project.
