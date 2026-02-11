# 예약 전화 FCM 푸시 알림 설정 가이드

## 개요

이 Lambda는 AWS EventBridge에서 1분마다 실행되어 예약된 전화 시간이 되면 사용자에게 FCM 푸시 알림을 전송합니다.

```
[EventBridge] → [Lambda] → [DynamoDB 조회] → [FCM 전송] → [사용자 디바이스]
   (1분마다)     (핸들러)    (예약 조회)       (푸시 전송)   (알림 수신)
```

## 필요한 파일

```
lambda/
├── scheduledCallPushHandler.js    # 메인 Lambda 핸들러
├── scheduled-push-package.json    # 의존성 정의
├── scheduled-push-cfn.yaml        # CloudFormation 템플릿
├── setup-scheduled-push.sh        # 배포 스크립트 (CLI)
└── SCHEDULED_PUSH_SETUP.md        # 이 문서
```

## 사전 준비

### 1. Firebase 서비스 계정 키 발급

1. [Firebase Console](https://console.firebase.google.com/) 접속
2. 프로젝트 설정 → 서비스 계정 탭
3. "새 비공개 키 생성" 클릭
4. JSON 파일 다운로드

```json
{
  "type": "service_account",
  "project_id": "ai-english-call",
  "private_key_id": "...",
  "private_key": "-----BEGIN PRIVATE KEY-----\n...",
  "client_email": "firebase-adminsdk-xxx@ai-english-call.iam.gserviceaccount.com",
  ...
}
```

### 2. AWS 환경변수 설정

Lambda에 다음 환경변수가 필요합니다:

| 변수명 | 설명 | 예시 |
|--------|------|------|
| `SCHEDULES_TABLE` | 전화 예약 DynamoDB 테이블 | `ai-english-call-schedules` |
| `FCM_TOKENS_TABLE` | FCM 토큰 DynamoDB 테이블 | `ai-english-fcm-tokens` |
| `FIREBASE_PROJECT_ID` | Firebase 프로젝트 ID | `ai-english-call` |
| `FIREBASE_CLIENT_EMAIL` | 서비스 계정 이메일 | `firebase-adminsdk-xxx@...` |
| `FIREBASE_PRIVATE_KEY` | 서비스 계정 개인키 | `-----BEGIN PRIVATE KEY-----\n...` |

**주의**: `FIREBASE_PRIVATE_KEY`는 개행 문자를 `\n`으로 이스케이프해야 합니다.

## 배포 방법

### 방법 1: CloudFormation (권장)

```bash
# 1. Firebase 환경변수 설정
export FIREBASE_PROJECT_ID="ai-english-call"
export FIREBASE_CLIENT_EMAIL="firebase-adminsdk-xxx@ai-english-call.iam.gserviceaccount.com"
export FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n..."

# 2. CloudFormation 스택 배포
aws cloudformation deploy \
  --template-file lambda/scheduled-push-cfn.yaml \
  --stack-name ai-english-scheduled-push \
  --parameter-overrides \
    Environment=prod \
    FirebaseProjectId="$FIREBASE_PROJECT_ID" \
    FirebaseClientEmail="$FIREBASE_CLIENT_EMAIL" \
    FirebasePrivateKey="$FIREBASE_PRIVATE_KEY" \
  --capabilities CAPABILITY_NAMED_IAM

# 3. Lambda 코드 업데이트
cd lambda
cp scheduled-push-package.json package.json
npm install --production
zip -r scheduled-call-push.zip scheduledCallPushHandler.js node_modules package.json
mv scheduledCallPushHandler.js index.js  # 핸들러 이름 맞추기
zip -r scheduled-call-push.zip index.js node_modules package.json

aws lambda update-function-code \
  --function-name ai-english-scheduled-call-push-prod \
  --zip-file fileb://scheduled-call-push.zip
```

### 방법 2: 쉘 스크립트

```bash
# 환경변수 설정 후 실행
export FIREBASE_PROJECT_ID="ai-english-call"
export FIREBASE_CLIENT_EMAIL="..."
export FIREBASE_PRIVATE_KEY="..."

chmod +x lambda/setup-scheduled-push.sh
./lambda/setup-scheduled-push.sh
```

## DynamoDB 테이블 구조

### SchedulesTable (전화 예약)

| 필드 | 타입 | 설명 |
|------|------|------|
| `userId` (PK) | String | 사용자 ID |
| `scheduledAt` (SK) | String | 예약 시간 (ISO 8601) |
| `scheduleId` | String | 예약 고유 ID |
| `status` | String | `pending` → `notified` → `completed` |
| `notifiedAt` | String | 알림 전송 시간 |
| `ttl` | Number | TTL (24시간 후 자동 삭제) |

**GSI**: `status-scheduledAt-index`
- PK: `status`
- SK: `scheduledAt`

### FcmTokensTable (FCM 토큰)

| 필드 | 타입 | 설명 |
|------|------|------|
| `deviceId` (PK) | String | 디바이스 UUID |
| `userId` | String | 사용자 ID |
| `fcmToken` | String | FCM 등록 토큰 |
| `platform` | String | `web`, `android`, `ios` |
| `updatedAt` | String | 마지막 업데이트 시간 |

**GSI**: `userId-index`
- PK: `userId`

## 작동 방식

1. **EventBridge**가 1분마다 Lambda 호출
2. Lambda가 `status=pending` AND `scheduledAt` between now and now+1min 조건으로 DynamoDB 쿼리
3. 해당 사용자의 FCM 토큰 조회
4. Firebase Admin SDK로 푸시 알림 전송
5. 예약 상태를 `notified`로 업데이트

## 테스트

### 로컬 테스트

```bash
cd lambda
node -e "
  process.env.SCHEDULES_TABLE = 'ai-english-call-schedules';
  process.env.FCM_TOKENS_TABLE = 'ai-english-fcm-tokens';
  process.env.FIREBASE_PROJECT_ID = 'ai-english-call';
  process.env.FIREBASE_CLIENT_EMAIL = '...';
  process.env.FIREBASE_PRIVATE_KEY = '...';
  require('./scheduledCallPushHandler').handler({});
"
```

### AWS Console 테스트

1. Lambda 콘솔에서 함수 선택
2. "테스트" 탭 클릭
3. 빈 이벤트 `{}` 로 실행

## 모니터링

### CloudWatch Logs

```bash
aws logs tail /aws/lambda/ai-english-scheduled-call-push-prod --follow
```

### CloudWatch Metrics

- `Invocations`: 호출 횟수 (1분마다 ~1440회/일)
- `Errors`: 오류 횟수
- `Duration`: 실행 시간

## 비용 예상

- **Lambda**: ~$0.20/월 (1분마다 실행, 256MB, 평균 1초)
- **DynamoDB**: ~$0.25/월 (On-Demand, 소규모 트래픽)
- **EventBridge**: 무료 (기본 이벤트)

## 트러블슈팅

### "No FCM tokens found"

- 사용자가 푸시 알림을 허용하지 않음
- FCM 토큰이 서버에 등록되지 않음
- 해결: 프론트엔드에서 `webPushService.requestPermissionAndRegister()` 호출 확인

### "Firebase Admin initialization failed"

- 환경변수 확인 (특히 `FIREBASE_PRIVATE_KEY` 개행 문자)
- 서비스 계정 권한 확인

### "GSI not found"

- DynamoDB 테이블에 GSI가 생성되지 않음
- CloudFormation 스택 재배포 또는 수동으로 GSI 추가

## 프론트엔드 연동

예약 생성 시 프론트엔드에서:

```javascript
// src/utils/api.js
await scheduleCall(scheduledAt.toISOString());
```

API는 DynamoDB에 다음 형태로 저장:

```json
{
  "userId": "user_123",
  "scheduledAt": "2024-12-25T14:00:00.000Z",
  "scheduleId": "schedule_abc",
  "status": "pending"
}
```
