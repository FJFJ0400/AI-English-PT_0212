"""
핸들러 모듈
Request handlers for all API endpoints
"""

from .chat import handle_chat, handle_translate, handle_analyze, handle_generate_hints
from .tts_stt import (
    handle_tts,
    handle_stt,
    handle_get_transcribe_url,
    handle_clone_voice,
    handle_tts_custom_voice
)
from .session import (
    handle_start_session,
    handle_end_session,
    handle_generate_session_summary,
    handle_save_message,
    handle_get_sessions,
    handle_get_session_detail,
    handle_delete_session,
    handle_get_session_summaries
)
from .settings import handle_save_settings, handle_get_settings
from .memory import (
    handle_save_user_memory,
    handle_get_user_memory,
    handle_extract_user_info
)
from .pet import (
    handle_upload_pet_image,
    handle_save_pet,
    handle_get_pet,
    handle_delete_pet
)
from .tutor import (
    handle_save_custom_tutor,
    handle_get_custom_tutor,
    handle_delete_custom_tutor
)
from .scenario import (
    handle_save_custom_scenario,
    handle_get_custom_scenarios,
    handle_delete_custom_scenario
)
from .schedule import (
    handle_schedule_call,
    handle_get_scheduled_calls,
    handle_cancel_scheduled_call
)
from .usage import handle_get_usage, handle_increment_usage

# 액션 → 핸들러 매핑
ACTION_HANDLERS = {
    'chat': handle_chat,
    'tts': handle_tts,
    'stt': handle_stt,
    'translate': handle_translate,
    'analyze': handle_analyze,
    'generate_hints': handle_generate_hints,
    'save_settings': handle_save_settings,
    'get_settings': handle_get_settings,
    'start_session': handle_start_session,
    'end_session': handle_end_session,
    'generate_session_summary': handle_generate_session_summary,
    'save_message': handle_save_message,
    'get_sessions': handle_get_sessions,
    'get_session_detail': handle_get_session_detail,
    'delete_session': handle_delete_session,
    'get_session_summaries': handle_get_session_summaries,
    'get_transcribe_url': handle_get_transcribe_url,
    'upload_pet_image': handle_upload_pet_image,
    'save_pet': handle_save_pet,
    'get_pet': handle_get_pet,
    'delete_pet': handle_delete_pet,
    'save_custom_tutor': handle_save_custom_tutor,
    'get_custom_tutor': handle_get_custom_tutor,
    'delete_custom_tutor': handle_delete_custom_tutor,
    'clone_voice': handle_clone_voice,
    'tts_custom_voice': handle_tts_custom_voice,
    'save_user_memory': handle_save_user_memory,
    'get_user_memory': handle_get_user_memory,
    'extract_user_info': handle_extract_user_info,
    'get_usage': handle_get_usage,
    'increment_usage': handle_increment_usage,
    'save_custom_scenario': handle_save_custom_scenario,
    'get_custom_scenarios': handle_get_custom_scenarios,
    'delete_custom_scenario': handle_delete_custom_scenario,
    'schedule_call': handle_schedule_call,
    'get_scheduled_calls': handle_get_scheduled_calls,
    'cancel_scheduled_call': handle_cancel_scheduled_call,
}
