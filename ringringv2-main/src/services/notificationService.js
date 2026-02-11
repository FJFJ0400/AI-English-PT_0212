/**
 * @file services/notificationService.js
 * @description 푸시 알림 및 로컬 알림 서비스
 *
 * 기능:
 * - 푸시 알림 (Firebase Cloud Messaging)
 * - 로컬 알림 (예약 리마인더)
 * - 알림 탭 시 딥링크 처리
 */

import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import { getFromStorage, setToStorage, getDeviceId } from '../utils/helpers';
import { registerFcmToken } from '../utils/api';
import { learningStateService } from './learningStateService';

// 알림 채널 ID
const CHANNEL_AI_SPEAKING = 'ai-speaking-partner';
const CHANNEL_REMINDER = 'reminder';
const CHANNEL_ANALYSIS = 'ai-analysis-report';
const CHANNEL_MOTIVATION = 'motivation';

// 동기부여 메시지 목록
const MOTIVATION_MESSAGES = [
  "오늘도 한 걸음 더 성장하는 당신, 멋져요.",
  "꾸준함이 실력이 됩니다.",
  "영어 실력이 자라고 있어요.",
  "오늘의 대화가 내일의 자신감이 됩니다.",
  "작은 노력이 큰 변화를 만들어요.",
  "당신의 도전을 응원합니다.",
  "매일 조금씩, 어느새 달라진 나.",
  "포기하지 않는 당신이 진짜 멋져요.",
  "오늘도 영어와 친해지는 시간.",
  "Practice makes perfect.",
  "You're doing great.",
  "한 번의 통화가 큰 성장의 시작이에요.",
  "자신감을 갖고 대화해보세요.",
  "실수해도 괜찮아요, 그게 배움이니까.",
  "오늘의 노력이 미래의 나를 바꿔요."
];

/**
 * 알림 서비스 클래스
 */
class NotificationService {
  constructor() {
    this.isInitialized = false;
    this.pushToken = null;
  }

  /**
   * 알림 서비스 초기화
   */
  async initialize() {
    if (this.isInitialized) return;

    // 웹에서는 알림 기능 제한
    if (!Capacitor.isNativePlatform()) {
      console.log('[NotificationService] Running on web, limited functionality');
      this.isInitialized = true;
      return;
    }

    try {
      // 로컬 알림 권한 요청
      await this.requestLocalNotificationPermission();

      // 알림 채널 생성 (Android)
      await this.createNotificationChannels();

      // 푸시 알림 권한 요청 및 등록
      await this.requestPushNotificationPermission();

      // 리스너 등록 (푸시 + 로컬 알림)
      this.registerListeners();

      this.isInitialized = true;
      console.log('[NotificationService] Initialized successfully (push + local)');
    } catch (error) {
      console.error('[NotificationService] Initialization failed:', error);
      // 초기화 실패해도 앱은 계속 동작하도록
      this.isInitialized = true;
    }
  }

  /**
   * 로컬 알림 권한 요청
   */
  async requestLocalNotificationPermission() {
    const permission = await LocalNotifications.requestPermissions();
    console.log('[NotificationService] Local notification permission:', permission);
    return permission.display === 'granted';
  }

  /**
   * 푸시 알림 권한 요청
   */
  async requestPushNotificationPermission() {
    let permStatus = await PushNotifications.checkPermissions();

    if (permStatus.receive === 'prompt') {
      permStatus = await PushNotifications.requestPermissions();
    }

    if (permStatus.receive !== 'granted') {
      console.log('[NotificationService] Push notification permission denied');
      return false;
    }

    // 푸시 알림 등록
    await PushNotifications.register();
    return true;
  }

  /**
   * 알림 채널 생성 (Android)
   */
  async createNotificationChannels() {
    if (Capacitor.getPlatform() !== 'android') return;

    await LocalNotifications.createChannel({
      id: CHANNEL_AI_SPEAKING,
      name: 'AI 스피킹 파트너',
      description: 'AI 전화 관련 알림',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });

    await LocalNotifications.createChannel({
      id: CHANNEL_REMINDER,
      name: '리마인더',
      description: '예약된 AI 전화 리마인더',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });

    await LocalNotifications.createChannel({
      id: CHANNEL_ANALYSIS,
      name: 'AI 분석 리포트',
      description: '대화 분석 결과 알림',
      importance: 4,
      visibility: 1,
      sound: 'default',
    });

    await LocalNotifications.createChannel({
      id: CHANNEL_MOTIVATION,
      name: '동기부여 알림',
      description: '전화 전 동기부여 메시지',
      importance: 4,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
  }

  /**
   * 랜덤 동기부여 메시지 가져오기
   */
  getRandomMotivationMessage() {
    const index = Math.floor(Math.random() * MOTIVATION_MESSAGES.length);
    return MOTIVATION_MESSAGES[index];
  }

  /**
   * 상태 기반 알림 메시지 가져오기 (Zeigarnik Effect)
   * 단순 시간 알림 대신 이전 학습 상태를 반영한 메시지
   *
   * @returns {Object} { title, body, type, data }
   */
  getStateBasedNotificationMessage() {
    try {
      const stateNotification = learningStateService.getStateBasedNotification();
      const tutorName = getFromStorage('tutorName', 'AI Tutor');

      switch (stateNotification.type) {
        case 'interrupted_conversation':
          return {
            title: `${tutorName}에게서 전화가 왔어요`,
            body: stateNotification.message,
            type: 'state_based',
            data: stateNotification.data
          };

        case 'incomplete_grammar':
          return {
            title: `📝 연습이 필요한 표현이 있어요`,
            body: stateNotification.message,
            type: 'state_based',
            data: stateNotification.data
          };

        case 'incomplete_expressions':
          return {
            title: `💡 복습할 표현이 기다리고 있어요`,
            body: stateNotification.message,
            type: 'state_based',
            data: stateNotification.data
          };

        default:
          // 미완료 항목이 없으면 기본 메시지
          return {
            title: `${tutorName}`,
            body: 'AI 튜터가 전화를 걸고 있습니다...',
            type: 'default',
            data: null
          };
      }
    } catch (error) {
      console.error('[NotificationService] State-based message error:', error);
      const tutorName = getFromStorage('tutorName', 'AI Tutor');
      return {
        title: `${tutorName}`,
        body: 'AI 튜터가 전화를 걸고 있습니다...',
        type: 'default',
        data: null
      };
    }
  }

  /**
   * 10분 전 동기부여 메시지 (상태 기반)
   * @returns {Object} { title, body }
   */
  getStateBasedMotivationMessage() {
    try {
      const summary = learningStateService.getLearningStateSummary();
      const tutorName = getFromStorage('tutorName', 'AI Tutor');

      if (summary.hasIncomplete) {
        const total = summary.totalIncomplete;

        if (summary.conversations.count > 0) {
          return {
            title: `🔔 10분 후 ${tutorName}와 통화 예정!`,
            body: `이어서 대화할 내용이 기다리고 있어요`
          };
        }

        if (summary.grammar.count > 0) {
          const latestGrammar = summary.grammar.items[0];
          const original = latestGrammar?.original?.substring(0, 20) || '';
          return {
            title: `🔔 10분 후 ${tutorName}와 통화 예정!`,
            body: original
              ? `"${original}..." 표현을 연습해볼까요?`
              : `문법 교정 ${summary.grammar.count}개를 연습해볼 시간이에요`
          };
        }

        if (summary.expressions.count > 0) {
          return {
            title: `🔔 10분 후 ${tutorName}와 통화 예정!`,
            body: `새로 배운 표현 ${summary.expressions.count}개를 복습해볼까요?`
          };
        }
      }

      // 미완료 항목이 없으면 기본 동기부여 메시지
      return {
        title: `🔔 10분 후 ${tutorName}와 통화 예정!`,
        body: this.getRandomMotivationMessage()
      };
    } catch (error) {
      console.error('[NotificationService] State motivation error:', error);
      const tutorName = getFromStorage('tutorName', 'AI Tutor');
      return {
        title: `🔔 10분 후 ${tutorName}와 통화 예정!`,
        body: this.getRandomMotivationMessage()
      };
    }
  }

  /**
   * 로컬 알림 리스너만 등록
   */
  registerLocalListeners() {
    // 로컬 알림 탭
    LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
      console.log('[NotificationService] Local notification action:', action);
      this.handleNotificationAction(action.notification.extra);
    });
  }

  /**
   * 이벤트 리스너 등록 (푸시 포함 - Firebase 설정 후 사용)
   */
  registerListeners() {
    // 로컬 알림 리스너
    this.registerLocalListeners();

    // 푸시 토큰 수신
    PushNotifications.addListener('registration', async (token) => {
      console.log('[NotificationService] Push registration token:', token.value);
      this.pushToken = token.value;
      setToStorage('pushToken', token.value);

      // 서버에 FCM 토큰 등록
      try {
        const deviceId = getDeviceId();
        const platform = Capacitor.getPlatform();
        await registerFcmToken(deviceId, token.value, platform);
        console.log('[NotificationService] FCM token registered with server');
      } catch (error) {
        console.error('[NotificationService] Failed to register FCM token:', error);
      }
    });

    // 푸시 등록 에러
    PushNotifications.addListener('registrationError', (error) => {
      console.error('[NotificationService] Push registration error:', error);
    });

    // 푸시 알림 수신 (앱이 열려있을 때)
    PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('[NotificationService] Push received:', notification);
      this.handleNotification(notification.data);
    });

    // 푸시 알림 탭 (앱 백그라운드 또는 종료 상태)
    PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      console.log('[NotificationService] Push action:', action);
      this.handleNotificationAction(action.notification.data);
    });
  }

  /**
   * 알림 수신 처리
   */
  handleNotification(data) {
    // 앱이 열려있을 때 알림 수신 시 처리
    if (data?.type === 'incoming_call') {
      // 전화 수신 알림 - 전화 화면으로 이동
      window.dispatchEvent(new CustomEvent('incoming-call', { detail: data }));
    }
  }

  /**
   * 알림 탭 액션 처리
   */
  handleNotificationAction(data) {
    if (!data) return;

    switch (data.type) {
      case 'incoming_call':
        // 전화 수신 화면으로 이동 (실제 전화 오는 것처럼)
        window.location.href = '/incoming-call';
        break;
      case 'analysis_report':
        // 분석 결과 화면으로 이동
        window.location.href = '/analysis';
        break;
      case 'reminder':
        // 홈 화면으로 이동
        window.location.href = '/';
        break;
      default:
        window.location.href = '/';
    }
  }

  /**
   * 예약 리마인더 설정 (전화 스타일)
   * @param {Object} schedule - 일정 정보
   * @param {string} schedule.id - 알림 ID
   * @param {string} schedule.day - 요일 (sunday, monday, ... or sun, mon, ...)
   * @param {string} schedule.time - 시간 (HH:MM)
   */
  async scheduleReminder(schedule) {
    if (!Capacitor.isNativePlatform()) {
      console.log('[NotificationService] Cannot schedule on web');
      return;
    }

    const reminderEnabled = getFromStorage('notification_reminder', true);
    if (!reminderEnabled) {
      console.log('[NotificationService] Reminder notifications disabled');
      return;
    }

    const dayMap = {
      sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
      sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6
    };

    const [hours, minutes] = schedule.time.split(':').map(Number);
    const dayOfWeek = dayMap[schedule.day.toLowerCase()];

    // 다음 발생 시간 계산
    const now = new Date();
    const scheduleDate = new Date();
    scheduleDate.setHours(hours, minutes, 0, 0);

    // 요일 맞추기
    const currentDay = now.getDay();
    let daysUntil = dayOfWeek - currentDay;
    if (daysUntil < 0 || (daysUntil === 0 && scheduleDate <= now)) {
      daysUntil += 7;
    }
    scheduleDate.setDate(scheduleDate.getDate() + daysUntil);

    const notificationId = this.generateNotificationId(schedule.id);

    // 상태 기반 메시지 사용 (Zeigarnik Effect)
    const stateMessage = this.getStateBasedNotificationMessage();

    await LocalNotifications.schedule({
      notifications: [{
        id: notificationId,
        title: stateMessage.title,
        body: stateMessage.body,
        schedule: { at: scheduleDate, repeats: true, allowWhileIdle: true },
        channelId: CHANNEL_AI_SPEAKING,
        sound: 'default',
        importance: 5,  // MAX importance
        visibility: 1,  // PUBLIC
        ongoing: false,
        autoCancel: true,
        extra: {
          type: 'incoming_call',
          scheduleId: schedule.id,
          stateType: stateMessage.type,
          stateData: stateMessage.data,
        },
      }],
    });

    console.log(`[NotificationService] Scheduled call for ${schedule.day} ${schedule.time} (${scheduleDate.toLocaleString()})`);
    return scheduleDate;
  }

  /**
   * 동기부여 알림 예약 (전화 10분 전)
   * @param {Object} schedule - 일정 정보
   * @param {string} schedule.id - 알림 ID
   * @param {string} schedule.day - 요일
   * @param {string} schedule.time - 시간 (HH:MM)
   */
  async scheduleMotivationReminder(schedule) {
    if (!Capacitor.isNativePlatform()) {
      console.log('[NotificationService] Cannot schedule on web');
      return;
    }

    const reminderEnabled = getFromStorage('notification_reminder', true);
    if (!reminderEnabled) {
      console.log('[NotificationService] Reminder notifications disabled');
      return;
    }

    const dayMap = {
      sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
      sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6
    };

    const [hours, minutes] = schedule.time.split(':').map(Number);
    const dayOfWeek = dayMap[schedule.day.toLowerCase()];

    // 다음 발생 시간 계산 (10분 전)
    const now = new Date();
    const reminderDate = new Date();
    reminderDate.setHours(hours, minutes, 0, 0);
    reminderDate.setMinutes(reminderDate.getMinutes() - 10); // 10분 전

    // 요일 맞추기
    const currentDay = now.getDay();
    let daysUntil = dayOfWeek - currentDay;
    if (daysUntil < 0 || (daysUntil === 0 && reminderDate <= now)) {
      daysUntil += 7;
    }
    reminderDate.setDate(reminderDate.getDate() + daysUntil);

    const notificationId = this.generateNotificationId(`motivation-${schedule.id}`);

    // 상태 기반 동기부여 메시지 사용
    const motivationData = this.getStateBasedMotivationMessage();

    await LocalNotifications.schedule({
      notifications: [{
        id: notificationId,
        title: motivationData.title,
        body: motivationData.body,
        schedule: { at: reminderDate, repeats: true, allowWhileIdle: true },
        channelId: CHANNEL_MOTIVATION,
        sound: 'default',
        importance: 4,
        visibility: 1,
        autoCancel: true,
        extra: {
          type: 'reminder',
          scheduleId: schedule.id,
        },
      }],
    });

    console.log(`[NotificationService] Scheduled motivation for ${schedule.day} ${schedule.time} - 10min (${reminderDate.toLocaleString()})`);
    return reminderDate;
  }

  /**
   * 리마인더 취소
   */
  async cancelReminder(scheduleId) {
    if (!Capacitor.isNativePlatform()) return;

    const notificationId = this.generateNotificationId(scheduleId);
    await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });
    console.log(`[NotificationService] Cancelled reminder: ${scheduleId}`);
  }

  /**
   * 모든 예약된 리마인더 동기화
   */
  async syncReminders() {
    if (!Capacitor.isNativePlatform()) return;

    // 기존 알림 모두 취소
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }

    // 저장된 일정 불러오기
    const schedules = getFromStorage('callSchedules', {});
    const reminderEnabled = getFromStorage('notification_reminder', true);

    if (!reminderEnabled) {
      console.log('[NotificationService] Reminders disabled, cleared all');
      return;
    }

    // 새로운 알림 등록
    let scheduledCount = 0;
    for (const [day, daySchedules] of Object.entries(schedules)) {
      for (const schedule of daySchedules) {
        const scheduleInfo = {
          id: `${day}-${schedule.time}`,
          day,
          time: schedule.time,
        };

        // 전화 알림 예약
        await this.scheduleReminder(scheduleInfo);

        // 10분 전 동기부여 알림 예약
        await this.scheduleMotivationReminder(scheduleInfo);

        scheduledCount++;
      }
    }

    console.log(`[NotificationService] Synced ${scheduledCount} reminders (with motivation)`);
  }

  /**
   * 수신 전화 스타일 알림 표시 (테스트용 - 5초 후 발생)
   */
  async showIncomingCallNotification(delaySeconds = 5) {
    if (!Capacitor.isNativePlatform()) {
      console.log('[NotificationService] Cannot show notification on web');
      // 웹에서는 바로 전화 화면으로 이동
      window.location.href = '/incoming-call';
      return;
    }

    const stateMessage = this.getStateBasedNotificationMessage();
    const triggerTime = new Date(Date.now() + delaySeconds * 1000);

    await LocalNotifications.schedule({
      notifications: [{
        id: Math.floor(Math.random() * 100000),
        title: stateMessage.title,
        body: stateMessage.body,
        schedule: { at: triggerTime, allowWhileIdle: true },
        channelId: CHANNEL_AI_SPEAKING,
        sound: 'default',
        importance: 5,
        visibility: 1,
        extra: {
          type: 'incoming_call',
          stateType: stateMessage.type,
          stateData: stateMessage.data,
        },
      }],
    });

    console.log(`[NotificationService] Test call scheduled in ${delaySeconds} seconds`);
  }

  /**
   * 즉시 전화 알림 (테스트용)
   */
  async triggerIncomingCallNow() {
    if (!Capacitor.isNativePlatform()) {
      window.location.href = '/incoming-call';
      return;
    }

    const stateMessage = this.getStateBasedNotificationMessage();

    await LocalNotifications.schedule({
      notifications: [{
        id: Math.floor(Math.random() * 100000),
        title: stateMessage.title,
        body: stateMessage.body,
        channelId: CHANNEL_AI_SPEAKING,
        sound: 'default',
        importance: 5,
        visibility: 1,
        extra: {
          type: 'incoming_call',
          stateType: stateMessage.type,
          stateData: stateMessage.data,
        },
      }],
    });
  }

  /**
   * 분석 완료 알림
   */
  async showAnalysisCompleteNotification() {
    if (!Capacitor.isNativePlatform()) return;

    const analysisEnabled = getFromStorage('notification_analysis', true);
    if (!analysisEnabled) return;

    await LocalNotifications.schedule({
      notifications: [{
        id: Math.floor(Math.random() * 100000),
        title: '📊 AI 분석 리포트가 도착했어요!',
        body: '대화 분석 결과를 확인해보세요.',
        channelId: CHANNEL_ANALYSIS,
        sound: 'default',
        extra: {
          type: 'analysis_report',
        },
      }],
    });
  }

  /**
   * 알림 ID 생성 (문자열을 숫자로 변환)
   */
  generateNotificationId(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // 32비트 정수로 변환
    }
    return Math.abs(hash);
  }

  /**
   * 푸시 토큰 가져오기
   */
  getPushToken() {
    return this.pushToken || getFromStorage('pushToken', null);
  }
}

// 싱글톤 인스턴스
export const notificationService = new NotificationService();
export default notificationService;
