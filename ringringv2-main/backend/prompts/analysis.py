"""
분석용 프롬프트
Analysis prompts for conversation evaluation
"""

# 대화 분석 프롬프트
ANALYSIS_PROMPT = """Analyze the following English conversation between a student and an AI tutor.
Provide a detailed analysis in JSON format.

Conversation:
{conversation}

Analyze ONLY the student's messages (role: user) and return a JSON object with:

{{
  "cafp_scores": {{
    "complexity": <0-100, vocabulary diversity and sentence structure complexity>,
    "accuracy": <0-100, grammatical correctness>,
    "fluency": <0-100, natural flow and coherence>,
    "pronunciation": <0-100, estimate based on word choice indicating possible pronunciation difficulties>
  }},
  "fillers": {{
    "count": <number of filler words used>,
    "words": [<list of filler words found: um, uh, like, you know, basically, actually, literally, I mean, so, well, etc.>],
    "percentage": <percentage of words that are fillers>
  }},
  "grammar_corrections": [
    {{
      "original": "<original sentence with error>",
      "corrected": "<corrected sentence>",
      "explanation": "<brief explanation in Korean>"
    }}
  ],
  "vocabulary": {{
    "total_words": <total words spoken by student>,
    "unique_words": <unique words count>,
    "advanced_words": [<list of advanced vocabulary used>],
    "suggested_words": [<3-5 advanced words they could have used>]
  }},
  "overall_feedback": "<2-3 sentences of encouraging feedback in Korean>",
  "improvement_tips": [<3 specific tips for improvement in Korean>]
}}

Return ONLY valid JSON, no other text."""

# 사용자 정보 추출 프롬프트
USER_INFO_EXTRACTION_PROMPT = """Analyze the following conversation between a user and an AI tutor.
Extract any personal information the user revealed about themselves.

Conversation:
{conversation}

Extract and return a JSON object with any of these fields that the user explicitly mentioned:
{{
  "name": "user's name if mentioned",
  "job": "user's job or occupation",
  "company": "company name if mentioned",
  "interests": ["list of interests or hobbies"],
  "goals": ["learning goals or reasons for learning English"],
  "location": "city or country if mentioned",
  "family": "any family information mentioned",
  "education": "education background if mentioned",
  "other": ["other notable personal information"]
}}

Rules:
1. Only include fields that were EXPLICITLY mentioned by the user
2. Do not guess or infer information
3. If a field was not mentioned, do not include it in the response
4. Return ONLY valid JSON, no other text
5. If no personal information was shared, return: {{"no_info": true}}"""

# 힌트 생성 프롬프트
HINTS_GENERATION_PROMPT = """Based on this English conversation context, generate 3 natural response hints for a Korean English learner.

Previous AI message:
{ai_message}

Generate 3 response options that:
1. Are natural conversational responses
2. Are appropriate for the context
3. Range from simple to more complex
4. Help the user continue the conversation

Return as JSON:
{{
  "hints": [
    {{
      "text": "response text in English",
      "level": "beginner/intermediate/advanced",
      "translation": "Korean translation"
    }}
  ]
}}

Return ONLY valid JSON."""
