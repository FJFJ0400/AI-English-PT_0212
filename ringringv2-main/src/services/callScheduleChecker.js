/**
 * @file services/callScheduleChecker.js
 * @description 탭이 열려있을 때 예약된 전화 시간 체크
 * 매 10초마다 확인 → 시간 되면 IncomingCall로 이동
 * - 단발성 예약 (ScheduleCall 페이지)
 * - 요일별 반복 일정 (ScheduleSettings 페이지)
 */

import { getFromStorage, setToStorage } from '../utils/helpers'
import { STORAGE_KEYS } from '../constants'
import { isGoogleCalendarConnected, getTodayEvents } from '../utils/googleCalendar'

// 요일 매핑
const DAY_IDS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/**
 * 로컬 스토리지에서 단발성 예약 목록 가져오기
 * @returns {Array} 예약 목록
 */
function getLocalSchedules() {
  const data = getFromStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: [] })
  return data.schedules || []
}

/**
 * 요일별 반복 일정 가져오기
 * @returns {Object} 요일별 일정
 */
function getWeeklySchedules() {
  return getFromStorage('callSchedules', {})
}

/**
 * 오늘 이미 트리거된 요일별 일정 가져오기
 * @returns {Array} 트리거된 일정 키 목록
 */
function getTodayTriggeredWeekly() {
  const today = new Date().toDateString()
  const data = getFromStorage('weeklyTriggered', { date: '', triggered: [] })

  // 날짜가 다르면 초기화
  if (data.date !== today) {
    return []
  }
  return data.triggered || []
}

/**
 * 요일별 일정 트리거됨으로 표시
 * @param {string} key - 요일_시간 형식의 키
 */
function markWeeklyTriggered(key) {
  const today = new Date().toDateString()
  const data = getFromStorage('weeklyTriggered', { date: '', triggered: [] })

  // 날짜가 다르면 초기화
  if (data.date !== today) {
    data.date = today
    data.triggered = []
  }

  if (!data.triggered.includes(key)) {
    data.triggered.push(key)
  }

  setToStorage('weeklyTriggered', data)
}

/**
 * 구글 캘린더 일정 캐시 가져오기
 */
function getGoogleCalendarCache() {
  const data = getFromStorage('googleCalendarCache', { date: '', events: [] })
  const today = new Date().toDateString()

  // 날짜가 다르면 빈 배열 반환
  if (data.date !== today) {
    return []
  }
  return data.events || []
}

/**
 * 구글 캘린더 일정 캐시 저장
 */
function setGoogleCalendarCache(events) {
  const today = new Date().toDateString()
  setToStorage('googleCalendarCache', { date: today, events })
}

/**
 * 구글 캘린더 트리거 체크
 */
function getGoogleTriggered() {
  const today = new Date().toDateString()
  const data = getFromStorage('googleTriggered', { date: '', triggered: [] })
  if (data.date !== today) {
    return []
  }
  return data.triggered || []
}

function markGoogleTriggered(eventId) {
  const today = new Date().toDateString()
  const data = getFromStorage('googleTriggered', { date: '', triggered: [] })
  if (data.date !== today) {
    data.date = today
    data.triggered = []
  }
  if (!data.triggered.includes(eventId)) {
    data.triggered.push(eventId)
  }
  setToStorage('googleTriggered', data)
}

/**
 * 로컬 스토리지에 예약 저장
 * @param {Object} schedule - 예약 정보
 */
export function saveLocalSchedule(schedule) {
  const data = getFromStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: [] })
  const schedules = data.schedules || []

  // 중복 체크
  const exists = schedules.some(s => s.id === schedule.id)
  if (!exists) {
    schedules.push({
      id: schedule.scheduleId || schedule.id,
      scheduledAt: schedule.scheduledAt,
      triggered: false,
      createdAt: new Date().toISOString()
    })
  }

  setToStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules })
}

/**
 * 예약 트리거됨으로 표시
 * @param {string} scheduleId - 예약 ID
 */
function markScheduleTriggered(scheduleId) {
  const data = getFromStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: [] })
  const schedules = data.schedules || []

  const updated = schedules.map(s =>
    s.id === scheduleId ? { ...s, triggered: true } : s
  )

  setToStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: updated })
}

/**
 * 로컬 예약 삭제
 * @param {string} scheduleId - 예약 ID
 */
export function removeLocalSchedule(scheduleId) {
  const data = getFromStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: [] })
  const schedules = data.schedules || []

  const updated = schedules.filter(s => s.id !== scheduleId)

  setToStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: updated })
}

/**
 * 오래된 예약 정리 (지난 예약 삭제)
 */
function cleanupOldSchedules() {
  const data = getFromStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: [] })
  const schedules = data.schedules || []

  const now = new Date()
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)

  // 1시간 이상 지난 트리거된 예약 삭제
  const updated = schedules.filter(s => {
    if (!s.triggered) return true
    const scheduledTime = new Date(s.scheduledAt)
    return scheduledTime > oneHourAgo
  })

  if (updated.length !== schedules.length) {
    setToStorage(STORAGE_KEYS.SCHEDULED_CALLS, { schedules: updated })
  }
}

/**
 * 탭이 열려있을 때 예약된 전화 시간 체크
 */
class CallScheduleChecker {
  constructor() {
    this.intervalId = null
    this.googleSyncIntervalId = null
    this.checkInterval = 10000 // 10초
    this.googleSyncInterval = 5 * 60 * 1000 // 5분
  }

  /**
   * 체커 시작
   */
  start() {
    if (this.intervalId) return

    console.log('[CallScheduleChecker] Starting...')

    // 오래된 예약 정리
    cleanupOldSchedules()

    // 구글 캘린더 동기화 (시작 시)
    this.syncGoogleCalendar()

    // 구글 캘린더 주기적 동기화 (5분마다)
    this.googleSyncIntervalId = setInterval(() => {
      this.syncGoogleCalendar()
    }, this.googleSyncInterval)

    this.intervalId = setInterval(() => {
      this.checkScheduledCalls()
    }, this.checkInterval)

    // 초기 체크
    this.checkScheduledCalls()
  }

  /**
   * 구글 캘린더 동기화
   */
  async syncGoogleCalendar() {
    try {
      if (!isGoogleCalendarConnected()) {
        console.log('[CallScheduleChecker] 구글 캘린더 미연결')
        return
      }

      console.log('[CallScheduleChecker] 구글 캘린더 동기화 중...')
      const events = await getTodayEvents()
      setGoogleCalendarCache(events)
      console.log('[CallScheduleChecker] 구글 캘린더 동기화 완료:', events.length, '개 일정')
    } catch (err) {
      console.error('[CallScheduleChecker] 구글 캘린더 동기화 실패:', err)
    }
  }

  /**
   * 체커 중지
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    if (this.googleSyncIntervalId) {
      clearInterval(this.googleSyncIntervalId)
      this.googleSyncIntervalId = null
    }
    console.log('[CallScheduleChecker] Stopped')
  }

  /**
   * 예약된 전화 확인 (단발성 + 요일별 반복)
   */
  checkScheduledCalls() {
    const now = new Date()
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

    // 1. 단발성 예약 체크
    const schedules = getLocalSchedules()
    for (const schedule of schedules) {
      if (schedule.triggered) continue

      const scheduledTime = new Date(schedule.scheduledAt)
      const diff = scheduledTime - now

      // 예약 시간 ±30초 이내
      if (Math.abs(diff) < 30000) {
        console.log('[CallScheduleChecker] Triggering one-time call:', schedule)
        this.triggerIncomingCall(schedule)
        markScheduleTriggered(schedule.id)
        return
      }
    }

    // 2. 요일별 반복 일정 체크
    const weeklySchedules = getWeeklySchedules()
    const todayDayId = DAY_IDS[now.getDay()] // 오늘 요일 ID
    const todaySchedules = weeklySchedules[todayDayId] || []
    const triggeredToday = getTodayTriggeredWeekly()

    // 디버그 로그 (1분마다)
    if (now.getSeconds() < 10) {
      console.log('[CallScheduleChecker] 현재시간:', currentTime, '요일:', todayDayId)
      console.log('[CallScheduleChecker] 오늘 일정:', todaySchedules)
      console.log('[CallScheduleChecker] 전체 일정:', weeklySchedules)
    }

    for (const schedule of todaySchedules) {
      const key = `${todayDayId}_${schedule.time}`

      // 이미 오늘 트리거됨
      if (triggeredToday.includes(key)) continue

      // 예약 시간 파싱
      const [hours, minutes] = schedule.time.split(':').map(Number)
      const scheduledTime = new Date(now)
      scheduledTime.setHours(hours, minutes, 0, 0)

      const diff = scheduledTime - now

      // 디버그: 가까운 일정이면 로그
      if (Math.abs(diff) < 120000) { // 2분 이내
        console.log('[CallScheduleChecker] 가까운 일정:', schedule.time, 'diff:', Math.round(diff/1000), '초')
      }

      // 예약 시간 ±30초 이내
      if (Math.abs(diff) < 30000) {
        console.log('[CallScheduleChecker] 🔔 전화 트리거!', schedule, 'day:', todayDayId)
        this.triggerIncomingCall({ ...schedule, type: 'weekly', dayId: todayDayId })
        markWeeklyTriggered(key)
        return
      }
    }

    // 3. 구글 캘린더 일정 체크
    const googleEvents = getGoogleCalendarCache()
    const googleTriggered = getGoogleTriggered()

    for (const event of googleEvents) {
      // 이미 트리거됨
      if (googleTriggered.includes(event.id)) continue

      // 종일 일정은 스킵
      if (event.isAllDay) continue

      const eventStart = new Date(event.start)
      const diff = eventStart - now

      // 디버그: 가까운 일정이면 로그
      if (Math.abs(diff) < 120000) {
        console.log('[CallScheduleChecker] 구글 일정 가까움:', event.title, 'diff:', Math.round(diff/1000), '초')
      }

      // 일정 시작 시간 ±30초 이내
      if (Math.abs(diff) < 30000) {
        console.log('[CallScheduleChecker] 🔔 구글 캘린더 전화 트리거!', event.title)
        this.triggerIncomingCall({ ...event, type: 'google' })
        markGoogleTriggered(event.id)
        return
      }
    }
  }

  /**
   * 전화 수신 화면으로 이동
   * @param {Object} schedule - 예약 정보
   */
  triggerIncomingCall(schedule) {
    // 현재 페이지가 /call 또는 /incoming-call이 아닐 때만
    const currentPath = window.location.pathname
    if (currentPath.includes('/call') || currentPath.includes('/incoming-call')) {
      console.log('[CallScheduleChecker] Already on call page, skipping')
      return
    }

    // 전화 수신 화면으로 이동
    window.location.href = '/incoming-call'
  }

  /**
   * 다음 예약 시간 가져오기
   * @returns {Date|null} 다음 예약 시간
   */
  getNextScheduledTime() {
    const schedules = getLocalSchedules()
    const now = new Date()

    const futureSchedules = schedules
      .filter(s => !s.triggered && new Date(s.scheduledAt) > now)
      .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))

    return futureSchedules.length > 0 ? new Date(futureSchedules[0].scheduledAt) : null
  }
}

export const callScheduleChecker = new CallScheduleChecker()
export default callScheduleChecker
