// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

data class GetHealthAnswer(
    val ok: Boolean,
    val db: Boolean,
)

internal object GetHealthAnswerForm : Form<GetHealthAnswer> {
    override fun read(json: Json): GetHealthAnswer {
        val from = json.fields()
        return GetHealthAnswer(
            ok = from.must("ok", FlagForm),
            db = from.must("db", FlagForm),
        )
    }

    override fun write(value: GetHealthAnswer): Json = fieldsOf(
        "ok" to FlagForm.write(value.ok),
        "db" to FlagForm.write(value.db),
    )
}

data class GetMachineAnswer(
    val ok: Boolean,
)

internal object GetMachineAnswerForm : Form<GetMachineAnswer> {
    override fun read(json: Json): GetMachineAnswer {
        val from = json.fields()
        return GetMachineAnswer(
            ok = from.must("ok", FlagForm),
        )
    }

    override fun write(value: GetMachineAnswer): Json = fieldsOf(
        "ok" to FlagForm.write(value.ok),
    )
}

data class StartSignInBody(
    val phone: String,
    val device: String,
    val purpose: StartSignInBodyPurpose,
) {
    override fun toString(): String = "StartSignInBody"
}

internal object StartSignInBodyForm : Form<StartSignInBody> {
    override fun read(json: Json): StartSignInBody {
        val from = json.fields()
        return StartSignInBody(
            phone = from.must("phone", TextForm),
            device = from.must("device", TextForm),
            purpose = from.must("purpose", StartSignInBodyPurposeForm),
        )
    }

    override fun write(value: StartSignInBody): Json = fieldsOf(
        "phone" to TextForm.write(value.phone),
        "device" to TextForm.write(value.device),
        "purpose" to StartSignInBodyPurposeForm.write(value.purpose),
    )
}

enum class StartSignInBodyPurpose(override val text: String) : Word {
    SIGN_IN("sign_in"),
    PIN_RESET("pin_reset"),
    NEW_NUMBER("new_number"),
}

internal object StartSignInBodyPurposeForm : Form<StartSignInBodyPurpose> by WordForm(StartSignInBodyPurpose.entries)

data class StartSignInAnswer(
    val challengeId: String,
    val resendAfterS: Long,
)

internal object StartSignInAnswerForm : Form<StartSignInAnswer> {
    override fun read(json: Json): StartSignInAnswer {
        val from = json.fields()
        return StartSignInAnswer(
            challengeId = from.must("challengeId", TextForm),
            resendAfterS = from.must("resendAfterS", WholeForm),
        )
    }

    override fun write(value: StartSignInAnswer): Json = fieldsOf(
        "challengeId" to TextForm.write(value.challengeId),
        "resendAfterS" to WholeForm.write(value.resendAfterS),
    )
}

data class VerifyCodeBody(
    val challengeId: String,
    val code: String,
    val device: String,
) {
    override fun toString(): String = "VerifyCodeBody"
}

internal object VerifyCodeBodyForm : Form<VerifyCodeBody> {
    override fun read(json: Json): VerifyCodeBody {
        val from = json.fields()
        return VerifyCodeBody(
            challengeId = from.must("challengeId", TextForm),
            code = from.must("code", TextForm),
            device = from.must("device", TextForm),
        )
    }

    override fun write(value: VerifyCodeBody): Json = fieldsOf(
        "challengeId" to TextForm.write(value.challengeId),
        "code" to TextForm.write(value.code),
        "device" to TextForm.write(value.device),
    )
}

data class VerifyCodeAnswer(
    val kind: VerifyCodeKind,
)

internal object VerifyCodeAnswerForm : Form<VerifyCodeAnswer> {
    override fun read(json: Json): VerifyCodeAnswer {
        val from = json.fields()
        return VerifyCodeAnswer(
            kind = from.must("kind", VerifyCodeKindForm),
        )
    }

    override fun write(value: VerifyCodeAnswer): Json = fieldsOf(
        "kind" to VerifyCodeKindForm.write(value.kind),
    )
}

enum class VerifyCodeKind(override val text: String) : Word {
    NEW("new"),
    EXISTING("existing"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object VerifyCodeKindForm : Form<VerifyCodeKind> by WordForm(VerifyCodeKind.entries, VerifyCodeKind.UNKNOWN)

data class SignUpBody(
    val challengeId: String,
    val device: String,
    val pin: String,
    val birthDate: Day,
    val shared: Boolean? = null,
    val deviceName: String? = null,
) {
    override fun toString(): String = "SignUpBody"
}

internal object SignUpBodyForm : Form<SignUpBody> {
    override fun read(json: Json): SignUpBody {
        val from = json.fields()
        return SignUpBody(
            challengeId = from.must("challengeId", TextForm),
            device = from.must("device", TextForm),
            pin = from.must("pin", TextForm),
            birthDate = from.must("birthDate", DayForm),
            shared = from.may("shared", FlagForm),
            deviceName = from.may("deviceName", TextForm),
        )
    }

    override fun write(value: SignUpBody): Json = fieldsOf(
        "challengeId" to TextForm.write(value.challengeId),
        "device" to TextForm.write(value.device),
        "pin" to TextForm.write(value.pin),
        "birthDate" to DayForm.write(value.birthDate),
        "termsVersion" to Json.Text("2026-12"),
        "shared" to value.shared?.let { FlagForm.write(it) },
        "deviceName" to value.deviceName?.let { TextForm.write(it) },
    )
}

data class SignUpAnswer(
    val sessionToken: String,
    val accountId: String,
    val expiresAt: String,
    val accessToken: String,
    val accessExpiresAt: String,
) {
    override fun toString(): String = "SignUpAnswer"
}

internal object SignUpAnswerForm : Form<SignUpAnswer> {
    override fun read(json: Json): SignUpAnswer {
        val from = json.fields()
        return SignUpAnswer(
            sessionToken = from.must("sessionToken", TextForm),
            accountId = from.must("accountId", TextForm),
            expiresAt = from.must("expiresAt", TextForm),
            accessToken = from.must("accessToken", TextForm),
            accessExpiresAt = from.must("accessExpiresAt", TextForm),
        )
    }

    override fun write(value: SignUpAnswer): Json = fieldsOf(
        "sessionToken" to TextForm.write(value.sessionToken),
        "accountId" to TextForm.write(value.accountId),
        "expiresAt" to TextForm.write(value.expiresAt),
        "accessToken" to TextForm.write(value.accessToken),
        "accessExpiresAt" to TextForm.write(value.accessExpiresAt),
    )
}

sealed interface SignInBody

data class SignInBodyBound(
    val phone: String,
    val device: String,
    val pin: String,
    val deviceName: String? = null,
) : SignInBody {
    override fun toString(): String = "SignInBodyBound"
}

internal object SignInBodyBoundForm : Form<SignInBodyBound> {
    override fun read(json: Json): SignInBodyBound {
        val from = json.fields()
        return SignInBodyBound(
            phone = from.must("phone", TextForm),
            device = from.must("device", TextForm),
            pin = from.must("pin", TextForm),
            deviceName = from.may("deviceName", TextForm),
        )
    }

    override fun write(value: SignInBodyBound): Json = fieldsOf(
        "kind" to Json.Text("bound"),
        "phone" to TextForm.write(value.phone),
        "device" to TextForm.write(value.device),
        "pin" to TextForm.write(value.pin),
        "deviceName" to value.deviceName?.let { TextForm.write(it) },
    )
}

data class SignInBodyCode(
    val challengeId: String,
    val device: String,
    val pin: String,
    val shared: Boolean? = null,
    val deviceName: String? = null,
) : SignInBody {
    override fun toString(): String = "SignInBodyCode"
}

internal object SignInBodyCodeForm : Form<SignInBodyCode> {
    override fun read(json: Json): SignInBodyCode {
        val from = json.fields()
        return SignInBodyCode(
            challengeId = from.must("challengeId", TextForm),
            device = from.must("device", TextForm),
            pin = from.must("pin", TextForm),
            shared = from.may("shared", FlagForm),
            deviceName = from.may("deviceName", TextForm),
        )
    }

    override fun write(value: SignInBodyCode): Json = fieldsOf(
        "kind" to Json.Text("code"),
        "challengeId" to TextForm.write(value.challengeId),
        "device" to TextForm.write(value.device),
        "pin" to TextForm.write(value.pin),
        "shared" to value.shared?.let { FlagForm.write(it) },
        "deviceName" to value.deviceName?.let { TextForm.write(it) },
    )
}

internal object SignInBodyForm : Form<SignInBody> {
    override fun read(json: Json): SignInBody {
        val from = json.fields()
        return when (from.may("kind", TextForm)) {
            "bound" -> SignInBodyBoundForm.read(json)
            "code" -> SignInBodyCodeForm.read(json)
            else -> throw Unreadable("no option of the list")
        }
    }

    override fun write(value: SignInBody): Json = when (value) {
        is SignInBodyBound -> SignInBodyBoundForm.write(value)
        is SignInBodyCode -> SignInBodyCodeForm.write(value)
    }
}

data class ResetPinBody(
    val challengeId: String,
    val device: String,
    val newPin: String,
) {
    override fun toString(): String = "ResetPinBody"
}

internal object ResetPinBodyForm : Form<ResetPinBody> {
    override fun read(json: Json): ResetPinBody {
        val from = json.fields()
        return ResetPinBody(
            challengeId = from.must("challengeId", TextForm),
            device = from.must("device", TextForm),
            newPin = from.must("newPin", TextForm),
        )
    }

    override fun write(value: ResetPinBody): Json = fieldsOf(
        "challengeId" to TextForm.write(value.challengeId),
        "device" to TextForm.write(value.device),
        "newPin" to TextForm.write(value.newPin),
    )
}

data class RefreshAccessAnswer(
    val accessToken: String,
    val accessExpiresAt: String,
) {
    override fun toString(): String = "RefreshAccessAnswer"
}

internal object RefreshAccessAnswerForm : Form<RefreshAccessAnswer> {
    override fun read(json: Json): RefreshAccessAnswer {
        val from = json.fields()
        return RefreshAccessAnswer(
            accessToken = from.must("accessToken", TextForm),
            accessExpiresAt = from.must("accessExpiresAt", TextForm),
        )
    }

    override fun write(value: RefreshAccessAnswer): Json = fieldsOf(
        "accessToken" to TextForm.write(value.accessToken),
        "accessExpiresAt" to TextForm.write(value.accessExpiresAt),
    )
}

data class RevokeSessionsAnswer(
    val revoked: Long,
    val generation: Long,
    val accessToken: String,
    val accessExpiresAt: String,
) {
    override fun toString(): String = "RevokeSessionsAnswer"
}

internal object RevokeSessionsAnswerForm : Form<RevokeSessionsAnswer> {
    override fun read(json: Json): RevokeSessionsAnswer {
        val from = json.fields()
        return RevokeSessionsAnswer(
            revoked = from.must("revoked", WholeForm),
            generation = from.must("generation", WholeForm),
            accessToken = from.must("accessToken", TextForm),
            accessExpiresAt = from.must("accessExpiresAt", TextForm),
        )
    }

    override fun write(value: RevokeSessionsAnswer): Json = fieldsOf(
        "revoked" to WholeForm.write(value.revoked),
        "generation" to WholeForm.write(value.generation),
        "accessToken" to TextForm.write(value.accessToken),
        "accessExpiresAt" to TextForm.write(value.accessExpiresAt),
    )
}

data class GetMeAnswer(
    val accountId: String,
    val generation: Long,
    val shared: Boolean,
)

internal object GetMeAnswerForm : Form<GetMeAnswer> {
    override fun read(json: Json): GetMeAnswer {
        val from = json.fields()
        return GetMeAnswer(
            accountId = from.must("accountId", TextForm),
            generation = from.must("generation", WholeForm),
            shared = from.must("shared", FlagForm),
        )
    }

    override fun write(value: GetMeAnswer): Json = fieldsOf(
        "accountId" to TextForm.write(value.accountId),
        "generation" to WholeForm.write(value.generation),
        "shared" to FlagForm.write(value.shared),
    )
}

data class ChangePinBody(
    val currentPin: String,
    val newPin: String,
    val endOnly: String? = null,
) {
    override fun toString(): String = "ChangePinBody"
}

internal object ChangePinBodyForm : Form<ChangePinBody> {
    override fun read(json: Json): ChangePinBody {
        val from = json.fields()
        return ChangePinBody(
            currentPin = from.must("currentPin", TextForm),
            newPin = from.must("newPin", TextForm),
            endOnly = from.may("endOnly", TextForm),
        )
    }

    override fun write(value: ChangePinBody): Json = fieldsOf(
        "currentPin" to TextForm.write(value.currentPin),
        "newPin" to TextForm.write(value.newPin),
        "endOnly" to value.endOnly?.let { TextForm.write(it) },
    )
}

data class ChangePinAnswer(
    val generation: Long,
    val accessToken: String,
    val accessExpiresAt: String,
) {
    override fun toString(): String = "ChangePinAnswer"
}

internal object ChangePinAnswerForm : Form<ChangePinAnswer> {
    override fun read(json: Json): ChangePinAnswer {
        val from = json.fields()
        return ChangePinAnswer(
            generation = from.must("generation", WholeForm),
            accessToken = from.must("accessToken", TextForm),
            accessExpiresAt = from.must("accessExpiresAt", TextForm),
        )
    }

    override fun write(value: ChangePinAnswer): Json = fieldsOf(
        "generation" to WholeForm.write(value.generation),
        "accessToken" to TextForm.write(value.accessToken),
        "accessExpiresAt" to TextForm.write(value.accessExpiresAt),
    )
}

data class ChangeNumberBody(
    val currentPin: String,
    val challengeId: String,
) {
    override fun toString(): String = "ChangeNumberBody"
}

internal object ChangeNumberBodyForm : Form<ChangeNumberBody> {
    override fun read(json: Json): ChangeNumberBody {
        val from = json.fields()
        return ChangeNumberBody(
            currentPin = from.must("currentPin", TextForm),
            challengeId = from.must("challengeId", TextForm),
        )
    }

    override fun write(value: ChangeNumberBody): Json = fieldsOf(
        "currentPin" to TextForm.write(value.currentPin),
        "challengeId" to TextForm.write(value.challengeId),
    )
}

data class ListSessionsAnswer(
    val items: List<ListSessionsItem>,
)

internal object ListSessionsAnswerForm : Form<ListSessionsAnswer> {
    override fun read(json: Json): ListSessionsAnswer {
        val from = json.fields()
        return ListSessionsAnswer(
            items = from.must("items", ListForm(ListSessionsItemForm)),
        )
    }

    override fun write(value: ListSessionsAnswer): Json = fieldsOf(
        "items" to ListForm(ListSessionsItemForm).write(value.items),
    )
}

data class ListSessionsItem(
    val id: String,
    val device: String?,
    val shared: Boolean,
    val current: Boolean,
    val newer: Boolean,
    val createdAt: String,
    val lastSeenOn: String,
) {
    override fun toString(): String = "ListSessionsItem"
}

internal object ListSessionsItemForm : Form<ListSessionsItem> {
    override fun read(json: Json): ListSessionsItem {
        val from = json.fields()
        return ListSessionsItem(
            id = from.must("id", TextForm),
            device = from.must("device", MaybeForm(TextForm)),
            shared = from.must("shared", FlagForm),
            current = from.must("current", FlagForm),
            newer = from.must("newer", FlagForm),
            createdAt = from.must("createdAt", TextForm),
            lastSeenOn = from.must("lastSeenOn", TextForm),
        )
    }

    override fun write(value: ListSessionsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "device" to MaybeForm(TextForm).write(value.device),
        "shared" to FlagForm.write(value.shared),
        "current" to FlagForm.write(value.current),
        "newer" to FlagForm.write(value.newer),
        "createdAt" to TextForm.write(value.createdAt),
        "lastSeenOn" to TextForm.write(value.lastSeenOn),
    )
}

data class OpenRecoveryRequestBody(
    val phone: String,
    val device: String,
    val reason: OpenRecoveryRequestBodyReason,
) {
    override fun toString(): String = "OpenRecoveryRequestBody"
}

internal object OpenRecoveryRequestBodyForm : Form<OpenRecoveryRequestBody> {
    override fun read(json: Json): OpenRecoveryRequestBody {
        val from = json.fields()
        return OpenRecoveryRequestBody(
            phone = from.must("phone", TextForm),
            device = from.must("device", TextForm),
            reason = from.must("reason", OpenRecoveryRequestBodyReasonForm),
        )
    }

    override fun write(value: OpenRecoveryRequestBody): Json = fieldsOf(
        "phone" to TextForm.write(value.phone),
        "device" to TextForm.write(value.device),
        "reason" to OpenRecoveryRequestBodyReasonForm.write(value.reason),
    )
}

enum class OpenRecoveryRequestBodyReason(override val text: String) : Word {
    FORGOT_PIN("forgot_pin"),
    NUMBER_REISSUED("number_reissued"),
    LOST_NUMBER("lost_number"),
}

internal object OpenRecoveryRequestBodyReasonForm : Form<OpenRecoveryRequestBodyReason> by WordForm(OpenRecoveryRequestBodyReason.entries)

data class OpenRecoveryRequestAnswer(
    val requestId: String,
    val state: OpenRecoveryRequestState,
)

internal object OpenRecoveryRequestAnswerForm : Form<OpenRecoveryRequestAnswer> {
    override fun read(json: Json): OpenRecoveryRequestAnswer {
        val from = json.fields()
        return OpenRecoveryRequestAnswer(
            requestId = from.must("requestId", TextForm),
            state = from.must("state", OpenRecoveryRequestStateForm),
        )
    }

    override fun write(value: OpenRecoveryRequestAnswer): Json = fieldsOf(
        "requestId" to TextForm.write(value.requestId),
        "state" to OpenRecoveryRequestStateForm.write(value.state),
    )
}

enum class OpenRecoveryRequestState(override val text: String) : Word {
    OPEN("open"),
    PROOF_NEEDED("proof_needed"),
    APPROVED("approved"),
    REJECTED("rejected"),
    EXPIRED("expired"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object OpenRecoveryRequestStateForm : Form<OpenRecoveryRequestState> by WordForm(OpenRecoveryRequestState.entries, OpenRecoveryRequestState.UNKNOWN)

data class EndSessionAnswer(
    val ended: Boolean,
)

internal object EndSessionAnswerForm : Form<EndSessionAnswer> {
    override fun read(json: Json): EndSessionAnswer {
        val from = json.fields()
        return EndSessionAnswer(
            ended = from.must("ended", FlagForm),
        )
    }

    override fun write(value: EndSessionAnswer): Json = fieldsOf(
        "ended" to FlagForm.write(value.ended),
    )
}

data class ListDraftProbesAnswer(
    val items: List<ListDraftProbesItem>,
)

internal object ListDraftProbesAnswerForm : Form<ListDraftProbesAnswer> {
    override fun read(json: Json): ListDraftProbesAnswer {
        val from = json.fields()
        return ListDraftProbesAnswer(
            items = from.must("items", ListForm(ListDraftProbesItemForm)),
        )
    }

    override fun write(value: ListDraftProbesAnswer): Json = fieldsOf(
        "items" to ListForm(ListDraftProbesItemForm).write(value.items),
    )
}

data class ListDraftProbesItem(
    val id: String,
    val title: String,
    val createdAt: String,
)

internal object ListDraftProbesItemForm : Form<ListDraftProbesItem> {
    override fun read(json: Json): ListDraftProbesItem {
        val from = json.fields()
        return ListDraftProbesItem(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            createdAt = from.must("createdAt", TextForm),
        )
    }

    override fun write(value: ListDraftProbesItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "createdAt" to TextForm.write(value.createdAt),
    )
}

data class CreateDraftProbeBody(
    val title: String,
)

internal object CreateDraftProbeBodyForm : Form<CreateDraftProbeBody> {
    override fun read(json: Json): CreateDraftProbeBody {
        val from = json.fields()
        return CreateDraftProbeBody(
            title = from.must("title", TextForm),
        )
    }

    override fun write(value: CreateDraftProbeBody): Json = fieldsOf(
        "title" to TextForm.write(value.title),
    )
}

data class StartUploadBody(
    val files: List<StartUploadBodyFile>,
)

internal object StartUploadBodyForm : Form<StartUploadBody> {
    override fun read(json: Json): StartUploadBody {
        val from = json.fields()
        return StartUploadBody(
            files = from.must("files", ListForm(StartUploadBodyFileForm)),
        )
    }

    override fun write(value: StartUploadBody): Json = fieldsOf(
        "files" to ListForm(StartUploadBodyFileForm).write(value.files),
    )
}

data class StartUploadBodyFile(
    val kind: StartUploadBodyFileKind,
    val episodeId: String? = null,
    val type: StartUploadBodyFileType,
    val bytes: Long,
)

internal object StartUploadBodyFileForm : Form<StartUploadBodyFile> {
    override fun read(json: Json): StartUploadBodyFile {
        val from = json.fields()
        return StartUploadBodyFile(
            kind = from.must("kind", StartUploadBodyFileKindForm),
            episodeId = from.may("episode_id", TextForm),
            type = from.must("type", StartUploadBodyFileTypeForm),
            bytes = from.must("bytes", WholeForm),
        )
    }

    override fun write(value: StartUploadBodyFile): Json = fieldsOf(
        "kind" to StartUploadBodyFileKindForm.write(value.kind),
        "episode_id" to value.episodeId?.let { TextForm.write(it) },
        "type" to StartUploadBodyFileTypeForm.write(value.type),
        "bytes" to WholeForm.write(value.bytes),
    )
}

enum class StartUploadBodyFileKind(override val text: String) : Word {
    EPISODE("episode"),
    TRAILER("trailer"),
    COVER("cover"),
}

internal object StartUploadBodyFileKindForm : Form<StartUploadBodyFileKind> by WordForm(StartUploadBodyFileKind.entries)

enum class StartUploadBodyFileType(override val text: String) : Word {
    VIDEO_MP4("video/mp4"),
    VIDEO_QUICKTIME("video/quicktime"),
    VIDEO_WEBM("video/webm"),
    VIDEO_X_MATROSKA("video/x-matroska"),
    IMAGE_JPEG("image/jpeg"),
    IMAGE_PNG("image/png"),
    IMAGE_WEBP("image/webp"),
}

internal object StartUploadBodyFileTypeForm : Form<StartUploadBodyFileType> by WordForm(StartUploadBodyFileType.entries)

data class StartUploadAnswer(
    val uploads: List<StartUploadUpload>,
)

internal object StartUploadAnswerForm : Form<StartUploadAnswer> {
    override fun read(json: Json): StartUploadAnswer {
        val from = json.fields()
        return StartUploadAnswer(
            uploads = from.must("uploads", ListForm(StartUploadUploadForm)),
        )
    }

    override fun write(value: StartUploadAnswer): Json = fieldsOf(
        "uploads" to ListForm(StartUploadUploadForm).write(value.uploads),
    )
}

data class StartUploadUpload(
    val id: String,
    val dramaId: String,
    val episodeId: String? = null,
    val kind: StartUploadUploadKind,
    val type: String,
    val state: String,
    val reason: String? = null,
    val bytes: Long,
    val partBytes: Long,
    val partsTotal: Long,
    val present: List<Long>? = null,
    val job: StartUploadUploadJob? = null,
    val expiresAt: String,
)

internal object StartUploadUploadForm : Form<StartUploadUpload> {
    override fun read(json: Json): StartUploadUpload {
        val from = json.fields()
        return StartUploadUpload(
            id = from.must("id", TextForm),
            dramaId = from.must("drama_id", TextForm),
            episodeId = from.may("episode_id", TextForm),
            kind = from.must("kind", StartUploadUploadKindForm),
            type = from.must("type", TextForm),
            state = from.must("state", TextForm),
            reason = from.may("reason", TextForm),
            bytes = from.must("bytes", WholeForm),
            partBytes = from.must("part_bytes", WholeForm),
            partsTotal = from.must("parts_total", WholeForm),
            present = from.may("present", ListForm(WholeForm)),
            job = from.may("job", StartUploadUploadJobForm),
            expiresAt = from.must("expires_at", TextForm),
        )
    }

    override fun write(value: StartUploadUpload): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "drama_id" to TextForm.write(value.dramaId),
        "episode_id" to value.episodeId?.let { TextForm.write(it) },
        "kind" to StartUploadUploadKindForm.write(value.kind),
        "type" to TextForm.write(value.type),
        "state" to TextForm.write(value.state),
        "reason" to value.reason?.let { TextForm.write(it) },
        "bytes" to WholeForm.write(value.bytes),
        "part_bytes" to WholeForm.write(value.partBytes),
        "parts_total" to WholeForm.write(value.partsTotal),
        "present" to value.present?.let { ListForm(WholeForm).write(it) },
        "job" to value.job?.let { StartUploadUploadJobForm.write(it) },
        "expires_at" to TextForm.write(value.expiresAt),
    )
}

enum class StartUploadUploadKind(override val text: String) : Word {
    EPISODE("episode"),
    TRAILER("trailer"),
    COVER("cover"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object StartUploadUploadKindForm : Form<StartUploadUploadKind> by WordForm(StartUploadUploadKind.entries, StartUploadUploadKind.UNKNOWN)

data class StartUploadUploadJob(
    val step: String,
    val percent: Long,
)

internal object StartUploadUploadJobForm : Form<StartUploadUploadJob> {
    override fun read(json: Json): StartUploadUploadJob {
        val from = json.fields()
        return StartUploadUploadJob(
            step = from.must("step", TextForm),
            percent = from.must("percent", WholeForm),
        )
    }

    override fun write(value: StartUploadUploadJob): Json = fieldsOf(
        "step" to TextForm.write(value.step),
        "percent" to WholeForm.write(value.percent),
    )
}

data class SignUploadPartsBody(
    val parts: List<SignUploadPartsBodyPart>,
)

internal object SignUploadPartsBodyForm : Form<SignUploadPartsBody> {
    override fun read(json: Json): SignUploadPartsBody {
        val from = json.fields()
        return SignUploadPartsBody(
            parts = from.must("parts", ListForm(SignUploadPartsBodyPartForm)),
        )
    }

    override fun write(value: SignUploadPartsBody): Json = fieldsOf(
        "parts" to ListForm(SignUploadPartsBodyPartForm).write(value.parts),
    )
}

data class SignUploadPartsBodyPart(
    val number: Long,
    val checksum: String,
) {
    override fun toString(): String = "SignUploadPartsBodyPart"
}

internal object SignUploadPartsBodyPartForm : Form<SignUploadPartsBodyPart> {
    override fun read(json: Json): SignUploadPartsBodyPart {
        val from = json.fields()
        return SignUploadPartsBodyPart(
            number = from.must("number", WholeForm),
            checksum = from.must("checksum", TextForm),
        )
    }

    override fun write(value: SignUploadPartsBodyPart): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "checksum" to TextForm.write(value.checksum),
    )
}

data class SignUploadPartsAnswer(
    val parts: List<SignUploadPartsPart>,
    val expiresAt: String,
)

internal object SignUploadPartsAnswerForm : Form<SignUploadPartsAnswer> {
    override fun read(json: Json): SignUploadPartsAnswer {
        val from = json.fields()
        return SignUploadPartsAnswer(
            parts = from.must("parts", ListForm(SignUploadPartsPartForm)),
            expiresAt = from.must("expires_at", TextForm),
        )
    }

    override fun write(value: SignUploadPartsAnswer): Json = fieldsOf(
        "parts" to ListForm(SignUploadPartsPartForm).write(value.parts),
        "expires_at" to TextForm.write(value.expiresAt),
    )
}

data class SignUploadPartsPart(
    val number: Long,
    val url: String,
    val headers: Map<String, String>,
) {
    override fun toString(): String = "SignUploadPartsPart"
}

internal object SignUploadPartsPartForm : Form<SignUploadPartsPart> {
    override fun read(json: Json): SignUploadPartsPart {
        val from = json.fields()
        return SignUploadPartsPart(
            number = from.must("number", WholeForm),
            url = from.must("url", TextForm),
            headers = from.must("headers", MapForm(TextForm)),
        )
    }

    override fun write(value: SignUploadPartsPart): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "url" to TextForm.write(value.url),
        "headers" to MapForm(TextForm).write(value.headers),
    )
}

typealias SignInAnswer = SignUpAnswer
typealias CreateDraftProbeAnswer = ListDraftProbesItem
typealias GetDraftProbeAnswer = ListDraftProbesItem
typealias GetUploadAnswer = StartUploadUpload
typealias GetUploadKind = StartUploadUploadKind
typealias GetUploadJob = StartUploadUploadJob
typealias CancelUploadAnswer = StartUploadUpload
typealias CancelUploadKind = StartUploadUploadKind
typealias CancelUploadJob = StartUploadUploadJob
typealias FinishUploadAnswer = StartUploadUpload
typealias FinishUploadKind = StartUploadUploadKind
typealias FinishUploadJob = StartUploadUploadJob
