"""
AI ????몃뱾??AI conversation, translation, analysis, and hints handlers
"""

import json
import re
import time
from datetime import datetime, timezone, timedelta

from boto3.dynamodb.conditions import Key

from config import CLAUDE_MODEL
from utils.aws_clients import get_dynamodb_table, get_bedrock, get_translate
from utils.cache import make_cache_key, get_hint_cache
from utils.response import success_response, error_response
from prompts.system import SYSTEM_PROMPT, CONVERSATION_STYLE_PROMPTS
from prompts.analysis import ANALYSIS_PROMPT
from prompts.correction import CORRECTION_FOCUS_PROMPTS, SPEECH_STRUCTURE_PROMPTS


# ?낆꽱???덈꺼/?좏뵿 留ㅽ븨
ACCENT_MAP = {
    'us': 'American English',
    'uk': 'British English',
    'au': 'Australian English',
    'in': 'Indian English'
}

LEVEL_MAP = {
    'beginner': 'Beginner (use simple words and short sentences)',
    'intermediate': 'Intermediate (normal conversation level)',
    'advanced': 'Advanced (use complex vocabulary and idioms)'
}

TOPIC_MAP = {
    'business': 'Business and workplace situations',
    'daily': 'Daily life and casual conversation (weekend plans, hobbies, meeting friends)',
    'travel': 'Travel and tourism (trip planning, airport conversations, hotel bookings, sightseeing)',
    'interview': 'Job interviews and professional settings',
    'youtube': 'YouTube trends, popular videos analysis, and creator culture',
    'food': 'Food and cooking (explaining recipes, ordering at restaurants, food reviews, cooking tips)',
    'career': 'Work and career (office life, job changes, interview practice, business communication)',
    'tech': 'Technology and trends (AI technology, smartphones, app recommendations, tech news)',
    'education': 'Education and self-development (learning methods, certifications, online courses, goal setting)',
    'health': 'Health and fitness (exercise routines, health management, diet, stress relief)',
    'culture': 'Culture and arts (movie reviews, music recommendations, exhibitions, performances)',
    'news': 'Current events and news (latest news, economic issues, social phenomena, global trends)'
}

# 愿?ъ궗 ?쇰꺼 留ㅽ븨
INTEREST_LABELS = {
    'tech': 'IT/Development', 'marketing': 'Marketing', 'finance': 'Finance/Investment',
    'design': 'Design', 'startup': 'Startups', 'consulting': 'Consulting',
    'movies': 'Movies', 'music': 'Music', 'kpop': 'K-POP', 'drama': 'TV Series',
    'youtube': 'YouTube', 'podcast': 'Podcasts',
    'food': 'Food/Cooking', 'travel': 'Travel', 'fitness': 'Fitness',
    'fashion': 'Fashion', 'beauty': 'Beauty', 'cafe': 'Cafes/Desserts',
    'gaming': 'Gaming', 'reading': 'Reading', 'photography': 'Photography',
    'art': 'Art', 'pets': 'Pets', 'plants': 'Gardening',
    'language': 'Languages', 'career': 'Career Development', 'certificate': 'Certifications',
    'coding': 'Coding', 'mba': 'Business/MBA', 'writing': 'Writing',
    'networking': 'Networking', 'dating': 'Dating', 'family': 'Family',
    'friends': 'Friendships', 'parenting': 'Parenting', 'volunteer': 'Volunteering'
}


def handle_chat(body):
    """AI conversation handler (Bedrock Claude Haiku)."""
    started_at = time.perf_counter()
    messages = body.get('messages', [])
    settings = body.get('settings', {})
    user_id = body.get('userId', '')

    conversation_style = settings.get('conversationStyle', 'teacher')
    style_prompt = CONVERSATION_STYLE_PROMPTS.get(
        conversation_style,
        CONVERSATION_STYLE_PROMPTS['teacher']
    )

    user_memory_prompt = _get_user_memory_prompt(user_id)
    session_history_prompt = _get_session_history_prompt(user_id)
    conversation_profile_prompt = _get_conversation_profile_prompt(settings)
    custom_scenario_prompt = _get_custom_scenario_prompt(settings)
    speech_structure_prompt = _get_speech_structure_prompt(settings)
    correction_focus_prompt = _get_correction_focus_prompt(settings)
    calendar_prompt = _get_calendar_prompt(settings)

    system = SYSTEM_PROMPT.format(
        accent=ACCENT_MAP.get(settings.get('accent', 'us'), 'American English'),
        level=LEVEL_MAP.get(settings.get('level', 'intermediate'), 'Intermediate'),
        topic=TOPIC_MAP.get(settings.get('topic', 'business'), 'Business'),
        conversation_style=style_prompt
    ) + user_memory_prompt + session_history_prompt + conversation_profile_prompt + custom_scenario_prompt + speech_structure_prompt + correction_focus_prompt + calendar_prompt

    # Keep only recent turns to control token cost and latency.
    recent_messages = messages[-12:] if len(messages) > 12 else messages

    claude_messages = [
        {'role': m.get('role', 'user'), 'content': m.get('content', '')}
        for m in recent_messages
    ]
    if not claude_messages:
        claude_messages = [{'role': 'user', 'content': "Hello, let's start our English practice session."}]

    response = get_bedrock().invoke_model(
        modelId=CLAUDE_MODEL,
        contentType='application/json',
        accept='application/json',
        body=json.dumps({
            'anthropic_version': 'bedrock-2023-05-31',
            'max_tokens': 300,
            'system': system,
            'messages': claude_messages
        })
    )

    result = json.loads(response['body'].read())
    return success_response({
        'message': result['content'][0]['text'],
        'role': 'assistant',
        'latencyMs': int((time.perf_counter() - started_at) * 1000)
    })


def handle_translate(body):
    """?곸뼱?믫븳援?뼱 踰덉뿭 (Amazon Translate)"""
    text = body.get('text', '')
    source_lang = body.get('sourceLang', 'en')
    target_lang = body.get('targetLang', 'ko')

    if not text:
        return error_response('No text to translate')

    try:
        response = get_translate().translate_text(
            Text=text,
            SourceLanguageCode=source_lang,
            TargetLanguageCode=target_lang
        )
        return success_response({
            'translation': response['TranslatedText'],
            'sourceLang': source_lang,
            'targetLang': target_lang,
            'success': True
        })
    except Exception as e:
        print(f"Translate error: {str(e)}")
        return error_response(str(e), 500)


def handle_analyze(body):
    """???遺꾩꽍 (AI 湲곕컲 CAFP ?먯닔, 臾몃쾿, ?꾨윭 遺꾩꽍)"""
    messages = body.get('messages', [])

    if not messages:
        return error_response('No messages to analyze')

    recent_messages = messages[-20:] if len(messages) > 20 else messages

    conversation_text = '\n'.join(
        f"{m.get('role', m.get('speaker', 'user'))}: {m.get('content', m.get('en', ''))}"
        for m in recent_messages
        if m.get('role', m.get('speaker')) in ['user', 'assistant', 'ai']
    )
    conversation_text = conversation_text[-8000:]

    user_text = ' '.join(
        m.get('content', m.get('en', ''))
        for m in recent_messages if m.get('role', m.get('speaker')) == 'user'
    ).lower()

    filler_words = ['um', 'uh', 'like', 'you know', 'basically', 'actually', 'literally', 'i mean', 'so', 'well', 'kind of', 'sort of']
    found_fillers = [f for filler in filler_words for f in [filler] * len(re.findall(r'\b' + filler + r'\b', user_text))]

    try:
        response = get_bedrock().invoke_model(
            modelId=CLAUDE_MODEL,
            contentType='application/json',
            accept='application/json',
            body=json.dumps({
                'anthropic_version': 'bedrock-2023-05-31',
                'max_tokens': 900,
                'messages': [{'role': 'user', 'content': ANALYSIS_PROMPT.format(conversation=conversation_text)}]
            })
        )

        result = json.loads(response['body'].read())
        json_match = re.search(r'\{[\s\S]*\}', result['content'][0]['text'])
        if json_match:
            return success_response({'analysis': json.loads(json_match.group()), 'success': True})
        raise ValueError("No JSON found in response")

    except Exception as e:
        print(f"Analysis error: {str(e)}")
        word_count = len(user_text.split())
        return success_response({
            'analysis': {
                'cafp_scores': {'complexity': 70, 'accuracy': 75, 'fluency': 72, 'pronunciation': 78},
                'fillers': {'count': len(found_fillers), 'words': found_fillers, 'percentage': round(len(found_fillers) / max(word_count, 1) * 100, 1)},
                'grammar_corrections': [],
                'vocabulary': {'total_words': word_count, 'unique_words': len(set(user_text.split())), 'advanced_words': [], 'suggested_words': []},
                'overall_feedback': 'Good effort. Keep practicing and you will improve quickly.',
                'improvement_tips': [
                    'Try using a wider range of vocabulary.',
                    'Practice making slightly longer sentences.',
                    'Reduce filler words like um and uh.'
                ]
            },
            'success': True,
            'fallback': True
        })


def handle_generate_hints(body):
    """Generate next-answer hints with cache for repeated prompts."""
    started_at = time.perf_counter()
    messages = body.get('messages', [])
    ai_message = body.get('aiMessage', '')
    settings = body.get('settings', {})
    difficulty = settings.get('difficulty', 'intermediate')

    level_guidance = {
        'easy': 'SIMPLE (5-10 words, basic vocabulary, present tense preferred)',
        'intermediate': 'MODERATE (8-15 words, varied vocabulary, mix of tenses)',
        'advanced': 'NATURAL (10-20 words, sophisticated vocabulary, complex structures)'
    }

    level = level_guidance.get(difficulty, level_guidance['intermediate'])

    recent_messages = messages[-4:] if len(messages) > 4 else messages
    conversation_context = '\n'.join([
        f"{'User' if m.get('speaker') == 'user' else 'AI'}: {m.get('content', '')}"
        for m in recent_messages
    ])

    cache_key = make_cache_key('answer_hints', {
        'aiMessage': ai_message,
        'difficulty': difficulty,
        'context': conversation_context
    })
    cached_hints = get_hint_cache().get(cache_key)
    if cached_hints:
        return success_response({
            'hints': cached_hints,
            'success': True,
            'cached': True,
            'latencyMs': int((time.perf_counter() - started_at) * 1000)
        })

    prompt = f"""You are helping a Korean English learner respond in conversation.

The AI tutor just said: "{ai_message}"

Recent conversation:
{conversation_context}

Generate exactly 3 natural response suggestions that the learner could say next.

Requirements:
- Difficulty level: {level}
- Each hint must be a COMPLETE, natural sentence
- Provide variety: one agreeing response, one sharing personal experience, one follow-up question
- Keep responses appropriate to the conversation topic
- Make hints feel natural, not scripted
- For Korean learners: avoid complex idioms at easy level

IMPORTANT: Return ONLY a valid JSON array with exactly 3 strings. No explanation, no markdown.
Example format: ["Response 1", "Response 2", "Response 3?"]"""

    try:
        response = get_bedrock().invoke_model(
            modelId=CLAUDE_MODEL,
            contentType='application/json',
            accept='application/json',
            body=json.dumps({
                'anthropic_version': 'bedrock-2023-05-31',
                'max_tokens': 300,
                'messages': [{'role': 'user', 'content': prompt}]
            })
        )

        result = json.loads(response['body'].read())
        result_text = result['content'][0]['text'].strip()
        print(f'[Hints] Raw response: {result_text}')

        try:
            if '```' in result_text:
                result_text = result_text.split('```')[1]
                if result_text.startswith('json'):
                    result_text = result_text[4:]
                result_text = result_text.strip()

            hints = json.loads(result_text)
            if not isinstance(hints, list):
                raise ValueError('Not a list')

            hints = hints[:3]
            get_hint_cache().set(cache_key, hints)
            return success_response({
                'hints': hints,
                'success': True,
                'cached': False,
                'latencyMs': int((time.perf_counter() - started_at) * 1000)
            })
        except (json.JSONDecodeError, ValueError) as e:
            print(f'[Hints] JSON parse error: {e}')
            fallback_hints = [
                "That's interesting, tell me more!",
                'I see what you mean.',
                'Could you explain that a bit more?'
            ]
            get_hint_cache().set(cache_key, fallback_hints)
            return success_response({
                'hints': fallback_hints,
                'success': True,
                'fallback': True,
                'cached': False,
                'latencyMs': int((time.perf_counter() - started_at) * 1000)
            })

    except Exception as e:
        print(f'Generate hints error: {str(e)}')
        fallback_hints = [
            'That sounds great!',
            'I understand.',
            'What do you think about that?'
        ]
        get_hint_cache().set(cache_key, fallback_hints)
        return success_response({
            'hints': fallback_hints,
            'success': True,
            'fallback': True,
            'cached': False,
            'latencyMs': int((time.perf_counter() - started_at) * 1000)
        })


# ============================================
# ?ы띁 ?⑥닔??# ============================================

def _get_user_memory_prompt(user_id):
    """?ъ슜??硫붾え由??꾨＼?꾪듃 ?앹꽦"""
    if not user_id:
        return ""

    try:
        response = get_dynamodb_table().get_item(
            Key={'PK': f'USER#{user_id}', 'SK': 'MEMORY'}
        )
        memory_item = response.get('Item')
        if memory_item and memory_item.get('memory'):
            memory = memory_item.get('memory')
            memory_parts = []
            if memory.get('name'):
                memory_parts.append(f"- Name: {memory['name']}")
            if memory.get('job'):
                memory_parts.append(f"- Job: {memory['job']}")
            if memory.get('company'):
                memory_parts.append(f"- Company: {memory['company']}")
            if memory.get('hobbies'):
                memory_parts.append(f"- Hobbies: {', '.join(memory['hobbies'][:5])}")
            if memory.get('location'):
                memory_parts.append(f"- Location: {memory['location']}")
            if memory.get('family'):
                memory_parts.append(f"- Family: {memory['family']}")
            if memory.get('recent_events'):
                memory_parts.append(f"- Recent events: {', '.join(memory['recent_events'][:3])}")
            if memory.get('goals'):
                memory_parts.append(f"- Goals: {', '.join(memory['goals'][:3])}")
            if memory.get('preferences'):
                memory_parts.append(f"- Preferences: {', '.join(memory['preferences'][:3])}")

            if memory_parts:
                return f"""

IMPORTANT - You remember these facts about this user from previous conversations:
{chr(10).join(memory_parts)}

Use this information naturally in conversation. For example, ask follow-up questions about their job, reference their hobbies, or ask about recent events they mentioned. This makes the conversation more personal and engaging."""
    except Exception as e:
        print(f"[Chat] Memory load error: {str(e)}")

    return ""


def _get_session_history_prompt(user_id):
    """理쒓렐 ???湲곕줉 ?붿빟 ?꾨＼?꾪듃 ?앹꽦"""
    if not user_id:
        return ""

    try:
        response = get_dynamodb_table().query(
            KeyConditionExpression=Key('PK').eq(f'USER#{user_id}') & Key('SK').begins_with('SUMMARY#'),
            ScanIndexForward=False,  # 理쒖떊??            Limit=5
        )

        items = response.get('Items', [])
        if not items:
            return ""

        history_lines = []
        for item in items:
            date = item.get('date', '')
            summary = item.get('summary', '')
            learned = item.get('learnedExpressions', [])

            line = f"- {date}: {summary}"
            if learned:
                line += f" (諛곗슫 ?쒗쁽: {', '.join(learned[:2])})"
            history_lines.append(line)

        if history_lines:
            return f"""

=== RECENT CONVERSATION HISTORY ===

These are summaries of your recent conversations with this user:
{chr(10).join(history_lines)}

?륣OW TO USE THIS??1. Reference past conversations naturally: "Last time we practiced business emails..."
2. Ask follow-up questions: "How did your presentation go?"
3. Continue building on what was learned: "Remember the expression 'regarding' we learned?"
4. Don't repeat the same topics unless the user wants to
"""
    except Exception as e:
        print(f"[Chat] Session history load error: {str(e)}")

    return ""


def _get_conversation_profile_prompt(settings):
    """留욎땄??????꾨줈???꾨＼?꾪듃 ?앹꽦"""
    profile = settings.get('conversationProfile')
    if not profile:
        return ""

    interests = profile.get('interests', [])
    custom_note = profile.get('customNote', '')

    profile_parts = []
    if interests:
        interest_names = [INTEREST_LABELS.get(i, i) for i in interests]
        profile_parts.append(f"- User's interests: {', '.join(interest_names)}")
    if custom_note:
        profile_parts.append(f"- User's note: {custom_note}")

    if profile_parts:
        return f"""

USER'S PERSONALIZED PROFILE:
{chr(10).join(profile_parts)}

Use this information to personalize the conversation. Ask about their interests, relate topics to their work or hobbies, and make the conversation more engaging and relevant to them."""

    return ""


def _get_custom_scenario_prompt(settings):
    """而ㅼ뒪? ?쒕굹由ъ삤 ?꾨＼?꾪듃 ?앹꽦"""
    custom_scenario = settings.get('customScenario')
    if not custom_scenario:
        return ""

    scenario_title = custom_scenario.get('title', '')
    scenario_content = custom_scenario.get('content', '')
    if scenario_content:
        return f"""

IMPORTANT - CUSTOM ROLEPLAY SCENARIO:
The user wants to practice a specific situation. Here are the details:
Title: {scenario_title}
Scenario: {scenario_content}

You MUST roleplay this scenario with the user. Start the conversation by setting up the scene and playing the appropriate role (e.g., business partner, waiter, interviewer, hotel receptionist, etc.).
Make the roleplay realistic and engaging. Guide the user through the scenario naturally.
If the user makes mistakes, gently correct them while staying in character."""

    return ""


def _get_speech_structure_prompt(settings):
    """諛쒗솕 援ъ“ 媛?대뱶 ?꾨＼?꾪듃 ?앹꽦"""
    if not settings.get('speechStructureGuide'):
        return ""

    structure_type = settings.get('speechStructureType', 'bpr')
    return SPEECH_STRUCTURE_PROMPTS.get(structure_type, '')


def _get_correction_focus_prompt(settings):
    """援먯젙 吏묒쨷 紐⑤뱶 ?꾨＼?꾪듃 ?앹꽦"""
    correction_focus = settings.get('correctionFocus')
    if not correction_focus:
        return ""
    return CORRECTION_FOCUS_PROMPTS.get(correction_focus, '')


def _get_calendar_prompt(settings):
    """援ш? 罹섎┛??而⑦뀓?ㅽ듃 ?꾨＼?꾪듃 ?앹꽦"""
    calendar_events = settings.get('calendarEvents', [])
    if not calendar_events:
        return ""

    kst = timezone(timedelta(hours=9))
    now = datetime.now(kst)
    current_time = now.strftime('%H:%M')

    event_lines = []
    for event in calendar_events[:10]:
        title = event.get('title', 'No title')
        start = event.get('start', '')
        is_all_day = event.get('isAllDay', False)

        if is_all_day:
            event_lines.append(f"- {title} (All day)")
        else:
            try:
                start_dt = datetime.fromisoformat(start.replace('Z', '+00:00'))
                start_kst = start_dt.astimezone(kst)
                time_str = start_kst.strftime('%H:%M')
                event_lines.append(f"- {time_str}: {title}")
            except:
                event_lines.append(f"- {title}")

    if event_lines:
        return f"""

=== USER'S GOOGLE CALENDAR FOR TODAY ===

Current time: {current_time} (Korea Standard Time)

Today's schedule:
{chr(10).join(event_lines)}

?륣OW TO USE THIS INFORMATION??1. You can naturally reference the user's schedule in conversation
2. Examples:
   - "I see you have a meeting at 3 PM. Would you like to practice some phrases for that?"
   - "You seem to have a busy day! How's your morning going?"
   - "I noticed you have [event] later. Is there anything specific you'd like to practice for that?"
3. Don't mention ALL events - just reference them naturally when relevant
4. If the user asks about their schedule, you can help them recall it
5. Use this to make conversation more personal and relevant

?륤MPORTANT??- Don't recite the entire schedule unless asked
- Use this information subtly and naturally
- If an event seems work-related, you could offer business English practice
- If it's a social event, casual conversation might be more appropriate
"""

    return ""
