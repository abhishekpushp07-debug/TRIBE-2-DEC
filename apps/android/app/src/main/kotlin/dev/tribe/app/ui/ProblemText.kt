// Generated from packages/contracts/words/problems.json by npm run contract:gen.
package dev.tribe.app.ui

import androidx.annotation.StringRes
import dev.tribe.app.GoneReason
import dev.tribe.app.R
import dev.tribe.contracts.ProblemCode

/** The app's own sentence, in the language of the phone. The server's title is English and is never shown. */
@StringRes
internal fun ProblemCode.text(): Int = when (this) {
    ProblemCode.NOT_FOUND -> R.string.problem_not_found
    ProblemCode.VALIDATION_FAILED -> R.string.problem_validation_failed
    ProblemCode.BODY_TOO_LARGE -> R.string.problem_body_too_large
    ProblemCode.RATE_LIMITED -> R.string.problem_rate_limited
    ProblemCode.DB_UNAVAILABLE -> R.string.problem_db_unavailable
    ProblemCode.SHUTTING_DOWN -> R.string.problem_shutting_down
    ProblemCode.BAD_JSON -> R.string.problem_bad_json
    ProblemCode.UNSUPPORTED_MEDIA_TYPE -> R.string.problem_unsupported_media_type
    ProblemCode.IDEMPOTENCY_KEY_REQUIRED -> R.string.problem_idempotency_key_required
    ProblemCode.IDEMPOTENCY_CONFLICT -> R.string.problem_idempotency_conflict
    ProblemCode.SIGNATURE_INVALID -> R.string.problem_signature_invalid
    ProblemCode.INTAKE_UNAVAILABLE -> R.string.problem_intake_unavailable
    ProblemCode.NOT_AUTHENTICATED -> R.string.problem_not_authenticated
    ProblemCode.FORBIDDEN -> R.string.problem_forbidden
    ProblemCode.CORS_REFUSED -> R.string.problem_cors_refused
    ProblemCode.INTERNAL -> R.string.problem_internal
    ProblemCode.SIGN_IN_UNAVAILABLE -> R.string.problem_sign_in_unavailable
    ProblemCode.CODE_WRONG -> R.string.problem_code_wrong
    ProblemCode.CODE_EXPIRED -> R.string.problem_code_expired
    ProblemCode.CODE_NEEDED -> R.string.problem_code_needed
    ProblemCode.PIN_WRONG -> R.string.problem_pin_wrong
    ProblemCode.PIN_LOCKED -> R.string.problem_pin_locked
    ProblemCode.HELD_AFTER_RESET -> R.string.problem_held_after_reset
    ProblemCode.PROOF_NEEDED -> R.string.problem_proof_needed
    ProblemCode.PIN_TOO_EASY -> R.string.problem_pin_too_easy
    ProblemCode.ACCOUNT_EXISTS -> R.string.problem_account_exists
    ProblemCode.NOT_ELIGIBLE -> R.string.problem_not_eligible
    ProblemCode.SESSION_EXPIRED -> R.string.problem_session_expired
    ProblemCode.PRECONDITION_REQUIRED -> R.string.problem_precondition_required
    ProblemCode.REVISION_CHANGED -> R.string.problem_revision_changed
    ProblemCode.CHANNEL_EXISTS -> R.string.problem_channel_exists
    ProblemCode.CHANNEL_ENDED -> R.string.problem_channel_ended
    ProblemCode.CHANNEL_REQUIRED -> R.string.problem_channel_required
    ProblemCode.HANDLE_TAKEN -> R.string.problem_handle_taken
    ProblemCode.DETAILS_MISSING -> R.string.problem_details_missing
    ProblemCode.EPISODE_NUMBER_TAKEN -> R.string.problem_episode_number_taken
    ProblemCode.EPISODE_NUMBER_FROZEN -> R.string.problem_episode_number_frozen
    ProblemCode.EPISODES_FULL -> R.string.problem_episodes_full
    ProblemCode.SEASON_BACKWARDS -> R.string.problem_season_backwards
    ProblemCode.FREE_EPISODES_FIRST -> R.string.problem_free_episodes_first
    ProblemCode.VIDEO_NOT_READY -> R.string.problem_video_not_ready
    ProblemCode.RELEASE_HELD -> R.string.problem_release_held
    ProblemCode.MOVE_REFUSED -> R.string.problem_move_refused
    ProblemCode.REMOVED_BY_PLATFORM -> R.string.problem_removed_by_platform
    ProblemCode.GONE -> R.string.problem_gone
    ProblemCode.CHANNEL_SUSPENDED -> R.string.problem_channel_suspended
    ProblemCode.DECLARATION_FINAL -> R.string.problem_declaration_final
    ProblemCode.EPISODES_STAY_FREE -> R.string.problem_episodes_stay_free
    ProblemCode.EPISODE_LOCKED -> R.string.problem_episode_locked
    ProblemCode.RULES_NOT_ACCEPTED -> R.string.problem_rules_not_accepted
    ProblemCode.REQUEST_OPEN -> R.string.problem_request_open
    ProblemCode.CHANNEL_PAUSED -> R.string.problem_channel_paused
    ProblemCode.SAME_REVIEWER -> R.string.problem_same_reviewer
    ProblemCode.UPLOAD_LIMIT -> R.string.problem_upload_limit
    ProblemCode.UPLOAD_INCOMPLETE -> R.string.problem_upload_incomplete
    ProblemCode.UPLOAD_CLOSED -> R.string.problem_upload_closed
    ProblemCode.UPLOAD_EXPIRED -> R.string.problem_upload_expired
    ProblemCode.UPLOAD_TOO_LARGE -> R.string.problem_upload_too_large
    ProblemCode.CAPTIONS_BROKEN -> R.string.problem_captions_broken
    ProblemCode.LANGUAGE_DOUBT -> R.string.problem_language_doubt
    ProblemCode.TRACK_EXISTS -> R.string.problem_track_exists
    ProblemCode.STORE_UNAVAILABLE -> R.string.problem_store_unavailable
    ProblemCode.PLAYBACK_UNAVAILABLE -> R.string.problem_playback_unavailable
    ProblemCode.PUSH_UNAVAILABLE -> R.string.problem_push_unavailable
    ProblemCode.NAME_NEEDED -> R.string.problem_name_needed
    ProblemCode.TEXT_REFUSED -> R.string.problem_text_refused
    ProblemCode.LIST_LIMIT -> R.string.problem_list_limit
    ProblemCode.LIST_DAY_LIMIT -> R.string.problem_list_day_limit
    ProblemCode.AGE_CHECK_REQUIRED -> R.string.problem_age_check_required
    ProblemCode.TICKET_INVALID -> R.string.problem_ticket_invalid
    ProblemCode.NOTICE_UNAVAILABLE -> R.string.problem_notice_unavailable
    ProblemCode.UNKNOWN -> R.string.ui_fault_unknown
}

/** Why a drama that was public once cannot be opened. */
@StringRes
internal fun GoneReason.text(): Int = when (this) {
    GoneReason.CREATOR -> R.string.gone_creator
    GoneReason.RULES -> R.string.gone_rules
    GoneReason.LEGAL -> R.string.gone_legal
    GoneReason.UNAVAILABLE -> R.string.gone_unavailable
}
