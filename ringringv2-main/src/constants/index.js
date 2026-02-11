/**
 * @file constants/index.js
 * @description 앱 전역에서 사용되는 상수 정의
 *
 * 이 파일에는 다음과 같은 상수들이 포함됩니다:
 * - 튜터 설정 옵션 (억양, 성별, 속도, 난이도, 주제)
 * - 튜터 이름 목록
 * - API 엔드포인트
 * - 로컬스토리지 키
 * - 기본 설정값
 */

// ============================================
// API 설정
// ============================================

/**
 * AWS API Gateway 엔드포인트
 * @constant {string}
 */
export const API_URL = 'https://n4o7d3c14c.execute-api.us-east-1.amazonaws.com/prod/chat'

/**
 * FCM 푸시 알림 API 엔드포인트
 * @constant {string}
 */
export const FCM_API_URL = 'https://n4o7d3c14c.execute-api.us-east-1.amazonaws.com/prod/fcm'

// ============================================
// 로컬스토리지 키
// ============================================

/**
 * 로컬스토리지에서 사용하는 키 상수
 * @constant {Object}
 */
export const STORAGE_KEYS = {
  TUTOR_SETTINGS: 'tutorSettings',      // 튜터 설정
  CALL_HISTORY: 'callHistory',          // 통화 기록
  LAST_CALL_RESULT: 'lastCallResult',   // 마지막 통화 결과
  LAST_FEEDBACK: 'lastFeedback',        // 마지막 피드백
  DEVICE_ID: 'deviceId',                // 디바이스 고유 ID
  // 학습 사이클 관련
  LEARNING_SESSIONS: 'learningSessions',          // 학습 세션 기록
  MORNING_QUIZ_RESULTS: 'morningQuizResults',     // 모닝 퀴즈 결과
  REVIEW_RESULTS: 'reviewResults',                // 복습 결과
  FEATURE_SCHEDULE: 'featureSchedule',            // 자동 스케줄 설정
  FEATURE_EXECUTION: 'featureExecution',          // 실행 기록 (중복 방지)
  PET_CHARACTER: 'petCharacter',                  // 펫 캐릭터 데이터
  TODAY_PROGRESS: 'todayProgress',                // 오늘의 학습 진행률
  DAILY_EVENTS: 'dailyEvents',                    // 오늘의 일정
  CUSTOM_TUTOR: 'customTutor',                    // 커스텀 튜터 데이터
  CONVERSATION_PROFILE: 'conversationProfile',    // 맞춤형 대화 프로필
  CUSTOM_SCENARIO: 'customScenario',              // 맞춤 대화 시나리오
  // 상태 기반 알림 관련 (Zeigarnik Effect)
  INCOMPLETE_GRAMMAR: 'incompleteGrammar',        // 미완료 문법 교정 목록
  INCOMPLETE_EXPRESSIONS: 'incompleteExpressions',// 미복습 표현 목록
  INTERRUPTED_CONVERSATIONS: 'interruptedConversations', // 중단된 대화 목록
  LEARNING_STATE_LAST_UPDATED: 'learningStateLastUpdated', // 마지막 상태 업데이트 시간
  // 전화 예약 관련
  SCHEDULED_CALLS: 'scheduledCalls',                // 예약된 전화 목록 (탭 체크용)
}

// ============================================
// 튜터 설정 옵션
// ============================================

/**
 * 지원하는 억양 목록
 * @constant {Array<Object>}
 * @property {string} id - 억양 식별자
 * @property {string} label - 한글 라벨
 * @property {string} sublabel - 영문 라벨
 */
export const ACCENTS = [
  { id: 'us', label: '미국', sublabel: 'American' },
  { id: 'uk', label: '영국', sublabel: 'British' },
  { id: 'au', label: '호주', sublabel: 'Australian' },
  { id: 'in', label: '인도', sublabel: 'Indian' },
]

/**
 * 억양 ID를 한글 라벨로 변환하는 맵
 * @constant {Object}
 */
export const ACCENT_LABELS = {
  us: '미국',
  uk: '영국',
  au: '호주',
  in: '인도',
}

/**
 * 지원하는 성별 목록
 * @constant {Array<Object>}
 */
export const GENDERS = [
  { id: 'female', label: '여성' },
  { id: 'male', label: '남성' },
]

/**
 * 말하기 속도 옵션
 * @constant {Array<Object>}
 * @property {string} id - 속도 식별자
 * @property {string} label - 한글 라벨
 * @property {string} sublabel - 속도 배율
 * @property {number} rate - Web Speech API에서 사용할 속도 값
 */
export const SPEEDS = [
  { id: 'normal', label: '보통', sublabel: '1.0x', rate: 1.0 },
  { id: 'slow', label: '천천히', sublabel: '0.8x', rate: 0.8 },
]

/**
 * 난이도 옵션 (상세)
 * @constant {Array<Object>}
 */
export const LEVELS = [
  { id: 'beginner', label: '초급', sublabel: 'Beginner' },
  { id: 'intermediate', label: '중급', sublabel: 'Intermediate' },
  { id: 'advanced', label: '고급', sublabel: 'Advanced' },
]

/**
 * 난이도 옵션 (간략 - 설정 화면용)
 * @constant {Array<Object>}
 */
export const DIFFICULTIES = [
  {
    id: 'easy',
    label: 'Easy',
    description: '천천히, 간단한 문장으로 대화해요',
    detail: '기초 어휘 위주 • 짧은 문장 • 반복 설명'
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    description: '자연스러운 속도로 다양한 표현을 써요',
    detail: '일상 어휘 + 관용구 • 복문 사용 • 자연스러운 대화'
  },
  {
    id: 'advanced',
    label: 'Advanced',
    description: '원어민처럼 빠르고 깊이있는 대화를 해요',
    detail: '고급 어휘 • 뉴스/비즈니스 주제 • 토론 가능'
  },
]

/**
 * 추천 프리셋 옵션
 * @constant {Array<Object>}
 */
export const PRESETS = [
  {
    id: 'business',
    label: '비즈니스 영어',
    description: '회의, 이메일, 프레젠테이션',
    settings: {
      difficulty: 'intermediate',
      speed: 'normal',
      duration: '10',
      recommendedTopics: ['career', 'tech']
    }
  },
  {
    id: 'daily',
    label: '일상 회화',
    description: '카페, 쇼핑, 친구와 대화',
    settings: {
      difficulty: 'easy',
      speed: 'normal',
      duration: '5',
      recommendedTopics: ['daily', 'food', 'culture']
    }
  },
  {
    id: 'travel',
    label: '여행 영어',
    description: '공항, 호텔, 관광지',
    settings: {
      difficulty: 'easy',
      speed: 'slow',
      duration: '5',
      recommendedTopics: ['travel']
    }
  },
  {
    id: 'interview',
    label: '면접 준비',
    description: '자기소개, 경험 설명, 질의응답',
    settings: {
      difficulty: 'intermediate',
      speed: 'normal',
      duration: '10',
      recommendedTopics: ['career', 'education']
    }
  },
]

/**
 * 통화 시간 옵션
 * @constant {Array<Object>}
 */
export const DURATIONS = [
  { id: '5', label: '5분' },
  { id: '10', label: '10분' },
]

/**
 * 대화 스타일 옵션
 * @constant {Array<Object>}
 */
export const CONVERSATION_STYLES = [
  {
    id: 'teacher',
    label: '선생님',
    description: '친절하게 가르쳐주는 튜터',
    prompt: 'You are a friendly and patient English tutor.'
  },
  {
    id: 'friend',
    label: '친구',
    description: '편하게 대화하는 친구',
    prompt: 'You are a close friend having a casual conversation. Use informal language and be playful.'
  },
  {
    id: 'lover',
    label: '애인',
    description: '다정하고 따뜻한 연인',
    prompt: 'You are a loving and caring partner. Be affectionate, use sweet nicknames occasionally, show genuine interest in their day, and be supportive and encouraging. Express warmth and care in your responses.'
  },
]

/**
 * 대화 주제 옵션
 * @constant {Array<Object>}
 */
export const TOPICS = [
  { id: 'business', label: '비즈니스' },
  { id: 'daily', label: '일상 대화' },
  { id: 'travel', label: '여행' },
  { id: 'interview', label: '면접' },
]

// ============================================
// 발화 구조 가이드 옵션
// ============================================

/**
 * 발화 구조 가이드 옵션 (초급자용)
 * @constant {Array<Object>}
 */
export const SPEECH_STRUCTURES = [
  {
    id: 'bpr',
    label: '배경-문제-요청',
    labelEn: 'Background → Problem → Request',
    description: '상황을 설명하고, 문제를 말하고, 요청을 하는 구조',
    steps: [
      { id: 'background', label: '배경', labelEn: 'Background', description: '상황이나 맥락을 먼저 설명해요' },
      { id: 'problem', label: '문제', labelEn: 'Problem', description: '어떤 문제나 필요가 있는지 말해요' },
      { id: 'request', label: '요청', labelEn: 'Request', description: '원하는 것을 명확하게 요청해요' },
    ]
  },
  {
    id: 'star',
    label: 'STAR 방식',
    labelEn: 'Situation → Task → Action → Result',
    description: '면접/스토리텔링에 적합한 구조',
    steps: [
      { id: 'situation', label: '상황', labelEn: 'Situation', description: '어떤 상황이었는지 설명해요' },
      { id: 'task', label: '과제', labelEn: 'Task', description: '해야 할 일이 무엇이었는지 말해요' },
      { id: 'action', label: '행동', labelEn: 'Action', description: '어떤 행동을 취했는지 설명해요' },
      { id: 'result', label: '결과', labelEn: 'Result', description: '어떤 결과가 나왔는지 말해요' },
    ]
  },
]

// ============================================
// 통화 전 예습 콘텐츠
// ============================================

/**
 * 주제별 예습 콘텐츠 (Pre-call Preview)
 * @constant {Object}
 */
export const PRECALL_PREVIEW_TOPICS = {
  business: {
    id: 'business',
    label: '비즈니스',
    labelEn: 'Business',
    expressions: [
      { phrase: "I'm reaching out regarding...", translation: "~에 관해 연락드립니다" },
      { phrase: "Could we schedule a meeting?", translation: "미팅 일정을 잡을 수 있을까요?" },
      { phrase: "I'd like to follow up on...", translation: "~에 대해 후속 확인하고 싶습니다" },
      { phrase: "Let me get back to you on that.", translation: "그 부분은 확인 후 연락드릴게요" },
    ],
    vocabulary: [
      { word: "deadline", meaning: "마감 기한", example: "The deadline is next Friday." },
      { word: "proposal", meaning: "제안서", example: "I'll send you the proposal." },
      { word: "stakeholder", meaning: "이해관계자", example: "We need to inform the stakeholders." },
      { word: "revenue", meaning: "수익", example: "Our revenue increased this quarter." },
    ],
    sampleDialogue: [
      { role: 'tutor', text: "Good morning! What can I help you with today?" },
      { role: 'user', text: "I'm calling about the project deadline." },
      { role: 'tutor', text: "Of course. Which project are you referring to?" },
      { role: 'user', text: "The marketing campaign we discussed last week." },
    ],
    tips: [
      "비즈니스 영어에서는 'I think' 대신 'I believe'를 쓰면 더 전문적으로 들려요",
      "요청할 때 'Can you'보다 'Could you'가 더 공손해요",
    ]
  },
  daily: {
    id: 'daily',
    label: '일상 회화',
    labelEn: 'Daily Conversation',
    expressions: [
      { phrase: "How's it going?", translation: "요즘 어때?" },
      { phrase: "I've been meaning to...", translation: "~하려고 했어" },
      { phrase: "That reminds me...", translation: "그러고 보니..." },
      { phrase: "What have you been up to?", translation: "요즘 뭐 하고 지내?" },
    ],
    vocabulary: [
      { word: "catch up", meaning: "근황을 나누다", example: "Let's catch up over coffee." },
      { word: "hang out", meaning: "시간을 보내다", example: "Want to hang out this weekend?" },
      { word: "grab a bite", meaning: "간단히 먹다", example: "Let's grab a bite after work." },
      { word: "chill", meaning: "편하게 쉬다", example: "I just want to chill at home." },
    ],
    sampleDialogue: [
      { role: 'tutor', text: "Hey! Long time no see. How have you been?" },
      { role: 'user', text: "Pretty good! I've been busy with work lately." },
      { role: 'tutor', text: "I hear you. We should catch up sometime!" },
      { role: 'user', text: "Definitely! How about this weekend?" },
    ],
    tips: [
      "일상 대화에서는 축약형(I'm, you're, don't)을 자연스럽게 써요",
      "'Yeah'나 'Yep'은 친구 사이에서 자연스러운 대답이에요",
    ]
  },
  travel: {
    id: 'travel',
    label: '여행',
    labelEn: 'Travel',
    expressions: [
      { phrase: "I'd like to book...", translation: "~을 예약하고 싶어요" },
      { phrase: "Do you have any recommendations?", translation: "추천해주실 것 있나요?" },
      { phrase: "How do I get to...?", translation: "~에 어떻게 가나요?" },
      { phrase: "Is there a... nearby?", translation: "근처에 ~이 있나요?" },
    ],
    vocabulary: [
      { word: "reservation", meaning: "예약", example: "I have a reservation under Kim." },
      { word: "check-in", meaning: "체크인", example: "What time is check-in?" },
      { word: "layover", meaning: "경유", example: "I have a 3-hour layover in Tokyo." },
      { word: "boarding pass", meaning: "탑승권", example: "Here's my boarding pass." },
    ],
    sampleDialogue: [
      { role: 'tutor', text: "Welcome! How can I assist you?" },
      { role: 'user', text: "I'd like to check in, please." },
      { role: 'tutor', text: "Certainly. May I have your reservation number?" },
      { role: 'user', text: "Yes, it's ABC123." },
    ],
    tips: [
      "'Excuse me'로 대화를 시작하면 더 공손하게 들려요",
      "길을 물을 때 'Could you tell me how to get to...?'를 써보세요",
    ]
  },
  interview: {
    id: 'interview',
    label: '면접',
    labelEn: 'Interview',
    expressions: [
      { phrase: "I'm excited about the opportunity to...", translation: "~할 기회에 설레입니다" },
      { phrase: "In my previous role, I...", translation: "이전 직장에서 저는..." },
      { phrase: "My strengths include...", translation: "제 강점은 ~입니다" },
      { phrase: "I'm looking forward to contributing to...", translation: "~에 기여하고 싶습니다" },
    ],
    vocabulary: [
      { word: "qualification", meaning: "자격 요건", example: "I meet all the qualifications." },
      { word: "responsibilities", meaning: "담당 업무", example: "My responsibilities included..." },
      { word: "achievements", meaning: "성과", example: "One of my key achievements was..." },
      { word: "teamwork", meaning: "팀워크", example: "I value teamwork and collaboration." },
    ],
    sampleDialogue: [
      { role: 'tutor', text: "Tell me about yourself." },
      { role: 'user', text: "I've been working in marketing for 3 years and I'm excited about this opportunity." },
      { role: 'tutor', text: "Great. Can you give me an example of a challenge you overcame?" },
      { role: 'user', text: "In my previous role, I successfully launched a campaign that increased sales by 20%." },
    ],
    tips: [
      "STAR 방식(상황-과제-행동-결과)으로 경험을 설명하면 좋아요",
      "'I' 대신 'We'를 적절히 섞어 팀워크를 강조하세요",
    ]
  },
}

// ============================================
// 맞춤 교정 포인트 옵션
// ============================================

/**
 * 맞춤 교정 포인트 옵션 (학습 목표)
 * @constant {Array<Object>}
 */
export const CORRECTION_FOCUS_OPTIONS = [
  {
    id: 'grammar',
    label: '문법',
    labelEn: 'Grammar',
    description: '시제, 관사, 전치사 등 정확한 문법 사용',
    icon: 'BookOpen',
    examples: ['시제 일치', '관사 사용', '전치사 선택'],
    color: '#3b82f6'
  },
  {
    id: 'vocabulary',
    label: '어휘',
    labelEn: 'Vocabulary',
    description: '다양하고 정확한 단어 선택',
    icon: 'Library',
    examples: ['동의어 활용', '고급 어휘', '콜로케이션'],
    color: '#8b5cf6'
  },
  {
    id: 'pronunciation',
    label: '발음/억양',
    labelEn: 'Pronunciation',
    description: '자연스러운 발음과 억양 패턴',
    icon: 'Volume2',
    examples: ['강세', '인토네이션', '연음'],
    color: '#f59e0b'
  },
  {
    id: 'fluency',
    label: '유창성',
    labelEn: 'Fluency',
    description: '자연스럽고 막힘없는 대화 흐름',
    icon: 'Zap',
    examples: ['필러 줄이기', '문장 연결', '자연스러운 표현'],
    color: '#22c55e'
  },
]

// ============================================
// 튜터 데이터
// ============================================

/**
 * AI 튜터 목록 (전체 데이터)
 * @constant {Array<Object>}
 */
export const TUTORS = [
  { id: 'gwen', name: 'Gwen', nationality: '미국', accent: 'us', gender: 'female', genderLabel: '여성', tags: ['밝은', '활기찬'], image: 'https://randomuser.me/api/portraits/women/44.jpg' },
  { id: 'chris', name: 'Chris', nationality: '미국', accent: 'us', gender: 'male', genderLabel: '남성', tags: ['밝은', '활기찬'], image: 'https://randomuser.me/api/portraits/men/32.jpg' },
  { id: 'emma', name: 'Emma', nationality: '영국', accent: 'uk', gender: 'female', genderLabel: '여성', tags: ['차분한', '친절한'], image: 'https://randomuser.me/api/portraits/women/65.jpg' },
  { id: 'james', name: 'James', nationality: '영국', accent: 'uk', gender: 'male', genderLabel: '남성', tags: ['차분한', '전문적'], image: 'https://randomuser.me/api/portraits/men/75.jpg' },
  { id: 'olivia', name: 'Olivia', nationality: '호주', accent: 'au', gender: 'female', genderLabel: '여성', tags: ['활발한', '유쾌한'], image: 'https://randomuser.me/api/portraits/women/68.jpg' },
  { id: 'noah', name: 'Noah', nationality: '호주', accent: 'au', gender: 'male', genderLabel: '남성', tags: ['친근한', '편안한'], image: 'https://randomuser.me/api/portraits/men/86.jpg' },
  { id: 'sophia', name: 'Sophia', nationality: '인도', accent: 'in', gender: 'female', genderLabel: '여성', tags: ['따뜻한', '인내심'], image: 'https://randomuser.me/api/portraits/women/90.jpg' },
  { id: 'liam', name: 'Liam', nationality: '인도', accent: 'in', gender: 'male', genderLabel: '남성', tags: ['논리적', '체계적'], image: 'https://randomuser.me/api/portraits/men/94.jpg' },
]

/**
 * 성별에 따른 튜터 이름 목록 (레거시 호환)
 * @constant {Object}
 * @deprecated TUTORS 사용 권장
 */
export const TUTOR_NAMES = {
  female: ['Gwen', 'Emma', 'Olivia', 'Sophia'],
  male: ['James', 'Liam', 'Noah', 'Oliver'],
}

/**
 * 튜터 성격 태그 (홈 화면에서 표시)
 * @constant {Array<string>}
 */
export const PERSONALITY_TAGS = ['밝은', '활기찬']

// ============================================
// 기본 설정값
// ============================================

/**
 * 튜터 설정 기본값
 * 새 사용자나 설정이 없을 때 사용
 * @constant {Object}
 */
export const DEFAULT_SETTINGS = {
  accent: 'us',
  gender: 'female',
  speed: 'normal',
  level: 'intermediate',
  topic: 'business',
  conversationStyle: 'teacher',
  // 발화 구조 가이드 (초급자용)
  speechStructureGuide: false,
  speechStructureType: 'bpr',
  // 맞춤 교정 포인트
  correctionFocus: null,
  // 통화 전 예습 (Pre-call Preview)
  precallPreviewEnabled: true,  // 기본값 ON
  // 다음 대답 힌트 (Answer Hints)
  answerHintsEnabled: false,    // 기본값 OFF (easy 난이도면 자동 활성화)
}

/**
 * 통화 기록 최대 저장 개수
 * @constant {number}
 */
export const MAX_CALL_HISTORY = 10

// ============================================
// AI 분석 기본값
// ============================================

/**
 * AI 분석 실패 시 사용할 기본 분석 결과
 * @constant {Object}
 */
export const DEFAULT_ANALYSIS = {
  cafp_scores: {
    complexity: 70,
    accuracy: 75,
    fluency: 72,
    pronunciation: 78,
  },
  fillers: {
    count: 0,
    words: [],
    percentage: 0,
  },
  grammar_corrections: [],
  vocabulary: {
    total_words: 0,
    unique_words: 0,
    advanced_words: [],
    suggested_words: [],
  },
  overall_feedback: '대화를 완료하셨습니다!',
  improvement_tips: [],
}

// ============================================
// UI 관련 상수
// ============================================

/**
 * 하단 네비게이션 탭 정보
 * @constant {Array<Object>}
 */
export const BOTTOM_NAV_TABS = [
  { id: 'home', label: '홈', icon: 'HomeIcon' },
  { id: 'lesson', label: '1:1 수업', icon: 'Monitor' },
  { id: 'ai-tutor', label: 'AI 튜터', icon: 'Bot' },
  { id: 'ai-call', label: 'AI 전화', icon: 'Phone' },
  { id: 'achievement', label: '성취', icon: 'BarChart2' },
  { id: 'my', label: '마이링글', icon: 'User' },
]

/**
 * 테마 색상
 * @constant {Object}
 */
export const COLORS = {
  primary: '#5046e4',
  primaryDark: '#4338ca',
  purple: '#8b5cf6',
  purpleLight: '#ddd6fe',
  success: '#22c55e',
  error: '#ef4444',
  warning: '#f59e0b',
  gray: {
    50: '#f9fafb',
    100: '#f3f4f6',
    200: '#e5e7eb',
    300: '#d1d5db',
    400: '#9ca3af',
    500: '#6b7280',
    600: '#4b5563',
    700: '#374151',
    800: '#1f2937',
    900: '#111827',
  },
}
