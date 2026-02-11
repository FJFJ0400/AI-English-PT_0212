/**
 * @file utils/api.js
 * @description AWS Lambda API ?듭떊 諛??뚯꽦 泥섎━ ?좏떥由ы떚
 *
 * ??紐⑤뱢? ?ㅼ쓬 湲곕뒫???쒓났?⑸땲??
 * - AI 梨꾪똿 (Claude via Bedrock)
 * - ?띿뒪???뚯꽦 蹂??(TTS via Polly)
 * - ?뚯꽦 ?띿뒪??蹂??(STT)
 * - ???遺꾩꽍
 *
 * 紐⑤뱺 API???⑥씪 Lambda ?붾뱶?ъ씤?몃? ?듯빐 action ?뚮씪誘명꽣濡?援щ텇?⑸땲??
 */

import { API_URL, FCM_API_URL, SPEEDS } from '../constants'
import { getTutorSettings } from './helpers'
import { cognitoService } from '../auth'

// ============================================
// API ?≪뀡 ????뺤쓽
// ============================================

/**
 * API ?≪뀡 ????곸닔
 * @constant {Object}
 */
const API_ACTIONS = {
  CHAT: 'chat',           // AI ???  TTS: 'tts',             // ?띿뒪?????뚯꽦
  STT: 'stt',             // ?뚯꽦 ???띿뒪??  TRANSLATE: 'translate', // 踰덉뿭
  ANALYZE: 'analyze',     // ???遺꾩꽍
}

// ============================================
// ?대? ?ы띁 ?⑥닔
// ============================================

/**
 * ?몄쬆 ?ㅻ뜑瑜?媛?몄삤???⑥닔
 * Cognito ?좏겙???덉쑝硫?Authorization ?ㅻ뜑???ы븿
 *
 * @private
 * @returns {Promise<Object>} ?몄쬆 ?ㅻ뜑 媛앹껜
 */
async function getAuthHeaders() {
  try {
    if (cognitoService.isAuthenticated()) {
      const accessToken = await cognitoService.getAccessToken()
      if (accessToken) {
        return {
          'Authorization': `Bearer ${accessToken}`,
        }
      }
    }
  } catch (error) {
    console.warn('[API] Failed to get auth token:', error)
  }
  return {}
}

/**
 * ?꾩옱 ?ъ슜??ID瑜?媛?몄삤???⑥닔
 * Cognito userId ?꾩닔 (濡쒓렇???꾩닔 ??
 *
 * @returns {string|null} Cognito userId
 */
export function getUserId() {
  return cognitoService.getUserIdFromToken()
}

/**
 * API ?붿껌???섑뻾?섎뒗 怨듯넻 ?⑥닔
 * 紐⑤뱺 API ?몄텧?먯꽌 ?ъ슜?섎뒗 以묐났 濡쒖쭅???듯빀
 * ?몄쬆???ъ슜?먯쓽 寃쎌슦 ?먮룞?쇰줈 Authorization ?ㅻ뜑 異붽?
 *
 * @private
 * @param {Object} body - ?붿껌 蹂몃Ц
 * @param {string} actionName - 濡쒓퉭???≪뀡 ?대쫫
 * @returns {Promise<Object>} API ?묐떟 ?곗씠?? * @throws {Error} API ?붿껌 ?ㅽ뙣 ?? */
async function apiRequest(body, actionName) {
  try {
    const authHeaders = await getAuthHeaders()
    const userId = getUserId()

    // userId瑜?body??異붽? (濡쒓렇???꾩닔)
    const requestBody = {
      ...body,
      userId,
    }

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(requestBody),
    })

    // ?몄쬆 留뚮즺 ??泥섎━
    if (response.status === 401) {
      console.warn('[API] Authentication expired')
      cognitoService.clearTokens()
      // 濡쒓렇???섏씠吏濡?由щ떎?대젆?몃뒗 而댄룷?뚰듃?먯꽌 泥섎━
    }

    if (!response.ok) {
      throw new Error(`${actionName} API error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error(`[API] ${actionName} Error:`, error)
    throw error
  }
}

/**
 * Blob??Base64 臾몄옄?대줈 蹂?? *
 * @private
 * @param {Blob} blob - 蹂?섑븷 Blob 媛앹껜
 * @returns {Promise<string>} Base64 ?몄퐫?⑸맂 臾몄옄?? */
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      // data:audio/webm;base64,XXXX ?뺤떇?먯꽌 base64 遺遺꾨쭔 異붿텧
      const base64 = reader.result.split(',')[1]
      resolve(base64)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// ============================================
// AI 梨꾪똿 API
// ============================================

/**
 * AI ?쒗꽣?먭쾶 硫붿떆吏瑜?蹂대궡怨??묐떟 諛쏄린
 * AWS Bedrock??Claude 紐⑤뜽???ъ슜
 *
 * @param {Array} messages - ????덉뒪?좊━
 * @param {Object} messages[].role - 硫붿떆吏 ??븷 ('user' | 'assistant')
 * @param {string} messages[].content - 硫붿떆吏 ?댁슜
 * @param {Object} [settings] - ?쒗꽣 ?ㅼ젙 (?놁쑝硫?濡쒖뺄?ㅽ넗由ъ??먯꽌 濡쒕뱶)
 * @returns {Promise<Object>} AI ?묐떟
 * @returns {string} return.message - AI???묐떟 硫붿떆吏
 *
 * @example
 * const response = await sendMessage([
 *   { role: 'user', content: 'Hello!' }
 * ])
 * console.log(response.message) // "Hello! How are you today?"
 */
export async function sendMessage(messages, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: API_ACTIONS.CHAT,
      messages,
      settings: currentSettings,
    },
    'Chat'
  )
}

// ============================================
// ???遺꾩꽍 API
// ============================================

/**
 * ????댁슜??AI濡?遺꾩꽍
 * CAFP ?먯닔, ?꾨윭?뚮뱶, 臾몃쾿 ?ㅻ쪟 ?깆쓣 遺꾩꽍
 *
 * @param {Array} messages - 遺꾩꽍?????硫붿떆吏 諛곗뿴
 * @param {Object} [settings] - ?쒗꽣 ?ㅼ젙 (correctionFocus ???ы븿)
 * @returns {Promise<Object>} 遺꾩꽍 寃곌낵
 * @returns {Object} return.analysis - 遺꾩꽍 ?곗씠?? * @returns {Object} return.analysis.cafp_scores - CAFP ?먯닔
 * @returns {Object} return.analysis.fillers - ?꾨윭?뚮뱶 遺꾩꽍
 * @returns {Array} return.analysis.grammar_corrections - 臾몃쾿 援먯젙 紐⑸줉
 * @returns {Object} return.analysis.vocabulary - ?댄쐶 遺꾩꽍
 * @returns {string} return.analysis.overall_feedback - 醫낇빀 ?쇰뱶諛? *
 * @example
 * const result = await analyzeConversation(messages, settings)
 * console.log(result.analysis.cafp_scores.fluency) // 75
 */
export async function analyzeConversation(messages, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: API_ACTIONS.ANALYZE,
      messages,
      settings: currentSettings,
    },
    'Analyze'
  )
}

// ============================================
// ?ㅼ쓬 ????뚰듃 API
// ============================================

/**
 * ???留λ씫??留욌뒗 ?ㅼ쓬 ????뚰듃 ?앹꽦
 * AI ?묐떟 ???ъ슜?먭? 留먰븷 ???덈뒗 ?덉떆 臾몄옣 ?쒓났
 *
 * @param {Array} messages - ????덉뒪?좊━
 * @param {string} aiMessage - 理쒓렐 AI ?묐떟
 * @param {Object} [settings=null] - ?쒗꽣 ?ㅼ젙 (?쒖씠????
 * @returns {Promise<Object>} ?뚰듃 寃곌낵
 * @returns {Array<string>} return.hints - ?묐떟 ?뚰듃 諛곗뿴 (3媛?
 * @returns {boolean} return.success - ?깃났 ?щ?
 *
 * @example
 * const result = await getAnswerHints(messages, "How was your weekend?", settings)
 * console.log(result.hints) // ["It was great!", "I stayed home.", "What about yours?"]
 */
export async function getAnswerHints(messages, aiMessage, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: 'generate_hints',
      messages: messages.slice(-4),  // 理쒓렐 4媛?硫붿떆吏留??꾩넚
      aiMessage,
      settings: currentSettings,
    },
    'GenerateHints'
  )
}

// ============================================
// 踰덉뿭 API
// ============================================

/**
 * ?띿뒪??踰덉뿭 (AWS Translate)
 * 湲곕낯?곸쑝濡??곸뼱 ???쒓뎅??踰덉뿭
 *
 * @param {string} text - 踰덉뿭???띿뒪?? * @param {string} [sourceLang='en'] - ?먮낯 ?몄뼱 肄붾뱶
 * @param {string} [targetLang='ko'] - ????몄뼱 肄붾뱶
 * @returns {Promise<Object>} 踰덉뿭 寃곌낵
 * @returns {string} return.translation - 踰덉뿭???띿뒪?? * @returns {boolean} return.success - ?깃났 ?щ?
 *
 * @example
 * const result = await translateText("Hello, how are you?")
 * console.log(result.translation) // "?덈뀞?섏꽭?? ?대뼸寃?吏?댁꽭??"
 */
export async function translateText(text, sourceLang = 'en', targetLang = 'ko') {
  return apiRequest(
    {
      action: API_ACTIONS.TRANSLATE,
      text,
      sourceLang,
      targetLang,
    },
    'Translate'
  )
}

// ============================================
// ?뚯꽦 ?⑹꽦 (TTS) API
// ============================================

/**
 * ?띿뒪?몃? ?뚯꽦?쇰줈 蹂??(AWS Polly)
 *
 * @param {string} text - 蹂?섑븷 ?띿뒪?? * @param {Object} [settings] - ?쒗꽣 ?ㅼ젙 (?뚯꽦, ?띾룄 ??
 * @returns {Promise<Object>} TTS ?묐떟
 * @returns {string} return.audio - Base64 ?몄퐫?⑸맂 ?ㅻ뵒???곗씠?? *
 * @example
 * const response = await textToSpeech("Hello, how are you?")
 * await playAudioBase64(response.audio)
 */
export async function textToSpeech(text, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: API_ACTIONS.TTS,
      text,
      settings: currentSettings,
    },
    'TTS'
  )
}

/**
 * Base64 ?몄퐫?⑸맂 ?ㅻ뵒?ㅻ? ?ъ깮
 *
 * @param {string} base64Audio - Base64 ?몄퐫?⑸맂 ?ㅻ뵒???곗씠?? * @param {Object} [audioRef] - React ref 媛앹껜 (?ъ깮 以??ㅻ뵒??李몄“ ??μ슜)
 * @returns {Promise<void>} ?ъ깮 ?꾨즺 ??resolve
 *
 * @example
 * // 湲곕낯 ?ъ슜
 * await playAudioBase64(audioData)
 *
 * // ref? ?④퍡 ?ъ슜 (?ъ깮 以??뺤? 媛?ν븯?꾨줉)
 * const audioRef = useRef(null)
 * await playAudioBase64(audioData, audioRef)
 * // ?뺤?: audioRef.current?.pause()
 */
// ?꾩뿭 ?ㅻ뵒??異붿쟻 (?섏씠吏 ?댄깉 ???뺤???
let globalAudioElement = null
let audioAborted = false // ?ㅻ뵒???ъ깮 李⑤떒 ?뚮옒洹?
/**
 * 紐⑤뱺 ?ㅻ뵒??媛뺤젣 ?뺤?
 * ?섏씠吏 ?댄깉 ???몄텧?섏뿬 ?ъ깮 以묒씤 紐⑤뱺 ?ㅻ뵒?ㅻ? 以묒?
 */
export function stopAllAudio() {
  console.log('[Audio] stopAllAudio called')

  // ???ㅻ뵒???ъ깮 李⑤떒
  audioAborted = true

  // ?꾩뿭 ?ㅻ뵒???뺤?
  if (globalAudioElement) {
    try {
      globalAudioElement.pause()
      globalAudioElement.currentTime = 0
      globalAudioElement.src = ''
      globalAudioElement = null
      console.log('[Audio] Global audio stopped')
    } catch (e) {
      console.warn('[Audio] Error stopping global audio:', e)
    }
  }

  // 釉뚮씪?곗? TTS ?뺤?
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel()
    console.log('[Audio] Speech synthesis cancelled')
  }

  // 紐⑤뱺 audio ?쒓렇 ?뺤? (?덉쟾?μ튂)
  try {
    document.querySelectorAll('audio').forEach(audio => {
      audio.pause()
      audio.currentTime = 0
      audio.src = ''
    })
  } catch (e) {
    console.warn('[Audio] Error stopping all audio elements:', e)
  }
}

/**
 * ?ㅻ뵒???ъ깮 李⑤떒 ?댁젣 (???듯솕 ?쒖옉 ???몄텧)
 */
export function resetAudioAbort() {
  audioAborted = false
  console.log('[Audio] Audio abort reset')
}

export function playAudioBase64(base64Audio, audioRef = null) {
  return new Promise((resolve, reject) => {
    try {
      // ?ㅻ뵒???ъ깮 李⑤떒 ?곹깭 泥댄겕
      if (audioAborted) {
        console.log('[Audio] playAudioBase64 blocked - audio aborted')
        resolve() // reject ???resolve濡??뺤긽 醫낅즺
        return
      }

      // ?댁쟾 ?ㅻ뵒?ㅺ? ?덉쑝硫?癒쇱? ?뺤?
      if (audioRef?.current) {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
        audioRef.current = null
      }

      // ?꾩뿭 ?ㅻ뵒?ㅻ룄 ?뺤?
      if (globalAudioElement) {
        globalAudioElement.pause()
        globalAudioElement = null
      }

      // 釉뚮씪?곗? TTS???뺤? (?뱀떆 ?ъ깮 以묒씠硫?
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel()
      }

      const audio = new Audio(`data:audio/mpeg;base64,${base64Audio}`)

      // ?꾩뿭 異붿쟻?????      globalAudioElement = audio

      // audioRef媛 ?쒓났?섎㈃ 李몄“ ???(?뺤? 媛?ν븯?꾨줉)
      if (audioRef) {
        audioRef.current = audio
      }

      audio.onended = () => {
        globalAudioElement = null
        if (audioRef) audioRef.current = null
        resolve()
      }

      audio.onerror = (err) => {
        globalAudioElement = null
        if (audioRef) audioRef.current = null
        reject(err)
      }

      audio.play()
    } catch (error) {
      reject(error)
    }
  })
}

/**
 * 釉뚮씪?곗? ?댁옣 TTS瑜??ъ슜???대갚 ?뚯꽦 ?ъ깮
 * AWS Polly ?ㅽ뙣 ???ъ슜
 *
 * @param {string} text - ?쎌쓣 ?띿뒪?? * @param {Object} [settings] - ?ㅼ젙 媛앹껜
 * @param {string} [settings.speed] - ?띾룄 ('slow' | 'normal' | 'fast')
 * @returns {Promise<void>} ?ъ깮 ?꾨즺 ??resolve
 *
 * @example
 * await speakWithBrowserTTS("Hello!", { speed: 'slow' })
 */
export function speakWithBrowserTTS(text, settings = null) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) {
      console.warn('[TTS] Browser speech synthesis not supported')
      resolve() // 吏?먰븯吏 ?딆쑝硫?議곗슜???꾨즺
      return
    }

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US'

    // ?띾룄 ?ㅼ젙 ?곸슜
    const speedConfig = SPEEDS.find(s => s.id === settings?.speed)
    utterance.rate = speedConfig?.rate || 1.0

    utterance.onend = () => resolve()
    utterance.onerror = (err) => {
      console.error('[TTS] Browser TTS error:', err)
      resolve() // ?먮윭媛 ?섎룄 吏꾪뻾
    }

    speechSynthesis.speak(utterance)
  })
}

/**
 * TTS ?ъ깮 (Polly ?곗꽑, ?ㅽ뙣 ??釉뚮씪?곗? TTS ?대갚)
 *
 * @param {string} text - ?쎌쓣 ?띿뒪?? * @param {Object} [settings] - ?쒗꽣 ?ㅼ젙
 * @param {Object} [audioRef] - React ref 媛앹껜
 * @returns {Promise<void>} ?ъ깮 ?꾨즺 ??resolve
 *
 * @example
 * await speakText("Hello!", settings, audioRef)
 */
export async function speakText(text, settings = null, audioRef = null) {
  const currentSettings = settings || getTutorSettings()

  try {
    const ttsResponse = await textToSpeech(text, currentSettings)

    if (ttsResponse.audio) {
      await playAudioBase64(ttsResponse.audio, audioRef)
    }
  } catch (err) {
    console.warn('[TTS] Polly failed, falling back to browser TTS:', err)
    await speakWithBrowserTTS(text, currentSettings)
  }
}

// ============================================
// ?뚯꽦 ?몄떇 (STT) API
// ============================================

/**
 * ?뚯꽦???띿뒪?몃줈 蹂??(AWS Transcribe)
 * ?꾩옱??Web Speech API瑜?二쇰줈 ?ъ슜?섎?濡??덈퉬?? *
 * @param {Blob} audioBlob - ?ㅻ뵒???곗씠??Blob
 * @param {string} [language='en-US'] - ?몄떇???몄뼱
 * @returns {Promise<Object>} STT ?묐떟
 * @returns {string} return.transcript - ?몄떇???띿뒪?? *
 * @example
 * const result = await speechToText(audioBlob)
 * console.log(result.transcript) // "Hello, how are you?"
 */
export async function speechToText(audioBlob, language = 'en-US') {
  // Blob??Base64濡?蹂??  const base64Audio = await blobToBase64(audioBlob)

  return apiRequest(
    {
      action: API_ACTIONS.STT,
      audio: base64Audio,
      language,
    },
    'STT'
  )
}

// ============================================
// ?ъ슜???ㅼ젙 API
// ============================================

/**
 * ?ъ슜??留욎땄?ㅼ젙???쒕쾭????? *
 * @param {Object} settings - ?쒗꽣 ?ㅼ젙 媛앹껜
 * @returns {Promise<Object>} ???寃곌낵
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Object} return.settings - ??λ맂 ?ㅼ젙
 * @returns {string} return.updatedAt - ?낅뜲?댄듃 ?쒓컙
 *
 * @example
 * const result = await saveSettingsToServer({
 *   tutorId: 'tutor-1',
 *   accent: 'uk',
 *   gender: 'male',
 *   speed: 'normal',
 *   level: 'intermediate'
 * })
 */
export async function saveSettingsToServer(settings) {
  return apiRequest(
    {
      action: 'save_settings',
      settings,
    },
    'SaveSettings'
  )
}

/**
 * ?쒕쾭?먯꽌 ?ъ슜??留욎땄?ㅼ젙 議고쉶
 *
 * @returns {Promise<Object>} ?ㅼ젙 議고쉶 寃곌낵
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Object} return.settings - ?ㅼ젙 媛앹껜 (?놁쑝硫?null)
 * @returns {string} [return.updatedAt] - 留덉?留??낅뜲?댄듃 ?쒓컙
 *
 * @example
 * const { success, settings } = await getSettingsFromServer()
 * if (success && settings) {
 *   console.log('Loaded saved settings:', settings)
 * }
 */
export async function getSettingsFromServer() {
  return apiRequest(
    {
      action: 'get_settings',
    },
    'GetSettings'
  )
}

// ============================================
// ?몄뀡 愿由?API (DynamoDB ???
// ============================================

/**
 * ??????몄뀡 ?쒖옉
 *
 * @param {string} sessionId - ?몄뀡 UUID
 * @param {Object} settings - ?쒗꽣 ?ㅼ젙
 * @param {string} tutorName - ?쒗꽣 ?대쫫
 * @returns {Promise<Object>} ?몄뀡 ?쒖옉 寃곌낵
 *
 * @example
 * const result = await startSession(sessionId, settings, 'Gwen')
 */
export async function startSession(sessionId, settings, tutorName) {
  return apiRequest(
    {
      action: 'start_session',
      sessionId,
      settings,
      tutorName,
    },
    'StartSession'
  )
}

/**
 * ????몄뀡 醫낅즺
 *
 * @param {string} sessionId - ?몄뀡 UUID
 * @param {number} duration - ?듯솕 ?쒓컙 (珥?
 * @param {number} turnCount - ??????? * @param {number} wordCount - ?ъ슜??諛쒗솕 ?⑥뼱 ?? * @param {Array} [messages] - ???硫붿떆吏 諛곗뿴 (?몄뀡 ?붿빟 ?앹꽦??
 * @returns {Promise<Object>} ?몄뀡 醫낅즺 寃곌낵 (summaryGenerated ?ы븿)
 *
 * @example
 * const result = await endSession(sessionId, 300, 10, 150, messages)
 */
export async function endSession(sessionId, duration, turnCount, wordCount, messages = [], options = {}) {
  return apiRequest(
    {
      action: 'end_session',
      sessionId,
      duration,
      turnCount,
      wordCount,
      messages,  // 세션 요약 생성용
      deferSummary: options.deferSummary === true,
    },
    'EndSession'
  )
}

/**
 * 세션 요약을 별도 API로 생성 (통화 종료 지연 최소화)
 *
 * @param {string} sessionId - 세션 UUID
 * @param {Array} messages - 대화 메시지 배열
 * @param {number} [duration=0] - 통화 시간 (초)
 * @param {number} [turnCount=0] - 대화 턴 수
 * @returns {Promise<Object>} 요약 생성 결과
 */
export async function generateSessionSummary(sessionId, messages = [], duration = 0, turnCount = 0) {
  return apiRequest(
    {
      action: 'generate_session_summary',
      sessionId,
      messages,
      duration,
      turnCount,
    },
    'GenerateSessionSummary'
  )
}

/**
 * ???硫붿떆吏 ??? *
 * @param {string} sessionId - ?몄뀡 UUID
 * @param {Object} message - 硫붿떆吏 媛앹껜
 * @param {string} message.role - ??븷 ('user' | 'assistant')
 * @param {string} message.content - 硫붿떆吏 ?댁슜
 * @param {number} [message.turnNumber] - ??踰덊샇
 * @returns {Promise<Object>} 硫붿떆吏 ???寃곌낵
 *
 * @example
 * await saveMessage(sessionId, {
 *   role: 'user',
 *   content: 'Hello!',
 *   turnNumber: 1
 * })
 */
export async function saveMessage(sessionId, message) {
  return apiRequest(
    {
      action: 'save_message',
      sessionId,
      message,
    },
    'SaveMessage'
  )
}

/**
 * ?몄뀡 紐⑸줉 議고쉶
 *
 * @param {number} [limit=10] - 議고쉶 媛쒖닔
 * @param {Object} [lastKey] - ?섏씠吏?ㅼ씠???? * @returns {Promise<Object>} ?몄뀡 紐⑸줉
 *
 * @example
 * const { sessions, hasMore } = await getSessions(10)
 */
export async function getSessions(limit = 10, lastKey = null) {
  return apiRequest(
    {
      action: 'get_sessions',
      limit,
      lastKey,
    },
    'GetSessions'
  )
}

/**
 * ?몄뀡 ?곸꽭 議고쉶 (硫붿떆吏 ?ы븿)
 *
 * @param {string} sessionId - ?몄뀡 UUID
 * @returns {Promise<Object>} ?몄뀡 ?곸꽭 諛?硫붿떆吏
 *
 * @example
 * const { session, messages } = await getSessionDetail(sessionId)
 */
export async function getSessionDetail(sessionId) {
  return apiRequest(
    {
      action: 'get_session_detail',
      sessionId,
    },
    'GetSessionDetail'
  )
}

/**
 * ?몄뀡 ??젣
 *
 * @param {string} sessionId - ?몄뀡 UUID
 * @returns {Promise<Object>} ??젣 寃곌낵
 *
 * @example
 * await deleteSession(sessionId)
 */
export async function deleteSession(sessionId) {
  return apiRequest(
    {
      action: 'delete_session',
      sessionId,
    },
    'DeleteSession'
  )
}

/**
 * 理쒓렐 ?몄뀡 ?붿빟 議고쉶
 *
 * @param {number} [limit=5] - 議고쉶???붿빟 媛쒖닔
 * @returns {Promise<Object>} ?몄뀡 ?붿빟 紐⑸줉
 * @returns {Array} return.summaries - ?붿빟 諛곗뿴
 *
 * @example
 * const { summaries } = await getSessionSummaries(5)
 * // summaries[0] = { date, summary, learnedExpressions, topics, ... }
 */
export async function getSessionSummaries(limit = 5) {
  return apiRequest(
    {
      action: 'get_session_summaries',
      limit,
    },
    'GetSessionSummaries'
  )
}

// ============================================
// Transcribe Streaming API
// ============================================

/**
 * AWS Transcribe Streaming??Presigned WebSocket URL ?붿껌
 *
 * @param {string} [language='en-US'] - ?몄떇???몄뼱
 * @param {number} [sampleRate=16000] - ?ㅻ뵒???섑뵆?덉씠?? * @returns {Promise<Object>} Presigned URL ?묐떟
 * @returns {string} return.url - WebSocket URL
 * @returns {number} return.expiresIn - URL 留뚮즺 ?쒓컙 (珥?
 *
 * @example
 * const { url } = await getTranscribeStreamingUrl('en-US', 16000)
 * // Use url to connect WebSocket to AWS Transcribe Streaming
 */
export async function getTranscribeStreamingUrl(language = 'en-US', sampleRate = 16000) {
  return apiRequest(
    {
      action: 'get_transcribe_url',
      language,
      sampleRate,
    },
    'GetTranscribeUrl'
  )
}

// ============================================
// ?ㅻ뵒???뱀쓬 ???API
// ============================================

/**
 * ?ъ슜???뱀쓬 ?ㅻ뵒?ㅻ? S3???낅줈?? *
 * @param {Blob} audioBlob - ?뱀쓬???ㅻ뵒??Blob
 * @param {string} sessionId - ?몄뀡 ID
 * @param {number} practiceIndex - ?곗뒿 ?몃뜳?? * @returns {Promise<Object>} ?낅줈??寃곌낵
 * @returns {string} return.audioUrl - S3 URL
 * @returns {string} return.audioKey - S3 key
 *
 * @example
 * const result = await uploadPracticeAudio(audioBlob, sessionId, 0)
 * console.log(result.audioUrl)
 */
export async function uploadPracticeAudio(audioBlob, sessionId, practiceIndex) {
  const base64Audio = await blobToBase64(audioBlob)

  return apiRequest(
    {
      action: 'upload_practice_audio',
      audio: base64Audio,
      sessionId,
      practiceIndex,
      timestamp: Date.now(),
    },
    'UploadPracticeAudio'
  )
}

/**
 * ?곗뒿 寃곌낵 ???(硫뷀??곗씠??
 *
 * @param {string} sessionId - ?몄뀡 ID
 * @param {Object} practiceData - ?곗뒿 ?곗씠?? * @returns {Promise<Object>} ???寃곌낵
 */
export async function savePracticeResult(sessionId, practiceData) {
  return apiRequest(
    {
      action: 'save_practice_result',
      sessionId,
      practiceData,
    },
    'SavePracticeResult'
  )
}

// ============================================
// FCM ?몄떆 ?뚮┝ API
// ============================================

/**
 * FCM API ?붿껌 怨듯넻 ?⑥닔
 * @private
 */
async function fcmApiRequest(body, actionName) {
  try {
    const response = await fetch(FCM_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      throw new Error(`${actionName} API error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error(`[FCM API] ${actionName} Error:`, error)
    throw error
  }
}

// ============================================
// ?ъ슜???쒗븳 API
// ============================================

/**
 * ?ъ슜???쒗븳 ?뚮옖蹂??ㅼ젙
 * @constant {Object}
 */
export const USAGE_LIMITS = {
  free: {
    dailyChatCount: 3,
    dailyTtsCount: 10,
    dailyAnalyzeCount: 1,
    label: 'Free',
  },
  basic: {
    dailyChatCount: 20,
    dailyTtsCount: 100,
    dailyAnalyzeCount: 5,
    label: 'Basic',
  },
  premium: {
    dailyChatCount: -1, // -1 = unlimited
    dailyTtsCount: -1,
    dailyAnalyzeCount: -1,
    label: 'Premium',
  },
}

/**
 * ?ъ슜???ъ슜??議고쉶
 *
 * @returns {Promise<Object>} ?ъ슜???뺣낫
 * @returns {string} return.plan - ?꾩옱 ?뚮옖 ('free' | 'basic' | 'premium')
 * @returns {number} return.chatCount - ?ㅻ뒛 ????잛닔
 * @returns {number} return.ttsCount - ?ㅻ뒛 TTS ?잛닔
 * @returns {number} return.analyzeCount - ?ㅻ뒛 遺꾩꽍 ?잛닔
 * @returns {Object} return.limits - ?뚮옖蹂??쒗븳
 * @returns {string} return.resetTime - 珥덇린???쒓컙 (KST ?먯젙)
 *
 * @example
 * const usage = await getUsage()
 * console.log(usage.chatCount, usage.limits.dailyChatCount)
 */
export async function getUsage() {
  return apiRequest(
    {
      action: 'get_usage',
    },
    'GetUsage'
  )
}

/**
 * ?ъ슜??利앷? (API ?몄텧 ???먮룞 泥섎━?섎?濡?吏곸젒 ?몄텧 遺덊븘??
 *
 * @param {string} type - ?ъ슜 ???('chat' | 'tts' | 'analyze')
 * @returns {Promise<Object>} ?낅뜲?댄듃???ъ슜?? */
export async function incrementUsage(type) {
  return apiRequest(
    {
      action: 'increment_usage',
      usageType: type,
    },
    'IncrementUsage'
  )
}

/**
 * ?ъ슜???쒗븳 ?뺤씤
 * API ?몄텧 ?꾩뿉 ?쒗븳 珥덇낵 ?щ? ?뺤씤
 *
 * @param {string} type - ?뺤씤?????('chat' | 'tts' | 'analyze')
 * @returns {Promise<Object>} ?쒗븳 ?뺤씤 寃곌낵
 * @returns {boolean} return.allowed - ?ъ슜 媛???щ?
 * @returns {number} return.remaining - ?⑥? ?잛닔 (-1?대㈃ 臾댁젣??
 * @returns {string} return.plan - ?꾩옱 ?뚮옖
 * @returns {string} return.resetTime - 珥덇린???쒓컙
 *
 * @example
 * const { allowed, remaining } = await checkUsageLimit('chat')
 * if (!allowed) {
 *   showUpgradeModal()
 * }
 */
export async function checkUsageLimit(type) {
  return apiRequest(
    {
      action: 'check_usage_limit',
      usageType: type,
    },
    'CheckUsageLimit'
  )
}

/**
 * ?ъ슜???뚮옖 ?낃렇?덉씠??(寃곗젣 ???몄텧)
 *
 * @param {string} plan - ?낃렇?덉씠?쒗븷 ?뚮옖 ('basic' | 'premium')
 * @param {string} transactionId - 寃곗젣 ?몃옖??뀡 ID
 * @returns {Promise<Object>} ?낃렇?덉씠??寃곌낵
 */
export async function upgradePlan(plan, transactionId) {
  return apiRequest(
    {
      action: 'upgrade_plan',
      plan,
      transactionId,
    },
    'UpgradePlan'
  )
}

// ============================================
// FCM ?몄떆 ?뚮┝ API
// ============================================

/**
 * FCM ?좏겙???쒕쾭???깅줉
 * ?몄떆 ?뚮┝??諛쏄린 ?꾪빐 ?꾩슂
 *
 * @param {string} deviceId - ?붾컮?댁뒪 UUID
 * @param {string} fcmToken - Firebase Cloud Messaging ?좏겙
 * @param {string} [platform='android'] - ?뚮옯??('android' | 'ios')
 * @returns {Promise<Object>} ?깅줉 寃곌낵
 *
 * @example
 * await registerFcmToken(deviceId, fcmToken, 'android')
 */
export async function registerFcmToken(deviceId, fcmToken, platform = 'android') {
  return fcmApiRequest(
    {
      action: 'register_fcm_token',
      deviceId,
      fcmToken,
      platform,
    },
    'RegisterFcmToken'
  )
}

/**
 * ?몄떆 ?뚮┝ ?꾩넚 ?붿껌 (?뚯뒪?몄슜)
 *
 * @param {string} deviceId - ????붾컮?댁뒪 UUID
 * @param {string} title - ?뚮┝ ?쒕ぉ
 * @param {string} body - ?뚮┝ ?댁슜
 * @param {Object} [data] - 異붽? ?곗씠?? * @returns {Promise<Object>} ?꾩넚 寃곌낵
 */
export async function sendPushNotification(deviceId, title, body, data = {}) {
  return fcmApiRequest(
    {
      action: 'send_push',
      deviceId,
      title,
      body,
      data,
    },
    'SendPush'
  )
}

// ============================================
// ??罹먮┃??API
// ============================================

/**
 * ???대?吏瑜?S3???낅줈?? *
 * @param {string} imageBase64 - Base64 ?몄퐫?⑸맂 ?대?吏 ?곗씠?? * @returns {Promise<Object>} ?낅줈??寃곌낵
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {string} return.imageUrl - S3 ?대?吏 URL
 * @returns {string} return.uploadedAt - ?낅줈???쒓컙
 *
 * @example
 * const result = await uploadPetImage(base64Image)
 * console.log(result.imageUrl)
 */
export async function uploadPetImage(imageBase64) {
  return apiRequest(
    {
      action: 'upload_pet_image',
      image: imageBase64,
    },
    'UploadPetImage'
  )
}

/**
 * ???뺣낫瑜??쒕쾭????? *
 * @param {string} petName - ???대쫫
 * @param {string} imageUrl - S3 ?대?吏 URL
 * @returns {Promise<Object>} ???寃곌낵
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Object} return.pet - ??λ맂 ???뺣낫
 *
 * @example
 * const result = await savePet('硫띾찉??, imageUrl)
 */
export async function savePet(petName, imageUrl) {
  return apiRequest(
    {
      action: 'save_pet',
      petName,
      imageUrl,
    },
    'SavePet'
  )
}

/**
 * ?쒕쾭?먯꽌 ???뺣낫 議고쉶
 *
 * @returns {Promise<Object>} ???뺣낫
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Object|null} return.pet - ???뺣낫 (?놁쑝硫?null)
 * @returns {string} return.pet.name - ???대쫫
 * @returns {string} return.pet.imageUrl - ?대?吏 URL
 * @returns {string} return.pet.updatedAt - 留덉?留??낅뜲?댄듃 ?쒓컙
 *
 * @example
 * const { pet } = await getPet()
 * if (pet) {
 *   console.log(pet.name, pet.imageUrl)
 * }
 */
export async function getPet() {
  return apiRequest(
    {
      action: 'get_pet',
    },
    'GetPet'
  )
}

/**
 * ???뺣낫 諛??대?吏 ??젣
 *
 * @returns {Promise<Object>} ??젣 寃곌낵
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {boolean} return.deleted - ??젣 ?щ?
 *
 * @example
 * await deletePet()
 */
export async function deletePet() {
  return apiRequest(
    {
      action: 'delete_pet',
    },
    'DeletePet'
  )
}

// ============================================
// 而ㅼ뒪? ?쒗꽣 API
// ============================================

/**
 * 而ㅼ뒪? ?쒗꽣 ?뺣낫瑜??쒕쾭????? *
 * @param {Object} tutorData - ?쒗꽣 ?곗씠?? * @returns {Promise<Object>} ???寃곌낵
 */
export async function saveCustomTutor(tutorData) {
  return apiRequest(
    {
      action: 'save_custom_tutor',
      tutor: tutorData,
    },
    'SaveCustomTutor'
  )
}

/**
 * ?쒕쾭?먯꽌 而ㅼ뒪? ?쒗꽣 ?뺣낫 議고쉶 (presigned URL ?ы븿)
 *
 * @returns {Promise<Object>} ?쒗꽣 ?뺣낫
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Object|null} return.tutor - ?쒗꽣 ?뺣낫 (?놁쑝硫?null)
 */
export async function getCustomTutor() {
  return apiRequest(
    {
      action: 'get_custom_tutor',
    },
    'GetCustomTutor'
  )
}

/**
 * 而ㅼ뒪? ?쒗꽣 ?뺣낫 諛??대?吏 ??젣
 *
 * @returns {Promise<Object>} ??젣 寃곌낵
 */
export async function deleteCustomTutor() {
  return apiRequest(
    {
      action: 'delete_custom_tutor',
    },
    'DeleteCustomTutor'
  )
}

// ============================================
// ?뚯꽦 ?대줈??API (ElevenLabs)
// ============================================

/**
 * ?뚯꽦 ?대줈??- ?ъ슜???뚯꽦?쇰줈 AI ?쒗꽣 ?뚯꽦 ?앹꽦
 *
 * @param {string} audioBase64 - Base64 ?몄퐫?⑸맂 ?ㅻ뵒???곗씠??(webm/mp3)
 * @param {string} voiceName - ?뚯꽦 ?대쫫 (?쒗꽣 ?대쫫)
 * @returns {Promise<Object>} ?대줈??寃곌낵
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {string} return.voiceId - ?앹꽦??ElevenLabs Voice ID
 * @returns {string} return.voiceName - ?뚯꽦 ?대쫫
 *
 * @example
 * const result = await cloneVoice(audioBase64, 'My Tutor')
 * console.log(result.voiceId) // 'abc123...'
 */
export async function cloneVoice(audioBase64, voiceName) {
  return apiRequest(
    {
      action: 'clone_voice',
      audio: audioBase64,
      voiceName,
    },
    'CloneVoice'
  )
}

/**
 * ?대줈?앸맂 ?뚯꽦?쇰줈 TTS ?앹꽦 (ElevenLabs)
 *
 * @param {string} text - 蹂?섑븷 ?띿뒪?? * @param {string} voiceId - ElevenLabs Voice ID
 * @param {Object} [settings] - 異붽? ?ㅼ젙
 * @returns {Promise<Object>} TTS ?묐떟
 * @returns {string} return.audio - Base64 ?몄퐫?⑸맂 ?ㅻ뵒?? *
 * @example
 * const response = await textToSpeechWithCustomVoice('Hello!', voiceId)
 * await playAudioBase64(response.audio)
 */
export async function textToSpeechWithCustomVoice(text, voiceId, settings = null) {
  const currentSettings = settings || getTutorSettings()

  return apiRequest(
    {
      action: 'tts_custom_voice',
      text,
      voiceId,
      settings: currentSettings,
    },
    'TTSCustomVoice'
  )
}

// ============================================
// ?ъ슜??硫붾え由?API (?몄뀡 媛?湲곗뼲)
// ============================================

/**
 * ?ъ슜??硫붾え由?議고쉶
 * ?댁쟾 ??붿뿉??湲곗뼲???ъ슜???뺣낫 媛?몄삤湲? *
 * @returns {Promise<Object>} 硫붾え由??뺣낫
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Object} return.memory - ??λ맂 硫붾え由?(?대쫫, 吏곸뾽, 痍⑤? ??
 *
 * @example
 * const { memory } = await getUserMemory()
 * console.log(memory.name, memory.job)
 */
export async function getUserMemory() {
  return apiRequest(
    {
      action: 'get_user_memory',
    },
    'GetUserMemory'
  )
}

/**
 * ?ъ슜??硫붾え由???? * ??붿뿉???뚭쾶 ???ъ슜???뺣낫 ??? *
 * @param {Object} memory - ??ν븷 硫붾え由?媛앹껜
 * @param {string} [memory.name] - ?ъ슜???대쫫
 * @param {string} [memory.job] - 吏곸뾽
 * @param {string[]} [memory.hobbies] - 痍⑤? 紐⑸줉
 * @returns {Promise<Object>} ???寃곌낵
 *
 * @example
 * await saveUserMemory({ name: 'John', job: 'Engineer' })
 */
export async function saveUserMemory(memory) {
  return apiRequest(
    {
      action: 'save_user_memory',
      memory,
    },
    'SaveUserMemory'
  )
}

/**
 * ??붿뿉???ъ슜???뺣낫 異붿텧
 * AI媛 ????댁슜??遺꾩꽍?섏뿬 ?ъ슜???뺣낫 ?먮룞 異붿텧 諛???? *
 * @param {Array} messages - ???硫붿떆吏 諛곗뿴
 * @returns {Promise<Object>} 異붿텧 寃곌낵
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Object} return.extracted - 異붿텧???뺣낫
 *
 * @example
 * const { extracted } = await extractUserInfo(messages)
 * console.log(extracted) // { name: 'John', job: 'Engineer', hobbies: ['coding'] }
 */
export async function extractUserInfo(messages) {
  return apiRequest(
    {
      action: 'extract_user_info',
      messages,
    },
    'ExtractUserInfo'
  )
}

// ============================================
// 留욎땄 ????쒕굹由ъ삤 API
// ============================================

/**
 * 留욎땄 ????쒕굹由ъ삤 ??? *
 * @param {Object} scenario - ?쒕굹由ъ삤 媛앹껜
 * @param {string} scenario.title - ?쒕굹由ъ삤 ?쒕ぉ
 * @param {string} scenario.content - ?쒕굹由ъ삤 ?댁슜
 * @param {string} [scenario.category] - 移댄뀒怨좊━ (business, travel, etc.)
 * @param {string} [scenarioId] - 湲곗〈 ?쒕굹由ъ삤 ?섏젙 ??ID
 * @returns {Promise<Object>} ???寃곌낵
 *
 * @example
 * const result = await saveCustomScenario({
 *   title: '鍮꾩쫰?덉뒪 誘명똿',
 *   content: '?댁쇅 ?뚰듃?덉궗? 誘명똿...'
 * })
 */
export async function saveCustomScenario(scenario, scenarioId = null) {
  return apiRequest(
    {
      action: 'save_custom_scenario',
      scenario,
      scenarioId,
    },
    'SaveCustomScenario'
  )
}

/**
 * 留욎땄 ????쒕굹由ъ삤 紐⑸줉 議고쉶
 *
 * @returns {Promise<Object>} ?쒕굹由ъ삤 紐⑸줉
 * @returns {boolean} return.success - ?깃났 ?щ?
 * @returns {Array} return.scenarios - ?쒕굹由ъ삤 諛곗뿴
 * @returns {number} return.count - ?쒕굹由ъ삤 ?? *
 * @example
 * const { scenarios } = await getCustomScenarios()
 */
export async function getCustomScenarios() {
  return apiRequest(
    {
      action: 'get_custom_scenarios',
    },
    'GetCustomScenarios'
  )
}

/**
 * 留욎땄 ????쒕굹由ъ삤 ??젣
 *
 * @param {string} scenarioId - ??젣???쒕굹由ъ삤 ID
 * @returns {Promise<Object>} ??젣 寃곌낵
 *
 * @example
 * await deleteCustomScenario('scenario_123')
 */
export async function deleteCustomScenario(scenarioId) {
  return apiRequest(
    {
      action: 'delete_custom_scenario',
      scenarioId,
    },
    'DeleteCustomScenario'
  )
}

// ============================================
// ?꾪솕 ?덉빟 API
// ============================================

/**
 * ?꾪솕 ?덉빟
 * @param {string} scheduledAt - ISO 臾몄옄??(?덉빟 ?쒓컙)
 * @returns {Promise<Object>} { success, scheduleId, scheduledAt }
 * @example
 * await scheduleCall('2024-12-25T14:00:00.000Z')
 */
export async function scheduleCall(scheduledAt) {
  return apiRequest(
    {
      action: 'schedule_call',
      scheduledAt,
    },
    'ScheduleCall'
  )
}

/**
 * ?덉빟???꾪솕 紐⑸줉 議고쉶
 * @returns {Promise<Object>} { success, schedules: [] }
 * @example
 * const result = await getScheduledCalls()
 */
export async function getScheduledCalls() {
  return apiRequest(
    {
      action: 'get_scheduled_calls',
    },
    'GetScheduledCalls'
  )
}

/**
 * ?꾪솕 ?덉빟 痍⑥냼
 * @param {string} scheduleId - ?덉빟 ID
 * @param {string} scheduledAt - ISO 臾몄옄??(?덉빟 ?쒓컙)
 * @returns {Promise<Object>} { success, cancelled }
 * @example
 * await cancelScheduledCall('schedule_123', '2024-12-25T14:00:00.000Z')
 */
export async function cancelScheduledCall(scheduleId, scheduledAt) {
  return apiRequest(
    {
      action: 'cancel_scheduled_call',
      scheduleId,
      scheduledAt,
    },
    'CancelScheduledCall'
  )
}

// ============================================
// ?숈뒿 ?곹깭 API (?곹깭 湲곕컲 ?뚮┝??
// ============================================

/**
 * ?숈뒿 ?곹깭 ???(Zeigarnik Effect 湲곕컲 ?뚮┝??
 * @param {Object} learningState - ?숈뒿 ?곹깭 媛앹껜
 * @param {Array} learningState.incompleteGrammar - 誘몄셿猷?臾몃쾿 援먯젙
 * @param {Array} learningState.incompleteExpressions - 誘몃났???쒗쁽
 * @param {Array} learningState.interruptedConversations - 以묐떒????? * @returns {Promise<Object>} { success }
 */
export async function saveLearningState(learningState) {
  return apiRequest(
    {
      action: 'save_learning_state',
      learningState,
    },
    'SaveLearningState'
  )
}

/**
 * ?숈뒿 ?곹깭 議고쉶
 * @returns {Promise<Object>} { success, learningState }
 */
export async function getLearningState() {
  return apiRequest(
    {
      action: 'get_learning_state',
    },
    'GetLearningState'
  )
}
