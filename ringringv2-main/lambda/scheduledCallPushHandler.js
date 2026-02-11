/**
 * @file lambda/scheduledCallPushHandler.js
 * @description 예약된 전화 푸시 알림 Lambda
 *
 * AWS EventBridge에서 1분마다 트리거하여
 * 예약 시간이 된 전화에 FCM 푸시 알림을 전송합니다.
 *
 * 환경변수:
 * - SCHEDULES_TABLE: 전화 예약 테이블 이름
 * - FCM_TOKENS_TABLE: FCM 토큰 테이블 이름
 * - FIREBASE_PROJECT_ID: Firebase 프로젝트 ID
 * - FIREBASE_CLIENT_EMAIL: Firebase 서비스 계정 이메일
 * - FIREBASE_PRIVATE_KEY: Firebase 서비스 계정 개인키
 *
 * 필요한 DynamoDB 테이블:
 * - SchedulesTable: userId(PK), scheduledAt(SK), status
 * - FcmTokensTable: deviceId(PK), userId, fcmToken, platform
 */

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  QueryCommand,
  UpdateCommand,
  ScanCommand,
} = require('@aws-sdk/lib-dynamodb');
const admin = require('firebase-admin');

// ============================================
// 설정
// ============================================

// DynamoDB 클라이언트
const dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION || 'us-east-1' });
const docClient = DynamoDBDocumentClient.from(dynamoClient);

// 테이블 이름 (환경변수)
const SCHEDULES_TABLE = process.env.SCHEDULES_TABLE || 'ai-english-call-schedules';
const FCM_TOKENS_TABLE = process.env.FCM_TOKENS_TABLE || 'ai-english-fcm-tokens';
const LEARNING_STATE_TABLE = process.env.LEARNING_STATE_TABLE || 'ai-english-learning-state';

// Firebase Admin 초기화 (한 번만)
let firebaseInitialized = false;

function initializeFirebase() {
  if (firebaseInitialized) return;

  try {
    // 환경변수에서 서비스 계정 정보 로드
    const serviceAccount = {
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // Lambda에서 환경변수의 개행 문자 처리
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    };

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });

    firebaseInitialized = true;
    console.log('[Firebase] Admin SDK initialized');
  } catch (error) {
    console.error('[Firebase] Initialization failed:', error);
    throw error;
  }
}

// ============================================
// 헬퍼 함수
// ============================================

/**
 * 현재 시간 기준 1분 이내 예약 조회
 * GSI를 사용하여 status='pending' && scheduledAt between now and now+1min
 */
async function getUpcomingSchedules() {
  const now = new Date();
  const oneMinuteLater = new Date(now.getTime() + 60 * 1000);

  // ISO 문자열로 변환
  const nowISO = now.toISOString();
  const laterISO = oneMinuteLater.toISOString();

  console.log(`[Schedule] Checking schedules between ${nowISO} and ${laterISO}`);

  try {
    // GSI: status-scheduledAt-index
    // status='pending' AND scheduledAt BETWEEN now AND now+1min
    const result = await docClient.send(
      new QueryCommand({
        TableName: SCHEDULES_TABLE,
        IndexName: 'status-scheduledAt-index',
        KeyConditionExpression: '#status = :pending AND scheduledAt BETWEEN :now AND :later',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
        ExpressionAttributeValues: {
          ':pending': 'pending',
          ':now': nowISO,
          ':later': laterISO,
        },
      })
    );

    console.log(`[Schedule] Found ${result.Items?.length || 0} upcoming schedules`);
    return result.Items || [];
  } catch (error) {
    console.error('[Schedule] Query failed:', error);

    // GSI가 없는 경우 Scan으로 대체 (개발용)
    if (error.name === 'ResourceNotFoundException' || error.message.includes('index')) {
      console.log('[Schedule] GSI not found, using Scan (not recommended for production)');
      return await scanUpcomingSchedules(nowISO, laterISO);
    }

    throw error;
  }
}

/**
 * GSI 없을 때 Scan으로 예약 조회 (개발/테스트용)
 */
async function scanUpcomingSchedules(nowISO, laterISO) {
  const result = await docClient.send(
    new ScanCommand({
      TableName: SCHEDULES_TABLE,
      FilterExpression: '#status = :pending AND scheduledAt BETWEEN :now AND :later',
      ExpressionAttributeNames: {
        '#status': 'status',
      },
      ExpressionAttributeValues: {
        ':pending': 'pending',
        ':now': nowISO,
        ':later': laterISO,
      },
    })
  );

  return result.Items || [];
}

/**
 * 사용자 학습 상태 조회 (상태 기반 알림용)
 */
async function getUserLearningState(userId) {
  try {
    const result = await docClient.send(
      new QueryCommand({
        TableName: LEARNING_STATE_TABLE,
        KeyConditionExpression: 'userId = :userId',
        ExpressionAttributeValues: {
          ':userId': userId,
        },
        Limit: 1,
      })
    );

    if (result.Items && result.Items.length > 0) {
      return result.Items[0];
    }
    return null;
  } catch (error) {
    console.log(`[LearningState] Failed to get state for user ${userId}:`, error.message);
    return null;
  }
}

/**
 * 상태 기반 알림 메시지 생성 (Zeigarnik Effect)
 * @param {Object} learningState - 사용자 학습 상태
 * @returns {Object} { title, body }
 */
function generateStateBasedMessage(learningState) {
  if (!learningState) {
    return getDefaultMessage();
  }

  const { incompleteGrammar, incompleteExpressions, interruptedConversations } = learningState;

  // 우선순위: 중단된 대화 > 문법 교정 > 표현 학습 > 기본

  // 1. 중단된 대화가 있는 경우
  if (interruptedConversations && interruptedConversations.length > 0) {
    const latest = interruptedConversations[0];
    const topic = latest.topic || latest.scenario?.title || '대화';
    const timeAgo = getTimeAgo(latest.createdAt);

    const templates = [
      { title: '📞 미완성 대화가 있어요!', body: `${timeAgo} 중단된 '${topic}' 대화를 이어가볼까요?` },
      { title: '📞 아직 끝나지 않은 이야기', body: `${topic} 대화가 기다리고 있어요!` },
      { title: '📞 대화를 마무리해볼까요?', body: `중단된 ${topic} 대화를 이어서 해보세요` },
    ];
    return templates[Math.floor(Math.random() * templates.length)];
  }

  // 2. 미완료 문법 교정이 있는 경우
  if (incompleteGrammar && incompleteGrammar.length > 0) {
    const latest = incompleteGrammar[0];
    const original = truncate(latest.original, 15);
    const count = incompleteGrammar.length;

    const templates = [
      { title: '📞 문법 연습이 필요해요!', body: `"${original}" 표현, 아직 연습 안 했죠?` },
      { title: '📞 교정받은 표현 연습하기', body: `문법 교정 ${count}개가 복습을 기다려요!` },
      { title: '📞 완벽한 문장을 위해!', body: `교정받은 표현 ${count}개, 지금 연습해볼까요?` },
    ];
    return templates[Math.floor(Math.random() * templates.length)];
  }

  // 3. 미복습 표현이 있는 경우
  if (incompleteExpressions && incompleteExpressions.length > 0) {
    const latest = incompleteExpressions[0];
    const phrase = truncate(latest.phrase, 15);
    const count = incompleteExpressions.length;

    const templates = [
      { title: '📞 새 표현 복습하기!', body: `"${phrase}" 표현, 기억나세요?` },
      { title: '📞 배운 표현 내 것으로!', body: `새로 배운 표현 ${count}개! 복습하면 완벽해져요` },
      { title: '📞 표현 복습 시간이에요', body: `${count}개의 표현이 복습을 기다리고 있어요!` },
    ];
    return templates[Math.floor(Math.random() * templates.length)];
  }

  // 4. 기본 메시지
  return getDefaultMessage();
}

/**
 * 기본 알림 메시지
 */
function getDefaultMessage() {
  const templates = [
    { title: '📞 AI 영어 전화가 왔어요!', body: 'AI 튜터가 전화를 걸고 있습니다. 지금 받아보세요!' },
    { title: '📞 영어 실력 키울 시간!', body: '오늘도 짧은 대화로 영어 실력을 키워볼까요?' },
    { title: '📞 AI 튜터가 기다려요', body: '새로운 표현을 배워볼 시간이에요!' },
    { title: '📞 영어 대화 시간이에요', body: '짧은 대화로 하루를 시작해보세요!' },
  ];
  return templates[Math.floor(Math.random() * templates.length)];
}

/**
 * 시간 경과 문자열 생성
 */
function getTimeAgo(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now - date;
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffHours < 24) return '오늘';
  if (diffDays === 1) return '어제';
  if (diffDays < 7) return `${diffDays}일 전`;
  return '지난주';
}

/**
 * 문자열 자르기
 */
function truncate(str, maxLength) {
  if (!str) return '';
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength) + '...';
}

/**
 * 사용자의 FCM 토큰들 조회
 */
async function getUserFcmTokens(userId) {
  try {
    const result = await docClient.send(
      new QueryCommand({
        TableName: FCM_TOKENS_TABLE,
        IndexName: 'userId-index',
        KeyConditionExpression: 'userId = :userId',
        ExpressionAttributeValues: {
          ':userId': userId,
        },
      })
    );

    return result.Items || [];
  } catch (error) {
    console.error(`[FCM] Failed to get tokens for user ${userId}:`, error);

    // GSI가 없으면 Scan으로 대체
    if (error.name === 'ResourceNotFoundException' || error.message.includes('index')) {
      return await scanUserFcmTokens(userId);
    }

    return [];
  }
}

/**
 * GSI 없을 때 Scan으로 토큰 조회
 */
async function scanUserFcmTokens(userId) {
  const result = await docClient.send(
    new ScanCommand({
      TableName: FCM_TOKENS_TABLE,
      FilterExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': userId,
      },
    })
  );

  return result.Items || [];
}

/**
 * 예약 상태 업데이트 (pending → notified)
 */
async function updateScheduleStatus(userId, scheduledAt, status) {
  try {
    await docClient.send(
      new UpdateCommand({
        TableName: SCHEDULES_TABLE,
        Key: {
          userId,
          scheduledAt,
        },
        UpdateExpression: 'SET #status = :status, notifiedAt = :now',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
        ExpressionAttributeValues: {
          ':status': status,
          ':now': new Date().toISOString(),
        },
      })
    );

    console.log(`[Schedule] Updated status to '${status}' for user ${userId}`);
  } catch (error) {
    console.error(`[Schedule] Failed to update status:`, error);
  }
}

/**
 * FCM 푸시 알림 전송
 * @param {string} token - FCM 토큰
 * @param {Object} schedule - 예약 정보
 * @param {Object} notificationMessage - 상태 기반 알림 메시지 { title, body }
 */
async function sendFcmNotification(token, schedule, notificationMessage) {
  const { title, body } = notificationMessage;

  const message = {
    token,
    notification: {
      title,
      body,
    },
    data: {
      type: 'incoming_call',
      scheduleId: schedule.scheduleId || '',
      scheduledAt: schedule.scheduledAt,
      url: '/incoming-call',
    },
    // Android 설정
    android: {
      priority: 'high',
      notification: {
        channelId: 'incoming_calls',
        priority: 'max',
        defaultSound: true,
        defaultVibrateTimings: true,
        visibility: 'public',
      },
    },
    // iOS 설정
    apns: {
      payload: {
        aps: {
          sound: 'default',
          badge: 1,
          contentAvailable: true,
        },
      },
      headers: {
        'apns-priority': '10',
      },
    },
    // 웹 푸시 설정
    webpush: {
      headers: {
        Urgency: 'high',
      },
      notification: {
        icon: '/vite.svg',
        badge: '/vite.svg',
        tag: 'incoming-call',
        requireInteraction: true,
        vibrate: [200, 100, 200, 100, 200],
        actions: [
          {
            action: 'answer',
            title: '📞 전화 받기',
          },
          {
            action: 'decline',
            title: '❌ 거절',
          },
        ],
      },
      fcmOptions: {
        link: '/incoming-call',
      },
    },
  };

  try {
    const response = await admin.messaging().send(message);
    console.log(`[FCM] Successfully sent to token ${token.substring(0, 20)}...`, response);
    return { success: true, messageId: response };
  } catch (error) {
    console.error(`[FCM] Failed to send to token ${token.substring(0, 20)}...`, error);

    // 토큰 만료 등 에러 처리
    if (
      error.code === 'messaging/invalid-registration-token' ||
      error.code === 'messaging/registration-token-not-registered'
    ) {
      return { success: false, error: 'invalid_token', shouldRemove: true };
    }

    return { success: false, error: error.message };
  }
}

// ============================================
// 메인 핸들러
// ============================================

/**
 * Lambda 핸들러
 * EventBridge에서 1분마다 호출됨
 */
exports.handler = async (event) => {
  console.log('[Handler] Scheduled call push handler started');
  console.log('[Handler] Event:', JSON.stringify(event));

  // Firebase 초기화
  initializeFirebase();

  // 결과 추적
  const results = {
    processed: 0,
    notified: 0,
    failed: 0,
    errors: [],
  };

  try {
    // 1. 예약된 전화 조회 (1분 이내)
    const schedules = await getUpcomingSchedules();

    if (schedules.length === 0) {
      console.log('[Handler] No upcoming schedules found');
      return {
        statusCode: 200,
        body: JSON.stringify({
          message: 'No upcoming schedules',
          ...results,
        }),
      };
    }

    // 2. 각 예약에 대해 푸시 전송
    for (const schedule of schedules) {
      results.processed++;

      const { userId, scheduledAt, scheduleId } = schedule;
      console.log(`[Handler] Processing schedule for user ${userId} at ${scheduledAt}`);

      // 사용자의 FCM 토큰들 조회
      const tokens = await getUserFcmTokens(userId);

      if (tokens.length === 0) {
        console.log(`[Handler] No FCM tokens found for user ${userId}`);
        results.errors.push({ userId, error: 'no_tokens' });
        continue;
      }

      // 사용자 학습 상태 조회 (상태 기반 알림용)
      const learningState = await getUserLearningState(userId);
      const notificationMessage = generateStateBasedMessage(learningState);
      console.log(`[Handler] Generated message for ${userId}:`, notificationMessage.title);

      // 모든 디바이스에 푸시 전송
      let sentCount = 0;
      for (const tokenRecord of tokens) {
        const result = await sendFcmNotification(tokenRecord.fcmToken, schedule, notificationMessage);

        if (result.success) {
          sentCount++;
        } else if (result.shouldRemove) {
          // 만료된 토큰 삭제 로직 (선택적)
          console.log(`[Handler] Should remove invalid token for device ${tokenRecord.deviceId}`);
        }
      }

      // 최소 하나라도 성공하면 상태 업데이트
      if (sentCount > 0) {
        await updateScheduleStatus(userId, scheduledAt, 'notified');
        results.notified++;
        console.log(`[Handler] Notified ${sentCount}/${tokens.length} devices for user ${userId}`);
      } else {
        results.failed++;
        results.errors.push({ userId, error: 'all_sends_failed' });
      }
    }

    console.log('[Handler] Processing complete:', results);

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'Scheduled call push processing complete',
        ...results,
      }),
    };
  } catch (error) {
    console.error('[Handler] Error:', error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        message: 'Error processing scheduled calls',
        error: error.message,
        ...results,
      }),
    };
  }
};

// ============================================
// 테스트용 함수
// ============================================

/**
 * 로컬 테스트용 직접 실행
 */
if (require.main === module) {
  // 테스트 이벤트
  const testEvent = {
    source: 'aws.events',
    'detail-type': 'Scheduled Event',
    time: new Date().toISOString(),
  };

  exports.handler(testEvent).then(console.log).catch(console.error);
}
