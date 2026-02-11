/**
 * @file learningStateService.js
 * @description 상태 기반 알림을 위한 학습 상태 추적 서비스
 *
 * Zeigarnik Effect (인지적 미완성 효과) 활용:
 * - 단순 시간 알림 X → 이전 학습 상태를 드러내는 상태 알림 O
 * - "AI 전화 영어 시간입니다" X → "어제 배운 '요청 문장'이 아직 미완성입니다" O
 *
 * 추적 항목:
 * 1. 문법 교정 미완료 (grammar corrections not practiced)
 * 2. 표현 학습 미완료 (expressions not reviewed)
 * 3. 대화 중단 지점 (interrupted conversations)
 *
 * 서버 동기화:
 * - 학습 상태 변경 시 자동으로 DynamoDB에 동기화
 * - Lambda 푸시 알림에서 상태 기반 메시지 생성에 활용
 */

import { STORAGE_KEYS } from '../constants'
import { saveLearningState as saveLearningStateToServer } from '../utils/api'

// ============================================
// 유틸리티 함수
// ============================================

function getFromStorage(key, defaultValue = null) {
  try {
    const item = localStorage.getItem(key)
    return item ? JSON.parse(item) : defaultValue
  } catch {
    return defaultValue
  }
}

function setToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {
    console.error('Storage error:', e)
  }
}

// ============================================
// 상수
// ============================================

const MAX_ITEMS = 20 // 각 카테고리별 최대 저장 항목 수
const ITEM_EXPIRY_DAYS = 7 // 항목 만료 기간 (일)

// 서버 동기화 디바운스 타이머
let syncDebounceTimer = null
const SYNC_DEBOUNCE_MS = 2000 // 2초 디바운스

// ============================================
// 문법 교정 관리
// ============================================

/**
 * 미완료 문법 교정 목록 조회
 * @returns {Array} 문법 교정 항목 배열
 */
export function getIncompleteGrammar() {
  const items = getFromStorage(STORAGE_KEYS.INCOMPLETE_GRAMMAR, [])
  return filterExpiredItems(items)
}

/**
 * 문법 교정 항목 추가
 * @param {Object} correction - { original, corrected, explanation, sessionId }
 */
export function addGrammarCorrection(correction) {
  const items = getIncompleteGrammar()

  // 중복 체크 (같은 교정은 추가하지 않음)
  const exists = items.some(
    item => item.original === correction.original && item.corrected === correction.corrected
  )
  if (exists) return

  const newItem = {
    id: `grammar_${Date.now()}`,
    ...correction,
    createdAt: new Date().toISOString(),
    practiced: false
  }

  const updated = [newItem, ...items].slice(0, MAX_ITEMS)
  setToStorage(STORAGE_KEYS.INCOMPLETE_GRAMMAR, updated)
  updateLastModified()
}

/**
 * 여러 문법 교정 항목 일괄 추가
 * @param {Array} corrections - 교정 배열
 * @param {string} sessionId - 세션 ID
 */
export function addGrammarCorrections(corrections, sessionId) {
  if (!corrections || corrections.length === 0) return

  corrections.forEach(correction => {
    addGrammarCorrection({
      original: correction.original || correction.user_said,
      corrected: correction.corrected || correction.should_say,
      explanation: correction.explanation || correction.reason,
      sessionId
    })
  })
}

/**
 * 문법 교정 항목 완료 처리
 * @param {string} id - 항목 ID
 */
export function markGrammarPracticed(id) {
  const items = getIncompleteGrammar()
  const updated = items.filter(item => item.id !== id)
  setToStorage(STORAGE_KEYS.INCOMPLETE_GRAMMAR, updated)
  updateLastModified()
}

/**
 * 모든 문법 교정 완료 처리
 */
export function markAllGrammarPracticed() {
  setToStorage(STORAGE_KEYS.INCOMPLETE_GRAMMAR, [])
  updateLastModified()
}

// ============================================
// 표현 학습 관리
// ============================================

/**
 * 미복습 표현 목록 조회
 * @returns {Array} 표현 항목 배열
 */
export function getIncompleteExpressions() {
  const items = getFromStorage(STORAGE_KEYS.INCOMPLETE_EXPRESSIONS, [])
  return filterExpiredItems(items)
}

/**
 * 표현 학습 항목 추가
 * @param {Object} expression - { phrase, meaning, example, sessionId }
 */
export function addExpression(expression) {
  const items = getIncompleteExpressions()

  // 중복 체크
  const exists = items.some(item => item.phrase === expression.phrase)
  if (exists) return

  const newItem = {
    id: `expr_${Date.now()}`,
    ...expression,
    createdAt: new Date().toISOString(),
    reviewed: false
  }

  const updated = [newItem, ...items].slice(0, MAX_ITEMS)
  setToStorage(STORAGE_KEYS.INCOMPLETE_EXPRESSIONS, updated)
  updateLastModified()
}

/**
 * 여러 표현 일괄 추가
 * @param {Array} expressions - 표현 배열
 * @param {string} sessionId - 세션 ID
 */
export function addExpressions(expressions, sessionId) {
  if (!expressions || expressions.length === 0) return

  expressions.forEach(expr => {
    addExpression({
      phrase: expr.phrase || expr.expression || expr.word,
      meaning: expr.meaning || expr.definition,
      example: expr.example,
      sessionId
    })
  })
}

/**
 * 표현 복습 완료 처리
 * @param {string} id - 항목 ID
 */
export function markExpressionReviewed(id) {
  const items = getIncompleteExpressions()
  const updated = items.filter(item => item.id !== id)
  setToStorage(STORAGE_KEYS.INCOMPLETE_EXPRESSIONS, updated)
  updateLastModified()
}

/**
 * 모든 표현 복습 완료 처리
 */
export function markAllExpressionsReviewed() {
  setToStorage(STORAGE_KEYS.INCOMPLETE_EXPRESSIONS, [])
  updateLastModified()
}

// ============================================
// 대화 중단 관리
// ============================================

/**
 * 중단된 대화 목록 조회
 * @returns {Array} 중단된 대화 배열
 */
export function getInterruptedConversations() {
  const items = getFromStorage(STORAGE_KEYS.INTERRUPTED_CONVERSATIONS, [])
  return filterExpiredItems(items)
}

/**
 * 중단된 대화 저장
 * @param {Object} conversation - { sessionId, topic, lastMessage, scenario, turnCount }
 */
export function saveInterruptedConversation(conversation) {
  const items = getInterruptedConversations()

  // 같은 세션 중복 제거
  const filtered = items.filter(item => item.sessionId !== conversation.sessionId)

  const newItem = {
    id: `conv_${Date.now()}`,
    ...conversation,
    createdAt: new Date().toISOString(),
    resumed: false
  }

  const updated = [newItem, ...filtered].slice(0, MAX_ITEMS)
  setToStorage(STORAGE_KEYS.INTERRUPTED_CONVERSATIONS, updated)
  updateLastModified()
}

/**
 * 대화 재개 완료 처리
 * @param {string} sessionId - 세션 ID
 */
export function markConversationResumed(sessionId) {
  const items = getInterruptedConversations()
  const updated = items.filter(item => item.sessionId !== sessionId)
  setToStorage(STORAGE_KEYS.INTERRUPTED_CONVERSATIONS, updated)
  updateLastModified()
}

/**
 * 모든 중단 대화 완료 처리
 */
export function markAllConversationsResumed() {
  setToStorage(STORAGE_KEYS.INTERRUPTED_CONVERSATIONS, [])
  updateLastModified()
}

// ============================================
// 상태 알림 메시지 생성 (Zeigarnik Effect)
// ============================================

/**
 * 현재 학습 상태 기반 알림 메시지 생성
 * @returns {Object} { type, message, data, priority }
 */
export function getStateBasedNotification() {
  const grammar = getIncompleteGrammar()
  const expressions = getIncompleteExpressions()
  const conversations = getInterruptedConversations()

  // 우선순위: 중단된 대화 > 문법 교정 > 표현 학습

  // 1. 중단된 대화가 있는 경우
  if (conversations.length > 0) {
    const latest = conversations[0]
    const timeAgo = getTimeAgo(latest.createdAt)

    return {
      type: 'interrupted_conversation',
      priority: 1,
      message: getConversationMessage(latest, timeAgo),
      data: latest
    }
  }

  // 2. 미완료 문법 교정이 있는 경우
  if (grammar.length > 0) {
    const latest = grammar[0]
    const timeAgo = getTimeAgo(latest.createdAt)

    return {
      type: 'incomplete_grammar',
      priority: 2,
      message: getGrammarMessage(latest, grammar.length, timeAgo),
      data: { latest, count: grammar.length, items: grammar.slice(0, 3) }
    }
  }

  // 3. 미복습 표현이 있는 경우
  if (expressions.length > 0) {
    const latest = expressions[0]
    const timeAgo = getTimeAgo(latest.createdAt)

    return {
      type: 'incomplete_expressions',
      priority: 3,
      message: getExpressionMessage(latest, expressions.length, timeAgo),
      data: { latest, count: expressions.length, items: expressions.slice(0, 3) }
    }
  }

  // 4. 아무것도 없는 경우 - 기본 메시지
  return {
    type: 'default',
    priority: 4,
    message: getDefaultMessage(),
    data: null
  }
}

/**
 * 모든 학습 상태 요약 조회
 * @returns {Object} { grammar, expressions, conversations, hasIncomplete }
 */
export function getLearningStateSummary() {
  const grammar = getIncompleteGrammar()
  const expressions = getIncompleteExpressions()
  const conversations = getInterruptedConversations()

  return {
    grammar: {
      count: grammar.length,
      items: grammar.slice(0, 5)
    },
    expressions: {
      count: expressions.length,
      items: expressions.slice(0, 5)
    },
    conversations: {
      count: conversations.length,
      items: conversations.slice(0, 3)
    },
    hasIncomplete: grammar.length > 0 || expressions.length > 0 || conversations.length > 0,
    totalIncomplete: grammar.length + expressions.length + conversations.length
  }
}

// ============================================
// 알림 메시지 템플릿
// ============================================

function getConversationMessage(conversation, timeAgo) {
  const topic = conversation.topic || conversation.scenario?.title || '대화'

  const templates = [
    `${timeAgo} 중단된 '${topic}' 대화를 이어가볼까요?`,
    `아직 끝나지 않은 이야기가 있어요. ${topic} 계속할까요?`,
    `${topic} 대화가 중간에 멈췄어요. 이어서 해볼까요?`,
    `미완성 대화가 기다리고 있어요! ${topic} 마저 해볼까요?`
  ]

  return templates[Math.floor(Math.random() * templates.length)]
}

function getGrammarMessage(correction, count, timeAgo) {
  const original = truncate(correction.original, 20)

  const templates = [
    `${timeAgo} 교정받은 "${original}" 표현, 연습해볼까요?`,
    `문법 교정 ${count}개가 복습을 기다리고 있어요!`,
    `"${original}" - 이 문장, 아직 연습 안 했죠?`,
    `교정받은 표현 ${count}개! 지금 연습하면 완벽해져요`
  ]

  return templates[Math.floor(Math.random() * templates.length)]
}

function getExpressionMessage(expression, count, timeAgo) {
  const phrase = truncate(expression.phrase, 20)

  const templates = [
    `${timeAgo} 배운 "${phrase}" 표현, 기억나세요?`,
    `새로 배운 표현 ${count}개! 복습하면 내 것이 돼요`,
    `"${phrase}" - 오늘 한 번 더 연습해볼까요?`,
    `${count}개의 표현이 복습을 기다리고 있어요!`
  ]

  return templates[Math.floor(Math.random() * templates.length)]
}

function getDefaultMessage() {
  const templates = [
    '오늘도 영어 실력을 키워볼까요?',
    '새로운 표현을 배워볼 시간이에요!',
    '짧은 대화로 하루를 시작해보세요',
    '오늘의 영어 대화, 준비됐나요?'
  ]

  return templates[Math.floor(Math.random() * templates.length)]
}

// ============================================
// 헬퍼 함수
// ============================================

function filterExpiredItems(items) {
  const expiryDate = new Date()
  expiryDate.setDate(expiryDate.getDate() - ITEM_EXPIRY_DAYS)

  return items.filter(item => {
    const itemDate = new Date(item.createdAt)
    return itemDate > expiryDate
  })
}

function updateLastModified() {
  setToStorage(STORAGE_KEYS.LEARNING_STATE_LAST_UPDATED, new Date().toISOString())

  // 서버 동기화 (디바운스)
  scheduleSyncToServer()
}

/**
 * 서버 동기화 예약 (디바운스)
 * 여러 변경이 연속으로 발생해도 마지막 한 번만 동기화
 */
function scheduleSyncToServer() {
  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer)
  }

  syncDebounceTimer = setTimeout(() => {
    syncToServer()
  }, SYNC_DEBOUNCE_MS)
}

/**
 * 현재 학습 상태를 서버에 동기화
 * Lambda 푸시 알림에서 상태 기반 메시지 생성에 사용
 */
async function syncToServer() {
  try {
    const grammar = getIncompleteGrammar()
    const expressions = getIncompleteExpressions()
    const conversations = getInterruptedConversations()

    // 동기화할 데이터가 없으면 스킵
    if (grammar.length === 0 && expressions.length === 0 && conversations.length === 0) {
      console.log('[LearningState] No data to sync')
      return
    }

    const learningState = {
      incompleteGrammar: grammar.slice(0, 10), // 최대 10개만 동기화
      incompleteExpressions: expressions.slice(0, 10),
      interruptedConversations: conversations.slice(0, 5),
      lastUpdated: new Date().toISOString(),
    }

    await saveLearningStateToServer(learningState)
    console.log('[LearningState] Synced to server:', {
      grammar: grammar.length,
      expressions: expressions.length,
      conversations: conversations.length,
    })
  } catch (err) {
    // 동기화 실패해도 로컬 기능은 계속 동작
    console.warn('[LearningState] Failed to sync to server:', err.message)
  }
}

function getTimeAgo(dateString) {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now - date
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 60) return '방금'
  if (diffHours < 24) return `${diffHours}시간 전`
  if (diffDays === 1) return '어제'
  if (diffDays < 7) return `${diffDays}일 전`
  return '지난주'
}

function truncate(str, maxLength) {
  if (!str) return ''
  if (str.length <= maxLength) return str
  return str.slice(0, maxLength) + '...'
}

// ============================================
// 학습 상태 초기화
// ============================================

/**
 * 모든 학습 상태 초기화 (개발용)
 */
export function clearAllLearningStates() {
  setToStorage(STORAGE_KEYS.INCOMPLETE_GRAMMAR, [])
  setToStorage(STORAGE_KEYS.INCOMPLETE_EXPRESSIONS, [])
  setToStorage(STORAGE_KEYS.INTERRUPTED_CONVERSATIONS, [])
  updateLastModified()
}

// ============================================
// Export
// ============================================

// 서버 동기화 함수 개별 export
export { syncToServer }

export const learningStateService = {
  // 문법 교정
  getIncompleteGrammar,
  addGrammarCorrection,
  addGrammarCorrections,
  markGrammarPracticed,
  markAllGrammarPracticed,

  // 표현 학습
  getIncompleteExpressions,
  addExpression,
  addExpressions,
  markExpressionReviewed,
  markAllExpressionsReviewed,

  // 중단된 대화
  getInterruptedConversations,
  saveInterruptedConversation,
  markConversationResumed,
  markAllConversationsResumed,

  // 상태 알림
  getStateBasedNotification,
  getLearningStateSummary,

  // 서버 동기화
  syncToServer,

  // 유틸리티
  clearAllLearningStates
}

export default learningStateService
