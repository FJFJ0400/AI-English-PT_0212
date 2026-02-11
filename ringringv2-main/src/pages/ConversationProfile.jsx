/**
 * @file pages/ConversationProfile.jsx
 * @description 나만의 맞춤형 대화 설정 페이지
 * 관심사, 직업, 취미 등을 설정하여 AI가 개인화된 대화를 진행
 */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  X, Check, Sparkles,
  Briefcase, GraduationCap, Plane, Music, Film,
  Gamepad2, BookOpen, Camera, Utensils, Dumbbell,
  Code, Palette, Heart, Coffee, ShoppingBag,
  Globe, Mic2, PenTool, Leaf, Dog
} from 'lucide-react'
import { getFromStorage, setToStorage } from '../utils/helpers'
import { haptic } from '../utils/capacitor'
import { STORAGE_KEYS } from '../constants'
import './ConversationProfile.css'

// 관심사 카테고리
const INTEREST_CATEGORIES = [
  {
    id: 'work',
    label: '직업/업무',
    icon: Briefcase,
    interests: [
      { id: 'tech', label: 'IT/개발', emoji: '💻' },
      { id: 'marketing', label: '마케팅', emoji: '📊' },
      { id: 'finance', label: '금융/투자', emoji: '💰' },
      { id: 'design', label: '디자인', emoji: '🎨' },
      { id: 'startup', label: '창업/스타트업', emoji: '🚀' },
      { id: 'consulting', label: '컨설팅', emoji: '📋' },
    ]
  },
  {
    id: 'entertainment',
    label: '엔터테인먼트',
    icon: Film,
    interests: [
      { id: 'movies', label: '영화', emoji: '🎬' },
      { id: 'music', label: '음악', emoji: '🎵' },
      { id: 'kpop', label: 'K-POP', emoji: '🎤' },
      { id: 'drama', label: '드라마/시리즈', emoji: '📺' },
      { id: 'youtube', label: '유튜브', emoji: '▶️' },
      { id: 'podcast', label: '팟캐스트', emoji: '🎧' },
    ]
  },
  {
    id: 'lifestyle',
    label: '라이프스타일',
    icon: Coffee,
    interests: [
      { id: 'food', label: '맛집/요리', emoji: '🍳' },
      { id: 'travel', label: '여행', emoji: '✈️' },
      { id: 'fitness', label: '운동/헬스', emoji: '💪' },
      { id: 'fashion', label: '패션', emoji: '👗' },
      { id: 'beauty', label: '뷰티', emoji: '💄' },
      { id: 'cafe', label: '카페/디저트', emoji: '☕' },
    ]
  },
  {
    id: 'hobbies',
    label: '취미/여가',
    icon: Gamepad2,
    interests: [
      { id: 'gaming', label: '게임', emoji: '🎮' },
      { id: 'reading', label: '독서', emoji: '📚' },
      { id: 'photography', label: '사진', emoji: '📷' },
      { id: 'art', label: '그림/미술', emoji: '🖼️' },
      { id: 'pets', label: '반려동물', emoji: '🐕' },
      { id: 'plants', label: '식물/원예', emoji: '🌱' },
    ]
  },
  {
    id: 'learning',
    label: '자기개발',
    icon: GraduationCap,
    interests: [
      { id: 'language', label: '외국어', emoji: '🌍' },
      { id: 'career', label: '커리어', emoji: '📈' },
      { id: 'certificate', label: '자격증', emoji: '📜' },
      { id: 'coding', label: '코딩', emoji: '👨‍💻' },
      { id: 'mba', label: '경영/MBA', emoji: '🎓' },
      { id: 'writing', label: '글쓰기', emoji: '✍️' },
    ]
  },
  {
    id: 'social',
    label: '관계/사회',
    icon: Heart,
    interests: [
      { id: 'networking', label: '네트워킹', emoji: '🤝' },
      { id: 'dating', label: '연애/데이트', emoji: '💕' },
      { id: 'family', label: '가족', emoji: '👨‍👩‍👧' },
      { id: 'friends', label: '친구관계', emoji: '👫' },
      { id: 'parenting', label: '육아', emoji: '👶' },
      { id: 'volunteer', label: '봉사활동', emoji: '🙌' },
    ]
  },
]

function ConversationProfile() {
  const navigate = useNavigate()

  const [selectedInterests, setSelectedInterests] = useState([])
  const [customNote, setCustomNote] = useState('')
  const [expandedCategory, setExpandedCategory] = useState(null)

  // 저장된 설정 로드
  useEffect(() => {
    const saved = getFromStorage(STORAGE_KEYS.CONVERSATION_PROFILE, null)
    if (saved) {
      setSelectedInterests(saved.interests || [])
      setCustomNote(saved.customNote || '')
    }
  }, [])

  // 관심사 토글
  const toggleInterest = (interestId) => {
    haptic.light()
    setSelectedInterests(prev => {
      if (prev.includes(interestId)) {
        return prev.filter(id => id !== interestId)
      } else {
        return [...prev, interestId]
      }
    })
  }

  // 카테고리 확장/축소
  const toggleCategory = (categoryId) => {
    haptic.light()
    setExpandedCategory(prev => prev === categoryId ? null : categoryId)
  }

  // 저장
  const handleSave = () => {
    haptic.medium()
    const profile = {
      interests: selectedInterests,
      customNote: customNote.trim(),
      updatedAt: new Date().toISOString()
    }
    setToStorage(STORAGE_KEYS.CONVERSATION_PROFILE, profile)
    navigate(-1)
  }

  // 관심사 라벨 가져오기
  const getInterestLabel = (interestId) => {
    for (const category of INTEREST_CATEGORIES) {
      const interest = category.interests.find(i => i.id === interestId)
      if (interest) return interest
    }
    return null
  }

  return (
    <div className="conversation-profile-page">
      {/* 헤더 */}
      <header className="page-header">
        <h1>맞춤형 대화 설정</h1>
        <button className="close-btn" onClick={() => navigate(-1)}>
          <X size={24} color="#1a1a1a" />
        </button>
      </header>

      {/* 설명 */}
      <div className="page-desc">
        <div className="desc-icon">
          <Sparkles size={20} color="#8b5cf6" />
        </div>
        <div>
          <p className="desc-main">나의 관심사를 선택하면</p>
          <p className="desc-sub">AI가 맞춤형 대화 주제를 제안해요</p>
        </div>
      </div>

      {/* 선택된 관심사 태그 */}
      {selectedInterests.length > 0 && (
        <div className="selected-tags">
          <span className="tags-label">선택된 관심사</span>
          <div className="tags-container">
            {selectedInterests.map(id => {
              const interest = getInterestLabel(id)
              return interest ? (
                <span
                  key={id}
                  className="tag"
                  onClick={() => toggleInterest(id)}
                >
                  {interest.emoji} {interest.label}
                  <X size={14} />
                </span>
              ) : null
            })}
          </div>
        </div>
      )}

      {/* 카테고리별 관심사 */}
      <div className="categories-list">
        {INTEREST_CATEGORIES.map(category => {
          const IconComponent = category.icon
          const isExpanded = expandedCategory === category.id
          const selectedCount = category.interests.filter(
            i => selectedInterests.includes(i.id)
          ).length

          return (
            <div key={category.id} className="category-card">
              <div
                className="category-header"
                onClick={() => toggleCategory(category.id)}
              >
                <div className="category-icon">
                  <IconComponent size={20} color="#111" />
                </div>
                <span className="category-label">{category.label}</span>
                {selectedCount > 0 && (
                  <span className="category-count">{selectedCount}</span>
                )}
                <span className={`expand-arrow ${isExpanded ? 'expanded' : ''}`}>
                  ›
                </span>
              </div>

              {isExpanded && (
                <div className="interests-grid">
                  {category.interests.map(interest => {
                    const isSelected = selectedInterests.includes(interest.id)
                    return (
                      <button
                        key={interest.id}
                        className={`interest-chip ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleInterest(interest.id)}
                      >
                        <span className="interest-emoji">{interest.emoji}</span>
                        <span className="interest-label">{interest.label}</span>
                        {isSelected && <Check size={14} className="check-icon" />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* 추가 메모 */}
      <div className="custom-note-section">
        <label className="note-label">
          <PenTool size={16} />
          AI에게 알려주고 싶은 것
        </label>
        <textarea
          className="note-input"
          placeholder="예: 저는 IT 회사에서 개발자로 일해요. 최근 미국 출장을 준비하고 있어서 비즈니스 영어가 필요해요."
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          maxLength={200}
        />
        <span className="char-count">{customNote.length}/200</span>
      </div>

      {/* 저장 버튼 */}
      <div className="bottom-area">
        <button className="primary-btn" onClick={handleSave}>
          저장하기
        </button>
      </div>
    </div>
  )
}

export default ConversationProfile
