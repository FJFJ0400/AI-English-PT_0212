/**
 * @file pages/CustomScenario.jsx
 * @description 내 맞춤 대화 입력하기 페이지
 * 사용자가 직접 대화 시나리오/상황을 입력하여 AI와 롤플레이
 * DynamoDB에 시나리오 저장/조회 지원
 */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Sparkles, Briefcase, UtensilsCrossed, GraduationCap, Building2, Plane, ShoppingBag, Trash2, Clock, ChevronDown, ChevronUp, Save } from 'lucide-react'
import { haptic } from '../utils/capacitor'
import { setToStorage } from '../utils/helpers'
import { saveCustomScenario, getCustomScenarios, deleteCustomScenario } from '../utils/api'
import { STORAGE_KEYS } from '../constants'
import './CustomScenario.css'

// 추천 시나리오 템플릿
const SCENARIO_TEMPLATES = [
  {
    id: 'business',
    label: '비즈니스 미팅',
    icon: Briefcase,
    title: '비즈니스 미팅',
    content: '다음 주에 해외 파트너사와 화상 미팅이 있습니다. 우리 회사의 새 제품을 소개하고 협력 방안을 논의해야 합니다.'
  },
  {
    id: 'restaurant',
    label: '레스토랑 주문',
    icon: UtensilsCrossed,
    title: '레스토랑 주문',
    content: '뉴욕의 고급 레스토랑에서 저녁 식사를 하려고 합니다. 메뉴 추천을 받고, 알레르기에 대해 물어보고, 주문하는 연습이 필요합니다.'
  },
  {
    id: 'interview',
    label: '영어 면접',
    icon: GraduationCap,
    title: '영어 면접 연습',
    content: '외국계 기업 면접을 준비 중입니다. 자기소개, 경력 설명, 지원 동기, 강점과 약점에 대해 연습하고 싶습니다.'
  },
  {
    id: 'hotel',
    label: '호텔 체크인',
    icon: Building2,
    title: '호텔 체크인',
    content: '해외 여행 중 호텔에 체크인하려고 합니다. 예약 확인, 방 업그레이드 요청, 편의시설 문의 등을 연습하고 싶습니다.'
  },
  {
    id: 'airport',
    label: '공항 상황',
    icon: Plane,
    title: '공항에서',
    content: '공항에서 체크인, 보안검색, 탑승구 찾기, 비행기 지연 시 문의 등 다양한 상황을 연습하고 싶습니다.'
  },
  {
    id: 'shopping',
    label: '쇼핑',
    icon: ShoppingBag,
    title: '해외 쇼핑',
    content: '해외 백화점에서 옷을 구매하려고 합니다. 사이즈 문의, 다른 색상 요청, 환불 정책 확인 등을 연습하고 싶습니다.'
  },
]

function CustomScenario() {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [savedScenarios, setSavedScenarios] = useState([])
  const [isLoadingScenarios, setIsLoadingScenarios] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [showSavedList, setShowSavedList] = useState(true)

  // 저장된 시나리오 로드
  useEffect(() => {
    loadSavedScenarios()
  }, [])

  const loadSavedScenarios = async () => {
    try {
      setIsLoadingScenarios(true)
      const response = await getCustomScenarios()
      if (response.success && response.scenarios) {
        setSavedScenarios(response.scenarios)
      }
    } catch (err) {
      console.error('[CustomScenario] Failed to load scenarios:', err)
    } finally {
      setIsLoadingScenarios(false)
    }
  }

  // 템플릿 선택
  const handleSelectTemplate = (template) => {
    haptic.light()
    setTitle(template.title)
    setContent(template.content)
  }

  // 저장된 시나리오 선택
  const handleSelectSaved = (scenario) => {
    haptic.light()
    setTitle(scenario.title)
    setContent(scenario.content)
  }

  // 시나리오 삭제
  const handleDeleteScenario = async (e, scenarioId) => {
    e.stopPropagation()
    haptic.medium()

    if (!window.confirm('이 시나리오를 삭제하시겠어요?')) {
      return
    }

    try {
      await deleteCustomScenario(scenarioId)
      setSavedScenarios(prev => prev.filter(s => s.scenarioId !== scenarioId))
    } catch (err) {
      console.error('[CustomScenario] Failed to delete:', err)
    }
  }

  // 시나리오 저장만 (전화 시작 없이)
  const handleSaveOnly = async () => {
    if (!content.trim()) {
      haptic.error()
      return
    }

    haptic.medium()
    setIsSaving(true)

    try {
      const scenario = {
        title: title.trim() || '맞춤 대화',
        content: content.trim(),
        category: 'custom',
        createdAt: new Date().toISOString()
      }

      const response = await saveCustomScenario(scenario)

      if (response.success) {
        // 저장 성공 - 목록 새로고침
        await loadSavedScenarios()
        // 입력 필드 초기화
        setTitle('')
        setContent('')
        haptic.success()
      } else {
        haptic.error()
        alert('저장에 실패했습니다. 다시 시도해주세요.')
      }
    } catch (err) {
      console.error('[CustomScenario] Save error:', err)
      haptic.error()
      alert('저장 중 오류가 발생했습니다.')
    } finally {
      setIsSaving(false)
    }
  }

  // AI 대화 시작 (저장된 시나리오로 시작)
  const handleStartConversation = () => {
    if (!content.trim()) {
      haptic.error()
      return
    }

    haptic.medium()

    const scenario = {
      title: title.trim() || '맞춤 대화',
      content: content.trim(),
      category: 'custom',
      createdAt: new Date().toISOString()
    }

    // 로컬 스토리지에 저장 (통화 중 사용)
    setToStorage(STORAGE_KEYS.CUSTOM_SCENARIO, scenario)

    // 통화 페이지로 이동
    navigate('/call', { state: { customScenario: scenario } })
  }

  // 날짜 포맷
  const formatDate = (dateString) => {
    if (!dateString) return ''
    const date = new Date(dateString)
    const month = date.getMonth() + 1
    const day = date.getDate()
    return `${month}/${day}`
  }

  return (
    <div className="custom-scenario-page">
      {/* 헤더 */}
      <header className="page-header">
        <button className="back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={24} color="#111" />
        </button>
        <h1>내 맞춤 대화 입력하기</h1>
      </header>

      {/* 상단 안내 */}
      <div className="top-guide">
        <span className="guide-text">비즈니스 상황, 여행 상황, 매뉴얼 등</span>
      </div>

      {/* 저장된 시나리오 목록 */}
      {savedScenarios.length > 0 && (
        <div className="saved-scenarios-section">
          <button
            className="saved-header"
            onClick={() => setShowSavedList(!showSavedList)}
          >
            <div className="saved-header-left">
              <Clock size={16} />
              <span>저장된 시나리오 ({savedScenarios.length})</span>
            </div>
            {showSavedList ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {showSavedList && (
            <div className="saved-list">
              {savedScenarios.slice(0, 5).map(scenario => (
                <div
                  key={scenario.scenarioId}
                  className="saved-item"
                  onClick={() => handleSelectSaved(scenario)}
                >
                  <div className="saved-item-content">
                    <span className="saved-item-title">{scenario.title}</span>
                    <span className="saved-item-preview">
                      {scenario.content.length > 40
                        ? scenario.content.substring(0, 40) + '...'
                        : scenario.content}
                    </span>
                  </div>
                  <div className="saved-item-actions">
                    <span className="saved-item-date">{formatDate(scenario.createdAt)}</span>
                    <button
                      className="delete-btn"
                      onClick={(e) => handleDeleteScenario(e, scenario.scenarioId)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 입력 폼 */}
      <div className="input-section">
        <div className="input-group">
          <label className="input-label">대화 제목 (선택)</label>
          <input
            type="text"
            className="title-input"
            placeholder="예: 다음 주 비즈니스 미팅"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={50}
          />
        </div>

        <div className="input-group">
          <label className="input-label">대화 내용</label>
          <textarea
            className="content-input"
            placeholder="연습하고 싶은 상황을 자세히 적어주세요.

예: 다음 주에 미국 바이어와 화상 미팅이 있어요. 우리 회사의 신제품 'ABC 크림'을 소개하고, 미국 시장 진출에 대해 논의해야 합니다. 가격 협상도 해야 할 것 같아요."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={1000}
          />
          <span className="char-count">{content.length}/1000</span>
        </div>
      </div>

      {/* 안내 메시지 */}
      <div className="info-box">
        <Sparkles size={16} color="#b45309" />
        <span>입력한 상황에 맞춰 AI가 롤플레이 대화를 진행해요.</span>
      </div>

      {/* 추천 상황 */}
      <div className="templates-section">
        <h3 className="templates-title">이런 상황도 연습해요</h3>
        <div className="templates-grid">
          {SCENARIO_TEMPLATES.map(template => {
            const IconComponent = template.icon
            return (
              <button
                key={template.id}
                className="template-chip"
                onClick={() => handleSelectTemplate(template)}
              >
                <IconComponent size={16} />
                <span>{template.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 버튼 영역 */}
      <div className="bottom-area">
        <button
          className="save-btn"
          onClick={handleSaveOnly}
          disabled={!content.trim() || isSaving}
        >
          <Save size={18} />
          <span>{isSaving ? '저장 중...' : '저장하기'}</span>
        </button>
        <button
          className="start-btn"
          onClick={handleStartConversation}
          disabled={!content.trim() || isSaving}
        >
          <Sparkles size={18} />
          <span>바로 대화 시작</span>
        </button>
      </div>
    </div>
  )
}

export default CustomScenario
