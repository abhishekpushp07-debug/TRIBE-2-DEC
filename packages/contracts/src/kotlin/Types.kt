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
    /** What its app said in x-app-version when it last signed in or refreshed */
    val appVersion: String?,
    /** Its state or city then, never an address */
    val place: String?,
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
            appVersion = from.must("appVersion", MaybeForm(TextForm)),
            place = from.must("place", MaybeForm(TextForm)),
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
        "appVersion" to MaybeForm(TextForm).write(value.appVersion),
        "place" to MaybeForm(TextForm).write(value.place),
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

data class GetMyChannelAnswer(
    val id: String,
    val handle: String,
    val name: String,
    val bio: String,
    val state: GetMyChannelState,
    val revision: Long,
    val createdAt: Moment,
    val heldTexts: List<GetMyChannelHeldText>,
)

internal object GetMyChannelAnswerForm : Form<GetMyChannelAnswer> {
    override fun read(json: Json): GetMyChannelAnswer {
        val from = json.fields()
        return GetMyChannelAnswer(
            id = from.must("id", TextForm),
            handle = from.must("handle", TextForm),
            name = from.must("name", TextForm),
            bio = from.must("bio", TextForm),
            state = from.must("state", GetMyChannelStateForm),
            revision = from.must("revision", WholeForm),
            createdAt = from.must("created_at", MomentForm),
            heldTexts = from.must("held_texts", ListForm(GetMyChannelHeldTextForm)),
        )
    }

    override fun write(value: GetMyChannelAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "handle" to TextForm.write(value.handle),
        "name" to TextForm.write(value.name),
        "bio" to TextForm.write(value.bio),
        "state" to GetMyChannelStateForm.write(value.state),
        "revision" to WholeForm.write(value.revision),
        "created_at" to MomentForm.write(value.createdAt),
        "held_texts" to ListForm(GetMyChannelHeldTextForm).write(value.heldTexts),
    )
}

enum class GetMyChannelState(override val text: String) : Word {
    ACTIVE("active"),
    SUSPENDED("suspended"),
    CLOSED("closed"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetMyChannelStateForm : Form<GetMyChannelState> by WordForm(GetMyChannelState.entries, GetMyChannelState.UNKNOWN)

data class GetMyChannelHeldText(
    val field: GetMyChannelHeldTextField,
    /** LANGUAGE: a person reads it; PERSON: a person refused it */
    val reason: GetMyChannelHeldTextReason,
    val text: String,
)

internal object GetMyChannelHeldTextForm : Form<GetMyChannelHeldText> {
    override fun read(json: Json): GetMyChannelHeldText {
        val from = json.fields()
        return GetMyChannelHeldText(
            field = from.must("field", GetMyChannelHeldTextFieldForm),
            reason = from.must("reason", GetMyChannelHeldTextReasonForm),
            text = from.must("text", TextForm),
        )
    }

    override fun write(value: GetMyChannelHeldText): Json = fieldsOf(
        "field" to GetMyChannelHeldTextFieldForm.write(value.field),
        "reason" to GetMyChannelHeldTextReasonForm.write(value.reason),
        "text" to TextForm.write(value.text),
    )
}

enum class GetMyChannelHeldTextField(override val text: String) : Word {
    TITLE("title"),
    SYNOPSIS("synopsis"),
    NAME("name"),
    BIO("bio"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetMyChannelHeldTextFieldForm : Form<GetMyChannelHeldTextField> by WordForm(GetMyChannelHeldTextField.entries, GetMyChannelHeldTextField.UNKNOWN)

enum class GetMyChannelHeldTextReason(override val text: String) : Word {
    WORD("WORD"),
    LINK("LINK"),
    NUMBER("NUMBER"),
    UPI("UPI"),
    LANGUAGE("LANGUAGE"),
    PERSON("PERSON"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetMyChannelHeldTextReasonForm : Form<GetMyChannelHeldTextReason> by WordForm(GetMyChannelHeldTextReason.entries, GetMyChannelHeldTextReason.UNKNOWN)

data class CreateChannelBody(
    val handle: String,
    val name: String,
    val bio: String? = null,
)

internal object CreateChannelBodyForm : Form<CreateChannelBody> {
    override fun read(json: Json): CreateChannelBody {
        val from = json.fields()
        return CreateChannelBody(
            handle = from.must("handle", TextForm),
            name = from.must("name", TextForm),
            bio = from.may("bio", TextForm),
        )
    }

    override fun write(value: CreateChannelBody): Json = fieldsOf(
        "handle" to TextForm.write(value.handle),
        "name" to TextForm.write(value.name),
        "bio" to value.bio?.let { TextForm.write(it) },
    )
}

data class EditChannelBody(
    val handle: String? = null,
    val name: String? = null,
    val bio: String? = null,
)

internal object EditChannelBodyForm : Form<EditChannelBody> {
    override fun read(json: Json): EditChannelBody {
        val from = json.fields()
        return EditChannelBody(
            handle = from.may("handle", TextForm),
            name = from.may("name", TextForm),
            bio = from.may("bio", TextForm),
        )
    }

    override fun write(value: EditChannelBody): Json = fieldsOf(
        "handle" to value.handle?.let { TextForm.write(it) },
        "name" to value.name?.let { TextForm.write(it) },
        "bio" to value.bio?.let { TextForm.write(it) },
    )
}

data class AskHandleAnswer(
    val answer: AskHandleAnswerValue,
)

internal object AskHandleAnswerForm : Form<AskHandleAnswer> {
    override fun read(json: Json): AskHandleAnswer {
        val from = json.fields()
        return AskHandleAnswer(
            answer = from.must("answer", AskHandleAnswerValueForm),
        )
    }

    override fun write(value: AskHandleAnswer): Json = fieldsOf(
        "answer" to AskHandleAnswerValueForm.write(value.answer),
    )
}

enum class AskHandleAnswerValue(override val text: String) : Word {
    AVAILABLE("available"),
    UNAVAILABLE("unavailable"),
    INVALID("invalid"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object AskHandleAnswerValueForm : Form<AskHandleAnswerValue> by WordForm(AskHandleAnswerValue.entries, AskHandleAnswerValue.UNKNOWN)

data class CreateDramaBody(
    val title: String,
    val language: CreateDramaBodyLanguage,
    val synopsis: String? = null,
    val genres: List<CreateDramaBodyGenre>? = null,
    val rating: CreateDramaBodyRating? = null,
    val descriptors: List<CreateDramaBodyDescriptor>? = null,
    val aiMade: Boolean? = null,
    val freeEpisodes: Long? = null,
)

internal object CreateDramaBodyForm : Form<CreateDramaBody> {
    override fun read(json: Json): CreateDramaBody {
        val from = json.fields()
        return CreateDramaBody(
            title = from.must("title", TextForm),
            language = from.must("language", CreateDramaBodyLanguageForm),
            synopsis = from.may("synopsis", TextForm),
            genres = from.may("genres", ListForm(CreateDramaBodyGenreForm)),
            rating = from.may("rating", CreateDramaBodyRatingForm),
            descriptors = from.may("descriptors", ListForm(CreateDramaBodyDescriptorForm)),
            aiMade = from.may("ai_made", FlagForm),
            freeEpisodes = from.may("free_episodes", WholeForm),
        )
    }

    override fun write(value: CreateDramaBody): Json = fieldsOf(
        "title" to TextForm.write(value.title),
        "language" to CreateDramaBodyLanguageForm.write(value.language),
        "synopsis" to value.synopsis?.let { TextForm.write(it) },
        "genres" to value.genres?.let { ListForm(CreateDramaBodyGenreForm).write(it) },
        "rating" to value.rating?.let { CreateDramaBodyRatingForm.write(it) },
        "descriptors" to value.descriptors?.let { ListForm(CreateDramaBodyDescriptorForm).write(it) },
        "ai_made" to value.aiMade?.let { FlagForm.write(it) },
        "free_episodes" to value.freeEpisodes?.let { WholeForm.write(it) },
    )
}

enum class CreateDramaBodyLanguage(override val text: String) : Word {
    HI("hi"),
    EN("en"),
    BN("bn"),
    TE("te"),
    MR("mr"),
    TA("ta"),
    UR("ur"),
    GU("gu"),
    KN("kn"),
    OR("or"),
    ML("ml"),
    PA("pa"),
    AS("as"),
    BHO("bho"),
}

internal object CreateDramaBodyLanguageForm : Form<CreateDramaBodyLanguage> by WordForm(CreateDramaBodyLanguage.entries)

enum class CreateDramaBodyGenre(override val text: String) : Word {
    ROMANCE("romance"),
    FAMILY("family"),
    REVENGE("revenge"),
    THRILLER("thriller"),
    CRIME("crime"),
    MYSTERY("mystery"),
    COMEDY("comedy"),
    HORROR("horror"),
    FANTASY("fantasy"),
    ACTION("action"),
    YOUTH("youth"),
    HISTORY("history"),
    DEVOTIONAL("devotional"),
    SOCIAL("social"),
}

internal object CreateDramaBodyGenreForm : Form<CreateDramaBodyGenre> by WordForm(CreateDramaBodyGenre.entries)

enum class CreateDramaBodyRating(override val text: String) : Word {
    U("U"),
    UA7("UA7"),
    UA13("UA13"),
    UA16("UA16"),
}

internal object CreateDramaBodyRatingForm : Form<CreateDramaBodyRating> by WordForm(CreateDramaBodyRating.entries)

enum class CreateDramaBodyDescriptor(override val text: String) : Word {
    VIOLENCE("violence"),
    NUDITY("nudity"),
    SEX("sex"),
    LANGUAGE("language"),
    HORROR("horror"),
    SUBSTANCE("substance"),
    THEMES("themes"),
}

internal object CreateDramaBodyDescriptorForm : Form<CreateDramaBodyDescriptor> by WordForm(CreateDramaBodyDescriptor.entries)

data class CreateDramaAnswer(
    val id: String,
    val title: String,
    val synopsis: String,
    val language: String,
    val genres: List<String>,
    val rating: String?,
    val descriptors: List<String>,
    val aiMade: Boolean?,
    val freeEpisodes: Long,
    /** The creator's word; the mark says whether it holds */
    val completed: Boolean,
    /** The one mark of a drama, the same everywhere: 24 of 40 are out; planned is null when its creator did not say */
    val mark: CreateDramaMark,
    val plannedEpisodes: Long?,
    /** False: no public list names it, its link works */
    val listed: Boolean,
    val nextDramaId: String?,
    val state: CreateDramaState,
    val held: Boolean,
    val releaseAt: Moment?,
    val publishedAt: Moment?,
    val revision: Long,
    val createdAt: Moment,
    val updatedAt: Moment,
    val heldTexts: List<GetMyChannelHeldText>,
)

internal object CreateDramaAnswerForm : Form<CreateDramaAnswer> {
    override fun read(json: Json): CreateDramaAnswer {
        val from = json.fields()
        return CreateDramaAnswer(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            synopsis = from.must("synopsis", TextForm),
            language = from.must("language", TextForm),
            genres = from.must("genres", ListForm(TextForm)),
            rating = from.must("rating", MaybeForm(TextForm)),
            descriptors = from.must("descriptors", ListForm(TextForm)),
            aiMade = from.must("ai_made", MaybeForm(FlagForm)),
            freeEpisodes = from.must("free_episodes", WholeForm),
            completed = from.must("completed", FlagForm),
            mark = from.must("mark", CreateDramaMarkForm),
            plannedEpisodes = from.must("planned_episodes", MaybeForm(WholeForm)),
            listed = from.must("listed", FlagForm),
            nextDramaId = from.must("next_drama_id", MaybeForm(TextForm)),
            state = from.must("state", CreateDramaStateForm),
            held = from.must("held", FlagForm),
            releaseAt = from.must("release_at", MaybeForm(MomentForm)),
            publishedAt = from.must("published_at", MaybeForm(MomentForm)),
            revision = from.must("revision", WholeForm),
            createdAt = from.must("created_at", MomentForm),
            updatedAt = from.must("updated_at", MomentForm),
            heldTexts = from.must("held_texts", ListForm(GetMyChannelHeldTextForm)),
        )
    }

    override fun write(value: CreateDramaAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "synopsis" to TextForm.write(value.synopsis),
        "language" to TextForm.write(value.language),
        "genres" to ListForm(TextForm).write(value.genres),
        "rating" to MaybeForm(TextForm).write(value.rating),
        "descriptors" to ListForm(TextForm).write(value.descriptors),
        "ai_made" to MaybeForm(FlagForm).write(value.aiMade),
        "free_episodes" to WholeForm.write(value.freeEpisodes),
        "completed" to FlagForm.write(value.completed),
        "mark" to CreateDramaMarkForm.write(value.mark),
        "planned_episodes" to MaybeForm(WholeForm).write(value.plannedEpisodes),
        "listed" to FlagForm.write(value.listed),
        "next_drama_id" to MaybeForm(TextForm).write(value.nextDramaId),
        "state" to CreateDramaStateForm.write(value.state),
        "held" to FlagForm.write(value.held),
        "release_at" to MaybeForm(MomentForm).write(value.releaseAt),
        "published_at" to MaybeForm(MomentForm).write(value.publishedAt),
        "revision" to WholeForm.write(value.revision),
        "created_at" to MomentForm.write(value.createdAt),
        "updated_at" to MomentForm.write(value.updatedAt),
        "held_texts" to ListForm(GetMyChannelHeldTextForm).write(value.heldTexts),
    )
}

data class CreateDramaMark(
    val word: CreateDramaMarkWord,
    val released: Long,
    val planned: Long?,
)

internal object CreateDramaMarkForm : Form<CreateDramaMark> {
    override fun read(json: Json): CreateDramaMark {
        val from = json.fields()
        return CreateDramaMark(
            word = from.must("word", CreateDramaMarkWordForm),
            released = from.must("released", WholeForm),
            planned = from.must("planned", MaybeForm(WholeForm)),
        )
    }

    override fun write(value: CreateDramaMark): Json = fieldsOf(
        "word" to CreateDramaMarkWordForm.write(value.word),
        "released" to WholeForm.write(value.released),
        "planned" to MaybeForm(WholeForm).write(value.planned),
    )
}

enum class CreateDramaMarkWord(override val text: String) : Word {
    SOON("soon"),
    RUNNING("running"),
    PAUSED("paused"),
    COMPLETE("complete"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object CreateDramaMarkWordForm : Form<CreateDramaMarkWord> by WordForm(CreateDramaMarkWord.entries, CreateDramaMarkWord.UNKNOWN)

enum class CreateDramaState(override val text: String) : Word {
    DRAFT("draft"),
    SCHEDULED("scheduled"),
    PUBLISHED("published"),
    HIDDEN("hidden"),
    REMOVED("removed"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object CreateDramaStateForm : Form<CreateDramaState> by WordForm(CreateDramaState.entries, CreateDramaState.UNKNOWN)

data class ListMyDramasAnswer(
    val dramas: List<CreateDramaAnswer>,
    val next: String?,
)

internal object ListMyDramasAnswerForm : Form<ListMyDramasAnswer> {
    override fun read(json: Json): ListMyDramasAnswer {
        val from = json.fields()
        return ListMyDramasAnswer(
            dramas = from.must("dramas", ListForm(CreateDramaAnswerForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ListMyDramasAnswer): Json = fieldsOf(
        "dramas" to ListForm(CreateDramaAnswerForm).write(value.dramas),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class EditDramaBody(
    val title: String? = null,
    val language: CreateDramaBodyLanguage? = null,
    val synopsis: String? = null,
    val genres: List<CreateDramaBodyGenre>? = null,
    val rating: CreateDramaBodyRating? = null,
    val descriptors: List<CreateDramaBodyDescriptor>? = null,
    val aiMade: Boolean? = null,
    val freeEpisodes: Long? = null,
    val completed: Boolean? = null,
    val plannedEpisodes: Given<Long?>? = null,
    val listed: Boolean? = null,
    val nextDramaId: Given<String?>? = null,
)

internal object EditDramaBodyForm : Form<EditDramaBody> {
    override fun read(json: Json): EditDramaBody {
        val from = json.fields()
        return EditDramaBody(
            title = from.may("title", TextForm),
            language = from.may("language", CreateDramaBodyLanguageForm),
            synopsis = from.may("synopsis", TextForm),
            genres = from.may("genres", ListForm(CreateDramaBodyGenreForm)),
            rating = from.may("rating", CreateDramaBodyRatingForm),
            descriptors = from.may("descriptors", ListForm(CreateDramaBodyDescriptorForm)),
            aiMade = from.may("ai_made", FlagForm),
            freeEpisodes = from.may("free_episodes", WholeForm),
            completed = from.may("completed", FlagForm),
            plannedEpisodes = from.given("planned_episodes", MaybeForm(WholeForm)),
            listed = from.may("listed", FlagForm),
            nextDramaId = from.given("next_drama_id", MaybeForm(TextForm)),
        )
    }

    override fun write(value: EditDramaBody): Json = fieldsOf(
        "title" to value.title?.let { TextForm.write(it) },
        "language" to value.language?.let { CreateDramaBodyLanguageForm.write(it) },
        "synopsis" to value.synopsis?.let { TextForm.write(it) },
        "genres" to value.genres?.let { ListForm(CreateDramaBodyGenreForm).write(it) },
        "rating" to value.rating?.let { CreateDramaBodyRatingForm.write(it) },
        "descriptors" to value.descriptors?.let { ListForm(CreateDramaBodyDescriptorForm).write(it) },
        "ai_made" to value.aiMade?.let { FlagForm.write(it) },
        "free_episodes" to value.freeEpisodes?.let { WholeForm.write(it) },
        "completed" to value.completed?.let { FlagForm.write(it) },
        "planned_episodes" to value.plannedEpisodes?.let { MaybeForm(WholeForm).write(it.value) },
        "listed" to value.listed?.let { FlagForm.write(it) },
        "next_drama_id" to value.nextDramaId?.let { MaybeForm(TextForm).write(it.value) },
    )
}

data class DeleteDramaAnswer(
    val deleted: Boolean,
)

internal object DeleteDramaAnswerForm : Form<DeleteDramaAnswer> {
    override fun read(json: Json): DeleteDramaAnswer {
        val from = json.fields()
        return DeleteDramaAnswer(
            deleted = from.must("deleted", FlagForm),
        )
    }

    override fun write(value: DeleteDramaAnswer): Json = fieldsOf(
        "deleted" to FlagForm.write(value.deleted),
    )
}

data class ScheduleDramaBody(
    val releaseAt: Moment?,
)

internal object ScheduleDramaBodyForm : Form<ScheduleDramaBody> {
    override fun read(json: Json): ScheduleDramaBody {
        val from = json.fields()
        return ScheduleDramaBody(
            releaseAt = from.must("release_at", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: ScheduleDramaBody): Json = fieldsOf(
        "release_at" to MaybeForm(MomentForm).write(value.releaseAt),
    )
}

data class GetDramaAccessAnswer(
    val ranges: List<GetDramaAccessRange>,
)

internal object GetDramaAccessAnswerForm : Form<GetDramaAccessAnswer> {
    override fun read(json: Json): GetDramaAccessAnswer {
        val from = json.fields()
        return GetDramaAccessAnswer(
            ranges = from.must("ranges", ListForm(GetDramaAccessRangeForm)),
        )
    }

    override fun write(value: GetDramaAccessAnswer): Json = fieldsOf(
        "ranges" to ListForm(GetDramaAccessRangeForm).write(value.ranges),
    )
}

data class GetDramaAccessRange(
    val from: Long,
    val to: Long,
    val access: GetDramaAccessRangeAccess,
)

internal object GetDramaAccessRangeForm : Form<GetDramaAccessRange> {
    override fun read(json: Json): GetDramaAccessRange {
        val from = json.fields()
        return GetDramaAccessRange(
            from = from.must("from", WholeForm),
            to = from.must("to", WholeForm),
            access = from.must("access", GetDramaAccessRangeAccessForm),
        )
    }

    override fun write(value: GetDramaAccessRange): Json = fieldsOf(
        "from" to WholeForm.write(value.from),
        "to" to WholeForm.write(value.to),
        "access" to GetDramaAccessRangeAccessForm.write(value.access),
    )
}

enum class GetDramaAccessRangeAccess(override val text: String) : Word {
    FREE("free"),
    GRANTED("granted"),
    LOCKED("locked"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetDramaAccessRangeAccessForm : Form<GetDramaAccessRangeAccess> by WordForm(GetDramaAccessRangeAccess.entries, GetDramaAccessRangeAccess.UNKNOWN)

data class ListEpisodesAnswer(
    val episodes: List<ListEpisodesEpisode>,
)

internal object ListEpisodesAnswerForm : Form<ListEpisodesAnswer> {
    override fun read(json: Json): ListEpisodesAnswer {
        val from = json.fields()
        return ListEpisodesAnswer(
            episodes = from.must("episodes", ListForm(ListEpisodesEpisodeForm)),
        )
    }

    override fun write(value: ListEpisodesAnswer): Json = fieldsOf(
        "episodes" to ListForm(ListEpisodesEpisodeForm).write(value.episodes),
    )
}

data class ListEpisodesEpisode(
    val id: String,
    val number: Long,
    val season: Long,
    val title: String,
    val synopsis: String,
    /** Null: the drama's own */
    val rating: String?,
    val descriptors: List<String>,
    val state: CreateDramaState,
    val held: Boolean,
    val videoReady: Boolean,
    /** What keeps a scheduled episode from going out */
    val waiting: ListEpisodesEpisodeWaiting?,
    val releaseAt: Moment?,
    val publishedAt: Moment?,
    val revision: Long,
    val heldTexts: List<GetMyChannelHeldText>,
) {
    override fun toString(): String = "ListEpisodesEpisode"
}

internal object ListEpisodesEpisodeForm : Form<ListEpisodesEpisode> {
    override fun read(json: Json): ListEpisodesEpisode {
        val from = json.fields()
        return ListEpisodesEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            season = from.must("season", WholeForm),
            title = from.must("title", TextForm),
            synopsis = from.must("synopsis", TextForm),
            rating = from.must("rating", MaybeForm(TextForm)),
            descriptors = from.must("descriptors", ListForm(TextForm)),
            state = from.must("state", CreateDramaStateForm),
            held = from.must("held", FlagForm),
            videoReady = from.must("video_ready", FlagForm),
            waiting = from.must("waiting", MaybeForm(ListEpisodesEpisodeWaitingForm)),
            releaseAt = from.must("release_at", MaybeForm(MomentForm)),
            publishedAt = from.must("published_at", MaybeForm(MomentForm)),
            revision = from.must("revision", WholeForm),
            heldTexts = from.must("held_texts", ListForm(GetMyChannelHeldTextForm)),
        )
    }

    override fun write(value: ListEpisodesEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "season" to WholeForm.write(value.season),
        "title" to TextForm.write(value.title),
        "synopsis" to TextForm.write(value.synopsis),
        "rating" to MaybeForm(TextForm).write(value.rating),
        "descriptors" to ListForm(TextForm).write(value.descriptors),
        "state" to CreateDramaStateForm.write(value.state),
        "held" to FlagForm.write(value.held),
        "video_ready" to FlagForm.write(value.videoReady),
        "waiting" to MaybeForm(ListEpisodesEpisodeWaitingForm).write(value.waiting),
        "release_at" to MaybeForm(MomentForm).write(value.releaseAt),
        "published_at" to MaybeForm(MomentForm).write(value.publishedAt),
        "revision" to WholeForm.write(value.revision),
        "held_texts" to ListForm(GetMyChannelHeldTextForm).write(value.heldTexts),
    )
}

enum class ListEpisodesEpisodeWaiting(override val text: String) : Word {
    CHANNEL_PAUSED("CHANNEL_PAUSED"),
    VIDEO_NOT_READY("VIDEO_NOT_READY"),
    FREE_EPISODES_FIRST("FREE_EPISODES_FIRST"),
    RELEASE_MISSED("RELEASE_MISSED"),
    RELEASE_HELD("RELEASE_HELD"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object ListEpisodesEpisodeWaitingForm : Form<ListEpisodesEpisodeWaiting> by WordForm(ListEpisodesEpisodeWaiting.entries, ListEpisodesEpisodeWaiting.UNKNOWN)

data class AddEpisodesBody(
    val episodes: List<AddEpisodesBodyEpisode>,
)

internal object AddEpisodesBodyForm : Form<AddEpisodesBody> {
    override fun read(json: Json): AddEpisodesBody {
        val from = json.fields()
        return AddEpisodesBody(
            episodes = from.must("episodes", ListForm(AddEpisodesBodyEpisodeForm)),
        )
    }

    override fun write(value: AddEpisodesBody): Json = fieldsOf(
        "episodes" to ListForm(AddEpisodesBodyEpisodeForm).write(value.episodes),
    )
}

data class AddEpisodesBodyEpisode(
    val title: String? = null,
    val season: Long? = null,
    val number: Long? = null,
) {
    override fun toString(): String = "AddEpisodesBodyEpisode"
}

internal object AddEpisodesBodyEpisodeForm : Form<AddEpisodesBodyEpisode> {
    override fun read(json: Json): AddEpisodesBodyEpisode {
        val from = json.fields()
        return AddEpisodesBodyEpisode(
            title = from.may("title", TextForm),
            season = from.may("season", WholeForm),
            number = from.may("number", WholeForm),
        )
    }

    override fun write(value: AddEpisodesBodyEpisode): Json = fieldsOf(
        "title" to value.title?.let { TextForm.write(it) },
        "season" to value.season?.let { WholeForm.write(it) },
        "number" to value.number?.let { WholeForm.write(it) },
    )
}

data class RenameEpisodesBody(
    val episodes: List<RenameEpisodesBodyEpisode>,
)

internal object RenameEpisodesBodyForm : Form<RenameEpisodesBody> {
    override fun read(json: Json): RenameEpisodesBody {
        val from = json.fields()
        return RenameEpisodesBody(
            episodes = from.must("episodes", ListForm(RenameEpisodesBodyEpisodeForm)),
        )
    }

    override fun write(value: RenameEpisodesBody): Json = fieldsOf(
        "episodes" to ListForm(RenameEpisodesBodyEpisodeForm).write(value.episodes),
    )
}

data class RenameEpisodesBodyEpisode(
    val id: String,
    val title: String? = null,
    val season: Long? = null,
)

internal object RenameEpisodesBodyEpisodeForm : Form<RenameEpisodesBodyEpisode> {
    override fun read(json: Json): RenameEpisodesBodyEpisode {
        val from = json.fields()
        return RenameEpisodesBodyEpisode(
            id = from.must("id", TextForm),
            title = from.may("title", TextForm),
            season = from.may("season", WholeForm),
        )
    }

    override fun write(value: RenameEpisodesBodyEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to value.title?.let { TextForm.write(it) },
        "season" to value.season?.let { WholeForm.write(it) },
    )
}

data class OrderEpisodesBody(
    val ids: List<String>,
)

internal object OrderEpisodesBodyForm : Form<OrderEpisodesBody> {
    override fun read(json: Json): OrderEpisodesBody {
        val from = json.fields()
        return OrderEpisodesBody(
            ids = from.must("ids", ListForm(TextForm)),
        )
    }

    override fun write(value: OrderEpisodesBody): Json = fieldsOf(
        "ids" to ListForm(TextForm).write(value.ids),
    )
}

data class EditEpisodeBody(
    val title: String? = null,
    val season: Long? = null,
    val number: Long? = null,
    val synopsis: String? = null,
    val rating: Given<CreateDramaBodyRating?>? = null,
    val descriptors: List<CreateDramaBodyDescriptor>? = null,
) {
    override fun toString(): String = "EditEpisodeBody"
}

internal object EditEpisodeBodyForm : Form<EditEpisodeBody> {
    override fun read(json: Json): EditEpisodeBody {
        val from = json.fields()
        return EditEpisodeBody(
            title = from.may("title", TextForm),
            season = from.may("season", WholeForm),
            number = from.may("number", WholeForm),
            synopsis = from.may("synopsis", TextForm),
            rating = from.given("rating", MaybeForm(CreateDramaBodyRatingForm)),
            descriptors = from.may("descriptors", ListForm(CreateDramaBodyDescriptorForm)),
        )
    }

    override fun write(value: EditEpisodeBody): Json = fieldsOf(
        "title" to value.title?.let { TextForm.write(it) },
        "season" to value.season?.let { WholeForm.write(it) },
        "number" to value.number?.let { WholeForm.write(it) },
        "synopsis" to value.synopsis?.let { TextForm.write(it) },
        "rating" to value.rating?.let { MaybeForm(CreateDramaBodyRatingForm).write(it.value) },
        "descriptors" to value.descriptors?.let { ListForm(CreateDramaBodyDescriptorForm).write(it) },
    )
}

data class ReleaseEpisodesBody(
    val from: Long,
    val to: Long? = null,
)

internal object ReleaseEpisodesBodyForm : Form<ReleaseEpisodesBody> {
    override fun read(json: Json): ReleaseEpisodesBody {
        val from = json.fields()
        return ReleaseEpisodesBody(
            from = from.must("from", WholeForm),
            to = from.may("to", WholeForm),
        )
    }

    override fun write(value: ReleaseEpisodesBody): Json = fieldsOf(
        "from" to WholeForm.write(value.from),
        "to" to value.to?.let { WholeForm.write(it) },
    )
}

data class ScheduleEpisodesBody(
    val from: Long,
    val to: Long? = null,
    val releaseAt: Moment?,
)

internal object ScheduleEpisodesBodyForm : Form<ScheduleEpisodesBody> {
    override fun read(json: Json): ScheduleEpisodesBody {
        val from = json.fields()
        return ScheduleEpisodesBody(
            from = from.must("from", WholeForm),
            to = from.may("to", WholeForm),
            releaseAt = from.must("release_at", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: ScheduleEpisodesBody): Json = fieldsOf(
        "from" to WholeForm.write(value.from),
        "to" to value.to?.let { WholeForm.write(it) },
        "release_at" to MaybeForm(MomentForm).write(value.releaseAt),
    )
}

data class GetPublicChannelAnswer(
    val id: String,
    /** The current handle, also when an older one was asked for */
    val handle: String,
    val name: String,
    val bio: String,
    val dramaCount: Long,
    val dramas: List<GetPublicChannelDrama>,
    val next: String?,
)

internal object GetPublicChannelAnswerForm : Form<GetPublicChannelAnswer> {
    override fun read(json: Json): GetPublicChannelAnswer {
        val from = json.fields()
        return GetPublicChannelAnswer(
            id = from.must("id", TextForm),
            handle = from.must("handle", TextForm),
            name = from.must("name", TextForm),
            bio = from.must("bio", TextForm),
            dramaCount = from.must("drama_count", WholeForm),
            dramas = from.must("dramas", ListForm(GetPublicChannelDramaForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetPublicChannelAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "handle" to TextForm.write(value.handle),
        "name" to TextForm.write(value.name),
        "bio" to TextForm.write(value.bio),
        "drama_count" to WholeForm.write(value.dramaCount),
        "dramas" to ListForm(GetPublicChannelDramaForm).write(value.dramas),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class GetPublicChannelDrama(
    val id: String,
    val title: String,
    val language: String,
    val genres: List<String>,
    val rating: String,
    val aiMade: Boolean,
    val completed: Boolean,
    /** The one mark of a drama, the same everywhere: 24 of 40 are out; planned is null when its creator did not say */
    val mark: CreateDramaMark,
    val publishedAt: Moment,
    val cover: GetPublicChannelDramaCover?,
)

internal object GetPublicChannelDramaForm : Form<GetPublicChannelDrama> {
    override fun read(json: Json): GetPublicChannelDrama {
        val from = json.fields()
        return GetPublicChannelDrama(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            language = from.must("language", TextForm),
            genres = from.must("genres", ListForm(TextForm)),
            rating = from.must("rating", TextForm),
            aiMade = from.must("ai_made", FlagForm),
            completed = from.must("completed", FlagForm),
            mark = from.must("mark", CreateDramaMarkForm),
            publishedAt = from.must("published_at", MomentForm),
            cover = from.must("cover", MaybeForm(GetPublicChannelDramaCoverForm)),
        )
    }

    override fun write(value: GetPublicChannelDrama): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "language" to TextForm.write(value.language),
        "genres" to ListForm(TextForm).write(value.genres),
        "rating" to TextForm.write(value.rating),
        "ai_made" to FlagForm.write(value.aiMade),
        "completed" to FlagForm.write(value.completed),
        "mark" to CreateDramaMarkForm.write(value.mark),
        "published_at" to MomentForm.write(value.publishedAt),
        "cover" to MaybeForm(GetPublicChannelDramaCoverForm).write(value.cover),
    )
}

data class GetPublicChannelDramaCover(
    val manifest: Json.Fields,
    val play: GetPublicChannelDramaCoverPlay?,
)

internal object GetPublicChannelDramaCoverForm : Form<GetPublicChannelDramaCover> {
    override fun read(json: Json): GetPublicChannelDramaCover {
        val from = json.fields()
        return GetPublicChannelDramaCover(
            manifest = from.must("manifest", FreeForm),
            play = from.must("play", MaybeForm(GetPublicChannelDramaCoverPlayForm)),
        )
    }

    override fun write(value: GetPublicChannelDramaCover): Json = fieldsOf(
        "manifest" to FreeForm.write(value.manifest),
        "play" to MaybeForm(GetPublicChannelDramaCoverPlayForm).write(value.play),
    )
}

data class GetPublicChannelDramaCoverPlay(
    val base: String,
    val file: String,
    val query: String,
    val expiresAt: Moment,
    /** The same package at a second supplier, for when base does not answer */
    val spare: GetPublicChannelDramaCoverPlaySpare?,
)

internal object GetPublicChannelDramaCoverPlayForm : Form<GetPublicChannelDramaCoverPlay> {
    override fun read(json: Json): GetPublicChannelDramaCoverPlay {
        val from = json.fields()
        return GetPublicChannelDramaCoverPlay(
            base = from.must("base", TextForm),
            file = from.must("file", TextForm),
            query = from.must("query", TextForm),
            expiresAt = from.must("expires_at", MomentForm),
            spare = from.must("spare", MaybeForm(GetPublicChannelDramaCoverPlaySpareForm)),
        )
    }

    override fun write(value: GetPublicChannelDramaCoverPlay): Json = fieldsOf(
        "base" to TextForm.write(value.base),
        "file" to TextForm.write(value.file),
        "query" to TextForm.write(value.query),
        "expires_at" to MomentForm.write(value.expiresAt),
        "spare" to MaybeForm(GetPublicChannelDramaCoverPlaySpareForm).write(value.spare),
    )
}

data class GetPublicChannelDramaCoverPlaySpare(
    val base: String,
    val query: String,
)

internal object GetPublicChannelDramaCoverPlaySpareForm : Form<GetPublicChannelDramaCoverPlaySpare> {
    override fun read(json: Json): GetPublicChannelDramaCoverPlaySpare {
        val from = json.fields()
        return GetPublicChannelDramaCoverPlaySpare(
            base = from.must("base", TextForm),
            query = from.must("query", TextForm),
        )
    }

    override fun write(value: GetPublicChannelDramaCoverPlaySpare): Json = fieldsOf(
        "base" to TextForm.write(value.base),
        "query" to TextForm.write(value.query),
    )
}

data class GetPublicDramaAnswer(
    val id: String,
    val title: String,
    val synopsis: String,
    val language: String,
    val genres: List<String>,
    val rating: String,
    val descriptors: List<String>,
    val aiMade: Boolean,
    val freeEpisodes: Long,
    val completed: Boolean,
    /** The one mark of a drama, the same everywhere: 24 of 40 are out; planned is null when its creator did not say */
    val mark: CreateDramaMark,
    val plannedEpisodes: Long?,
    /** True: nothing here plays; ask for a pass after the age step */
    val ageStep: Boolean,
    val nextDramaId: String?,
    val publishedAt: Moment,
    val channel: GetPublicDramaChannel,
    val cover: GetPublicChannelDramaCover?,
    val trailer: GetPublicChannelDramaCover?,
    val share: String?,
    /** The highest episode number that ever went out */
    val total: Long,
    val released: Long,
    /** The numbers up to "total" whose episodes were out and are gone, with the words for each; a number that is neither here nor among the episodes never went out */
    val away: List<GetPublicDramaAway>,
    /** Episodes 1 to "free" of "of" are free, the rest is locked; the same number twice: all are free. "words" is the sentence for it, to be shown as it is */
    val wall: GetPublicDramaWall,
    /** What comes next, without a call: "released" holds runs of numbers that are out, [from, to]; a number between two runs is away. "seasons" holds [season, its first number]. "next_at" is the time of the next release, if one is set. */
    val order: GetPublicDramaOrder,
    val episodes: List<GetPublicDramaEpisode>,
    val next: Long?,
)

internal object GetPublicDramaAnswerForm : Form<GetPublicDramaAnswer> {
    override fun read(json: Json): GetPublicDramaAnswer {
        val from = json.fields()
        return GetPublicDramaAnswer(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            synopsis = from.must("synopsis", TextForm),
            language = from.must("language", TextForm),
            genres = from.must("genres", ListForm(TextForm)),
            rating = from.must("rating", TextForm),
            descriptors = from.must("descriptors", ListForm(TextForm)),
            aiMade = from.must("ai_made", FlagForm),
            freeEpisodes = from.must("free_episodes", WholeForm),
            completed = from.must("completed", FlagForm),
            mark = from.must("mark", CreateDramaMarkForm),
            plannedEpisodes = from.must("planned_episodes", MaybeForm(WholeForm)),
            ageStep = from.must("age_step", FlagForm),
            nextDramaId = from.must("next_drama_id", MaybeForm(TextForm)),
            publishedAt = from.must("published_at", MomentForm),
            channel = from.must("channel", GetPublicDramaChannelForm),
            cover = from.must("cover", MaybeForm(GetPublicChannelDramaCoverForm)),
            trailer = from.must("trailer", MaybeForm(GetPublicChannelDramaCoverForm)),
            share = from.must("share", MaybeForm(TextForm)),
            total = from.must("total", WholeForm),
            released = from.must("released", WholeForm),
            away = from.must("away", ListForm(GetPublicDramaAwayForm)),
            wall = from.must("wall", GetPublicDramaWallForm),
            order = from.must("order", GetPublicDramaOrderForm),
            episodes = from.must("episodes", ListForm(GetPublicDramaEpisodeForm)),
            next = from.must("next", MaybeForm(WholeForm)),
        )
    }

    override fun write(value: GetPublicDramaAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "synopsis" to TextForm.write(value.synopsis),
        "language" to TextForm.write(value.language),
        "genres" to ListForm(TextForm).write(value.genres),
        "rating" to TextForm.write(value.rating),
        "descriptors" to ListForm(TextForm).write(value.descriptors),
        "ai_made" to FlagForm.write(value.aiMade),
        "free_episodes" to WholeForm.write(value.freeEpisodes),
        "completed" to FlagForm.write(value.completed),
        "mark" to CreateDramaMarkForm.write(value.mark),
        "planned_episodes" to MaybeForm(WholeForm).write(value.plannedEpisodes),
        "age_step" to FlagForm.write(value.ageStep),
        "next_drama_id" to MaybeForm(TextForm).write(value.nextDramaId),
        "published_at" to MomentForm.write(value.publishedAt),
        "channel" to GetPublicDramaChannelForm.write(value.channel),
        "cover" to MaybeForm(GetPublicChannelDramaCoverForm).write(value.cover),
        "trailer" to MaybeForm(GetPublicChannelDramaCoverForm).write(value.trailer),
        "share" to MaybeForm(TextForm).write(value.share),
        "total" to WholeForm.write(value.total),
        "released" to WholeForm.write(value.released),
        "away" to ListForm(GetPublicDramaAwayForm).write(value.away),
        "wall" to GetPublicDramaWallForm.write(value.wall),
        "order" to GetPublicDramaOrderForm.write(value.order),
        "episodes" to ListForm(GetPublicDramaEpisodeForm).write(value.episodes),
        "next" to MaybeForm(WholeForm).write(value.next),
    )
}

data class GetPublicDramaChannel(
    val id: String,
    val handle: String,
    val name: String,
)

internal object GetPublicDramaChannelForm : Form<GetPublicDramaChannel> {
    override fun read(json: Json): GetPublicDramaChannel {
        val from = json.fields()
        return GetPublicDramaChannel(
            id = from.must("id", TextForm),
            handle = from.must("handle", TextForm),
            name = from.must("name", TextForm),
        )
    }

    override fun write(value: GetPublicDramaChannel): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "handle" to TextForm.write(value.handle),
        "name" to TextForm.write(value.name),
    )
}

data class GetPublicDramaAway(
    val number: Long,
    val words: GetPublicDramaAwayWords,
) {
    override fun toString(): String = "GetPublicDramaAway"
}

internal object GetPublicDramaAwayForm : Form<GetPublicDramaAway> {
    override fun read(json: Json): GetPublicDramaAway {
        val from = json.fields()
        return GetPublicDramaAway(
            number = from.must("number", WholeForm),
            words = from.must("words", GetPublicDramaAwayWordsForm),
        )
    }

    override fun write(value: GetPublicDramaAway): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "words" to GetPublicDramaAwayWordsForm.write(value.words),
    )
}

data class GetPublicDramaAwayWords(
    val en: String,
    val hi: String,
)

internal object GetPublicDramaAwayWordsForm : Form<GetPublicDramaAwayWords> {
    override fun read(json: Json): GetPublicDramaAwayWords {
        val from = json.fields()
        return GetPublicDramaAwayWords(
            en = from.must("en", TextForm),
            hi = from.must("hi", TextForm),
        )
    }

    override fun write(value: GetPublicDramaAwayWords): Json = fieldsOf(
        "en" to TextForm.write(value.en),
        "hi" to TextForm.write(value.hi),
    )
}

data class GetPublicDramaWall(
    val free: Long,
    val of: Long,
    val words: GetPublicDramaAwayWords,
)

internal object GetPublicDramaWallForm : Form<GetPublicDramaWall> {
    override fun read(json: Json): GetPublicDramaWall {
        val from = json.fields()
        return GetPublicDramaWall(
            free = from.must("free", WholeForm),
            of = from.must("of", WholeForm),
            words = from.must("words", GetPublicDramaAwayWordsForm),
        )
    }

    override fun write(value: GetPublicDramaWall): Json = fieldsOf(
        "free" to WholeForm.write(value.free),
        "of" to WholeForm.write(value.of),
        "words" to GetPublicDramaAwayWordsForm.write(value.words),
    )
}

data class GetPublicDramaOrder(
    val free: Long,
    val released: List<List<Long>>,
    val seasons: List<List<Long>>,
    val nextAt: Moment?,
)

internal object GetPublicDramaOrderForm : Form<GetPublicDramaOrder> {
    override fun read(json: Json): GetPublicDramaOrder {
        val from = json.fields()
        return GetPublicDramaOrder(
            free = from.must("free", WholeForm),
            released = from.must("released", ListForm(ListForm(WholeForm))),
            seasons = from.must("seasons", ListForm(ListForm(WholeForm))),
            nextAt = from.must("next_at", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: GetPublicDramaOrder): Json = fieldsOf(
        "free" to WholeForm.write(value.free),
        "released" to ListForm(ListForm(WholeForm)).write(value.released),
        "seasons" to ListForm(ListForm(WholeForm)).write(value.seasons),
        "next_at" to MaybeForm(MomentForm).write(value.nextAt),
    )
}

data class GetPublicDramaEpisode(
    val id: String,
    val number: Long,
    val season: Long,
    val title: String,
    val durationMs: Long?,
    val free: Boolean,
    val share: String?,
    val synopsis: Given<String?>? = null,
    /** A file of the package; null for a locked episode */
    val poster: String?,
    val play: Given<GetPublicChannelDramaCoverPlay?>? = null,
) {
    override fun toString(): String = "GetPublicDramaEpisode"
}

internal object GetPublicDramaEpisodeForm : Form<GetPublicDramaEpisode> {
    override fun read(json: Json): GetPublicDramaEpisode {
        val from = json.fields()
        return GetPublicDramaEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            season = from.must("season", WholeForm),
            title = from.must("title", TextForm),
            durationMs = from.must("duration_ms", MaybeForm(WholeForm)),
            free = from.must("free", FlagForm),
            share = from.must("share", MaybeForm(TextForm)),
            synopsis = from.given("synopsis", MaybeForm(TextForm)),
            poster = from.must("poster", MaybeForm(TextForm)),
            play = from.given("play", MaybeForm(GetPublicChannelDramaCoverPlayForm)),
        )
    }

    override fun write(value: GetPublicDramaEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "season" to WholeForm.write(value.season),
        "title" to TextForm.write(value.title),
        "duration_ms" to MaybeForm(WholeForm).write(value.durationMs),
        "free" to FlagForm.write(value.free),
        "share" to MaybeForm(TextForm).write(value.share),
        "synopsis" to value.synopsis?.let { MaybeForm(TextForm).write(it.value) },
        "poster" to MaybeForm(TextForm).write(value.poster),
        "play" to value.play?.let { MaybeForm(GetPublicChannelDramaCoverPlayForm).write(it.value) },
    )
}

data class ListPublicEpisodesAnswer(
    val episodes: List<GetPublicDramaEpisode>,
    val next: Long?,
)

internal object ListPublicEpisodesAnswerForm : Form<ListPublicEpisodesAnswer> {
    override fun read(json: Json): ListPublicEpisodesAnswer {
        val from = json.fields()
        return ListPublicEpisodesAnswer(
            episodes = from.must("episodes", ListForm(GetPublicDramaEpisodeForm)),
            next = from.must("next", MaybeForm(WholeForm)),
        )
    }

    override fun write(value: ListPublicEpisodesAnswer): Json = fieldsOf(
        "episodes" to ListForm(GetPublicDramaEpisodeForm).write(value.episodes),
        "next" to MaybeForm(WholeForm).write(value.next),
    )
}

data class OpenShareCodeAnswer(
    val dramaId: String,
    val title: String,
    /** The one mark of a drama, the same everywhere: 24 of 40 are out; planned is null when its creator did not say */
    val mark: CreateDramaMark,
    val channel: GetPublicDramaChannel,
    val cover: GetPublicChannelDramaCover?,
    val episode: OpenShareCodeEpisode?,
    /** Episodes 1 to "free" of "of" are free, the rest is locked; the same number twice: all are free. "words" is the sentence for it, to be shown as it is */
    val wall: GetPublicDramaWall,
)

internal object OpenShareCodeAnswerForm : Form<OpenShareCodeAnswer> {
    override fun read(json: Json): OpenShareCodeAnswer {
        val from = json.fields()
        return OpenShareCodeAnswer(
            dramaId = from.must("drama_id", TextForm),
            title = from.must("title", TextForm),
            mark = from.must("mark", CreateDramaMarkForm),
            channel = from.must("channel", GetPublicDramaChannelForm),
            cover = from.must("cover", MaybeForm(GetPublicChannelDramaCoverForm)),
            episode = from.must("episode", MaybeForm(OpenShareCodeEpisodeForm)),
            wall = from.must("wall", GetPublicDramaWallForm),
        )
    }

    override fun write(value: OpenShareCodeAnswer): Json = fieldsOf(
        "drama_id" to TextForm.write(value.dramaId),
        "title" to TextForm.write(value.title),
        "mark" to CreateDramaMarkForm.write(value.mark),
        "channel" to GetPublicDramaChannelForm.write(value.channel),
        "cover" to MaybeForm(GetPublicChannelDramaCoverForm).write(value.cover),
        "episode" to MaybeForm(OpenShareCodeEpisodeForm).write(value.episode),
        "wall" to GetPublicDramaWallForm.write(value.wall),
    )
}

data class OpenShareCodeEpisode(
    val id: String,
    val number: Long,
    val title: String,
    val free: Boolean,
) {
    override fun toString(): String = "OpenShareCodeEpisode"
}

internal object OpenShareCodeEpisodeForm : Form<OpenShareCodeEpisode> {
    override fun read(json: Json): OpenShareCodeEpisode {
        val from = json.fields()
        return OpenShareCodeEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            title = from.must("title", TextForm),
            free = from.must("free", FlagForm),
        )
    }

    override fun write(value: OpenShareCodeEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "title" to TextForm.write(value.title),
        "free" to FlagForm.write(value.free),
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
    val notes: List<String>? = null,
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
            notes = from.may("notes", ListForm(TextForm)),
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
        "notes" to value.notes?.let { ListForm(TextForm).write(it) },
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

data class ListCaptionsAnswer(
    val tracks: List<ListCaptionsTrack>,
)

internal object ListCaptionsAnswerForm : Form<ListCaptionsAnswer> {
    override fun read(json: Json): ListCaptionsAnswer {
        val from = json.fields()
        return ListCaptionsAnswer(
            tracks = from.must("tracks", ListForm(ListCaptionsTrackForm)),
        )
    }

    override fun write(value: ListCaptionsAnswer): Json = fieldsOf(
        "tracks" to ListForm(ListCaptionsTrackForm).write(value.tracks),
    )
}

data class ListCaptionsTrack(
    val episodeId: String,
    val number: Long,
    val language: ListCaptionsTrackLanguage,
    val version: Long,
    /** unchecked: nobody else sees it before its words were read; held: something in held_lines stops it; waiting: nobody has signed the words of the language in held_lines yet, and then it goes out by itself */
    val state: ListCaptionsTrackState,
    val heldLines: List<Long>,
    /** The version that everybody sees */
    val live: Long?,
) {
    override fun toString(): String = "ListCaptionsTrack"
}

internal object ListCaptionsTrackForm : Form<ListCaptionsTrack> {
    override fun read(json: Json): ListCaptionsTrack {
        val from = json.fields()
        return ListCaptionsTrack(
            episodeId = from.must("episode_id", TextForm),
            number = from.must("number", WholeForm),
            language = from.must("language", ListCaptionsTrackLanguageForm),
            version = from.must("version", WholeForm),
            state = from.must("state", ListCaptionsTrackStateForm),
            heldLines = from.must("held_lines", ListForm(WholeForm)),
            live = from.must("live", MaybeForm(WholeForm)),
        )
    }

    override fun write(value: ListCaptionsTrack): Json = fieldsOf(
        "episode_id" to TextForm.write(value.episodeId),
        "number" to WholeForm.write(value.number),
        "language" to ListCaptionsTrackLanguageForm.write(value.language),
        "version" to WholeForm.write(value.version),
        "state" to ListCaptionsTrackStateForm.write(value.state),
        "held_lines" to ListForm(WholeForm).write(value.heldLines),
        "live" to MaybeForm(WholeForm).write(value.live),
    )
}

enum class ListCaptionsTrackLanguage(override val text: String) : Word {
    HI("hi"),
    EN("en"),
    BN("bn"),
    TE("te"),
    MR("mr"),
    TA("ta"),
    UR("ur"),
    GU("gu"),
    KN("kn"),
    OR("or"),
    ML("ml"),
    PA("pa"),
    AS("as"),
    BHO("bho"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object ListCaptionsTrackLanguageForm : Form<ListCaptionsTrackLanguage> by WordForm(ListCaptionsTrackLanguage.entries, ListCaptionsTrackLanguage.UNKNOWN)

enum class ListCaptionsTrackState(override val text: String) : Word {
    UNCHECKED("unchecked"),
    PASSED("passed"),
    HELD("held"),
    WAITING("waiting"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object ListCaptionsTrackStateForm : Form<ListCaptionsTrackState> by WordForm(ListCaptionsTrackState.entries, ListCaptionsTrackState.UNKNOWN)

data class GetCaptionsAnswer(
    val language: ListCaptionsTrackLanguage,
    val version: Long,
    /** unchecked: nobody else sees it before its words were read; held: something in held_lines stops it; waiting: nobody has signed the words of the language in held_lines yet, and then it goes out by itself */
    val state: ListCaptionsTrackState,
    val heldLines: List<Long>,
    /** The version that everybody sees */
    val live: Long?,
    val lines: List<GetCaptionsLine>,
    val versions: List<GetCaptionsVersion>,
)

internal object GetCaptionsAnswerForm : Form<GetCaptionsAnswer> {
    override fun read(json: Json): GetCaptionsAnswer {
        val from = json.fields()
        return GetCaptionsAnswer(
            language = from.must("language", ListCaptionsTrackLanguageForm),
            version = from.must("version", WholeForm),
            state = from.must("state", ListCaptionsTrackStateForm),
            heldLines = from.must("held_lines", ListForm(WholeForm)),
            live = from.must("live", MaybeForm(WholeForm)),
            lines = from.must("lines", ListForm(GetCaptionsLineForm)),
            versions = from.must("versions", ListForm(GetCaptionsVersionForm)),
        )
    }

    override fun write(value: GetCaptionsAnswer): Json = fieldsOf(
        "language" to ListCaptionsTrackLanguageForm.write(value.language),
        "version" to WholeForm.write(value.version),
        "state" to ListCaptionsTrackStateForm.write(value.state),
        "held_lines" to ListForm(WholeForm).write(value.heldLines),
        "live" to MaybeForm(WholeForm).write(value.live),
        "lines" to ListForm(GetCaptionsLineForm).write(value.lines),
        "versions" to ListForm(GetCaptionsVersionForm).write(value.versions),
    )
}

data class GetCaptionsLine(
    val startMs: Long,
    val endMs: Long,
    /** Rows of plain text; <b> and <i> with their ends are the only marks */
    val text: String,
)

internal object GetCaptionsLineForm : Form<GetCaptionsLine> {
    override fun read(json: Json): GetCaptionsLine {
        val from = json.fields()
        return GetCaptionsLine(
            startMs = from.must("start_ms", WholeForm),
            endMs = from.must("end_ms", WholeForm),
            text = from.must("text", TextForm),
        )
    }

    override fun write(value: GetCaptionsLine): Json = fieldsOf(
        "start_ms" to WholeForm.write(value.startMs),
        "end_ms" to WholeForm.write(value.endMs),
        "text" to TextForm.write(value.text),
    )
}

data class GetCaptionsVersion(
    val version: Long,
    val state: GetCaptionsVersionState,
    val at: Moment,
    /** Null: a machine */
    val by: String?,
)

internal object GetCaptionsVersionForm : Form<GetCaptionsVersion> {
    override fun read(json: Json): GetCaptionsVersion {
        val from = json.fields()
        return GetCaptionsVersion(
            version = from.must("version", WholeForm),
            state = from.must("state", GetCaptionsVersionStateForm),
            at = from.must("at", MomentForm),
            by = from.must("by", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetCaptionsVersion): Json = fieldsOf(
        "version" to WholeForm.write(value.version),
        "state" to GetCaptionsVersionStateForm.write(value.state),
        "at" to MomentForm.write(value.at),
        "by" to MaybeForm(TextForm).write(value.by),
    )
}

enum class GetCaptionsVersionState(override val text: String) : Word {
    UNCHECKED("unchecked"),
    PASSED("passed"),
    HELD("held"),
    WAITING("waiting"),
    REMOVED("removed"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetCaptionsVersionStateForm : Form<GetCaptionsVersionState> by WordForm(GetCaptionsVersionState.entries, GetCaptionsVersionState.UNKNOWN)

enum class PutCaptionsSure(override val text: String) : Word {
    N1("1"),
}

internal object PutCaptionsSureForm : Form<PutCaptionsSure> by WordForm(PutCaptionsSure.entries)

data class PutCaptionsAnswer(
    val language: ListCaptionsTrackLanguage,
    val version: Long,
    /** unchecked: nobody else sees it before its words were read; held: something in held_lines stops it; waiting: nobody has signed the words of the language in held_lines yet, and then it goes out by itself */
    val state: ListCaptionsTrackState,
    val heldLines: List<Long>,
)

internal object PutCaptionsAnswerForm : Form<PutCaptionsAnswer> {
    override fun read(json: Json): PutCaptionsAnswer {
        val from = json.fields()
        return PutCaptionsAnswer(
            language = from.must("language", ListCaptionsTrackLanguageForm),
            version = from.must("version", WholeForm),
            state = from.must("state", ListCaptionsTrackStateForm),
            heldLines = from.must("held_lines", ListForm(WholeForm)),
        )
    }

    override fun write(value: PutCaptionsAnswer): Json = fieldsOf(
        "language" to ListCaptionsTrackLanguageForm.write(value.language),
        "version" to WholeForm.write(value.version),
        "state" to ListCaptionsTrackStateForm.write(value.state),
        "held_lines" to ListForm(WholeForm).write(value.heldLines),
    )
}

sealed interface MendCaptionsBody

data class MendCaptionsBodyLines(
    val lines: List<MendCaptionsBodyLinesLine>,
) : MendCaptionsBody

internal object MendCaptionsBodyLinesForm : Form<MendCaptionsBodyLines> {
    override fun read(json: Json): MendCaptionsBodyLines {
        val from = json.fields()
        return MendCaptionsBodyLines(
            lines = from.must("lines", ListForm(MendCaptionsBodyLinesLineForm)),
        )
    }

    override fun write(value: MendCaptionsBodyLines): Json = fieldsOf(
        "lines" to ListForm(MendCaptionsBodyLinesLineForm).write(value.lines),
    )
}

data class MendCaptionsBodyVersion(
    val version: Long,
) : MendCaptionsBody

internal object MendCaptionsBodyVersionForm : Form<MendCaptionsBodyVersion> {
    override fun read(json: Json): MendCaptionsBodyVersion {
        val from = json.fields()
        return MendCaptionsBodyVersion(
            version = from.must("version", WholeForm),
        )
    }

    override fun write(value: MendCaptionsBodyVersion): Json = fieldsOf(
        "version" to WholeForm.write(value.version),
    )
}

internal object MendCaptionsBodyForm : Form<MendCaptionsBody> {
    override fun read(json: Json): MendCaptionsBody {
        val from = json.fields()
        return when {
            "lines" in from -> MendCaptionsBodyLinesForm.read(json)
            "version" in from -> MendCaptionsBodyVersionForm.read(json)
            else -> throw Unreadable("no option of the list")
        }
    }

    override fun write(value: MendCaptionsBody): Json = when (value) {
        is MendCaptionsBodyLines -> MendCaptionsBodyLinesForm.write(value)
        is MendCaptionsBodyVersion -> MendCaptionsBodyVersionForm.write(value)
    }
}

data class MendCaptionsBodyLinesLine(
    val number: Long,
    val text: String? = null,
    val startMs: Long? = null,
    val endMs: Long? = null,
) {
    override fun toString(): String = "MendCaptionsBodyLinesLine"
}

internal object MendCaptionsBodyLinesLineForm : Form<MendCaptionsBodyLinesLine> {
    override fun read(json: Json): MendCaptionsBodyLinesLine {
        val from = json.fields()
        return MendCaptionsBodyLinesLine(
            number = from.must("number", WholeForm),
            text = from.may("text", TextForm),
            startMs = from.may("start_ms", WholeForm),
            endMs = from.may("end_ms", WholeForm),
        )
    }

    override fun write(value: MendCaptionsBodyLinesLine): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "text" to value.text?.let { TextForm.write(it) },
        "start_ms" to value.startMs?.let { WholeForm.write(it) },
        "end_ms" to value.endMs?.let { WholeForm.write(it) },
    )
}

data class GetPlayerChoiceAnswer(
    val autoplay: Boolean,
    val chosenAt: Moment?,
)

internal object GetPlayerChoiceAnswerForm : Form<GetPlayerChoiceAnswer> {
    override fun read(json: Json): GetPlayerChoiceAnswer {
        val from = json.fields()
        return GetPlayerChoiceAnswer(
            autoplay = from.must("autoplay", FlagForm),
            chosenAt = from.must("chosen_at", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: GetPlayerChoiceAnswer): Json = fieldsOf(
        "autoplay" to FlagForm.write(value.autoplay),
        "chosen_at" to MaybeForm(MomentForm).write(value.chosenAt),
    )
}

data class SetPlayerChoiceBody(
    val autoplay: Boolean,
    val chosenAt: Moment,
)

internal object SetPlayerChoiceBodyForm : Form<SetPlayerChoiceBody> {
    override fun read(json: Json): SetPlayerChoiceBody {
        val from = json.fields()
        return SetPlayerChoiceBody(
            autoplay = from.must("autoplay", FlagForm),
            chosenAt = from.must("chosen_at", MomentForm),
        )
    }

    override fun write(value: SetPlayerChoiceBody): Json = fieldsOf(
        "autoplay" to FlagForm.write(value.autoplay),
        "chosen_at" to MomentForm.write(value.chosenAt),
    )
}

data class CreatePassAnswer(
    val file: String,
    val passes: List<CreatePassPasse>,
    val episodes: List<CreatePassEpisode>,
    val renewAfter: Moment?,
    val next: Long?,
    val renew: String?,
)

internal object CreatePassAnswerForm : Form<CreatePassAnswer> {
    override fun read(json: Json): CreatePassAnswer {
        val from = json.fields()
        return CreatePassAnswer(
            file = from.must("file", TextForm),
            passes = from.must("passes", ListForm(CreatePassPasseForm)),
            episodes = from.must("episodes", ListForm(CreatePassEpisodeForm)),
            renewAfter = from.must("renew_after", MaybeForm(MomentForm)),
            next = from.must("next", MaybeForm(WholeForm)),
            renew = from.must("renew", MaybeForm(TextForm)),
        )
    }

    override fun write(value: CreatePassAnswer): Json = fieldsOf(
        "file" to TextForm.write(value.file),
        "passes" to ListForm(CreatePassPasseForm).write(value.passes),
        "episodes" to ListForm(CreatePassEpisodeForm).write(value.episodes),
        "renew_after" to MaybeForm(MomentForm).write(value.renewAfter),
        "next" to MaybeForm(WholeForm).write(value.next),
        "renew" to MaybeForm(TextForm).write(value.renew),
    )
}

data class CreatePassPasse(
    val base: String,
    val query: String,
    val expiresAt: Moment,
    val accessUntil: Moment?,
)

internal object CreatePassPasseForm : Form<CreatePassPasse> {
    override fun read(json: Json): CreatePassPasse {
        val from = json.fields()
        return CreatePassPasse(
            base = from.must("base", TextForm),
            query = from.must("query", TextForm),
            expiresAt = from.must("expires_at", MomentForm),
            accessUntil = from.must("access_until", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: CreatePassPasse): Json = fieldsOf(
        "base" to TextForm.write(value.base),
        "query" to TextForm.write(value.query),
        "expires_at" to MomentForm.write(value.expiresAt),
        "access_until" to MaybeForm(MomentForm).write(value.accessUntil),
    )
}

data class CreatePassEpisode(
    val id: String,
    val number: Long,
    val pass: Long,
    val path: String,
    val file: String,
) {
    override fun toString(): String = "CreatePassEpisode"
}

internal object CreatePassEpisodeForm : Form<CreatePassEpisode> {
    override fun read(json: Json): CreatePassEpisode {
        val from = json.fields()
        return CreatePassEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            pass = from.must("pass", WholeForm),
            path = from.must("path", TextForm),
            file = from.must("file", TextForm),
        )
    }

    override fun write(value: CreatePassEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "pass" to WholeForm.write(value.pass),
        "path" to TextForm.write(value.path),
        "file" to TextForm.write(value.file),
    )
}

data class RenewPassBody(
    val renew: String,
)

internal object RenewPassBodyForm : Form<RenewPassBody> {
    override fun read(json: Json): RenewPassBody {
        val from = json.fields()
        return RenewPassBody(
            renew = from.must("renew", TextForm),
        )
    }

    override fun write(value: RenewPassBody): Json = fieldsOf(
        "renew" to TextForm.write(value.renew),
    )
}

data class RenewPassAnswer(
    val passes: List<CreatePassPasse>,
)

internal object RenewPassAnswerForm : Form<RenewPassAnswer> {
    override fun read(json: Json): RenewPassAnswer {
        val from = json.fields()
        return RenewPassAnswer(
            passes = from.must("passes", ListForm(CreatePassPasseForm)),
        )
    }

    override fun write(value: RenewPassAnswer): Json = fieldsOf(
        "passes" to ListForm(CreatePassPasseForm).write(value.passes),
    )
}

data class ListNextEpisodesAnswer(
    val episodes: List<GetPublicDramaEpisode>,
    val completed: Boolean,
    val ageStep: Boolean,
    /** Episodes 1 to "free" of "of" are free, the rest is locked; the same number twice: all are free. "words" is the sentence for it, to be shown as it is */
    val wall: GetPublicDramaWall,
)

internal object ListNextEpisodesAnswerForm : Form<ListNextEpisodesAnswer> {
    override fun read(json: Json): ListNextEpisodesAnswer {
        val from = json.fields()
        return ListNextEpisodesAnswer(
            episodes = from.must("episodes", ListForm(GetPublicDramaEpisodeForm)),
            completed = from.must("completed", FlagForm),
            ageStep = from.must("age_step", FlagForm),
            wall = from.must("wall", GetPublicDramaWallForm),
        )
    }

    override fun write(value: ListNextEpisodesAnswer): Json = fieldsOf(
        "episodes" to ListForm(GetPublicDramaEpisodeForm).write(value.episodes),
        "completed" to FlagForm.write(value.completed),
        "age_step" to FlagForm.write(value.ageStep),
        "wall" to GetPublicDramaWallForm.write(value.wall),
    )
}

data class CreateViewerTicketBody(
    val ageConfirmed: Boolean? = null,
)

internal object CreateViewerTicketBodyForm : Form<CreateViewerTicketBody> {
    override fun read(json: Json): CreateViewerTicketBody {
        val from = json.fields()
        return CreateViewerTicketBody(
            ageConfirmed = from.may("age_confirmed", FlagForm),
        )
    }

    override fun write(value: CreateViewerTicketBody): Json = fieldsOf(
        "age_confirmed" to value.ageConfirmed?.let { FlagForm.write(it) },
    )
}

data class CreateViewerTicketAnswer(
    val ticket: String,
    val kind: CreateViewerTicketKind,
    val paused: Boolean,
    val ageConfirmed: Boolean,
    val now: Moment,
    val expiresAt: Moment,
) {
    override fun toString(): String = "CreateViewerTicketAnswer"
}

internal object CreateViewerTicketAnswerForm : Form<CreateViewerTicketAnswer> {
    override fun read(json: Json): CreateViewerTicketAnswer {
        val from = json.fields()
        return CreateViewerTicketAnswer(
            ticket = from.must("ticket", TextForm),
            kind = from.must("kind", CreateViewerTicketKindForm),
            paused = from.must("paused", FlagForm),
            ageConfirmed = from.must("age_confirmed", FlagForm),
            now = from.must("now", MomentForm),
            expiresAt = from.must("expires_at", MomentForm),
        )
    }

    override fun write(value: CreateViewerTicketAnswer): Json = fieldsOf(
        "ticket" to TextForm.write(value.ticket),
        "kind" to CreateViewerTicketKindForm.write(value.kind),
        "paused" to FlagForm.write(value.paused),
        "age_confirmed" to FlagForm.write(value.ageConfirmed),
        "now" to MomentForm.write(value.now),
        "expires_at" to MomentForm.write(value.expiresAt),
    )
}

enum class CreateViewerTicketKind(override val text: String) : Word {
    GUEST("guest"),
    MEMBER("member"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object CreateViewerTicketKindForm : Form<CreateViewerTicketKind> by WordForm(CreateViewerTicketKind.entries, CreateViewerTicketKind.UNKNOWN)

data class MergeGuestHistoryBody(
    /** the phone's clock when it sends this call, in ms */
    val sent: Long,
    /** my list as this guest kept it, the top first; taken at the first join only. What is beyond 500 is saved one by one before */
    val list: List<MergeGuestHistoryBodyList>,
)

internal object MergeGuestHistoryBodyForm : Form<MergeGuestHistoryBody> {
    override fun read(json: Json): MergeGuestHistoryBody {
        val from = json.fields()
        return MergeGuestHistoryBody(
            sent = from.must("sent", WholeForm),
            list = from.must("list", ListForm(MergeGuestHistoryBodyListForm)),
        )
    }

    override fun write(value: MergeGuestHistoryBody): Json = fieldsOf(
        "sent" to WholeForm.write(value.sent),
        "list" to ListForm(MergeGuestHistoryBodyListForm).write(value.list),
    )
}

data class MergeGuestHistoryBodyList(
    val drama: String,
    val at: Long,
)

internal object MergeGuestHistoryBodyListForm : Form<MergeGuestHistoryBodyList> {
    override fun read(json: Json): MergeGuestHistoryBodyList {
        val from = json.fields()
        return MergeGuestHistoryBodyList(
            drama = from.must("drama", TextForm),
            at = from.must("at", WholeForm),
        )
    }

    override fun write(value: MergeGuestHistoryBodyList): Json = fieldsOf(
        "drama" to TextForm.write(value.drama),
        "at" to WholeForm.write(value.at),
    )
}

data class MergeGuestHistoryAnswer(
    /** places that this call moved */
    val moved: Long,
    /** dramas of the list that are in the account's list now */
    val listed: Long,
    val state: MergeGuestHistoryState,
)

internal object MergeGuestHistoryAnswerForm : Form<MergeGuestHistoryAnswer> {
    override fun read(json: Json): MergeGuestHistoryAnswer {
        val from = json.fields()
        return MergeGuestHistoryAnswer(
            moved = from.must("moved", WholeForm),
            listed = from.must("listed", WholeForm),
            state = from.must("state", MergeGuestHistoryStateForm),
        )
    }

    override fun write(value: MergeGuestHistoryAnswer): Json = fieldsOf(
        "moved" to WholeForm.write(value.moved),
        "listed" to WholeForm.write(value.listed),
        "state" to MergeGuestHistoryStateForm.write(value.state),
    )
}

enum class MergeGuestHistoryState(override val text: String) : Word {
    JOINED("joined"),
    PAUSED("paused"),
    TAKEN("taken"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object MergeGuestHistoryStateForm : Form<MergeGuestHistoryState> by WordForm(MergeGuestHistoryState.entries, MergeGuestHistoryState.UNKNOWN)

data class SendWatchRecordsBody(
    /** the phone's clock when it sends this call, in ms */
    val sent: Long,
    val app: String? = null,
    val net: String? = null,
    val phone: String? = null,
    val supplier: String? = null,
    val beacons: List<SendWatchRecordsBodyBeacon>? = null,
    val signals: List<SendWatchRecordsBodySignal>? = null,
    val cards: SendWatchRecordsBodyCards? = null,
) {
    override fun toString(): String = "SendWatchRecordsBody"
}

internal object SendWatchRecordsBodyForm : Form<SendWatchRecordsBody> {
    override fun read(json: Json): SendWatchRecordsBody {
        val from = json.fields()
        return SendWatchRecordsBody(
            sent = from.must("sent", WholeForm),
            app = from.may("app", TextForm),
            net = from.may("net", TextForm),
            phone = from.may("phone", TextForm),
            supplier = from.may("supplier", TextForm),
            beacons = from.may("beacons", ListForm(SendWatchRecordsBodyBeaconForm)),
            signals = from.may("signals", ListForm(SendWatchRecordsBodySignalForm)),
            cards = from.may("cards", SendWatchRecordsBodyCardsForm),
        )
    }

    override fun write(value: SendWatchRecordsBody): Json = fieldsOf(
        "sent" to WholeForm.write(value.sent),
        "app" to value.app?.let { TextForm.write(it) },
        "net" to value.net?.let { TextForm.write(it) },
        "phone" to value.phone?.let { TextForm.write(it) },
        "supplier" to value.supplier?.let { TextForm.write(it) },
        "beacons" to value.beacons?.let { ListForm(SendWatchRecordsBodyBeaconForm).write(it) },
        "signals" to value.signals?.let { ListForm(SendWatchRecordsBodySignalForm).write(it) },
        "cards" to value.cards?.let { SendWatchRecordsBodyCardsForm.write(it) },
    )
}

data class SendWatchRecordsBodyBeacon(
    val id: String,
    val episode: String,
    val at: Long,
    val play: Long,
    val watched: Long,
    val played: Long,
    val from: Long,
    val to: Long,
    val start: Long? = null,
    val stall: Long,
    val quality: Long? = null,
    val cover: Long? = null,
    val source: SendWatchRecordsBodyBeaconSource,
    val first: SendWatchRecordsBodyBeaconSource? = null,
    val outcome: SendWatchRecordsBodyBeaconOutcome,
    val share: String? = null,
)

internal object SendWatchRecordsBodyBeaconForm : Form<SendWatchRecordsBodyBeacon> {
    override fun read(json: Json): SendWatchRecordsBodyBeacon {
        val from = json.fields()
        return SendWatchRecordsBodyBeacon(
            id = from.must("id", TextForm),
            episode = from.must("episode", TextForm),
            at = from.must("at", WholeForm),
            play = from.must("play", WholeForm),
            watched = from.must("watched", WholeForm),
            played = from.must("played", WholeForm),
            from = from.must("from", WholeForm),
            to = from.must("to", WholeForm),
            start = from.may("start", WholeForm),
            stall = from.must("stall", WholeForm),
            quality = from.may("quality", WholeForm),
            cover = from.may("cover", WholeForm),
            source = from.must("source", SendWatchRecordsBodyBeaconSourceForm),
            first = from.may("first", SendWatchRecordsBodyBeaconSourceForm),
            outcome = from.must("outcome", SendWatchRecordsBodyBeaconOutcomeForm),
            share = from.may("share", TextForm),
        )
    }

    override fun write(value: SendWatchRecordsBodyBeacon): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "episode" to TextForm.write(value.episode),
        "at" to WholeForm.write(value.at),
        "play" to WholeForm.write(value.play),
        "watched" to WholeForm.write(value.watched),
        "played" to WholeForm.write(value.played),
        "from" to WholeForm.write(value.from),
        "to" to WholeForm.write(value.to),
        "start" to value.start?.let { WholeForm.write(it) },
        "stall" to WholeForm.write(value.stall),
        "quality" to value.quality?.let { WholeForm.write(it) },
        "cover" to value.cover?.let { WholeForm.write(it) },
        "source" to SendWatchRecordsBodyBeaconSourceForm.write(value.source),
        "first" to value.first?.let { SendWatchRecordsBodyBeaconSourceForm.write(it) },
        "outcome" to SendWatchRecordsBodyBeaconOutcomeForm.write(value.outcome),
        "share" to value.share?.let { TextForm.write(it) },
    )
}

enum class SendWatchRecordsBodyBeaconSource(override val text: String) : Word {
    FEED("feed"),
    SEARCH("search"),
    SHARE("share"),
    CHANNEL("channel"),
    NEXT("next"),
    LIST("list"),
    ALERT("alert"),
    OTHER("other"),
}

internal object SendWatchRecordsBodyBeaconSourceForm : Form<SendWatchRecordsBodyBeaconSource> by WordForm(SendWatchRecordsBodyBeaconSource.entries)

enum class SendWatchRecordsBodyBeaconOutcome(override val text: String) : Word {
    PLAYING("playing"),
    FINISHED("finished"),
    LEFT("left"),
    FAILED("failed"),
}

internal object SendWatchRecordsBodyBeaconOutcomeForm : Form<SendWatchRecordsBodyBeaconOutcome> by WordForm(SendWatchRecordsBodyBeaconOutcome.entries)

data class SendWatchRecordsBodySignal(
    val id: String,
    val at: Long,
    val kind: SendWatchRecordsBodySignalKind,
    val drama: String,
    val episode: String? = null,
)

internal object SendWatchRecordsBodySignalForm : Form<SendWatchRecordsBodySignal> {
    override fun read(json: Json): SendWatchRecordsBodySignal {
        val from = json.fields()
        return SendWatchRecordsBodySignal(
            id = from.must("id", TextForm),
            at = from.must("at", WholeForm),
            kind = from.must("kind", SendWatchRecordsBodySignalKindForm),
            drama = from.must("drama", TextForm),
            episode = from.may("episode", TextForm),
        )
    }

    override fun write(value: SendWatchRecordsBodySignal): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "at" to WholeForm.write(value.at),
        "kind" to SendWatchRecordsBodySignalKindForm.write(value.kind),
        "drama" to TextForm.write(value.drama),
        "episode" to value.episode?.let { TextForm.write(it) },
    )
}

enum class SendWatchRecordsBodySignalKind(override val text: String) : Word {
    WALL_SEEN("wall_seen"),
    WALL_TAPPED("wall_tapped"),
    TELL_ME("tell_me"),
    CARD_SEEN("card_seen"),
    CARD_TAPPED("card_tapped"),
    START_INTENT("start_intent"),
    COMMENTS_OPENED("comments_opened"),
}

internal object SendWatchRecordsBodySignalKindForm : Form<SendWatchRecordsBodySignalKind> by WordForm(SendWatchRecordsBodySignalKind.entries)

data class SendWatchRecordsBodyCards(
    val id: String,
    val at: Long,
    val list: String,
    val shown: List<SendWatchRecordsBodyCardsShown>,
)

internal object SendWatchRecordsBodyCardsForm : Form<SendWatchRecordsBodyCards> {
    override fun read(json: Json): SendWatchRecordsBodyCards {
        val from = json.fields()
        return SendWatchRecordsBodyCards(
            id = from.must("id", TextForm),
            at = from.must("at", WholeForm),
            list = from.must("list", TextForm),
            shown = from.must("shown", ListForm(SendWatchRecordsBodyCardsShownForm)),
        )
    }

    override fun write(value: SendWatchRecordsBodyCards): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "at" to WholeForm.write(value.at),
        "list" to TextForm.write(value.list),
        "shown" to ListForm(SendWatchRecordsBodyCardsShownForm).write(value.shown),
    )
}

data class SendWatchRecordsBodyCardsShown(
    val drama: String,
    val place: Long,
    val cover: Long? = null,
)

internal object SendWatchRecordsBodyCardsShownForm : Form<SendWatchRecordsBodyCardsShown> {
    override fun read(json: Json): SendWatchRecordsBodyCardsShown {
        val from = json.fields()
        return SendWatchRecordsBodyCardsShown(
            drama = from.must("drama", TextForm),
            place = from.must("place", WholeForm),
            cover = from.may("cover", WholeForm),
        )
    }

    override fun write(value: SendWatchRecordsBodyCardsShown): Json = fieldsOf(
        "drama" to TextForm.write(value.drama),
        "place" to WholeForm.write(value.place),
        "cover" to value.cover?.let { WholeForm.write(it) },
    )
}

data class SendWatchRecordsAnswer(
    val accepted: Long,
    val late: Long,
    val dropped: Long,
    val reasons: Map<String, Long>,
    val stop: List<String>,
)

internal object SendWatchRecordsAnswerForm : Form<SendWatchRecordsAnswer> {
    override fun read(json: Json): SendWatchRecordsAnswer {
        val from = json.fields()
        return SendWatchRecordsAnswer(
            accepted = from.must("accepted", WholeForm),
            late = from.must("late", WholeForm),
            dropped = from.must("dropped", WholeForm),
            reasons = from.must("reasons", MapForm(WholeForm)),
            stop = from.must("stop", ListForm(TextForm)),
        )
    }

    override fun write(value: SendWatchRecordsAnswer): Json = fieldsOf(
        "accepted" to WholeForm.write(value.accepted),
        "late" to WholeForm.write(value.late),
        "dropped" to WholeForm.write(value.dropped),
        "reasons" to MapForm(WholeForm).write(value.reasons),
        "stop" to ListForm(TextForm).write(value.stop),
    )
}

data class ListHistoryAnswer(
    val items: List<ListHistoryItem>,
    val next: String?,
)

internal object ListHistoryAnswerForm : Form<ListHistoryAnswer> {
    override fun read(json: Json): ListHistoryAnswer {
        val from = json.fields()
        return ListHistoryAnswer(
            items = from.must("items", ListForm(ListHistoryItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ListHistoryAnswer): Json = fieldsOf(
        "items" to ListForm(ListHistoryItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class ListHistoryItem(
    val id: String,
    val number: Long,
    val season: Long,
    val title: String,
    val drama: String,
    val dramaTitle: String,
    val durationMs: Long?,
    val free: Boolean,
    val positionMs: Long,
    val finished: Boolean,
    val at: Moment,
) {
    override fun toString(): String = "ListHistoryItem"
}

internal object ListHistoryItemForm : Form<ListHistoryItem> {
    override fun read(json: Json): ListHistoryItem {
        val from = json.fields()
        return ListHistoryItem(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            season = from.must("season", WholeForm),
            title = from.must("title", TextForm),
            drama = from.must("drama", TextForm),
            dramaTitle = from.must("drama_title", TextForm),
            durationMs = from.must("duration_ms", MaybeForm(WholeForm)),
            free = from.must("free", FlagForm),
            positionMs = from.must("position_ms", WholeForm),
            finished = from.must("finished", FlagForm),
            at = from.must("at", MomentForm),
        )
    }

    override fun write(value: ListHistoryItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "season" to WholeForm.write(value.season),
        "title" to TextForm.write(value.title),
        "drama" to TextForm.write(value.drama),
        "drama_title" to TextForm.write(value.dramaTitle),
        "duration_ms" to MaybeForm(WholeForm).write(value.durationMs),
        "free" to FlagForm.write(value.free),
        "position_ms" to WholeForm.write(value.positionMs),
        "finished" to FlagForm.write(value.finished),
        "at" to MomentForm.write(value.at),
    )
}

enum class ClearHistorySpan(override val text: String) : Word {
    HOUR("hour"),
    DAY("day"),
    ALL("all"),
}

internal object ClearHistorySpanForm : Form<ClearHistorySpan> by WordForm(ClearHistorySpan.entries)

data class PauseHistoryBody(
    val paused: Boolean,
    val minutes: Long? = null,
)

internal object PauseHistoryBodyForm : Form<PauseHistoryBody> {
    override fun read(json: Json): PauseHistoryBody {
        val from = json.fields()
        return PauseHistoryBody(
            paused = from.must("paused", FlagForm),
            minutes = from.may("minutes", WholeForm),
        )
    }

    override fun write(value: PauseHistoryBody): Json = fieldsOf(
        "paused" to FlagForm.write(value.paused),
        "minutes" to value.minutes?.let { WholeForm.write(it) },
    )
}

data class PauseHistoryAnswer(
    val paused: Boolean,
    val until: Moment?,
)

internal object PauseHistoryAnswerForm : Form<PauseHistoryAnswer> {
    override fun read(json: Json): PauseHistoryAnswer {
        val from = json.fields()
        return PauseHistoryAnswer(
            paused = from.must("paused", FlagForm),
            until = from.must("until", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: PauseHistoryAnswer): Json = fieldsOf(
        "paused" to FlagForm.write(value.paused),
        "until" to MaybeForm(MomentForm).write(value.until),
    )
}

data class ReadProgressAnswer(
    val episodes: List<ReadProgressEpisode>,
    val last: String?,
)

internal object ReadProgressAnswerForm : Form<ReadProgressAnswer> {
    override fun read(json: Json): ReadProgressAnswer {
        val from = json.fields()
        return ReadProgressAnswer(
            episodes = from.must("episodes", ListForm(ReadProgressEpisodeForm)),
            last = from.must("last", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ReadProgressAnswer): Json = fieldsOf(
        "episodes" to ListForm(ReadProgressEpisodeForm).write(value.episodes),
        "last" to MaybeForm(TextForm).write(value.last),
    )
}

data class ReadProgressEpisode(
    val id: String,
    val number: Long,
    val positionMs: Long,
    val finished: Boolean,
) {
    override fun toString(): String = "ReadProgressEpisode"
}

internal object ReadProgressEpisodeForm : Form<ReadProgressEpisode> {
    override fun read(json: Json): ReadProgressEpisode {
        val from = json.fields()
        return ReadProgressEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            positionMs = from.must("position_ms", WholeForm),
            finished = from.must("finished", FlagForm),
        )
    }

    override fun write(value: ReadProgressEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "position_ms" to WholeForm.write(value.positionMs),
        "finished" to FlagForm.write(value.finished),
    )
}

enum class GetFeedPageList(override val text: String) : Word {
    FEED("feed"),
    TRENDING("trending"),
    FRESH("fresh"),
    COMPLETE("complete"),
    TRIAL("trial"),
    UA16("ua16"),
}

internal object GetFeedPageListForm : Form<GetFeedPageList> by WordForm(GetFeedPageList.entries)

data class GetFeedPageAnswer(
    /** Ask for the next page of this version. Another number than the asked one: that version is gone */
    val version: Long,
    /** How many dramas the list holds */
    val total: Long,
    /** The next page, or null at the end of the list */
    val next: Long?,
    /** Only for the list "feed": of every "of" places on the screen these, counted from 1, take the next drama of the list "trial" that this viewer has not seen, lowest draw first. The draw of a drama is the first 4 bytes of md5(viewer id + drama id), both as lower-case text, read as a number. An empty pool leaves no gap. */
    val trial: GetFeedPageTrial?,
    /** Up to 20. Fewer when some were taken away since the list was made, so go on until next is null */
    val dramas: List<GetFeedPageDrama>,
)

internal object GetFeedPageAnswerForm : Form<GetFeedPageAnswer> {
    override fun read(json: Json): GetFeedPageAnswer {
        val from = json.fields()
        return GetFeedPageAnswer(
            version = from.must("version", WholeForm),
            total = from.must("total", WholeForm),
            next = from.must("next", MaybeForm(WholeForm)),
            trial = from.must("trial", MaybeForm(GetFeedPageTrialForm)),
            dramas = from.must("dramas", ListForm(GetFeedPageDramaForm)),
        )
    }

    override fun write(value: GetFeedPageAnswer): Json = fieldsOf(
        "version" to WholeForm.write(value.version),
        "total" to WholeForm.write(value.total),
        "next" to MaybeForm(WholeForm).write(value.next),
        "trial" to MaybeForm(GetFeedPageTrialForm).write(value.trial),
        "dramas" to ListForm(GetFeedPageDramaForm).write(value.dramas),
    )
}

data class GetFeedPageTrial(
    val places: List<Long>,
    val of: Long,
)

internal object GetFeedPageTrialForm : Form<GetFeedPageTrial> {
    override fun read(json: Json): GetFeedPageTrial {
        val from = json.fields()
        return GetFeedPageTrial(
            places = from.must("places", ListForm(WholeForm)),
            of = from.must("of", WholeForm),
        )
    }

    override fun write(value: GetFeedPageTrial): Json = fieldsOf(
        "places" to ListForm(WholeForm).write(value.places),
        "of" to WholeForm.write(value.of),
    )
}

data class GetFeedPageDrama(
    val id: String,
    val title: String,
    val language: String,
    val genres: List<String>,
    val rating: String,
    val aiMade: Boolean,
    val completed: Boolean,
    /** The one mark of a drama, the same everywhere: 24 of 40 are out; planned is null when its creator did not say */
    val mark: CreateDramaMark,
    val publishedAt: Moment,
    val channel: GetPublicDramaChannel,
    val cover: GetPublicChannelDramaCover,
    /** The first episode, which is always free. A UA16 drama names no address here */
    val episode: GetFeedPageDramaEpisode,
    /** Episodes 1 to "free" of "of" are free, the rest is locked; the same number twice: all are free. "words" is the sentence for it, to be shown as it is */
    val wall: GetPublicDramaWall,
)

internal object GetFeedPageDramaForm : Form<GetFeedPageDrama> {
    override fun read(json: Json): GetFeedPageDrama {
        val from = json.fields()
        return GetFeedPageDrama(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            language = from.must("language", TextForm),
            genres = from.must("genres", ListForm(TextForm)),
            rating = from.must("rating", TextForm),
            aiMade = from.must("ai_made", FlagForm),
            completed = from.must("completed", FlagForm),
            mark = from.must("mark", CreateDramaMarkForm),
            publishedAt = from.must("published_at", MomentForm),
            channel = from.must("channel", GetPublicDramaChannelForm),
            cover = from.must("cover", GetPublicChannelDramaCoverForm),
            episode = from.must("episode", GetFeedPageDramaEpisodeForm),
            wall = from.must("wall", GetPublicDramaWallForm),
        )
    }

    override fun write(value: GetFeedPageDrama): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "language" to TextForm.write(value.language),
        "genres" to ListForm(TextForm).write(value.genres),
        "rating" to TextForm.write(value.rating),
        "ai_made" to FlagForm.write(value.aiMade),
        "completed" to FlagForm.write(value.completed),
        "mark" to CreateDramaMarkForm.write(value.mark),
        "published_at" to MomentForm.write(value.publishedAt),
        "channel" to GetPublicDramaChannelForm.write(value.channel),
        "cover" to GetPublicChannelDramaCoverForm.write(value.cover),
        "episode" to GetFeedPageDramaEpisodeForm.write(value.episode),
        "wall" to GetPublicDramaWallForm.write(value.wall),
    )
}

data class GetFeedPageDramaEpisode(
    val id: String,
    val number: Long,
    val durationMs: Long?,
    val poster: String?,
    val play: GetPublicChannelDramaCoverPlay?,
) {
    override fun toString(): String = "GetFeedPageDramaEpisode"
}

internal object GetFeedPageDramaEpisodeForm : Form<GetFeedPageDramaEpisode> {
    override fun read(json: Json): GetFeedPageDramaEpisode {
        val from = json.fields()
        return GetFeedPageDramaEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            durationMs = from.must("duration_ms", MaybeForm(WholeForm)),
            poster = from.must("poster", MaybeForm(TextForm)),
            play = from.must("play", MaybeForm(GetPublicChannelDramaCoverPlayForm)),
        )
    }

    override fun write(value: GetFeedPageDramaEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "duration_ms" to MaybeForm(WholeForm).write(value.durationMs),
        "poster" to MaybeForm(TextForm).write(value.poster),
        "play" to MaybeForm(GetPublicChannelDramaCoverPlayForm).write(value.play),
    )
}

data class GetMyFeedAnswer(
    val fallback: Boolean,
    val lists: List<GetMyFeedList>,
    /** At most 200, best first. Each is a thousand times the number of the list in "lists" and the place in that list, both from 0. The page of a place is the place divided by 20, plus 1. After them the shared feed goes on. */
    val places: List<Long>,
)

internal object GetMyFeedAnswerForm : Form<GetMyFeedAnswer> {
    override fun read(json: Json): GetMyFeedAnswer {
        val from = json.fields()
        return GetMyFeedAnswer(
            fallback = from.must("fallback", FlagForm),
            lists = from.must("lists", ListForm(GetMyFeedListForm)),
            places = from.must("places", ListForm(WholeForm)),
        )
    }

    override fun write(value: GetMyFeedAnswer): Json = fieldsOf(
        "fallback" to FlagForm.write(value.fallback),
        "lists" to ListForm(GetMyFeedListForm).write(value.lists),
        "places" to ListForm(WholeForm).write(value.places),
    )
}

data class GetMyFeedList(
    val list: String,
    val language: String,
    val genre: String?,
    val version: Long?,
    /** The title of a drama the viewer watched that brought this list in */
    val because: String?,
)

internal object GetMyFeedListForm : Form<GetMyFeedList> {
    override fun read(json: Json): GetMyFeedList {
        val from = json.fields()
        return GetMyFeedList(
            list = from.must("list", TextForm),
            language = from.must("language", TextForm),
            genre = from.must("genre", MaybeForm(TextForm)),
            version = from.must("version", MaybeForm(WholeForm)),
            because = from.must("because", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetMyFeedList): Json = fieldsOf(
        "list" to TextForm.write(value.list),
        "language" to TextForm.write(value.language),
        "genre" to MaybeForm(TextForm).write(value.genre),
        "version" to MaybeForm(WholeForm).write(value.version),
        "because" to MaybeForm(TextForm).write(value.because),
    )
}

data class GetContinueAnswer(
    val items: List<GetContinueItem>,
    val next: String?,
)

internal object GetContinueAnswerForm : Form<GetContinueAnswer> {
    override fun read(json: Json): GetContinueAnswer {
        val from = json.fields()
        return GetContinueAnswer(
            items = from.must("items", ListForm(GetContinueItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetContinueAnswer): Json = fieldsOf(
        "items" to ListForm(GetContinueItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class GetContinueItem(
    val drama: GetContinueItemDrama,
    val episode: GetContinueItemEpisode,
    val at: Moment,
)

internal object GetContinueItemForm : Form<GetContinueItem> {
    override fun read(json: Json): GetContinueItem {
        val from = json.fields()
        return GetContinueItem(
            drama = from.must("drama", GetContinueItemDramaForm),
            episode = from.must("episode", GetContinueItemEpisodeForm),
            at = from.must("at", MomentForm),
        )
    }

    override fun write(value: GetContinueItem): Json = fieldsOf(
        "drama" to GetContinueItemDramaForm.write(value.drama),
        "episode" to GetContinueItemEpisodeForm.write(value.episode),
        "at" to MomentForm.write(value.at),
    )
}

data class GetContinueItemDrama(
    val id: String,
    val title: String,
    val language: String,
    val rating: String,
    val cover: GetContinueItemDramaCover,
)

internal object GetContinueItemDramaForm : Form<GetContinueItemDrama> {
    override fun read(json: Json): GetContinueItemDrama {
        val from = json.fields()
        return GetContinueItemDrama(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            language = from.must("language", TextForm),
            rating = from.must("rating", TextForm),
            cover = from.must("cover", GetContinueItemDramaCoverForm),
        )
    }

    override fun write(value: GetContinueItemDrama): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "language" to TextForm.write(value.language),
        "rating" to TextForm.write(value.rating),
        "cover" to GetContinueItemDramaCoverForm.write(value.cover),
    )
}

data class GetContinueItemDramaCover(
    val manifest: Json.Fields?,
    val play: GetPublicChannelDramaCoverPlay?,
)

internal object GetContinueItemDramaCoverForm : Form<GetContinueItemDramaCover> {
    override fun read(json: Json): GetContinueItemDramaCover {
        val from = json.fields()
        return GetContinueItemDramaCover(
            manifest = from.must("manifest", MaybeForm(FreeForm)),
            play = from.must("play", MaybeForm(GetPublicChannelDramaCoverPlayForm)),
        )
    }

    override fun write(value: GetContinueItemDramaCover): Json = fieldsOf(
        "manifest" to MaybeForm(FreeForm).write(value.manifest),
        "play" to MaybeForm(GetPublicChannelDramaCoverPlayForm).write(value.play),
    )
}

data class GetContinueItemEpisode(
    val id: String,
    val number: Long,
    val of: Long,
    val positionMs: Long,
    val durationMs: Long,
    val poster: String?,
    val locked: Boolean,
    val play: GetPublicChannelDramaCoverPlay?,
) {
    override fun toString(): String = "GetContinueItemEpisode"
}

internal object GetContinueItemEpisodeForm : Form<GetContinueItemEpisode> {
    override fun read(json: Json): GetContinueItemEpisode {
        val from = json.fields()
        return GetContinueItemEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            of = from.must("of", WholeForm),
            positionMs = from.must("position_ms", WholeForm),
            durationMs = from.must("duration_ms", WholeForm),
            poster = from.must("poster", MaybeForm(TextForm)),
            locked = from.must("locked", FlagForm),
            play = from.must("play", MaybeForm(GetPublicChannelDramaCoverPlayForm)),
        )
    }

    override fun write(value: GetContinueItemEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "of" to WholeForm.write(value.of),
        "position_ms" to WholeForm.write(value.positionMs),
        "duration_ms" to WholeForm.write(value.durationMs),
        "poster" to MaybeForm(TextForm).write(value.poster),
        "locked" to FlagForm.write(value.locked),
        "play" to MaybeForm(GetPublicChannelDramaCoverPlayForm).write(value.play),
    )
}

data class RemoveFromContinueAnswer(
    val removed: Boolean,
)

internal object RemoveFromContinueAnswerForm : Form<RemoveFromContinueAnswer> {
    override fun read(json: Json): RemoveFromContinueAnswer {
        val from = json.fields()
        return RemoveFromContinueAnswer(
            removed = from.must("removed", FlagForm),
        )
    }

    override fun write(value: RemoveFromContinueAnswer): Json = fieldsOf(
        "removed" to FlagForm.write(value.removed),
    )
}

data class GetHidesAnswer(
    val items: List<GetHidesItem>,
    val next: String?,
)

internal object GetHidesAnswerForm : Form<GetHidesAnswer> {
    override fun read(json: Json): GetHidesAnswer {
        val from = json.fields()
        return GetHidesAnswer(
            items = from.must("items", ListForm(GetHidesItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetHidesAnswer): Json = fieldsOf(
        "items" to ListForm(GetHidesItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class GetHidesItem(
    val id: String,
    val kind: GetHidesItemKind,
    val name: String?,
    val reason: GetHidesItemReason?,
    val at: Moment,
)

internal object GetHidesItemForm : Form<GetHidesItem> {
    override fun read(json: Json): GetHidesItem {
        val from = json.fields()
        return GetHidesItem(
            id = from.must("id", TextForm),
            kind = from.must("kind", GetHidesItemKindForm),
            name = from.must("name", MaybeForm(TextForm)),
            reason = from.must("reason", MaybeForm(GetHidesItemReasonForm)),
            at = from.must("at", MomentForm),
        )
    }

    override fun write(value: GetHidesItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "kind" to GetHidesItemKindForm.write(value.kind),
        "name" to MaybeForm(TextForm).write(value.name),
        "reason" to MaybeForm(GetHidesItemReasonForm).write(value.reason),
        "at" to MomentForm.write(value.at),
    )
}

enum class GetHidesItemKind(override val text: String) : Word {
    DRAMA("drama"),
    CHANNEL("channel"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetHidesItemKindForm : Form<GetHidesItemKind> by WordForm(GetHidesItemKind.entries, GetHidesItemKind.UNKNOWN)

enum class GetHidesItemReason(override val text: String) : Word {
    SEEN("seen"),
    KIND("kind"),
    LANGUAGE("language"),
    QUALITY("quality"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetHidesItemReasonForm : Form<GetHidesItemReason> by WordForm(GetHidesItemReason.entries, GetHidesItemReason.UNKNOWN)

data class ClearHidesAnswer(
    val hidden: Boolean,
)

internal object ClearHidesAnswerForm : Form<ClearHidesAnswer> {
    override fun read(json: Json): ClearHidesAnswer {
        val from = json.fields()
        return ClearHidesAnswer(
            hidden = from.must("hidden", FlagForm),
        )
    }

    override fun write(value: ClearHidesAnswer): Json = fieldsOf(
        "hidden" to FlagForm.write(value.hidden),
    )
}

data class PutDramaHideBody(
    val reason: PutDramaHideBodyReason? = null,
)

internal object PutDramaHideBodyForm : Form<PutDramaHideBody> {
    override fun read(json: Json): PutDramaHideBody {
        val from = json.fields()
        return PutDramaHideBody(
            reason = from.may("reason", PutDramaHideBodyReasonForm),
        )
    }

    override fun write(value: PutDramaHideBody): Json = fieldsOf(
        "reason" to value.reason?.let { PutDramaHideBodyReasonForm.write(it) },
    )
}

enum class PutDramaHideBodyReason(override val text: String) : Word {
    SEEN("seen"),
    KIND("kind"),
    LANGUAGE("language"),
    QUALITY("quality"),
}

internal object PutDramaHideBodyReasonForm : Form<PutDramaHideBodyReason> by WordForm(PutDramaHideBodyReason.entries)

data class GetChoicesAnswer(
    val languages: List<String>,
    val genres: List<String>,
    val chosenAt: Moment?,
    /** The language of the app, "en" or "hi"; null follows the phone */
    val screen: String?,
    val screenAt: Moment?,
)

internal object GetChoicesAnswerForm : Form<GetChoicesAnswer> {
    override fun read(json: Json): GetChoicesAnswer {
        val from = json.fields()
        return GetChoicesAnswer(
            languages = from.must("languages", ListForm(TextForm)),
            genres = from.must("genres", ListForm(TextForm)),
            chosenAt = from.must("chosen_at", MaybeForm(MomentForm)),
            screen = from.must("screen", MaybeForm(TextForm)),
            screenAt = from.must("screen_at", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: GetChoicesAnswer): Json = fieldsOf(
        "languages" to ListForm(TextForm).write(value.languages),
        "genres" to ListForm(TextForm).write(value.genres),
        "chosen_at" to MaybeForm(MomentForm).write(value.chosenAt),
        "screen" to MaybeForm(TextForm).write(value.screen),
        "screen_at" to MaybeForm(MomentForm).write(value.screenAt),
    )
}

data class SetChoicesBody(
    val languages: List<CreateDramaBodyLanguage>,
    val genres: List<CreateDramaBodyGenre>,
    val chosenAt: Moment,
)

internal object SetChoicesBodyForm : Form<SetChoicesBody> {
    override fun read(json: Json): SetChoicesBody {
        val from = json.fields()
        return SetChoicesBody(
            languages = from.must("languages", ListForm(CreateDramaBodyLanguageForm)),
            genres = from.must("genres", ListForm(CreateDramaBodyGenreForm)),
            chosenAt = from.must("chosen_at", MomentForm),
        )
    }

    override fun write(value: SetChoicesBody): Json = fieldsOf(
        "languages" to ListForm(CreateDramaBodyLanguageForm).write(value.languages),
        "genres" to ListForm(CreateDramaBodyGenreForm).write(value.genres),
        "chosen_at" to MomentForm.write(value.chosenAt),
    )
}

data class SetScreenLanguageBody(
    val language: SetScreenLanguageBodyLanguage?,
    val chosenAt: Moment,
)

internal object SetScreenLanguageBodyForm : Form<SetScreenLanguageBody> {
    override fun read(json: Json): SetScreenLanguageBody {
        val from = json.fields()
        return SetScreenLanguageBody(
            language = from.must("language", MaybeForm(SetScreenLanguageBodyLanguageForm)),
            chosenAt = from.must("chosen_at", MomentForm),
        )
    }

    override fun write(value: SetScreenLanguageBody): Json = fieldsOf(
        "language" to MaybeForm(SetScreenLanguageBodyLanguageForm).write(value.language),
        "chosen_at" to MomentForm.write(value.chosenAt),
    )
}

enum class SetScreenLanguageBodyLanguage(override val text: String) : Word {
    EN("en"),
    HI("hi"),
}

internal object SetScreenLanguageBodyLanguageForm : Form<SetScreenLanguageBodyLanguage> by WordForm(SetScreenLanguageBodyLanguage.entries)

data class GetFollowingSeenAnswer(
    val new: Long,
    val seenAt: Moment?,
)

internal object GetFollowingSeenAnswerForm : Form<GetFollowingSeenAnswer> {
    override fun read(json: Json): GetFollowingSeenAnswer {
        val from = json.fields()
        return GetFollowingSeenAnswer(
            new = from.must("new", WholeForm),
            seenAt = from.must("seen_at", MaybeForm(MomentForm)),
        )
    }

    override fun write(value: GetFollowingSeenAnswer): Json = fieldsOf(
        "new" to WholeForm.write(value.new),
        "seen_at" to MaybeForm(MomentForm).write(value.seenAt),
    )
}

data class SetFollowingSeenBody(
    val seenAt: Moment,
)

internal object SetFollowingSeenBodyForm : Form<SetFollowingSeenBody> {
    override fun read(json: Json): SetFollowingSeenBody {
        val from = json.fields()
        return SetFollowingSeenBody(
            seenAt = from.must("seen_at", MomentForm),
        )
    }

    override fun write(value: SetFollowingSeenBody): Json = fieldsOf(
        "seen_at" to MomentForm.write(value.seenAt),
    )
}

data class GetHomeAnswer(
    val shelves: List<GetHomeShelf>,
    val chips: GetHomeChips,
)

internal object GetHomeAnswerForm : Form<GetHomeAnswer> {
    override fun read(json: Json): GetHomeAnswer {
        val from = json.fields()
        return GetHomeAnswer(
            shelves = from.must("shelves", ListForm(GetHomeShelfForm)),
            chips = from.must("chips", GetHomeChipsForm),
        )
    }

    override fun write(value: GetHomeAnswer): Json = fieldsOf(
        "shelves" to ListForm(GetHomeShelfForm).write(value.shelves),
        "chips" to GetHomeChipsForm.write(value.chips),
    )
}

data class GetHomeShelf(
    /** trending, fresh, picks, genre or complete; an app shows the title of a kind it does not know */
    val kind: String,
    val genre: String?,
    val title: GetPublicDramaAwayWords,
    /** The list behind the shelf: these cards first, then the list without them */
    val more: GetHomeShelfMore?,
    val dramas: List<GetFeedPageDrama>,
)

internal object GetHomeShelfForm : Form<GetHomeShelf> {
    override fun read(json: Json): GetHomeShelf {
        val from = json.fields()
        return GetHomeShelf(
            kind = from.must("kind", TextForm),
            genre = from.must("genre", MaybeForm(TextForm)),
            title = from.must("title", GetPublicDramaAwayWordsForm),
            more = from.must("more", MaybeForm(GetHomeShelfMoreForm)),
            dramas = from.must("dramas", ListForm(GetFeedPageDramaForm)),
        )
    }

    override fun write(value: GetHomeShelf): Json = fieldsOf(
        "kind" to TextForm.write(value.kind),
        "genre" to MaybeForm(TextForm).write(value.genre),
        "title" to GetPublicDramaAwayWordsForm.write(value.title),
        "more" to MaybeForm(GetHomeShelfMoreForm).write(value.more),
        "dramas" to ListForm(GetFeedPageDramaForm).write(value.dramas),
    )
}

data class GetHomeShelfMore(
    val list: String,
    val genre: String?,
    val version: Long,
)

internal object GetHomeShelfMoreForm : Form<GetHomeShelfMore> {
    override fun read(json: Json): GetHomeShelfMore {
        val from = json.fields()
        return GetHomeShelfMore(
            list = from.must("list", TextForm),
            genre = from.must("genre", MaybeForm(TextForm)),
            version = from.must("version", WholeForm),
        )
    }

    override fun write(value: GetHomeShelfMore): Json = fieldsOf(
        "list" to TextForm.write(value.list),
        "genre" to MaybeForm(TextForm).write(value.genre),
        "version" to WholeForm.write(value.version),
    )
}

data class GetHomeChips(
    val genres: List<String>,
    val languages: List<String>,
)

internal object GetHomeChipsForm : Form<GetHomeChips> {
    override fun read(json: Json): GetHomeChips {
        val from = json.fields()
        return GetHomeChips(
            genres = from.must("genres", ListForm(TextForm)),
            languages = from.must("languages", ListForm(TextForm)),
        )
    }

    override fun write(value: GetHomeChips): Json = fieldsOf(
        "genres" to ListForm(TextForm).write(value.genres),
        "languages" to ListForm(TextForm).write(value.languages),
    )
}

data class GetRelatedAnswer(
    val language: String,
    val dramas: List<GetFeedPageDrama>,
)

internal object GetRelatedAnswerForm : Form<GetRelatedAnswer> {
    override fun read(json: Json): GetRelatedAnswer {
        val from = json.fields()
        return GetRelatedAnswer(
            language = from.must("language", TextForm),
            dramas = from.must("dramas", ListForm(GetFeedPageDramaForm)),
        )
    }

    override fun write(value: GetRelatedAnswer): Json = fieldsOf(
        "language" to TextForm.write(value.language),
        "dramas" to ListForm(GetFeedPageDramaForm).write(value.dramas),
    )
}

data class GetPicksAnswer(
    val revision: Long,
    val picks: List<GetPicksPick>,
)

internal object GetPicksAnswerForm : Form<GetPicksAnswer> {
    override fun read(json: Json): GetPicksAnswer {
        val from = json.fields()
        return GetPicksAnswer(
            revision = from.must("revision", WholeForm),
            picks = from.must("picks", ListForm(GetPicksPickForm)),
        )
    }

    override fun write(value: GetPicksAnswer): Json = fieldsOf(
        "revision" to WholeForm.write(value.revision),
        "picks" to ListForm(GetPicksPickForm).write(value.picks),
    )
}

data class GetPicksPick(
    val dramaId: String,
    val startsAt: Moment,
    val endsAt: Moment,
)

internal object GetPicksPickForm : Form<GetPicksPick> {
    override fun read(json: Json): GetPicksPick {
        val from = json.fields()
        return GetPicksPick(
            dramaId = from.must("drama_id", TextForm),
            startsAt = from.must("starts_at", MomentForm),
            endsAt = from.must("ends_at", MomentForm),
        )
    }

    override fun write(value: GetPicksPick): Json = fieldsOf(
        "drama_id" to TextForm.write(value.dramaId),
        "starts_at" to MomentForm.write(value.startsAt),
        "ends_at" to MomentForm.write(value.endsAt),
    )
}

data class SetPicksBody(
    val picks: List<GetPicksPick>,
)

internal object SetPicksBodyForm : Form<SetPicksBody> {
    override fun read(json: Json): SetPicksBody {
        val from = json.fields()
        return SetPicksBody(
            picks = from.must("picks", ListForm(GetPicksPickForm)),
        )
    }

    override fun write(value: SetPicksBody): Json = fieldsOf(
        "picks" to ListForm(GetPicksPickForm).write(value.picks),
    )
}

enum class SearchDramasKind(override val text: String) : Word {
    ALL("all"),
    DRAMAS("dramas"),
    CHANNELS("channels"),
}

internal object SearchDramasKindForm : Form<SearchDramasKind> by WordForm(SearchDramasKind.entries)

enum class SearchDramasLength(override val text: String) : Word {
    SHORT("short"),
    MEDIUM("medium"),
    LONG("long"),
}

internal object SearchDramasLengthForm : Form<SearchDramasLength> by WordForm(SearchDramasLength.entries)

enum class SearchDramasComplete(override val text: String) : Word {
    N0("0"),
    N1("1"),
}

internal object SearchDramasCompleteForm : Form<SearchDramasComplete> by WordForm(SearchDramasComplete.entries)

enum class SearchDramasSort(override val text: String) : Word {
    BEST("best"),
    NEWEST("newest"),
    WATCHED("watched"),
}

internal object SearchDramasSortForm : Form<SearchDramasSort> by WordForm(SearchDramasSort.entries)

data class SearchDramasAnswer(
    /** The text as it was searched: small letters, single spaces, no signs */
    val q: String,
    /** The first drama holds these words instead of the typed ones. exact=1 searches those alone */
    val said: String?,
    /** The episode the text names, of the first drama; later: it is not out */
    val episode: SearchDramasEpisode?,
    val channels: List<SearchDramasChannel>,
    /** Up to 20. Fewer when some were taken away meanwhile, so go on until next is null */
    val dramas: List<SearchDramasChannelDrama>,
    val next: String?,
    /** A UA16 drama has the text as its whole name. The app says so without its name and opens the age step with this id; after it, ua16=1 finds the drama */
    val ageStep: String?,
    /** Only when nothing was found */
    val empty: SearchDramasEmpty?,
)

internal object SearchDramasAnswerForm : Form<SearchDramasAnswer> {
    override fun read(json: Json): SearchDramasAnswer {
        val from = json.fields()
        return SearchDramasAnswer(
            q = from.must("q", TextForm),
            said = from.must("said", MaybeForm(TextForm)),
            episode = from.must("episode", MaybeForm(SearchDramasEpisodeForm)),
            channels = from.must("channels", ListForm(SearchDramasChannelForm)),
            dramas = from.must("dramas", ListForm(SearchDramasChannelDramaForm)),
            next = from.must("next", MaybeForm(TextForm)),
            ageStep = from.must("age_step", MaybeForm(TextForm)),
            empty = from.must("empty", MaybeForm(SearchDramasEmptyForm)),
        )
    }

    override fun write(value: SearchDramasAnswer): Json = fieldsOf(
        "q" to TextForm.write(value.q),
        "said" to MaybeForm(TextForm).write(value.said),
        "episode" to MaybeForm(SearchDramasEpisodeForm).write(value.episode),
        "channels" to ListForm(SearchDramasChannelForm).write(value.channels),
        "dramas" to ListForm(SearchDramasChannelDramaForm).write(value.dramas),
        "next" to MaybeForm(TextForm).write(value.next),
        "age_step" to MaybeForm(TextForm).write(value.ageStep),
        "empty" to MaybeForm(SearchDramasEmptyForm).write(value.empty),
    )
}

data class SearchDramasEpisode(
    val number: Long,
    val state: SearchDramasEpisodeState,
    val id: String?,
) {
    override fun toString(): String = "SearchDramasEpisode"
}

internal object SearchDramasEpisodeForm : Form<SearchDramasEpisode> {
    override fun read(json: Json): SearchDramasEpisode {
        val from = json.fields()
        return SearchDramasEpisode(
            number = from.must("number", WholeForm),
            state = from.must("state", SearchDramasEpisodeStateForm),
            id = from.must("id", MaybeForm(TextForm)),
        )
    }

    override fun write(value: SearchDramasEpisode): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "state" to SearchDramasEpisodeStateForm.write(value.state),
        "id" to MaybeForm(TextForm).write(value.id),
    )
}

enum class SearchDramasEpisodeState(override val text: String) : Word {
    FREE("free"),
    LOCKED("locked"),
    LATER("later"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object SearchDramasEpisodeStateForm : Form<SearchDramasEpisodeState> by WordForm(SearchDramasEpisodeState.entries, SearchDramasEpisodeState.UNKNOWN)

data class SearchDramasChannel(
    val id: String,
    val handle: String,
    val name: String,
    /** The text is its name or handle */
    val whole: Boolean,
    val followers: Long,
    val dramaCount: Long,
    /** The first dramas of its page, for a channel asked for by its name or handle */
    val dramas: List<SearchDramasChannelDrama>,
)

internal object SearchDramasChannelForm : Form<SearchDramasChannel> {
    override fun read(json: Json): SearchDramasChannel {
        val from = json.fields()
        return SearchDramasChannel(
            id = from.must("id", TextForm),
            handle = from.must("handle", TextForm),
            name = from.must("name", TextForm),
            whole = from.must("whole", FlagForm),
            followers = from.must("followers", WholeForm),
            dramaCount = from.must("drama_count", WholeForm),
            dramas = from.must("dramas", ListForm(SearchDramasChannelDramaForm)),
        )
    }

    override fun write(value: SearchDramasChannel): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "handle" to TextForm.write(value.handle),
        "name" to TextForm.write(value.name),
        "whole" to FlagForm.write(value.whole),
        "followers" to WholeForm.write(value.followers),
        "drama_count" to WholeForm.write(value.dramaCount),
        "dramas" to ListForm(SearchDramasChannelDramaForm).write(value.dramas),
    )
}

data class SearchDramasChannelDrama(
    val id: String,
    val title: String,
    /** The title in a second language, or null */
    val titleOther: SearchDramasChannelDramaTitleOther?,
    /** The typed words in title and in title_other, always whole words, as places in UTF-16 units; whole: the text is the drama's whole name. Null in a list that is not made of the text */
    val typed: SearchDramasChannelDramaTyped?,
    val language: String,
    val genres: List<String>,
    val rating: String,
    /** How many episodes are out */
    val episodes: Long,
    /** The length of all of them together */
    val lengthMs: Long,
    val completed: Boolean,
    /** The one mark of a drama, the same everywhere: 24 of 40 are out; planned is null when its creator did not say */
    val mark: CreateDramaMark,
    val cover: GetPublicChannelDramaCover,
    val channel: GetPublicDramaChannel,
    val publishedAt: Moment,
    /** Episodes 1 to "free" of "of" are free, the rest is locked; the same number twice: all are free. "words" is the sentence for it, to be shown as it is */
    val wall: GetPublicDramaWall,
)

internal object SearchDramasChannelDramaForm : Form<SearchDramasChannelDrama> {
    override fun read(json: Json): SearchDramasChannelDrama {
        val from = json.fields()
        return SearchDramasChannelDrama(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            titleOther = from.must("title_other", MaybeForm(SearchDramasChannelDramaTitleOtherForm)),
            typed = from.must("typed", MaybeForm(SearchDramasChannelDramaTypedForm)),
            language = from.must("language", TextForm),
            genres = from.must("genres", ListForm(TextForm)),
            rating = from.must("rating", TextForm),
            episodes = from.must("episodes", WholeForm),
            lengthMs = from.must("length_ms", WholeForm),
            completed = from.must("completed", FlagForm),
            mark = from.must("mark", CreateDramaMarkForm),
            cover = from.must("cover", GetPublicChannelDramaCoverForm),
            channel = from.must("channel", GetPublicDramaChannelForm),
            publishedAt = from.must("published_at", MomentForm),
            wall = from.must("wall", GetPublicDramaWallForm),
        )
    }

    override fun write(value: SearchDramasChannelDrama): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "title_other" to MaybeForm(SearchDramasChannelDramaTitleOtherForm).write(value.titleOther),
        "typed" to MaybeForm(SearchDramasChannelDramaTypedForm).write(value.typed),
        "language" to TextForm.write(value.language),
        "genres" to ListForm(TextForm).write(value.genres),
        "rating" to TextForm.write(value.rating),
        "episodes" to WholeForm.write(value.episodes),
        "length_ms" to WholeForm.write(value.lengthMs),
        "completed" to FlagForm.write(value.completed),
        "mark" to CreateDramaMarkForm.write(value.mark),
        "cover" to GetPublicChannelDramaCoverForm.write(value.cover),
        "channel" to GetPublicDramaChannelForm.write(value.channel),
        "published_at" to MomentForm.write(value.publishedAt),
        "wall" to GetPublicDramaWallForm.write(value.wall),
    )
}

data class SearchDramasChannelDramaTitleOther(
    val name: String,
    val language: String,
)

internal object SearchDramasChannelDramaTitleOtherForm : Form<SearchDramasChannelDramaTitleOther> {
    override fun read(json: Json): SearchDramasChannelDramaTitleOther {
        val from = json.fields()
        return SearchDramasChannelDramaTitleOther(
            name = from.must("name", TextForm),
            language = from.must("language", TextForm),
        )
    }

    override fun write(value: SearchDramasChannelDramaTitleOther): Json = fieldsOf(
        "name" to TextForm.write(value.name),
        "language" to TextForm.write(value.language),
    )
}

data class SearchDramasChannelDramaTyped(
    val whole: Boolean,
    val title: List<SearchDramasChannelDramaTypedTitle>,
    val other: List<SearchDramasChannelDramaTypedTitle>,
)

internal object SearchDramasChannelDramaTypedForm : Form<SearchDramasChannelDramaTyped> {
    override fun read(json: Json): SearchDramasChannelDramaTyped {
        val from = json.fields()
        return SearchDramasChannelDramaTyped(
            whole = from.must("whole", FlagForm),
            title = from.must("title", ListForm(SearchDramasChannelDramaTypedTitleForm)),
            other = from.must("other", ListForm(SearchDramasChannelDramaTypedTitleForm)),
        )
    }

    override fun write(value: SearchDramasChannelDramaTyped): Json = fieldsOf(
        "whole" to FlagForm.write(value.whole),
        "title" to ListForm(SearchDramasChannelDramaTypedTitleForm).write(value.title),
        "other" to ListForm(SearchDramasChannelDramaTypedTitleForm).write(value.other),
    )
}

data class SearchDramasChannelDramaTypedTitle(
    val from: Long,
    val to: Long,
)

internal object SearchDramasChannelDramaTypedTitleForm : Form<SearchDramasChannelDramaTypedTitle> {
    override fun read(json: Json): SearchDramasChannelDramaTypedTitle {
        val from = json.fields()
        return SearchDramasChannelDramaTypedTitle(
            from = from.must("from", WholeForm),
            to = from.must("to", WholeForm),
        )
    }

    override fun write(value: SearchDramasChannelDramaTypedTitle): Json = fieldsOf(
        "from" to WholeForm.write(value.from),
        "to" to WholeForm.write(value.to),
    )
}

data class SearchDramasEmpty(
    /** A title within two letters: did you mean */
    val maybe: String?,
    /** The filter to take off, and how many dramas that shows, counted to 10,000 */
    val without: SearchDramasEmptyWithout?,
    /** Up to 9 dramas to start now, of a genre or language the text names, or else in its script */
    val instead: SearchDramasEmptyInstead,
)

internal object SearchDramasEmptyForm : Form<SearchDramasEmpty> {
    override fun read(json: Json): SearchDramasEmpty {
        val from = json.fields()
        return SearchDramasEmpty(
            maybe = from.must("maybe", MaybeForm(TextForm)),
            without = from.must("without", MaybeForm(SearchDramasEmptyWithoutForm)),
            instead = from.must("instead", SearchDramasEmptyInsteadForm),
        )
    }

    override fun write(value: SearchDramasEmpty): Json = fieldsOf(
        "maybe" to MaybeForm(TextForm).write(value.maybe),
        "without" to MaybeForm(SearchDramasEmptyWithoutForm).write(value.without),
        "instead" to SearchDramasEmptyInsteadForm.write(value.instead),
    )
}

data class SearchDramasEmptyWithout(
    val filter: String,
    val dramas: Long,
)

internal object SearchDramasEmptyWithoutForm : Form<SearchDramasEmptyWithout> {
    override fun read(json: Json): SearchDramasEmptyWithout {
        val from = json.fields()
        return SearchDramasEmptyWithout(
            filter = from.must("filter", TextForm),
            dramas = from.must("dramas", WholeForm),
        )
    }

    override fun write(value: SearchDramasEmptyWithout): Json = fieldsOf(
        "filter" to TextForm.write(value.filter),
        "dramas" to WholeForm.write(value.dramas),
    )
}

data class SearchDramasEmptyInstead(
    val language: String,
    val genre: String?,
    val dramas: List<SearchDramasChannelDrama>,
)

internal object SearchDramasEmptyInsteadForm : Form<SearchDramasEmptyInstead> {
    override fun read(json: Json): SearchDramasEmptyInstead {
        val from = json.fields()
        return SearchDramasEmptyInstead(
            language = from.must("language", TextForm),
            genre = from.must("genre", MaybeForm(TextForm)),
            dramas = from.must("dramas", ListForm(SearchDramasChannelDramaForm)),
        )
    }

    override fun write(value: SearchDramasEmptyInstead): Json = fieldsOf(
        "language" to TextForm.write(value.language),
        "genre" to MaybeForm(TextForm).write(value.genre),
        "dramas" to ListForm(SearchDramasChannelDramaForm).write(value.dramas),
    )
}

data class GetDramaNamesAnswer(
    val title: SearchDramasChannelDramaTitleOther?,
    val spellings: List<String>,
    val actors: List<String>,
    val story: List<String>,
    /** Those with a blocked word: nobody finds or sees them */
    val held: List<String>,
)

internal object GetDramaNamesAnswerForm : Form<GetDramaNamesAnswer> {
    override fun read(json: Json): GetDramaNamesAnswer {
        val from = json.fields()
        return GetDramaNamesAnswer(
            title = from.must("title", MaybeForm(SearchDramasChannelDramaTitleOtherForm)),
            spellings = from.must("spellings", ListForm(TextForm)),
            actors = from.must("actors", ListForm(TextForm)),
            story = from.must("story", ListForm(TextForm)),
            held = from.must("held", ListForm(TextForm)),
        )
    }

    override fun write(value: GetDramaNamesAnswer): Json = fieldsOf(
        "title" to MaybeForm(SearchDramasChannelDramaTitleOtherForm).write(value.title),
        "spellings" to ListForm(TextForm).write(value.spellings),
        "actors" to ListForm(TextForm).write(value.actors),
        "story" to ListForm(TextForm).write(value.story),
        "held" to ListForm(TextForm).write(value.held),
    )
}

data class SetDramaNamesBody(
    val title: SetDramaNamesBodyTitle?,
    val spellings: List<String>,
    val actors: List<String>,
    val story: List<String>,
)

internal object SetDramaNamesBodyForm : Form<SetDramaNamesBody> {
    override fun read(json: Json): SetDramaNamesBody {
        val from = json.fields()
        return SetDramaNamesBody(
            title = from.must("title", MaybeForm(SetDramaNamesBodyTitleForm)),
            spellings = from.must("spellings", ListForm(TextForm)),
            actors = from.must("actors", ListForm(TextForm)),
            story = from.must("story", ListForm(TextForm)),
        )
    }

    override fun write(value: SetDramaNamesBody): Json = fieldsOf(
        "title" to MaybeForm(SetDramaNamesBodyTitleForm).write(value.title),
        "spellings" to ListForm(TextForm).write(value.spellings),
        "actors" to ListForm(TextForm).write(value.actors),
        "story" to ListForm(TextForm).write(value.story),
    )
}

data class SetDramaNamesBodyTitle(
    val name: String,
    val language: CreateDramaBodyLanguage,
)

internal object SetDramaNamesBodyTitleForm : Form<SetDramaNamesBodyTitle> {
    override fun read(json: Json): SetDramaNamesBodyTitle {
        val from = json.fields()
        return SetDramaNamesBodyTitle(
            name = from.must("name", TextForm),
            language = from.must("language", CreateDramaBodyLanguageForm),
        )
    }

    override fun write(value: SetDramaNamesBodyTitle): Json = fieldsOf(
        "name" to TextForm.write(value.name),
        "language" to CreateDramaBodyLanguageForm.write(value.language),
    )
}

data class SuggestWordsAnswer(
    /** Up to 8, the best watched first. None while the service sheds load */
    val suggestions: List<SuggestWordsSuggestion>,
)

internal object SuggestWordsAnswerForm : Form<SuggestWordsAnswer> {
    override fun read(json: Json): SuggestWordsAnswer {
        val from = json.fields()
        return SuggestWordsAnswer(
            suggestions = from.must("suggestions", ListForm(SuggestWordsSuggestionForm)),
        )
    }

    override fun write(value: SuggestWordsAnswer): Json = fieldsOf(
        "suggestions" to ListForm(SuggestWordsSuggestionForm).write(value.suggestions),
    )
}

data class SuggestWordsSuggestion(
    val kind: SuggestWordsSuggestionKind,
    val text: String,
    /** Of the drama or channel; a word opens a search */
    val id: String?,
)

internal object SuggestWordsSuggestionForm : Form<SuggestWordsSuggestion> {
    override fun read(json: Json): SuggestWordsSuggestion {
        val from = json.fields()
        return SuggestWordsSuggestion(
            kind = from.must("kind", SuggestWordsSuggestionKindForm),
            text = from.must("text", TextForm),
            id = from.must("id", MaybeForm(TextForm)),
        )
    }

    override fun write(value: SuggestWordsSuggestion): Json = fieldsOf(
        "kind" to SuggestWordsSuggestionKindForm.write(value.kind),
        "text" to TextForm.write(value.text),
        "id" to MaybeForm(TextForm).write(value.id),
    )
}

enum class SuggestWordsSuggestionKind(override val text: String) : Word {
    DRAMA("drama"),
    CHANNEL("channel"),
    WORD("word"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object SuggestWordsSuggestionKindForm : Form<SuggestWordsSuggestionKind> by WordForm(SuggestWordsSuggestionKind.entries, SuggestWordsSuggestionKind.UNKNOWN)

data class GetTrendingWordsAnswer(
    /** When these were counted, or null before the first */
    val madeAt: Moment?,
    val words: List<GetTrendingWordsWord>,
)

internal object GetTrendingWordsAnswerForm : Form<GetTrendingWordsAnswer> {
    override fun read(json: Json): GetTrendingWordsAnswer {
        val from = json.fields()
        return GetTrendingWordsAnswer(
            madeAt = from.must("made_at", MaybeForm(MomentForm)),
            words = from.must("words", ListForm(GetTrendingWordsWordForm)),
        )
    }

    override fun write(value: GetTrendingWordsAnswer): Json = fieldsOf(
        "made_at" to MaybeForm(MomentForm).write(value.madeAt),
        "words" to ListForm(GetTrendingWordsWordForm).write(value.words),
    )
}

data class GetTrendingWordsWord(
    val text: String,
    /** More than twice as many people as yesterday by this hour */
    val rising: Boolean,
    val cover: GetPublicChannelDramaCover,
)

internal object GetTrendingWordsWordForm : Form<GetTrendingWordsWord> {
    override fun read(json: Json): GetTrendingWordsWord {
        val from = json.fields()
        return GetTrendingWordsWord(
            text = from.must("text", TextForm),
            rising = from.must("rising", FlagForm),
            cover = from.must("cover", GetPublicChannelDramaCoverForm),
        )
    }

    override fun write(value: GetTrendingWordsWord): Json = fieldsOf(
        "text" to TextForm.write(value.text),
        "rising" to FlagForm.write(value.rising),
        "cover" to GetPublicChannelDramaCoverForm.write(value.cover),
    )
}

data class GetMySearchesAnswer(
    val paused: Boolean,
    /** Searches older than this are erased; null keeps them */
    val months: Long?,
    /** The last 20 words, the newest first, each once */
    val searches: List<GetMySearchesSearche>,
)

internal object GetMySearchesAnswerForm : Form<GetMySearchesAnswer> {
    override fun read(json: Json): GetMySearchesAnswer {
        val from = json.fields()
        return GetMySearchesAnswer(
            paused = from.must("paused", FlagForm),
            months = from.must("months", MaybeForm(WholeForm)),
            searches = from.must("searches", ListForm(GetMySearchesSearcheForm)),
        )
    }

    override fun write(value: GetMySearchesAnswer): Json = fieldsOf(
        "paused" to FlagForm.write(value.paused),
        "months" to MaybeForm(WholeForm).write(value.months),
        "searches" to ListForm(GetMySearchesSearcheForm).write(value.searches),
    )
}

data class GetMySearchesSearche(
    val word: String,
    val at: Moment,
)

internal object GetMySearchesSearcheForm : Form<GetMySearchesSearche> {
    override fun read(json: Json): GetMySearchesSearche {
        val from = json.fields()
        return GetMySearchesSearche(
            word = from.must("word", TextForm),
            at = from.must("at", MomentForm),
        )
    }

    override fun write(value: GetMySearchesSearche): Json = fieldsOf(
        "word" to TextForm.write(value.word),
        "at" to MomentForm.write(value.at),
    )
}

data class KeepMySearchesBody(
    val language: CreateDramaBodyLanguage,
    val searches: List<KeepMySearchesBodySearche>,
)

internal object KeepMySearchesBodyForm : Form<KeepMySearchesBody> {
    override fun read(json: Json): KeepMySearchesBody {
        val from = json.fields()
        return KeepMySearchesBody(
            language = from.must("language", CreateDramaBodyLanguageForm),
            searches = from.must("searches", ListForm(KeepMySearchesBodySearcheForm)),
        )
    }

    override fun write(value: KeepMySearchesBody): Json = fieldsOf(
        "language" to CreateDramaBodyLanguageForm.write(value.language),
        "searches" to ListForm(KeepMySearchesBodySearcheForm).write(value.searches),
    )
}

data class KeepMySearchesBodySearche(
    val word: String,
    val ago: Long,
    val empty: Boolean,
)

internal object KeepMySearchesBodySearcheForm : Form<KeepMySearchesBodySearche> {
    override fun read(json: Json): KeepMySearchesBodySearche {
        val from = json.fields()
        return KeepMySearchesBodySearche(
            word = from.must("word", TextForm),
            ago = from.must("ago", WholeForm),
            empty = from.must("empty", FlagForm),
        )
    }

    override fun write(value: KeepMySearchesBodySearche): Json = fieldsOf(
        "word" to TextForm.write(value.word),
        "ago" to WholeForm.write(value.ago),
        "empty" to FlagForm.write(value.empty),
    )
}

sealed interface ClearMySearchesBody

data class ClearMySearchesBodyWord(
    val word: String,
) : ClearMySearchesBody

internal object ClearMySearchesBodyWordForm : Form<ClearMySearchesBodyWord> {
    override fun read(json: Json): ClearMySearchesBodyWord {
        val from = json.fields()
        return ClearMySearchesBodyWord(
            word = from.must("word", TextForm),
        )
    }

    override fun write(value: ClearMySearchesBodyWord): Json = fieldsOf(
        "word" to TextForm.write(value.word),
    )
}

data class ClearMySearchesBodyRange(
    val range: ClearHistorySpan,
    val watched: Boolean? = null,
) : ClearMySearchesBody

internal object ClearMySearchesBodyRangeForm : Form<ClearMySearchesBodyRange> {
    override fun read(json: Json): ClearMySearchesBodyRange {
        val from = json.fields()
        return ClearMySearchesBodyRange(
            range = from.must("range", ClearHistorySpanForm),
            watched = from.may("watched", FlagForm),
        )
    }

    override fun write(value: ClearMySearchesBodyRange): Json = fieldsOf(
        "range" to ClearHistorySpanForm.write(value.range),
        "watched" to value.watched?.let { FlagForm.write(it) },
    )
}

internal object ClearMySearchesBodyForm : Form<ClearMySearchesBody> {
    override fun read(json: Json): ClearMySearchesBody {
        val from = json.fields()
        return when {
            "word" in from -> ClearMySearchesBodyWordForm.read(json)
            "range" in from -> ClearMySearchesBodyRangeForm.read(json)
            else -> throw Unreadable("no option of the list")
        }
    }

    override fun write(value: ClearMySearchesBody): Json = when (value) {
        is ClearMySearchesBodyWord -> ClearMySearchesBodyWordForm.write(value)
        is ClearMySearchesBodyRange -> ClearMySearchesBodyRangeForm.write(value)
    }
}

data class SetMySearchesBody(
    val paused: Boolean? = null,
    val months: Given<SetMySearchesBodyMonths?>? = null,
)

internal object SetMySearchesBodyForm : Form<SetMySearchesBody> {
    override fun read(json: Json): SetMySearchesBody {
        val from = json.fields()
        return SetMySearchesBody(
            paused = from.may("paused", FlagForm),
            months = from.given("months", MaybeForm(SetMySearchesBodyMonthsForm)),
        )
    }

    override fun write(value: SetMySearchesBody): Json = fieldsOf(
        "paused" to value.paused?.let { FlagForm.write(it) },
        "months" to value.months?.let { MaybeForm(SetMySearchesBodyMonthsForm).write(it.value) },
    )
}

enum class SetMySearchesBodyMonths(override val text: String) : Word {
    N3("3"),
    N18("18"),
    N36("36"),
}

internal object SetMySearchesBodyMonthsForm : Form<SetMySearchesBodyMonths> by CountForm(SetMySearchesBodyMonths.entries)

data class TakeOutWordBody(
    val text: String,
    val reason: TakeOutWordBodyReason,
)

internal object TakeOutWordBodyForm : Form<TakeOutWordBody> {
    override fun read(json: Json): TakeOutWordBody {
        val from = json.fields()
        return TakeOutWordBody(
            text = from.must("text", TextForm),
            reason = from.must("reason", TakeOutWordBodyReasonForm),
        )
    }

    override fun write(value: TakeOutWordBody): Json = fieldsOf(
        "text" to TextForm.write(value.text),
        "reason" to TakeOutWordBodyReasonForm.write(value.reason),
    )
}

enum class TakeOutWordBodyReason(override val text: String) : Word {
    PRIVATE_PERSON("private_person"),
    HURTS("hurts"),
    MISLEADS("misleads"),
    COURT_ORDER("court_order"),
}

internal object TakeOutWordBodyReasonForm : Form<TakeOutWordBodyReason> by WordForm(TakeOutWordBodyReason.entries)

data class TakeOutWordAnswer(
    val id: String,
)

internal object TakeOutWordAnswerForm : Form<TakeOutWordAnswer> {
    override fun read(json: Json): TakeOutWordAnswer {
        val from = json.fields()
        return TakeOutWordAnswer(
            id = from.must("id", TextForm),
        )
    }

    override fun write(value: TakeOutWordAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
    )
}

data class PutMarkBody(
    val alerts: PutMarkBodyAlerts? = null,
)

internal object PutMarkBodyForm : Form<PutMarkBody> {
    override fun read(json: Json): PutMarkBody {
        val from = json.fields()
        return PutMarkBody(
            alerts = from.may("alerts", PutMarkBodyAlertsForm),
        )
    }

    override fun write(value: PutMarkBody): Json = fieldsOf(
        "alerts" to value.alerts?.let { PutMarkBodyAlertsForm.write(it) },
    )
}

enum class PutMarkBodyAlerts(override val text: String) : Word {
    ALL("all"),
    SOME("some"),
    NONE("none"),
}

internal object PutMarkBodyAlertsForm : Form<PutMarkBodyAlerts> by WordForm(PutMarkBodyAlerts.entries)

data class PutMarkAnswer(
    val on: Boolean,
)

internal object PutMarkAnswerForm : Form<PutMarkAnswer> {
    override fun read(json: Json): PutMarkAnswer {
        val from = json.fields()
        return PutMarkAnswer(
            on = from.must("on", FlagForm),
        )
    }

    override fun write(value: PutMarkAnswer): Json = fieldsOf(
        "on" to FlagForm.write(value.on),
    )
}

data class MyReactionsAnswer(
    val items: List<MyReactionsItem>,
)

internal object MyReactionsAnswerForm : Form<MyReactionsAnswer> {
    override fun read(json: Json): MyReactionsAnswer {
        val from = json.fields()
        return MyReactionsAnswer(
            items = from.must("items", ListForm(MyReactionsItemForm)),
        )
    }

    override fun write(value: MyReactionsAnswer): Json = fieldsOf(
        "items" to ListForm(MyReactionsItemForm).write(value.items),
    )
}

data class MyReactionsItem(
    val id: String,
    val like: Boolean,
    val save: Boolean,
    val follow: Boolean,
    val alerts: String?,
)

internal object MyReactionsItemForm : Form<MyReactionsItem> {
    override fun read(json: Json): MyReactionsItem {
        val from = json.fields()
        return MyReactionsItem(
            id = from.must("id", TextForm),
            like = from.must("like", FlagForm),
            save = from.must("save", FlagForm),
            follow = from.must("follow", FlagForm),
            alerts = from.must("alerts", MaybeForm(TextForm)),
        )
    }

    override fun write(value: MyReactionsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "like" to FlagForm.write(value.like),
        "save" to FlagForm.write(value.save),
        "follow" to FlagForm.write(value.follow),
        "alerts" to MaybeForm(TextForm).write(value.alerts),
    )
}

data class MyFollowsAnswer(
    val items: List<MyFollowsItem>,
    val next: String?,
)

internal object MyFollowsAnswerForm : Form<MyFollowsAnswer> {
    override fun read(json: Json): MyFollowsAnswer {
        val from = json.fields()
        return MyFollowsAnswer(
            items = from.must("items", ListForm(MyFollowsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: MyFollowsAnswer): Json = fieldsOf(
        "items" to ListForm(MyFollowsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class MyFollowsItem(
    val id: String,
    val kind: String?,
    val name: String?,
    val alerts: MyFollowsItemAlerts,
    val gone: Boolean,
)

internal object MyFollowsItemForm : Form<MyFollowsItem> {
    override fun read(json: Json): MyFollowsItem {
        val from = json.fields()
        return MyFollowsItem(
            id = from.must("id", TextForm),
            kind = from.must("kind", MaybeForm(TextForm)),
            name = from.must("name", MaybeForm(TextForm)),
            alerts = from.must("alerts", MyFollowsItemAlertsForm),
            gone = from.must("gone", FlagForm),
        )
    }

    override fun write(value: MyFollowsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "kind" to MaybeForm(TextForm).write(value.kind),
        "name" to MaybeForm(TextForm).write(value.name),
        "alerts" to MyFollowsItemAlertsForm.write(value.alerts),
        "gone" to FlagForm.write(value.gone),
    )
}

enum class MyFollowsItemAlerts(override val text: String) : Word {
    ALL("all"),
    SOME("some"),
    NONE("none"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object MyFollowsItemAlertsForm : Form<MyFollowsItemAlerts> by WordForm(MyFollowsItemAlerts.entries, MyFollowsItemAlerts.UNKNOWN)

data class PublicCountsAnswer(
    val items: List<PublicCountsItem>,
    val asOf: String?,
)

internal object PublicCountsAnswerForm : Form<PublicCountsAnswer> {
    override fun read(json: Json): PublicCountsAnswer {
        val from = json.fields()
        return PublicCountsAnswer(
            items = from.must("items", ListForm(PublicCountsItemForm)),
            asOf = from.must("as_of", MaybeForm(TextForm)),
        )
    }

    override fun write(value: PublicCountsAnswer): Json = fieldsOf(
        "items" to ListForm(PublicCountsItemForm).write(value.items),
        "as_of" to MaybeForm(TextForm).write(value.asOf),
    )
}

data class PublicCountsItem(
    val id: String,
    val likes: Long,
    val saves: Long,
    val follows: Long,
    val shares: Long,
    val comments: Long,
)

internal object PublicCountsItemForm : Form<PublicCountsItem> {
    override fun read(json: Json): PublicCountsItem {
        val from = json.fields()
        return PublicCountsItem(
            id = from.must("id", TextForm),
            likes = from.must("likes", WholeForm),
            saves = from.must("saves", WholeForm),
            follows = from.must("follows", WholeForm),
            shares = from.must("shares", WholeForm),
            comments = from.must("comments", WholeForm),
        )
    }

    override fun write(value: PublicCountsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "likes" to WholeForm.write(value.likes),
        "saves" to WholeForm.write(value.saves),
        "follows" to WholeForm.write(value.follows),
        "shares" to WholeForm.write(value.shares),
        "comments" to WholeForm.write(value.comments),
    )
}

data class MyListAnswer(
    val items: List<MyListItem>,
    val next: String?,
)

internal object MyListAnswerForm : Form<MyListAnswer> {
    override fun read(json: Json): MyListAnswer {
        val from = json.fields()
        return MyListAnswer(
            items = from.must("items", ListForm(MyListItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: MyListAnswer): Json = fieldsOf(
        "items" to ListForm(MyListItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class MyListItem(
    val itemId: String,
    val dramaId: String,
    val episode: OpenShareCodeEpisode?,
    val gone: MyListItemGone?,
    val accessKept: Boolean,
    val title: String?,
    val language: String?,
    val rating: String?,
    val completed: Boolean?,
    val channelId: String?,
    val channel: String?,
    val cover: GetPublicChannelDramaCover?,
    val new: Boolean,
)

internal object MyListItemForm : Form<MyListItem> {
    override fun read(json: Json): MyListItem {
        val from = json.fields()
        return MyListItem(
            itemId = from.must("item_id", TextForm),
            dramaId = from.must("drama_id", TextForm),
            episode = from.must("episode", MaybeForm(OpenShareCodeEpisodeForm)),
            gone = from.must("gone", MaybeForm(MyListItemGoneForm)),
            accessKept = from.must("access_kept", FlagForm),
            title = from.must("title", MaybeForm(TextForm)),
            language = from.must("language", MaybeForm(TextForm)),
            rating = from.must("rating", MaybeForm(TextForm)),
            completed = from.must("completed", MaybeForm(FlagForm)),
            channelId = from.must("channel_id", MaybeForm(TextForm)),
            channel = from.must("channel", MaybeForm(TextForm)),
            cover = from.must("cover", MaybeForm(GetPublicChannelDramaCoverForm)),
            new = from.must("new", FlagForm),
        )
    }

    override fun write(value: MyListItem): Json = fieldsOf(
        "item_id" to TextForm.write(value.itemId),
        "drama_id" to TextForm.write(value.dramaId),
        "episode" to MaybeForm(OpenShareCodeEpisodeForm).write(value.episode),
        "gone" to MaybeForm(MyListItemGoneForm).write(value.gone),
        "access_kept" to FlagForm.write(value.accessKept),
        "title" to MaybeForm(TextForm).write(value.title),
        "language" to MaybeForm(TextForm).write(value.language),
        "rating" to MaybeForm(TextForm).write(value.rating),
        "completed" to MaybeForm(FlagForm).write(value.completed),
        "channel_id" to MaybeForm(TextForm).write(value.channelId),
        "channel" to MaybeForm(TextForm).write(value.channel),
        "cover" to MaybeForm(GetPublicChannelDramaCoverForm).write(value.cover),
        "new" to FlagForm.write(value.new),
    )
}

enum class MyListItemGone(override val text: String) : Word {
    CREATOR("creator"),
    RULES("rules"),
    LEGAL("legal"),
    UNAVAILABLE("unavailable"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object MyListItemGoneForm : Form<MyListItemGone> by WordForm(MyListItemGone.entries, MyListItemGone.UNKNOWN)

data class PlaceInMyListBody(
    val after: String?,
)

internal object PlaceInMyListBodyForm : Form<PlaceInMyListBody> {
    override fun read(json: Json): PlaceInMyListBody {
        val from = json.fields()
        return PlaceInMyListBody(
            after = from.must("after", MaybeForm(TextForm)),
        )
    }

    override fun write(value: PlaceInMyListBody): Json = fieldsOf(
        "after" to MaybeForm(TextForm).write(value.after),
    )
}

data class ClearMyListBody(
    val what: ClearMyListBodyWhat,
)

internal object ClearMyListBodyForm : Form<ClearMyListBody> {
    override fun read(json: Json): ClearMyListBody {
        val from = json.fields()
        return ClearMyListBody(
            what = from.must("what", ClearMyListBodyWhatForm),
        )
    }

    override fun write(value: ClearMyListBody): Json = fieldsOf(
        "what" to ClearMyListBodyWhatForm.write(value.what),
    )
}

enum class ClearMyListBodyWhat(override val text: String) : Word {
    FINISHED("finished"),
    GONE("gone"),
}

internal object ClearMyListBodyWhatForm : Form<ClearMyListBodyWhat> by WordForm(ClearMyListBodyWhat.entries)

data class ClearMyListAnswer(
    val undo: Long,
)

internal object ClearMyListAnswerForm : Form<ClearMyListAnswer> {
    override fun read(json: Json): ClearMyListAnswer {
        val from = json.fields()
        return ClearMyListAnswer(
            undo = from.must("undo", WholeForm),
        )
    }

    override fun write(value: ClearMyListAnswer): Json = fieldsOf(
        "undo" to WholeForm.write(value.undo),
    )
}

data class UndoMyListAnswer(
    val back: Long,
)

internal object UndoMyListAnswerForm : Form<UndoMyListAnswer> {
    override fun read(json: Json): UndoMyListAnswer {
        val from = json.fields()
        return UndoMyListAnswer(
            back = from.must("back", WholeForm),
        )
    }

    override fun write(value: UndoMyListAnswer): Json = fieldsOf(
        "back" to WholeForm.write(value.back),
    )
}

data class MyPlaylistsAnswer(
    val items: List<MyPlaylistsItem>,
)

internal object MyPlaylistsAnswerForm : Form<MyPlaylistsAnswer> {
    override fun read(json: Json): MyPlaylistsAnswer {
        val from = json.fields()
        return MyPlaylistsAnswer(
            items = from.must("items", ListForm(MyPlaylistsItemForm)),
        )
    }

    override fun write(value: MyPlaylistsAnswer): Json = fieldsOf(
        "items" to ListForm(MyPlaylistsItemForm).write(value.items),
    )
}

data class MyPlaylistsItem(
    val id: String,
    val title: String,
    val description: String,
    val visibility: MyPlaylistsItemVisibility,
    val code: String,
    val revision: Long,
    val size: Long,
    val covers: List<GetPublicChannelDramaCover>,
) {
    override fun toString(): String = "MyPlaylistsItem"
}

internal object MyPlaylistsItemForm : Form<MyPlaylistsItem> {
    override fun read(json: Json): MyPlaylistsItem {
        val from = json.fields()
        return MyPlaylistsItem(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            description = from.must("description", TextForm),
            visibility = from.must("visibility", MyPlaylistsItemVisibilityForm),
            code = from.must("code", TextForm),
            revision = from.must("revision", WholeForm),
            size = from.must("size", WholeForm),
            covers = from.must("covers", ListForm(GetPublicChannelDramaCoverForm)),
        )
    }

    override fun write(value: MyPlaylistsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "description" to TextForm.write(value.description),
        "visibility" to MyPlaylistsItemVisibilityForm.write(value.visibility),
        "code" to TextForm.write(value.code),
        "revision" to WholeForm.write(value.revision),
        "size" to WholeForm.write(value.size),
        "covers" to ListForm(GetPublicChannelDramaCoverForm).write(value.covers),
    )
}

enum class MyPlaylistsItemVisibility(override val text: String) : Word {
    PUBLIC("public"),
    UNLISTED("unlisted"),
    PRIVATE("private"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object MyPlaylistsItemVisibilityForm : Form<MyPlaylistsItemVisibility> by WordForm(MyPlaylistsItemVisibility.entries, MyPlaylistsItemVisibility.UNKNOWN)

data class SavePlaylistBody(
    val title: String,
    val description: String? = null,
    val visibility: SavePlaylistBodyVisibility,
)

internal object SavePlaylistBodyForm : Form<SavePlaylistBody> {
    override fun read(json: Json): SavePlaylistBody {
        val from = json.fields()
        return SavePlaylistBody(
            title = from.must("title", TextForm),
            description = from.may("description", TextForm),
            visibility = from.must("visibility", SavePlaylistBodyVisibilityForm),
        )
    }

    override fun write(value: SavePlaylistBody): Json = fieldsOf(
        "title" to TextForm.write(value.title),
        "description" to value.description?.let { TextForm.write(it) },
        "visibility" to SavePlaylistBodyVisibilityForm.write(value.visibility),
    )
}

enum class SavePlaylistBodyVisibility(override val text: String) : Word {
    PUBLIC("public"),
    UNLISTED("unlisted"),
    PRIVATE("private"),
}

internal object SavePlaylistBodyVisibilityForm : Form<SavePlaylistBodyVisibility> by WordForm(SavePlaylistBodyVisibility.entries)

data class SavePlaylistAnswer(
    val id: String,
    val title: String,
    val description: String,
    val visibility: MyPlaylistsItemVisibility,
    val code: String,
    val revision: Long,
) {
    override fun toString(): String = "SavePlaylistAnswer"
}

internal object SavePlaylistAnswerForm : Form<SavePlaylistAnswer> {
    override fun read(json: Json): SavePlaylistAnswer {
        val from = json.fields()
        return SavePlaylistAnswer(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            description = from.must("description", TextForm),
            visibility = from.must("visibility", MyPlaylistsItemVisibilityForm),
            code = from.must("code", TextForm),
            revision = from.must("revision", WholeForm),
        )
    }

    override fun write(value: SavePlaylistAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "description" to TextForm.write(value.description),
        "visibility" to MyPlaylistsItemVisibilityForm.write(value.visibility),
        "code" to TextForm.write(value.code),
        "revision" to WholeForm.write(value.revision),
    )
}

data class PlaylistItemsAnswer(
    val title: String,
    val description: String,
    val visibility: MyPlaylistsItemVisibility,
    val code: String,
    val revision: Long,
    val size: Long? = null,
    val covers: List<GetPublicChannelDramaCover>? = null,
    val away: Long? = null,
    val durationMs: Long? = null,
    val items: List<PlaylistItemsItem>,
    val next: String?,
) {
    override fun toString(): String = "PlaylistItemsAnswer"
}

internal object PlaylistItemsAnswerForm : Form<PlaylistItemsAnswer> {
    override fun read(json: Json): PlaylistItemsAnswer {
        val from = json.fields()
        return PlaylistItemsAnswer(
            title = from.must("title", TextForm),
            description = from.must("description", TextForm),
            visibility = from.must("visibility", MyPlaylistsItemVisibilityForm),
            code = from.must("code", TextForm),
            revision = from.must("revision", WholeForm),
            size = from.may("size", WholeForm),
            covers = from.may("covers", ListForm(GetPublicChannelDramaCoverForm)),
            away = from.may("away", WholeForm),
            durationMs = from.may("duration_ms", WholeForm),
            items = from.must("items", ListForm(PlaylistItemsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: PlaylistItemsAnswer): Json = fieldsOf(
        "title" to TextForm.write(value.title),
        "description" to TextForm.write(value.description),
        "visibility" to MyPlaylistsItemVisibilityForm.write(value.visibility),
        "code" to TextForm.write(value.code),
        "revision" to WholeForm.write(value.revision),
        "size" to value.size?.let { WholeForm.write(it) },
        "covers" to value.covers?.let { ListForm(GetPublicChannelDramaCoverForm).write(it) },
        "away" to value.away?.let { WholeForm.write(it) },
        "duration_ms" to value.durationMs?.let { WholeForm.write(it) },
        "items" to ListForm(PlaylistItemsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class PlaylistItemsItem(
    val itemId: String,
    val dramaId: String,
    val episode: OpenShareCodeEpisode?,
    val gone: MyListItemGone?,
    val accessKept: Boolean,
    val title: String?,
    val language: String?,
    val rating: String?,
    val completed: Boolean?,
    val channelId: String?,
    val channel: String?,
    val cover: GetPublicChannelDramaCover?,
)

internal object PlaylistItemsItemForm : Form<PlaylistItemsItem> {
    override fun read(json: Json): PlaylistItemsItem {
        val from = json.fields()
        return PlaylistItemsItem(
            itemId = from.must("item_id", TextForm),
            dramaId = from.must("drama_id", TextForm),
            episode = from.must("episode", MaybeForm(OpenShareCodeEpisodeForm)),
            gone = from.must("gone", MaybeForm(MyListItemGoneForm)),
            accessKept = from.must("access_kept", FlagForm),
            title = from.must("title", MaybeForm(TextForm)),
            language = from.must("language", MaybeForm(TextForm)),
            rating = from.must("rating", MaybeForm(TextForm)),
            completed = from.must("completed", MaybeForm(FlagForm)),
            channelId = from.must("channel_id", MaybeForm(TextForm)),
            channel = from.must("channel", MaybeForm(TextForm)),
            cover = from.must("cover", MaybeForm(GetPublicChannelDramaCoverForm)),
        )
    }

    override fun write(value: PlaylistItemsItem): Json = fieldsOf(
        "item_id" to TextForm.write(value.itemId),
        "drama_id" to TextForm.write(value.dramaId),
        "episode" to MaybeForm(OpenShareCodeEpisodeForm).write(value.episode),
        "gone" to MaybeForm(MyListItemGoneForm).write(value.gone),
        "access_kept" to FlagForm.write(value.accessKept),
        "title" to MaybeForm(TextForm).write(value.title),
        "language" to MaybeForm(TextForm).write(value.language),
        "rating" to MaybeForm(TextForm).write(value.rating),
        "completed" to MaybeForm(FlagForm).write(value.completed),
        "channel_id" to MaybeForm(TextForm).write(value.channelId),
        "channel" to MaybeForm(TextForm).write(value.channel),
        "cover" to MaybeForm(GetPublicChannelDramaCoverForm).write(value.cover),
    )
}

data class AddPlaylistItemAnswer(
    val on: Boolean,
    val revision: Long,
)

internal object AddPlaylistItemAnswerForm : Form<AddPlaylistItemAnswer> {
    override fun read(json: Json): AddPlaylistItemAnswer {
        val from = json.fields()
        return AddPlaylistItemAnswer(
            on = from.must("on", FlagForm),
            revision = from.must("revision", WholeForm),
        )
    }

    override fun write(value: AddPlaylistItemAnswer): Json = fieldsOf(
        "on" to FlagForm.write(value.on),
        "revision" to WholeForm.write(value.revision),
    )
}

data class PublicPlaylistAnswer(
    val by: GetPublicDramaChannel,
    val title: String,
    val description: String,
    val size: Long? = null,
    val covers: List<GetPublicChannelDramaCover>? = null,
    val away: Long? = null,
    val durationMs: Long? = null,
    val items: List<PlaylistItemsItem>,
    val next: String?,
)

internal object PublicPlaylistAnswerForm : Form<PublicPlaylistAnswer> {
    override fun read(json: Json): PublicPlaylistAnswer {
        val from = json.fields()
        return PublicPlaylistAnswer(
            by = from.must("by", GetPublicDramaChannelForm),
            title = from.must("title", TextForm),
            description = from.must("description", TextForm),
            size = from.may("size", WholeForm),
            covers = from.may("covers", ListForm(GetPublicChannelDramaCoverForm)),
            away = from.may("away", WholeForm),
            durationMs = from.may("duration_ms", WholeForm),
            items = from.must("items", ListForm(PlaylistItemsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: PublicPlaylistAnswer): Json = fieldsOf(
        "by" to GetPublicDramaChannelForm.write(value.by),
        "title" to TextForm.write(value.title),
        "description" to TextForm.write(value.description),
        "size" to value.size?.let { WholeForm.write(it) },
        "covers" to value.covers?.let { ListForm(GetPublicChannelDramaCoverForm).write(it) },
        "away" to value.away?.let { WholeForm.write(it) },
        "duration_ms" to value.durationMs?.let { WholeForm.write(it) },
        "items" to ListForm(PlaylistItemsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class ChannelPlaylistsAnswer(
    val items: List<ChannelPlaylistsItem>,
)

internal object ChannelPlaylistsAnswerForm : Form<ChannelPlaylistsAnswer> {
    override fun read(json: Json): ChannelPlaylistsAnswer {
        val from = json.fields()
        return ChannelPlaylistsAnswer(
            items = from.must("items", ListForm(ChannelPlaylistsItemForm)),
        )
    }

    override fun write(value: ChannelPlaylistsAnswer): Json = fieldsOf(
        "items" to ListForm(ChannelPlaylistsItemForm).write(value.items),
    )
}

data class ChannelPlaylistsItem(
    val title: String,
    val code: String,
    val size: Long,
    val covers: List<GetPublicChannelDramaCover>,
) {
    override fun toString(): String = "ChannelPlaylistsItem"
}

internal object ChannelPlaylistsItemForm : Form<ChannelPlaylistsItem> {
    override fun read(json: Json): ChannelPlaylistsItem {
        val from = json.fields()
        return ChannelPlaylistsItem(
            title = from.must("title", TextForm),
            code = from.must("code", TextForm),
            size = from.must("size", WholeForm),
            covers = from.must("covers", ListForm(GetPublicChannelDramaCoverForm)),
        )
    }

    override fun write(value: ChannelPlaylistsItem): Json = fieldsOf(
        "title" to TextForm.write(value.title),
        "code" to TextForm.write(value.code),
        "size" to WholeForm.write(value.size),
        "covers" to ListForm(GetPublicChannelDramaCoverForm).write(value.covers),
    )
}

data class EpisodeCommentsAnswer(
    val open: Boolean,
    val count: Long,
    val items: List<EpisodeCommentsItem>,
    val next: String?,
)

internal object EpisodeCommentsAnswerForm : Form<EpisodeCommentsAnswer> {
    override fun read(json: Json): EpisodeCommentsAnswer {
        val from = json.fields()
        return EpisodeCommentsAnswer(
            open = from.must("open", FlagForm),
            count = from.must("count", WholeForm),
            items = from.must("items", ListForm(EpisodeCommentsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: EpisodeCommentsAnswer): Json = fieldsOf(
        "open" to FlagForm.write(value.open),
        "count" to WholeForm.write(value.count),
        "items" to ListForm(EpisodeCommentsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class EpisodeCommentsItem(
    val id: String,
    val deleted: Boolean,
    val text: String,
    val by: EpisodeCommentsItemBy?,
    val creator: Boolean,
    val likes: Long,
    val replies: Long,
    val pinned: Boolean,
    val hearted: Boolean,
    val edited: Boolean,
    val createdAt: String,
)

internal object EpisodeCommentsItemForm : Form<EpisodeCommentsItem> {
    override fun read(json: Json): EpisodeCommentsItem {
        val from = json.fields()
        return EpisodeCommentsItem(
            id = from.must("id", TextForm),
            deleted = from.must("deleted", FlagForm),
            text = from.must("text", TextForm),
            by = from.must("by", MaybeForm(EpisodeCommentsItemByForm)),
            creator = from.must("creator", FlagForm),
            likes = from.must("likes", WholeForm),
            replies = from.must("replies", WholeForm),
            pinned = from.must("pinned", FlagForm),
            hearted = from.must("hearted", FlagForm),
            edited = from.must("edited", FlagForm),
            createdAt = from.must("created_at", TextForm),
        )
    }

    override fun write(value: EpisodeCommentsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "deleted" to FlagForm.write(value.deleted),
        "text" to TextForm.write(value.text),
        "by" to MaybeForm(EpisodeCommentsItemByForm).write(value.by),
        "creator" to FlagForm.write(value.creator),
        "likes" to WholeForm.write(value.likes),
        "replies" to WholeForm.write(value.replies),
        "pinned" to FlagForm.write(value.pinned),
        "hearted" to FlagForm.write(value.hearted),
        "edited" to FlagForm.write(value.edited),
        "created_at" to TextForm.write(value.createdAt),
    )
}

data class EpisodeCommentsItemBy(
    val name: String? = null,
    val handle: Given<String?>? = null,
)

internal object EpisodeCommentsItemByForm : Form<EpisodeCommentsItemBy> {
    override fun read(json: Json): EpisodeCommentsItemBy {
        val from = json.fields()
        return EpisodeCommentsItemBy(
            name = from.may("name", TextForm),
            handle = from.given("handle", MaybeForm(TextForm)),
        )
    }

    override fun write(value: EpisodeCommentsItemBy): Json = fieldsOf(
        "name" to value.name?.let { TextForm.write(it) },
        "handle" to value.handle?.let { MaybeForm(TextForm).write(it.value) },
    )
}

data class OneCommentAnswer(
    val episodeId: String,
    val dramaId: String,
    val comment: EpisodeCommentsItem,
    val reply: EpisodeCommentsItem?,
)

internal object OneCommentAnswerForm : Form<OneCommentAnswer> {
    override fun read(json: Json): OneCommentAnswer {
        val from = json.fields()
        return OneCommentAnswer(
            episodeId = from.must("episode_id", TextForm),
            dramaId = from.must("drama_id", TextForm),
            comment = from.must("comment", EpisodeCommentsItemForm),
            reply = from.must("reply", MaybeForm(EpisodeCommentsItemForm)),
        )
    }

    override fun write(value: OneCommentAnswer): Json = fieldsOf(
        "episode_id" to TextForm.write(value.episodeId),
        "drama_id" to TextForm.write(value.dramaId),
        "comment" to EpisodeCommentsItemForm.write(value.comment),
        "reply" to MaybeForm(EpisodeCommentsItemForm).write(value.reply),
    )
}

data class CommentRepliesAnswer(
    val items: List<EpisodeCommentsItem>,
    val next: String?,
)

internal object CommentRepliesAnswerForm : Form<CommentRepliesAnswer> {
    override fun read(json: Json): CommentRepliesAnswer {
        val from = json.fields()
        return CommentRepliesAnswer(
            items = from.must("items", ListForm(EpisodeCommentsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: CommentRepliesAnswer): Json = fieldsOf(
        "items" to ListForm(EpisodeCommentsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class PostCommentBody(
    val id: String,
    val text: String,
    val parentId: String? = null,
)

internal object PostCommentBodyForm : Form<PostCommentBody> {
    override fun read(json: Json): PostCommentBody {
        val from = json.fields()
        return PostCommentBody(
            id = from.must("id", TextForm),
            text = from.must("text", TextForm),
            parentId = from.may("parent_id", TextForm),
        )
    }

    override fun write(value: PostCommentBody): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "text" to TextForm.write(value.text),
        "parent_id" to value.parentId?.let { TextForm.write(it) },
    )
}

data class PostCommentAnswer(
    val id: String,
    val parentId: String?,
    val text: String,
    val edited: Boolean,
    val createdAt: String,
)

internal object PostCommentAnswerForm : Form<PostCommentAnswer> {
    override fun read(json: Json): PostCommentAnswer {
        val from = json.fields()
        return PostCommentAnswer(
            id = from.must("id", TextForm),
            parentId = from.must("parent_id", MaybeForm(TextForm)),
            text = from.must("text", TextForm),
            edited = from.must("edited", FlagForm),
            createdAt = from.must("created_at", TextForm),
        )
    }

    override fun write(value: PostCommentAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "parent_id" to MaybeForm(TextForm).write(value.parentId),
        "text" to TextForm.write(value.text),
        "edited" to FlagForm.write(value.edited),
        "created_at" to TextForm.write(value.createdAt),
    )
}

data class MyCommentsAnswer(
    val items: List<PostCommentAnswer>,
    val liked: List<String>,
    val blocked: List<String>,
)

internal object MyCommentsAnswerForm : Form<MyCommentsAnswer> {
    override fun read(json: Json): MyCommentsAnswer {
        val from = json.fields()
        return MyCommentsAnswer(
            items = from.must("items", ListForm(PostCommentAnswerForm)),
            liked = from.must("liked", ListForm(TextForm)),
            blocked = from.must("blocked", ListForm(TextForm)),
        )
    }

    override fun write(value: MyCommentsAnswer): Json = fieldsOf(
        "items" to ListForm(PostCommentAnswerForm).write(value.items),
        "liked" to ListForm(TextForm).write(value.liked),
        "blocked" to ListForm(TextForm).write(value.blocked),
    )
}

data class EditCommentBody(
    val text: String,
)

internal object EditCommentBodyForm : Form<EditCommentBody> {
    override fun read(json: Json): EditCommentBody {
        val from = json.fields()
        return EditCommentBody(
            text = from.must("text", TextForm),
        )
    }

    override fun write(value: EditCommentBody): Json = fieldsOf(
        "text" to TextForm.write(value.text),
    )
}

data class MyBlocksAnswer(
    val items: List<MyBlocksItem>,
)

internal object MyBlocksAnswerForm : Form<MyBlocksAnswer> {
    override fun read(json: Json): MyBlocksAnswer {
        val from = json.fields()
        return MyBlocksAnswer(
            items = from.must("items", ListForm(MyBlocksItemForm)),
        )
    }

    override fun write(value: MyBlocksAnswer): Json = fieldsOf(
        "items" to ListForm(MyBlocksItemForm).write(value.items),
    )
}

data class MyBlocksItem(
    val id: String,
    val name: String?,
    val channel: String?,
    val createdAt: String,
)

internal object MyBlocksItemForm : Form<MyBlocksItem> {
    override fun read(json: Json): MyBlocksItem {
        val from = json.fields()
        return MyBlocksItem(
            id = from.must("id", TextForm),
            name = from.must("name", MaybeForm(TextForm)),
            channel = from.must("channel", MaybeForm(TextForm)),
            createdAt = from.must("created_at", TextForm),
        )
    }

    override fun write(value: MyBlocksItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "name" to MaybeForm(TextForm).write(value.name),
        "channel" to MaybeForm(TextForm).write(value.channel),
        "created_at" to TextForm.write(value.createdAt),
    )
}

data class WaitingCommentsAnswer(
    val items: List<WaitingCommentsItem>,
    val next: String?,
    val readAt: String,
)

internal object WaitingCommentsAnswerForm : Form<WaitingCommentsAnswer> {
    override fun read(json: Json): WaitingCommentsAnswer {
        val from = json.fields()
        return WaitingCommentsAnswer(
            items = from.must("items", ListForm(WaitingCommentsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
            readAt = from.must("read_at", TextForm),
        )
    }

    override fun write(value: WaitingCommentsAnswer): Json = fieldsOf(
        "items" to ListForm(WaitingCommentsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
        "read_at" to TextForm.write(value.readAt),
    )
}

data class WaitingCommentsItem(
    val id: String,
    val dramaId: String,
    val episodeId: String,
    val parentId: String?,
    val text: String,
    val reason: String?,
    val by: String?,
    val createdAt: String,
)

internal object WaitingCommentsItemForm : Form<WaitingCommentsItem> {
    override fun read(json: Json): WaitingCommentsItem {
        val from = json.fields()
        return WaitingCommentsItem(
            id = from.must("id", TextForm),
            dramaId = from.must("drama_id", TextForm),
            episodeId = from.must("episode_id", TextForm),
            parentId = from.must("parent_id", MaybeForm(TextForm)),
            text = from.must("text", TextForm),
            reason = from.must("reason", MaybeForm(TextForm)),
            by = from.must("by", MaybeForm(TextForm)),
            createdAt = from.must("created_at", TextForm),
        )
    }

    override fun write(value: WaitingCommentsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "drama_id" to TextForm.write(value.dramaId),
        "episode_id" to TextForm.write(value.episodeId),
        "parent_id" to MaybeForm(TextForm).write(value.parentId),
        "text" to TextForm.write(value.text),
        "reason" to MaybeForm(TextForm).write(value.reason),
        "by" to MaybeForm(TextForm).write(value.by),
        "created_at" to TextForm.write(value.createdAt),
    )
}

data class SettleCommentsBody(
    val ids: List<String>,
    val show: Boolean,
    val readAt: String? = null,
)

internal object SettleCommentsBodyForm : Form<SettleCommentsBody> {
    override fun read(json: Json): SettleCommentsBody {
        val from = json.fields()
        return SettleCommentsBody(
            ids = from.must("ids", ListForm(TextForm)),
            show = from.must("show", FlagForm),
            readAt = from.may("read_at", TextForm),
        )
    }

    override fun write(value: SettleCommentsBody): Json = fieldsOf(
        "ids" to ListForm(TextForm).write(value.ids),
        "show" to FlagForm.write(value.show),
        "read_at" to value.readAt?.let { TextForm.write(it) },
    )
}

data class SettleCommentsAnswer(
    val changed: Long,
)

internal object SettleCommentsAnswerForm : Form<SettleCommentsAnswer> {
    override fun read(json: Json): SettleCommentsAnswer {
        val from = json.fields()
        return SettleCommentsAnswer(
            changed = from.must("changed", WholeForm),
        )
    }

    override fun write(value: SettleCommentsAnswer): Json = fieldsOf(
        "changed" to WholeForm.write(value.changed),
    )
}

data class OpenCommentsBody(
    val open: Boolean,
)

internal object OpenCommentsBodyForm : Form<OpenCommentsBody> {
    override fun read(json: Json): OpenCommentsBody {
        val from = json.fields()
        return OpenCommentsBody(
            open = from.must("open", FlagForm),
        )
    }

    override fun write(value: OpenCommentsBody): Json = fieldsOf(
        "open" to FlagForm.write(value.open),
    )
}

data class MyWordsAnswer(
    val words: List<String>,
)

internal object MyWordsAnswerForm : Form<MyWordsAnswer> {
    override fun read(json: Json): MyWordsAnswer {
        val from = json.fields()
        return MyWordsAnswer(
            words = from.must("words", ListForm(TextForm)),
        )
    }

    override fun write(value: MyWordsAnswer): Json = fieldsOf(
        "words" to ListForm(TextForm).write(value.words),
    )
}

data class MyInboxAnswer(
    val unread: Long,
    val items: List<MyInboxItem>,
    val next: String?,
)

internal object MyInboxAnswerForm : Form<MyInboxAnswer> {
    override fun read(json: Json): MyInboxAnswer {
        val from = json.fields()
        return MyInboxAnswer(
            unread = from.must("unread", WholeForm),
            items = from.must("items", ListForm(MyInboxItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: MyInboxAnswer): Json = fieldsOf(
        "unread" to WholeForm.write(value.unread),
        "items" to ListForm(MyInboxItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class MyInboxItem(
    val id: String,
    val kind: MyInboxItemKind,
    val commentId: String?,
    val parentId: String?,
    val episodeId: String?,
    val dramaId: String?,
    val text: String?,
    val note: String,
    val new: Boolean,
    val createdAt: String,
    val by: String?,
)

internal object MyInboxItemForm : Form<MyInboxItem> {
    override fun read(json: Json): MyInboxItem {
        val from = json.fields()
        return MyInboxItem(
            id = from.must("id", TextForm),
            kind = from.must("kind", MyInboxItemKindForm),
            commentId = from.must("comment_id", MaybeForm(TextForm)),
            parentId = from.must("parent_id", MaybeForm(TextForm)),
            episodeId = from.must("episode_id", MaybeForm(TextForm)),
            dramaId = from.must("drama_id", MaybeForm(TextForm)),
            text = from.must("text", MaybeForm(TextForm)),
            note = from.must("note", TextForm),
            new = from.must("new", FlagForm),
            createdAt = from.must("created_at", TextForm),
            by = from.must("by", MaybeForm(TextForm)),
        )
    }

    override fun write(value: MyInboxItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "kind" to MyInboxItemKindForm.write(value.kind),
        "comment_id" to MaybeForm(TextForm).write(value.commentId),
        "parent_id" to MaybeForm(TextForm).write(value.parentId),
        "episode_id" to MaybeForm(TextForm).write(value.episodeId),
        "drama_id" to MaybeForm(TextForm).write(value.dramaId),
        "text" to MaybeForm(TextForm).write(value.text),
        "note" to TextForm.write(value.note),
        "new" to FlagForm.write(value.new),
        "created_at" to TextForm.write(value.createdAt),
        "by" to MaybeForm(TextForm).write(value.by),
    )
}

enum class MyInboxItemKind(override val text: String) : Word {
    REPLY("reply"),
    MENTION("mention"),
    HEART("heart"),
    STRIKE("strike"),
    DECISION("decision"),
    HELD("held"),
    FAILED("failed"),
    QUIET("quiet"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object MyInboxItemKindForm : Form<MyInboxItemKind> by WordForm(MyInboxItemKind.entries, MyInboxItemKind.UNKNOWN)

data class MyAlertsAnswer(
    val items: List<MyAlertsItem>,
)

internal object MyAlertsAnswerForm : Form<MyAlertsAnswer> {
    override fun read(json: Json): MyAlertsAnswer {
        val from = json.fields()
        return MyAlertsAnswer(
            items = from.must("items", ListForm(MyAlertsItemForm)),
        )
    }

    override fun write(value: MyAlertsAnswer): Json = fieldsOf(
        "items" to ListForm(MyAlertsItemForm).write(value.items),
    )
}

data class MyAlertsItem(
    val dramaId: String,
    val title: String,
    val episodeId: String,
    val first: Long,
    val last: Long,
    val count: Long,
    val releasedAt: String,
    val new: Boolean,
)

internal object MyAlertsItemForm : Form<MyAlertsItem> {
    override fun read(json: Json): MyAlertsItem {
        val from = json.fields()
        return MyAlertsItem(
            dramaId = from.must("drama_id", TextForm),
            title = from.must("title", TextForm),
            episodeId = from.must("episode_id", TextForm),
            first = from.must("first", WholeForm),
            last = from.must("last", WholeForm),
            count = from.must("count", WholeForm),
            releasedAt = from.must("released_at", TextForm),
            new = from.must("new", FlagForm),
        )
    }

    override fun write(value: MyAlertsItem): Json = fieldsOf(
        "drama_id" to TextForm.write(value.dramaId),
        "title" to TextForm.write(value.title),
        "episode_id" to TextForm.write(value.episodeId),
        "first" to WholeForm.write(value.first),
        "last" to WholeForm.write(value.last),
        "count" to WholeForm.write(value.count),
        "released_at" to TextForm.write(value.releasedAt),
        "new" to FlagForm.write(value.new),
    )
}

data class KeepDeviceBody(
    val token: String,
    val zone: String,
) {
    override fun toString(): String = "KeepDeviceBody"
}

internal object KeepDeviceBodyForm : Form<KeepDeviceBody> {
    override fun read(json: Json): KeepDeviceBody {
        val from = json.fields()
        return KeepDeviceBody(
            token = from.must("token", TextForm),
            zone = from.must("zone", TextForm),
        )
    }

    override fun write(value: KeepDeviceBody): Json = fieldsOf(
        "token" to TextForm.write(value.token),
        "zone" to TextForm.write(value.zone),
    )
}

data class ShareBody(
    val target: String,
    val link: String,
)

internal object ShareBodyForm : Form<ShareBody> {
    override fun read(json: Json): ShareBody {
        val from = json.fields()
        return ShareBody(
            target = from.must("target", TextForm),
            link = from.must("link", TextForm),
        )
    }

    override fun write(value: ShareBody): Json = fieldsOf(
        "target" to TextForm.write(value.target),
        "link" to TextForm.write(value.link),
    )
}

data class ShareAnswer(
    val link: String,
)

internal object ShareAnswerForm : Form<ShareAnswer> {
    override fun read(json: Json): ShareAnswer {
        val from = json.fields()
        return ShareAnswer(
            link = from.must("link", TextForm),
        )
    }

    override fun write(value: ShareAnswer): Json = fieldsOf(
        "link" to TextForm.write(value.link),
    )
}

data class SharedLinkAnswer(
    val dramaId: String,
    val episodeId: String?,
)

internal object SharedLinkAnswerForm : Form<SharedLinkAnswer> {
    override fun read(json: Json): SharedLinkAnswer {
        val from = json.fields()
        return SharedLinkAnswer(
            dramaId = from.must("drama_id", TextForm),
            episodeId = from.must("episode_id", MaybeForm(TextForm)),
        )
    }

    override fun write(value: SharedLinkAnswer): Json = fieldsOf(
        "drama_id" to TextForm.write(value.dramaId),
        "episode_id" to MaybeForm(TextForm).write(value.episodeId),
    )
}

data class ChannelPostsAnswer(
    val items: List<ChannelPostsItem>,
    val next: String?,
)

internal object ChannelPostsAnswerForm : Form<ChannelPostsAnswer> {
    override fun read(json: Json): ChannelPostsAnswer {
        val from = json.fields()
        return ChannelPostsAnswer(
            items = from.must("items", ListForm(ChannelPostsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ChannelPostsAnswer): Json = fieldsOf(
        "items" to ListForm(ChannelPostsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class ChannelPostsItem(
    val id: String,
    val text: String,
    val drama: ChannelPostsItemDrama?,
    val choices: List<String>?,
    val closesAt: String?,
    val votes: List<Long>?,
    val publishAt: String,
    val edited: Boolean,
)

internal object ChannelPostsItemForm : Form<ChannelPostsItem> {
    override fun read(json: Json): ChannelPostsItem {
        val from = json.fields()
        return ChannelPostsItem(
            id = from.must("id", TextForm),
            text = from.must("text", TextForm),
            drama = from.must("drama", MaybeForm(ChannelPostsItemDramaForm)),
            choices = from.must("choices", MaybeForm(ListForm(TextForm))),
            closesAt = from.must("closes_at", MaybeForm(TextForm)),
            votes = from.must("votes", MaybeForm(ListForm(WholeForm))),
            publishAt = from.must("publish_at", TextForm),
            edited = from.must("edited", FlagForm),
        )
    }

    override fun write(value: ChannelPostsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "text" to TextForm.write(value.text),
        "drama" to MaybeForm(ChannelPostsItemDramaForm).write(value.drama),
        "choices" to MaybeForm(ListForm(TextForm)).write(value.choices),
        "closes_at" to MaybeForm(TextForm).write(value.closesAt),
        "votes" to MaybeForm(ListForm(WholeForm)).write(value.votes),
        "publish_at" to TextForm.write(value.publishAt),
        "edited" to FlagForm.write(value.edited),
    )
}

data class ChannelPostsItemDrama(
    val id: String? = null,
    val title: String? = null,
)

internal object ChannelPostsItemDramaForm : Form<ChannelPostsItemDrama> {
    override fun read(json: Json): ChannelPostsItemDrama {
        val from = json.fields()
        return ChannelPostsItemDrama(
            id = from.may("id", TextForm),
            title = from.may("title", TextForm),
        )
    }

    override fun write(value: ChannelPostsItemDrama): Json = fieldsOf(
        "id" to value.id?.let { TextForm.write(it) },
        "title" to value.title?.let { TextForm.write(it) },
    )
}

data class MyPostsAnswer(
    val items: List<MyPostsItem>,
    val next: String?,
)

internal object MyPostsAnswerForm : Form<MyPostsAnswer> {
    override fun read(json: Json): MyPostsAnswer {
        val from = json.fields()
        return MyPostsAnswer(
            items = from.must("items", ListForm(MyPostsItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: MyPostsAnswer): Json = fieldsOf(
        "items" to ListForm(MyPostsItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class MyPostsItem(
    val id: String,
    val text: String,
    val drama: ChannelPostsItemDrama?,
    val choices: List<String>?,
    val closesAt: String?,
    val votes: List<Long>?,
    val publishAt: String,
    val edited: Boolean,
    val state: MyPostsItemState,
    val reason: String?,
)

internal object MyPostsItemForm : Form<MyPostsItem> {
    override fun read(json: Json): MyPostsItem {
        val from = json.fields()
        return MyPostsItem(
            id = from.must("id", TextForm),
            text = from.must("text", TextForm),
            drama = from.must("drama", MaybeForm(ChannelPostsItemDramaForm)),
            choices = from.must("choices", MaybeForm(ListForm(TextForm))),
            closesAt = from.must("closes_at", MaybeForm(TextForm)),
            votes = from.must("votes", MaybeForm(ListForm(WholeForm))),
            publishAt = from.must("publish_at", TextForm),
            edited = from.must("edited", FlagForm),
            state = from.must("state", MyPostsItemStateForm),
            reason = from.must("reason", MaybeForm(TextForm)),
        )
    }

    override fun write(value: MyPostsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "text" to TextForm.write(value.text),
        "drama" to MaybeForm(ChannelPostsItemDramaForm).write(value.drama),
        "choices" to MaybeForm(ListForm(TextForm)).write(value.choices),
        "closes_at" to MaybeForm(TextForm).write(value.closesAt),
        "votes" to MaybeForm(ListForm(WholeForm)).write(value.votes),
        "publish_at" to TextForm.write(value.publishAt),
        "edited" to FlagForm.write(value.edited),
        "state" to MyPostsItemStateForm.write(value.state),
        "reason" to MaybeForm(TextForm).write(value.reason),
    )
}

enum class MyPostsItemState(override val text: String) : Word {
    SHOWN("shown"),
    HELD("held"),
    HIDDEN("hidden"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object MyPostsItemStateForm : Form<MyPostsItemState> by WordForm(MyPostsItemState.entries, MyPostsItemState.UNKNOWN)

data class SavePostBody(
    val text: String,
    val dramaId: String? = null,
    val choices: List<String>? = null,
    val closesAt: String? = null,
    val publishAt: String? = null,
)

internal object SavePostBodyForm : Form<SavePostBody> {
    override fun read(json: Json): SavePostBody {
        val from = json.fields()
        return SavePostBody(
            text = from.must("text", TextForm),
            dramaId = from.may("drama_id", TextForm),
            choices = from.may("choices", ListForm(TextForm)),
            closesAt = from.may("closes_at", TextForm),
            publishAt = from.may("publish_at", TextForm),
        )
    }

    override fun write(value: SavePostBody): Json = fieldsOf(
        "text" to TextForm.write(value.text),
        "drama_id" to value.dramaId?.let { TextForm.write(it) },
        "choices" to value.choices?.let { ListForm(TextForm).write(it) },
        "closes_at" to value.closesAt?.let { TextForm.write(it) },
        "publish_at" to value.publishAt?.let { TextForm.write(it) },
    )
}

data class PremiereAnswer(
    val episodeId: String,
    val dramaId: String,
    val title: String,
    val number: Long,
    val startsAt: String,
    val started: Boolean,
    val commentsOpen: Boolean,
    val serverTime: String,
) {
    override fun toString(): String = "PremiereAnswer"
}

internal object PremiereAnswerForm : Form<PremiereAnswer> {
    override fun read(json: Json): PremiereAnswer {
        val from = json.fields()
        return PremiereAnswer(
            episodeId = from.must("episode_id", TextForm),
            dramaId = from.must("drama_id", TextForm),
            title = from.must("title", TextForm),
            number = from.must("number", WholeForm),
            startsAt = from.must("starts_at", TextForm),
            started = from.must("started", FlagForm),
            commentsOpen = from.must("comments_open", FlagForm),
            serverTime = from.must("server_time", TextForm),
        )
    }

    override fun write(value: PremiereAnswer): Json = fieldsOf(
        "episode_id" to TextForm.write(value.episodeId),
        "drama_id" to TextForm.write(value.dramaId),
        "title" to TextForm.write(value.title),
        "number" to WholeForm.write(value.number),
        "starts_at" to TextForm.write(value.startsAt),
        "started" to FlagForm.write(value.started),
        "comments_open" to FlagForm.write(value.commentsOpen),
        "server_time" to TextForm.write(value.serverTime),
    )
}

data class MyPollsAnswer(
    val items: List<MyPollsItem>,
)

internal object MyPollsAnswerForm : Form<MyPollsAnswer> {
    override fun read(json: Json): MyPollsAnswer {
        val from = json.fields()
        return MyPollsAnswer(
            items = from.must("items", ListForm(MyPollsItemForm)),
        )
    }

    override fun write(value: MyPollsAnswer): Json = fieldsOf(
        "items" to ListForm(MyPollsItemForm).write(value.items),
    )
}

data class MyPollsItem(
    val id: String,
    val choice: Long?,
    val votes: List<Long>?,
)

internal object MyPollsItemForm : Form<MyPollsItem> {
    override fun read(json: Json): MyPollsItem {
        val from = json.fields()
        return MyPollsItem(
            id = from.must("id", TextForm),
            choice = from.must("choice", MaybeForm(WholeForm)),
            votes = from.must("votes", MaybeForm(ListForm(WholeForm))),
        )
    }

    override fun write(value: MyPollsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "choice" to MaybeForm(WholeForm).write(value.choice),
        "votes" to MaybeForm(ListForm(WholeForm)).write(value.votes),
    )
}

data class VoteBody(
    val choice: Long,
)

internal object VoteBodyForm : Form<VoteBody> {
    override fun read(json: Json): VoteBody {
        val from = json.fields()
        return VoteBody(
            choice = from.must("choice", WholeForm),
        )
    }

    override fun write(value: VoteBody): Json = fieldsOf(
        "choice" to WholeForm.write(value.choice),
    )
}

data class FileReportBody(
    val kind: FileReportBodyKind,
    val id: String? = null,
    val category: String,
    val text: String? = null,
    val part: FileReportBodyPart? = null,
    val second: Long? = null,
    val contact: String? = null,
) {
    override fun toString(): String = "FileReportBody"
}

internal object FileReportBodyForm : Form<FileReportBody> {
    override fun read(json: Json): FileReportBody {
        val from = json.fields()
        return FileReportBody(
            kind = from.must("kind", FileReportBodyKindForm),
            id = from.may("id", TextForm),
            category = from.must("category", TextForm),
            text = from.may("text", TextForm),
            part = from.may("part", FileReportBodyPartForm),
            second = from.may("second", WholeForm),
            contact = from.may("contact", TextForm),
        )
    }

    override fun write(value: FileReportBody): Json = fieldsOf(
        "kind" to FileReportBodyKindForm.write(value.kind),
        "id" to value.id?.let { TextForm.write(it) },
        "category" to TextForm.write(value.category),
        "text" to value.text?.let { TextForm.write(it) },
        "part" to value.part?.let { FileReportBodyPartForm.write(it) },
        "second" to value.second?.let { WholeForm.write(it) },
        "contact" to value.contact?.let { TextForm.write(it) },
    )
}

enum class FileReportBodyKind(override val text: String) : Word {
    DRAMA("drama"),
    EPISODE("episode"),
    CHANNEL("channel"),
    COMMENT("comment"),
    ACCOUNT("account"),
    SERVICE("service"),
}

internal object FileReportBodyKindForm : Form<FileReportBodyKind> by WordForm(FileReportBodyKind.entries)

enum class FileReportBodyPart(override val text: String) : Word {
    VIDEO("video"),
    SOUND("sound"),
    CAPTION("caption"),
    COVER("cover"),
    TEXT("text"),
}

internal object FileReportBodyPartForm : Form<FileReportBodyPart> by WordForm(FileReportBodyPart.entries)

data class FileReportAnswer(
    val receipt: String,
    val code: String?,
    val dueAt: String,
) {
    override fun toString(): String = "FileReportAnswer"
}

internal object FileReportAnswerForm : Form<FileReportAnswer> {
    override fun read(json: Json): FileReportAnswer {
        val from = json.fields()
        return FileReportAnswer(
            receipt = from.must("receipt", TextForm),
            code = from.must("code", MaybeForm(TextForm)),
            dueAt = from.must("dueAt", TextForm),
        )
    }

    override fun write(value: FileReportAnswer): Json = fieldsOf(
        "receipt" to TextForm.write(value.receipt),
        "code" to MaybeForm(TextForm).write(value.code),
        "dueAt" to TextForm.write(value.dueAt),
    )
}

data class GetReportStateBody(
    val receipt: String,
    val code: String,
) {
    override fun toString(): String = "GetReportStateBody"
}

internal object GetReportStateBodyForm : Form<GetReportStateBody> {
    override fun read(json: Json): GetReportStateBody {
        val from = json.fields()
        return GetReportStateBody(
            receipt = from.must("receipt", TextForm),
            code = from.must("code", TextForm),
        )
    }

    override fun write(value: GetReportStateBody): Json = fieldsOf(
        "receipt" to TextForm.write(value.receipt),
        "code" to TextForm.write(value.code),
    )
}

data class GetReportStateAnswer(
    val state: GetReportStateState,
    val result: GetReportStateResult?,
    val dueAt: String,
    val secondLook: GetReportStateSecondLook?,
)

internal object GetReportStateAnswerForm : Form<GetReportStateAnswer> {
    override fun read(json: Json): GetReportStateAnswer {
        val from = json.fields()
        return GetReportStateAnswer(
            state = from.must("state", GetReportStateStateForm),
            result = from.must("result", MaybeForm(GetReportStateResultForm)),
            dueAt = from.must("dueAt", TextForm),
            secondLook = from.must("secondLook", MaybeForm(GetReportStateSecondLookForm)),
        )
    }

    override fun write(value: GetReportStateAnswer): Json = fieldsOf(
        "state" to GetReportStateStateForm.write(value.state),
        "result" to MaybeForm(GetReportStateResultForm).write(value.result),
        "dueAt" to TextForm.write(value.dueAt),
        "secondLook" to MaybeForm(GetReportStateSecondLookForm).write(value.secondLook),
    )
}

enum class GetReportStateState(override val text: String) : Word {
    RECEIVED("received"),
    IN_REVIEW("in_review"),
    DECIDED("decided"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetReportStateStateForm : Form<GetReportStateState> by WordForm(GetReportStateState.entries, GetReportStateState.UNKNOWN)

enum class GetReportStateResult(override val text: String) : Word {
    KEPT("kept"),
    REMOVED("removed"),
    LABELLED("labelled"),
    ANSWERED("answered"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetReportStateResultForm : Form<GetReportStateResult> by WordForm(GetReportStateResult.entries, GetReportStateResult.UNKNOWN)

enum class GetReportStateSecondLook(override val text: String) : Word {
    POSSIBLE("possible"),
    OPEN("open"),
    UPHELD("upheld"),
    OVERTURNED("overturned"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetReportStateSecondLookForm : Form<GetReportStateSecondLook> by WordForm(GetReportStateSecondLook.entries, GetReportStateSecondLook.UNKNOWN)

data class ListMyReportsAnswer(
    val items: List<ListMyReportsItem>,
)

internal object ListMyReportsAnswerForm : Form<ListMyReportsAnswer> {
    override fun read(json: Json): ListMyReportsAnswer {
        val from = json.fields()
        return ListMyReportsAnswer(
            items = from.must("items", ListForm(ListMyReportsItemForm)),
        )
    }

    override fun write(value: ListMyReportsAnswer): Json = fieldsOf(
        "items" to ListForm(ListMyReportsItemForm).write(value.items),
    )
}

data class ListMyReportsItem(
    val receipt: String,
    val category: String,
    val state: GetReportStateState,
    val result: GetReportStateResult?,
    val dueAt: String,
    val secondLook: GetReportStateSecondLook?,
    val createdAt: String,
)

internal object ListMyReportsItemForm : Form<ListMyReportsItem> {
    override fun read(json: Json): ListMyReportsItem {
        val from = json.fields()
        return ListMyReportsItem(
            receipt = from.must("receipt", TextForm),
            category = from.must("category", TextForm),
            state = from.must("state", GetReportStateStateForm),
            result = from.must("result", MaybeForm(GetReportStateResultForm)),
            dueAt = from.must("dueAt", TextForm),
            secondLook = from.must("secondLook", MaybeForm(GetReportStateSecondLookForm)),
            createdAt = from.must("createdAt", TextForm),
        )
    }

    override fun write(value: ListMyReportsItem): Json = fieldsOf(
        "receipt" to TextForm.write(value.receipt),
        "category" to TextForm.write(value.category),
        "state" to GetReportStateStateForm.write(value.state),
        "result" to MaybeForm(GetReportStateResultForm).write(value.result),
        "dueAt" to TextForm.write(value.dueAt),
        "secondLook" to MaybeForm(GetReportStateSecondLookForm).write(value.secondLook),
        "createdAt" to TextForm.write(value.createdAt),
    )
}

data class ListCasesAnswer(
    val items: List<ListCasesItem>,
)

internal object ListCasesAnswerForm : Form<ListCasesAnswer> {
    override fun read(json: Json): ListCasesAnswer {
        val from = json.fields()
        return ListCasesAnswer(
            items = from.must("items", ListForm(ListCasesItemForm)),
        )
    }

    override fun write(value: ListCasesAnswer): Json = fieldsOf(
        "items" to ListForm(ListCasesItemForm).write(value.items),
    )
}

data class ListCasesItem(
    val id: String,
    val kind: String,
    val targetId: String,
    val category: String,
    val sealed: Boolean,
    val state: String,
    val version: Long,
    val reports: Long,
    val owned: Boolean,
    val mine: Boolean,
    val dueAt: String,
    val acknowledgeBy: String,
    val alerts: List<String>,
)

internal object ListCasesItemForm : Form<ListCasesItem> {
    override fun read(json: Json): ListCasesItem {
        val from = json.fields()
        return ListCasesItem(
            id = from.must("id", TextForm),
            kind = from.must("kind", TextForm),
            targetId = from.must("targetId", TextForm),
            category = from.must("category", TextForm),
            sealed = from.must("sealed", FlagForm),
            state = from.must("state", TextForm),
            version = from.must("version", WholeForm),
            reports = from.must("reports", WholeForm),
            owned = from.must("owned", FlagForm),
            mine = from.must("mine", FlagForm),
            dueAt = from.must("dueAt", TextForm),
            acknowledgeBy = from.must("acknowledgeBy", TextForm),
            alerts = from.must("alerts", ListForm(TextForm)),
        )
    }

    override fun write(value: ListCasesItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "kind" to TextForm.write(value.kind),
        "targetId" to TextForm.write(value.targetId),
        "category" to TextForm.write(value.category),
        "sealed" to FlagForm.write(value.sealed),
        "state" to TextForm.write(value.state),
        "version" to WholeForm.write(value.version),
        "reports" to WholeForm.write(value.reports),
        "owned" to FlagForm.write(value.owned),
        "mine" to FlagForm.write(value.mine),
        "dueAt" to TextForm.write(value.dueAt),
        "acknowledgeBy" to TextForm.write(value.acknowledgeBy),
        "alerts" to ListForm(TextForm).write(value.alerts),
    )
}

data class OpenCaseBody(
    val kind: OpenCaseBodyKind,
    val id: String,
    val category: String,
)

internal object OpenCaseBodyForm : Form<OpenCaseBody> {
    override fun read(json: Json): OpenCaseBody {
        val from = json.fields()
        return OpenCaseBody(
            kind = from.must("kind", OpenCaseBodyKindForm),
            id = from.must("id", TextForm),
            category = from.must("category", TextForm),
        )
    }

    override fun write(value: OpenCaseBody): Json = fieldsOf(
        "kind" to OpenCaseBodyKindForm.write(value.kind),
        "id" to TextForm.write(value.id),
        "category" to TextForm.write(value.category),
    )
}

enum class OpenCaseBodyKind(override val text: String) : Word {
    DRAMA("drama"),
    EPISODE("episode"),
    CHANNEL("channel"),
    COMMENT("comment"),
    ACCOUNT("account"),
}

internal object OpenCaseBodyKindForm : Form<OpenCaseBodyKind> by WordForm(OpenCaseBodyKind.entries)

data class ClaimCaseBody(
    val version: Long,
)

internal object ClaimCaseBodyForm : Form<ClaimCaseBody> {
    override fun read(json: Json): ClaimCaseBody {
        val from = json.fields()
        return ClaimCaseBody(
            version = from.must("version", WholeForm),
        )
    }

    override fun write(value: ClaimCaseBody): Json = fieldsOf(
        "version" to WholeForm.write(value.version),
    )
}

data class DecideCaseBody(
    val version: Long,
    val decision: DecideCaseBodyDecision,
    val strike: Boolean? = null,
    val only: DecideCaseBodyOnly? = null,
    val place: DecideCaseBodyPlace? = null,
)

internal object DecideCaseBodyForm : Form<DecideCaseBody> {
    override fun read(json: Json): DecideCaseBody {
        val from = json.fields()
        return DecideCaseBody(
            version = from.must("version", WholeForm),
            decision = from.must("decision", DecideCaseBodyDecisionForm),
            strike = from.may("strike", FlagForm),
            only = from.may("only", DecideCaseBodyOnlyForm),
            place = from.may("place", DecideCaseBodyPlaceForm),
        )
    }

    override fun write(value: DecideCaseBody): Json = fieldsOf(
        "version" to WholeForm.write(value.version),
        "decision" to DecideCaseBodyDecisionForm.write(value.decision),
        "strike" to value.strike?.let { FlagForm.write(it) },
        "only" to value.only?.let { DecideCaseBodyOnlyForm.write(it) },
        "place" to value.place?.let { DecideCaseBodyPlaceForm.write(it) },
    )
}

enum class DecideCaseBodyDecision(override val text: String) : Word {
    NO_BREACH("no_breach"),
    REMOVE("remove"),
    LABEL_AI("label_ai"),
    ANSWERED("answered"),
}

internal object DecideCaseBodyDecisionForm : Form<DecideCaseBodyDecision> by WordForm(DecideCaseBodyDecision.entries)

sealed interface DecideCaseBodyOnly

data object DecideCaseBodyOnlyChannel : DecideCaseBodyOnly

internal object DecideCaseBodyOnlyChannelForm : Form<DecideCaseBodyOnlyChannel> {
    override fun read(json: Json): DecideCaseBodyOnlyChannel = DecideCaseBodyOnlyChannel

    override fun write(value: DecideCaseBodyOnlyChannel): Json = fieldsOf(
        "kind" to Json.Text("channel"),
    )
}

data object DecideCaseBodyOnlyCover : DecideCaseBodyOnly

internal object DecideCaseBodyOnlyCoverForm : Form<DecideCaseBodyOnlyCover> {
    override fun read(json: Json): DecideCaseBodyOnlyCover = DecideCaseBodyOnlyCover

    override fun write(value: DecideCaseBodyOnlyCover): Json = fieldsOf(
        "kind" to Json.Text("cover"),
    )
}

data object DecideCaseBodyOnlyTrailer : DecideCaseBodyOnly

internal object DecideCaseBodyOnlyTrailerForm : Form<DecideCaseBodyOnlyTrailer> {
    override fun read(json: Json): DecideCaseBodyOnlyTrailer = DecideCaseBodyOnlyTrailer

    override fun write(value: DecideCaseBodyOnlyTrailer): Json = fieldsOf(
        "kind" to Json.Text("trailer"),
    )
}

data class DecideCaseBodyOnlyFiles(
    val paths: List<String>,
) : DecideCaseBodyOnly

internal object DecideCaseBodyOnlyFilesForm : Form<DecideCaseBodyOnlyFiles> {
    override fun read(json: Json): DecideCaseBodyOnlyFiles {
        val from = json.fields()
        return DecideCaseBodyOnlyFiles(
            paths = from.must("paths", ListForm(TextForm)),
        )
    }

    override fun write(value: DecideCaseBodyOnlyFiles): Json = fieldsOf(
        "kind" to Json.Text("files"),
        "paths" to ListForm(TextForm).write(value.paths),
    )
}

data class DecideCaseBodyOnlyActs(
    val acts: List<DecideCaseBodyOnlyActsAct>,
) : DecideCaseBodyOnly

internal object DecideCaseBodyOnlyActsForm : Form<DecideCaseBodyOnlyActs> {
    override fun read(json: Json): DecideCaseBodyOnlyActs {
        val from = json.fields()
        return DecideCaseBodyOnlyActs(
            acts = from.must("acts", ListForm(DecideCaseBodyOnlyActsActForm)),
        )
    }

    override fun write(value: DecideCaseBodyOnlyActs): Json = fieldsOf(
        "kind" to Json.Text("acts"),
        "acts" to ListForm(DecideCaseBodyOnlyActsActForm).write(value.acts),
    )
}

internal object DecideCaseBodyOnlyForm : Form<DecideCaseBodyOnly> {
    override fun read(json: Json): DecideCaseBodyOnly {
        val from = json.fields()
        return when (from.may("kind", TextForm)) {
            "channel" -> DecideCaseBodyOnlyChannelForm.read(json)
            "cover" -> DecideCaseBodyOnlyCoverForm.read(json)
            "trailer" -> DecideCaseBodyOnlyTrailerForm.read(json)
            "files" -> DecideCaseBodyOnlyFilesForm.read(json)
            "acts" -> DecideCaseBodyOnlyActsForm.read(json)
            else -> throw Unreadable("no option of the list")
        }
    }

    override fun write(value: DecideCaseBodyOnly): Json = when (value) {
        is DecideCaseBodyOnlyChannel -> DecideCaseBodyOnlyChannelForm.write(value)
        is DecideCaseBodyOnlyCover -> DecideCaseBodyOnlyCoverForm.write(value)
        is DecideCaseBodyOnlyTrailer -> DecideCaseBodyOnlyTrailerForm.write(value)
        is DecideCaseBodyOnlyFiles -> DecideCaseBodyOnlyFilesForm.write(value)
        is DecideCaseBodyOnlyActs -> DecideCaseBodyOnlyActsForm.write(value)
    }
}

enum class DecideCaseBodyOnlyActsAct(override val text: String) : Word {
    UPLOAD("upload"),
    RELEASE("release"),
    COMMENT("comment"),
    CHANGE("change"),
}

internal object DecideCaseBodyOnlyActsActForm : Form<DecideCaseBodyOnlyActsAct> by WordForm(DecideCaseBodyOnlyActsAct.entries)

data class DecideCaseBodyPlace(
    val episode: String,
    val second: Long? = null,
)

internal object DecideCaseBodyPlaceForm : Form<DecideCaseBodyPlace> {
    override fun read(json: Json): DecideCaseBodyPlace {
        val from = json.fields()
        return DecideCaseBodyPlace(
            episode = from.must("episode", TextForm),
            second = from.may("second", WholeForm),
        )
    }

    override fun write(value: DecideCaseBodyPlace): Json = fieldsOf(
        "episode" to TextForm.write(value.episode),
        "second" to value.second?.let { WholeForm.write(it) },
    )
}

data class DecideCaseAnswer(
    val version: Long,
    val waits: Boolean,
)

internal object DecideCaseAnswerForm : Form<DecideCaseAnswer> {
    override fun read(json: Json): DecideCaseAnswer {
        val from = json.fields()
        return DecideCaseAnswer(
            version = from.must("version", WholeForm),
            waits = from.must("waits", FlagForm),
        )
    }

    override fun write(value: DecideCaseAnswer): Json = fieldsOf(
        "version" to WholeForm.write(value.version),
        "waits" to FlagForm.write(value.waits),
    )
}

data class OutsideCaseBody(
    val version: Long,
    val state: OutsideCaseBodyState,
)

internal object OutsideCaseBodyForm : Form<OutsideCaseBody> {
    override fun read(json: Json): OutsideCaseBody {
        val from = json.fields()
        return OutsideCaseBody(
            version = from.must("version", WholeForm),
            state = from.must("state", OutsideCaseBodyStateForm),
        )
    }

    override fun write(value: OutsideCaseBody): Json = fieldsOf(
        "version" to WholeForm.write(value.version),
        "state" to OutsideCaseBodyStateForm.write(value.state),
    )
}

enum class OutsideCaseBodyState(override val text: String) : Word {
    TO_FILE("to_file"),
    FILED("filed"),
    NOT_NEEDED("not_needed"),
}

internal object OutsideCaseBodyStateForm : Form<OutsideCaseBodyState> by WordForm(OutsideCaseBodyState.entries)

data class ReadHoldsAnswer(
    val items: List<ReadHoldsItem>,
)

internal object ReadHoldsAnswerForm : Form<ReadHoldsAnswer> {
    override fun read(json: Json): ReadHoldsAnswer {
        val from = json.fields()
        return ReadHoldsAnswer(
            items = from.must("items", ListForm(ReadHoldsItemForm)),
        )
    }

    override fun write(value: ReadHoldsAnswer): Json = fieldsOf(
        "items" to ListForm(ReadHoldsItemForm).write(value.items),
    )
}

data class ReadHoldsItem(
    val id: String,
    val kind: String,
    val targetId: String,
    val episode: Long?,
    val effect: String,
    val source: String,
    val rule: String,
    val parts: List<String>?,
    val caseId: String?,
    val sealed: Boolean,
    val by: String?,
    val at: String,
    val liftedAt: String?,
    val liftedBy: String?,
    val why: String?,
)

internal object ReadHoldsItemForm : Form<ReadHoldsItem> {
    override fun read(json: Json): ReadHoldsItem {
        val from = json.fields()
        return ReadHoldsItem(
            id = from.must("id", TextForm),
            kind = from.must("kind", TextForm),
            targetId = from.must("targetId", TextForm),
            episode = from.must("episode", MaybeForm(WholeForm)),
            effect = from.must("effect", TextForm),
            source = from.must("source", TextForm),
            rule = from.must("rule", TextForm),
            parts = from.must("parts", MaybeForm(ListForm(TextForm))),
            caseId = from.must("caseId", MaybeForm(TextForm)),
            sealed = from.must("sealed", FlagForm),
            by = from.must("by", MaybeForm(TextForm)),
            at = from.must("at", TextForm),
            liftedAt = from.must("liftedAt", MaybeForm(TextForm)),
            liftedBy = from.must("liftedBy", MaybeForm(TextForm)),
            why = from.must("why", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ReadHoldsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "kind" to TextForm.write(value.kind),
        "targetId" to TextForm.write(value.targetId),
        "episode" to MaybeForm(WholeForm).write(value.episode),
        "effect" to TextForm.write(value.effect),
        "source" to TextForm.write(value.source),
        "rule" to TextForm.write(value.rule),
        "parts" to MaybeForm(ListForm(TextForm)).write(value.parts),
        "caseId" to MaybeForm(TextForm).write(value.caseId),
        "sealed" to FlagForm.write(value.sealed),
        "by" to MaybeForm(TextForm).write(value.by),
        "at" to TextForm.write(value.at),
        "liftedAt" to MaybeForm(TextForm).write(value.liftedAt),
        "liftedBy" to MaybeForm(TextForm).write(value.liftedBy),
        "why" to MaybeForm(TextForm).write(value.why),
    )
}

data class ListCaseFilesAnswer(
    val items: List<ListCaseFilesItem>,
)

internal object ListCaseFilesAnswerForm : Form<ListCaseFilesAnswer> {
    override fun read(json: Json): ListCaseFilesAnswer {
        val from = json.fields()
        return ListCaseFilesAnswer(
            items = from.must("items", ListForm(ListCaseFilesItemForm)),
        )
    }

    override fun write(value: ListCaseFilesAnswer): Json = fieldsOf(
        "items" to ListForm(ListCaseFilesItemForm).write(value.items),
    )
}

data class ListCaseFilesItem(
    val id: String,
    val kind: String,
    val episodeId: String?,
    val state: String,
    val sha256: String?,
    val objectKey: String,
    val `package`: String?,
)

internal object ListCaseFilesItemForm : Form<ListCaseFilesItem> {
    override fun read(json: Json): ListCaseFilesItem {
        val from = json.fields()
        return ListCaseFilesItem(
            id = from.must("id", TextForm),
            kind = from.must("kind", TextForm),
            episodeId = from.must("episodeId", MaybeForm(TextForm)),
            state = from.must("state", TextForm),
            sha256 = from.must("sha256", MaybeForm(TextForm)),
            objectKey = from.must("objectKey", TextForm),
            `package` = from.must("package", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ListCaseFilesItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "kind" to TextForm.write(value.kind),
        "episodeId" to MaybeForm(TextForm).write(value.episodeId),
        "state" to TextForm.write(value.state),
        "sha256" to MaybeForm(TextForm).write(value.sha256),
        "objectKey" to TextForm.write(value.objectKey),
        "package" to MaybeForm(TextForm).write(value.`package`),
    )
}

data class LiftRestrictionBody(
    val why: String,
)

internal object LiftRestrictionBodyForm : Form<LiftRestrictionBody> {
    override fun read(json: Json): LiftRestrictionBody {
        val from = json.fields()
        return LiftRestrictionBody(
            why = from.must("why", TextForm),
        )
    }

    override fun write(value: LiftRestrictionBody): Json = fieldsOf(
        "why" to TextForm.write(value.why),
    )
}

data class LiftRestrictionAnswer(
    val lifted: Boolean,
)

internal object LiftRestrictionAnswerForm : Form<LiftRestrictionAnswer> {
    override fun read(json: Json): LiftRestrictionAnswer {
        val from = json.fields()
        return LiftRestrictionAnswer(
            lifted = from.must("lifted", FlagForm),
        )
    }

    override fun write(value: LiftRestrictionAnswer): Json = fieldsOf(
        "lifted" to FlagForm.write(value.lifted),
    )
}

data class UndoHidesBody(
    val caseIds: List<String>,
)

internal object UndoHidesBodyForm : Form<UndoHidesBody> {
    override fun read(json: Json): UndoHidesBody {
        val from = json.fields()
        return UndoHidesBody(
            caseIds = from.must("caseIds", ListForm(TextForm)),
        )
    }

    override fun write(value: UndoHidesBody): Json = fieldsOf(
        "caseIds" to ListForm(TextForm).write(value.caseIds),
    )
}

data class UndoHidesAnswer(
    val lifted: Long,
)

internal object UndoHidesAnswerForm : Form<UndoHidesAnswer> {
    override fun read(json: Json): UndoHidesAnswer {
        val from = json.fields()
        return UndoHidesAnswer(
            lifted = from.must("lifted", WholeForm),
        )
    }

    override fun write(value: UndoHidesAnswer): Json = fieldsOf(
        "lifted" to WholeForm.write(value.lifted),
    )
}

data class SetLegalHoldBody(
    val kind: SetLegalHoldBodyKind,
    val id: String,
    val reason: String,
    val reviewOn: Day,
)

internal object SetLegalHoldBodyForm : Form<SetLegalHoldBody> {
    override fun read(json: Json): SetLegalHoldBody {
        val from = json.fields()
        return SetLegalHoldBody(
            kind = from.must("kind", SetLegalHoldBodyKindForm),
            id = from.must("id", TextForm),
            reason = from.must("reason", TextForm),
            reviewOn = from.must("reviewOn", DayForm),
        )
    }

    override fun write(value: SetLegalHoldBody): Json = fieldsOf(
        "kind" to SetLegalHoldBodyKindForm.write(value.kind),
        "id" to TextForm.write(value.id),
        "reason" to TextForm.write(value.reason),
        "reviewOn" to DayForm.write(value.reviewOn),
    )
}

enum class SetLegalHoldBodyKind(override val text: String) : Word {
    DRAMA("drama"),
    EPISODE("episode"),
    CHANNEL("channel"),
    ACCOUNT("account"),
}

internal object SetLegalHoldBodyKindForm : Form<SetLegalHoldBodyKind> by WordForm(SetLegalHoldBodyKind.entries)

data class StaffLoginBody(
    val name: String,
    val password: String,
    val code: String,
) {
    override fun toString(): String = "StaffLoginBody"
}

internal object StaffLoginBodyForm : Form<StaffLoginBody> {
    override fun read(json: Json): StaffLoginBody {
        val from = json.fields()
        return StaffLoginBody(
            name = from.must("name", TextForm),
            password = from.must("password", TextForm),
            code = from.must("code", TextForm),
        )
    }

    override fun write(value: StaffLoginBody): Json = fieldsOf(
        "name" to TextForm.write(value.name),
        "password" to TextForm.write(value.password),
        "code" to TextForm.write(value.code),
    )
}

data class StaffLoginAnswer(
    val token: String,
) {
    override fun toString(): String = "StaffLoginAnswer"
}

internal object StaffLoginAnswerForm : Form<StaffLoginAnswer> {
    override fun read(json: Json): StaffLoginAnswer {
        val from = json.fields()
        return StaffLoginAnswer(
            token = from.must("token", TextForm),
        )
    }

    override fun write(value: StaffLoginAnswer): Json = fieldsOf(
        "token" to TextForm.write(value.token),
    )
}

data class EnrolStaffBody(
    val invite: String,
    val password: String,
)

internal object EnrolStaffBodyForm : Form<EnrolStaffBody> {
    override fun read(json: Json): EnrolStaffBody {
        val from = json.fields()
        return EnrolStaffBody(
            invite = from.must("invite", TextForm),
            password = from.must("password", TextForm),
        )
    }

    override fun write(value: EnrolStaffBody): Json = fieldsOf(
        "invite" to TextForm.write(value.invite),
        "password" to TextForm.write(value.password),
    )
}

data class EnrolStaffAnswer(
    val name: String,
    val otpauth: String,
)

internal object EnrolStaffAnswerForm : Form<EnrolStaffAnswer> {
    override fun read(json: Json): EnrolStaffAnswer {
        val from = json.fields()
        return EnrolStaffAnswer(
            name = from.must("name", TextForm),
            otpauth = from.must("otpauth", TextForm),
        )
    }

    override fun write(value: EnrolStaffAnswer): Json = fieldsOf(
        "name" to TextForm.write(value.name),
        "otpauth" to TextForm.write(value.otpauth),
    )
}

data class InviteStaffBody(
    val accountId: String,
    val name: String,
)

internal object InviteStaffBodyForm : Form<InviteStaffBody> {
    override fun read(json: Json): InviteStaffBody {
        val from = json.fields()
        return InviteStaffBody(
            accountId = from.must("accountId", TextForm),
            name = from.must("name", TextForm),
        )
    }

    override fun write(value: InviteStaffBody): Json = fieldsOf(
        "accountId" to TextForm.write(value.accountId),
        "name" to TextForm.write(value.name),
    )
}

data class InviteStaffAnswer(
    val invite: String,
)

internal object InviteStaffAnswerForm : Form<InviteStaffAnswer> {
    override fun read(json: Json): InviteStaffAnswer {
        val from = json.fields()
        return InviteStaffAnswer(
            invite = from.must("invite", TextForm),
        )
    }

    override fun write(value: InviteStaffAnswer): Json = fieldsOf(
        "invite" to TextForm.write(value.invite),
    )
}

data class EndStaffSessionsAnswer(
    val done: Boolean,
)

internal object EndStaffSessionsAnswerForm : Form<EndStaffSessionsAnswer> {
    override fun read(json: Json): EndStaffSessionsAnswer {
        val from = json.fields()
        return EndStaffSessionsAnswer(
            done = from.must("done", FlagForm),
        )
    }

    override fun write(value: EndStaffSessionsAnswer): Json = fieldsOf(
        "done" to FlagForm.write(value.done),
    )
}

data class ListStaffRolesAnswer(
    val items: List<ListStaffRolesItem>,
)

internal object ListStaffRolesAnswerForm : Form<ListStaffRolesAnswer> {
    override fun read(json: Json): ListStaffRolesAnswer {
        val from = json.fields()
        return ListStaffRolesAnswer(
            items = from.must("items", ListForm(ListStaffRolesItemForm)),
        )
    }

    override fun write(value: ListStaffRolesAnswer): Json = fieldsOf(
        "items" to ListForm(ListStaffRolesItemForm).write(value.items),
    )
}

data class ListStaffRolesItem(
    val id: String,
    val accountId: String,
    val name: String,
    val role: String,
    val days: Long,
    val startsAt: String?,
    val endsAt: String?,
)

internal object ListStaffRolesItemForm : Form<ListStaffRolesItem> {
    override fun read(json: Json): ListStaffRolesItem {
        val from = json.fields()
        return ListStaffRolesItem(
            id = from.must("id", TextForm),
            accountId = from.must("accountId", TextForm),
            name = from.must("name", TextForm),
            role = from.must("role", TextForm),
            days = from.must("days", WholeForm),
            startsAt = from.must("startsAt", MaybeForm(TextForm)),
            endsAt = from.must("endsAt", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ListStaffRolesItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "accountId" to TextForm.write(value.accountId),
        "name" to TextForm.write(value.name),
        "role" to TextForm.write(value.role),
        "days" to WholeForm.write(value.days),
        "startsAt" to MaybeForm(TextForm).write(value.startsAt),
        "endsAt" to MaybeForm(TextForm).write(value.endsAt),
    )
}

data class AskStaffRoleBody(
    val accountId: String,
    val role: AskStaffRoleBodyRole,
    val days: Long,
)

internal object AskStaffRoleBodyForm : Form<AskStaffRoleBody> {
    override fun read(json: Json): AskStaffRoleBody {
        val from = json.fields()
        return AskStaffRoleBody(
            accountId = from.must("accountId", TextForm),
            role = from.must("role", AskStaffRoleBodyRoleForm),
            days = from.must("days", WholeForm),
        )
    }

    override fun write(value: AskStaffRoleBody): Json = fieldsOf(
        "accountId" to TextForm.write(value.accountId),
        "role" to AskStaffRoleBodyRoleForm.write(value.role),
        "days" to WholeForm.write(value.days),
    )
}

enum class AskStaffRoleBodyRole(override val text: String) : Word {
    REVIEWER("reviewer"),
    SENIOR("senior"),
    CHILD_SAFETY("child_safety"),
    ADMIN("admin"),
    EDITOR("editor"),
}

internal object AskStaffRoleBodyRoleForm : Form<AskStaffRoleBodyRole> by WordForm(AskStaffRoleBodyRole.entries)

data class ListAppealsAnswer(
    val items: List<ListAppealsItem>,
)

internal object ListAppealsAnswerForm : Form<ListAppealsAnswer> {
    override fun read(json: Json): ListAppealsAnswer {
        val from = json.fields()
        return ListAppealsAnswer(
            items = from.must("items", ListForm(ListAppealsItemForm)),
        )
    }

    override fun write(value: ListAppealsAnswer): Json = fieldsOf(
        "items" to ListForm(ListAppealsItemForm).write(value.items),
    )
}

data class ListAppealsItem(
    val id: String,
    val about: String,
    val caseId: String?,
    val kind: String,
    val targetId: String,
    val category: String,
    val createdAt: String,
    val dueAt: String,
    val takenUntil: String?,
)

internal object ListAppealsItemForm : Form<ListAppealsItem> {
    override fun read(json: Json): ListAppealsItem {
        val from = json.fields()
        return ListAppealsItem(
            id = from.must("id", TextForm),
            about = from.must("about", TextForm),
            caseId = from.must("caseId", MaybeForm(TextForm)),
            kind = from.must("kind", TextForm),
            targetId = from.must("targetId", TextForm),
            category = from.must("category", TextForm),
            createdAt = from.must("createdAt", TextForm),
            dueAt = from.must("dueAt", TextForm),
            takenUntil = from.must("takenUntil", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ListAppealsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "about" to TextForm.write(value.about),
        "caseId" to MaybeForm(TextForm).write(value.caseId),
        "kind" to TextForm.write(value.kind),
        "targetId" to TextForm.write(value.targetId),
        "category" to TextForm.write(value.category),
        "createdAt" to TextForm.write(value.createdAt),
        "dueAt" to TextForm.write(value.dueAt),
        "takenUntil" to MaybeForm(TextForm).write(value.takenUntil),
    )
}

data class TakeNextAppealAnswer(
    val id: String,
    val about: String,
    val caseId: String?,
    val kind: String,
    val targetId: String,
    val category: String,
    val createdAt: String,
    val dueAt: String,
    val takenUntil: String?,
    val text: String?,
    val rating: String?,
    val ratingBefore: String?,
)

internal object TakeNextAppealAnswerForm : Form<TakeNextAppealAnswer> {
    override fun read(json: Json): TakeNextAppealAnswer {
        val from = json.fields()
        return TakeNextAppealAnswer(
            id = from.must("id", TextForm),
            about = from.must("about", TextForm),
            caseId = from.must("caseId", MaybeForm(TextForm)),
            kind = from.must("kind", TextForm),
            targetId = from.must("targetId", TextForm),
            category = from.must("category", TextForm),
            createdAt = from.must("createdAt", TextForm),
            dueAt = from.must("dueAt", TextForm),
            takenUntil = from.must("takenUntil", MaybeForm(TextForm)),
            text = from.must("text", MaybeForm(TextForm)),
            rating = from.must("rating", MaybeForm(TextForm)),
            ratingBefore = from.must("ratingBefore", MaybeForm(TextForm)),
        )
    }

    override fun write(value: TakeNextAppealAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "about" to TextForm.write(value.about),
        "caseId" to MaybeForm(TextForm).write(value.caseId),
        "kind" to TextForm.write(value.kind),
        "targetId" to TextForm.write(value.targetId),
        "category" to TextForm.write(value.category),
        "createdAt" to TextForm.write(value.createdAt),
        "dueAt" to TextForm.write(value.dueAt),
        "takenUntil" to MaybeForm(TextForm).write(value.takenUntil),
        "text" to MaybeForm(TextForm).write(value.text),
        "rating" to MaybeForm(TextForm).write(value.rating),
        "ratingBefore" to MaybeForm(TextForm).write(value.ratingBefore),
    )
}

sealed interface DecideAppealBody

data object DecideAppealBodyUpheld : DecideAppealBody

internal object DecideAppealBodyUpheldForm : Form<DecideAppealBodyUpheld> {
    override fun read(json: Json): DecideAppealBodyUpheld = DecideAppealBodyUpheld

    override fun write(value: DecideAppealBodyUpheld): Json = fieldsOf(
        "outcome" to Json.Text("upheld"),
    )
}

data object DecideAppealBodyOverturned : DecideAppealBody

internal object DecideAppealBodyOverturnedForm : Form<DecideAppealBodyOverturned> {
    override fun read(json: Json): DecideAppealBodyOverturned = DecideAppealBodyOverturned

    override fun write(value: DecideAppealBodyOverturned): Json = fieldsOf(
        "outcome" to Json.Text("overturned"),
    )
}

data class DecideAppealBodyRated(
    val rating: DecideAppealBodyRatedRating,
    val descriptors: List<CreateDramaBodyDescriptor>,
) : DecideAppealBody

internal object DecideAppealBodyRatedForm : Form<DecideAppealBodyRated> {
    override fun read(json: Json): DecideAppealBodyRated {
        val from = json.fields()
        return DecideAppealBodyRated(
            rating = from.must("rating", DecideAppealBodyRatedRatingForm),
            descriptors = from.must("descriptors", ListForm(CreateDramaBodyDescriptorForm)),
        )
    }

    override fun write(value: DecideAppealBodyRated): Json = fieldsOf(
        "outcome" to Json.Text("rated"),
        "rating" to DecideAppealBodyRatedRatingForm.write(value.rating),
        "descriptors" to ListForm(CreateDramaBodyDescriptorForm).write(value.descriptors),
    )
}

internal object DecideAppealBodyForm : Form<DecideAppealBody> {
    override fun read(json: Json): DecideAppealBody {
        val from = json.fields()
        return when (from.may("outcome", TextForm)) {
            "upheld" -> DecideAppealBodyUpheldForm.read(json)
            "overturned" -> DecideAppealBodyOverturnedForm.read(json)
            "rated" -> DecideAppealBodyRatedForm.read(json)
            else -> throw Unreadable("no option of the list")
        }
    }

    override fun write(value: DecideAppealBody): Json = when (value) {
        is DecideAppealBodyUpheld -> DecideAppealBodyUpheldForm.write(value)
        is DecideAppealBodyOverturned -> DecideAppealBodyOverturnedForm.write(value)
        is DecideAppealBodyRated -> DecideAppealBodyRatedForm.write(value)
    }
}

enum class DecideAppealBodyRatedRating(override val text: String) : Word {
    UA7("UA7"),
    UA13("UA13"),
    UA16("UA16"),
}

internal object DecideAppealBodyRatedRatingForm : Form<DecideAppealBodyRatedRating> by WordForm(DecideAppealBodyRatedRating.entries)

data class DecideAppealAnswer(
    val outcome: String,
    val caseId: String?,
)

internal object DecideAppealAnswerForm : Form<DecideAppealAnswer> {
    override fun read(json: Json): DecideAppealAnswer {
        val from = json.fields()
        return DecideAppealAnswer(
            outcome = from.must("outcome", TextForm),
            caseId = from.must("caseId", MaybeForm(TextForm)),
        )
    }

    override fun write(value: DecideAppealAnswer): Json = fieldsOf(
        "outcome" to TextForm.write(value.outcome),
        "caseId" to MaybeForm(TextForm).write(value.caseId),
    )
}

data class EnterOrderBody(
    val kind: SetLegalHoldBodyKind,
    val id: String,
    val receivedAt: Moment,
    val number: String? = null,
    val officer: String? = null,
    val law: String? = null,
    val links: String? = null,
) {
    override fun toString(): String = "EnterOrderBody"
}

internal object EnterOrderBodyForm : Form<EnterOrderBody> {
    override fun read(json: Json): EnterOrderBody {
        val from = json.fields()
        return EnterOrderBody(
            kind = from.must("kind", SetLegalHoldBodyKindForm),
            id = from.must("id", TextForm),
            receivedAt = from.must("receivedAt", MomentForm),
            number = from.may("number", TextForm),
            officer = from.may("officer", TextForm),
            law = from.may("law", TextForm),
            links = from.may("links", TextForm),
        )
    }

    override fun write(value: EnterOrderBody): Json = fieldsOf(
        "kind" to SetLegalHoldBodyKindForm.write(value.kind),
        "id" to TextForm.write(value.id),
        "receivedAt" to MomentForm.write(value.receivedAt),
        "number" to value.number?.let { TextForm.write(it) },
        "officer" to value.officer?.let { TextForm.write(it) },
        "law" to value.law?.let { TextForm.write(it) },
        "links" to value.links?.let { TextForm.write(it) },
    )
}

data class EnterOrderAnswer(
    val caseId: String,
    val missing: List<EnterOrderMissing>,
)

internal object EnterOrderAnswerForm : Form<EnterOrderAnswer> {
    override fun read(json: Json): EnterOrderAnswer {
        val from = json.fields()
        return EnterOrderAnswer(
            caseId = from.must("caseId", TextForm),
            missing = from.must("missing", ListForm(EnterOrderMissingForm)),
        )
    }

    override fun write(value: EnterOrderAnswer): Json = fieldsOf(
        "caseId" to TextForm.write(value.caseId),
        "missing" to ListForm(EnterOrderMissingForm).write(value.missing),
    )
}

enum class EnterOrderMissing(override val text: String) : Word {
    NUMBER("number"),
    OFFICER("officer"),
    LAW("law"),
    LINKS("links"),
    PAPERS("papers"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object EnterOrderMissingForm : Form<EnterOrderMissing> by WordForm(EnterOrderMissing.entries, EnterOrderMissing.UNKNOWN)

data class AddPaperBody(
    val sha256: String,
    val bytes: Long,
    val type: AddPaperBodyType,
)

internal object AddPaperBodyForm : Form<AddPaperBody> {
    override fun read(json: Json): AddPaperBody {
        val from = json.fields()
        return AddPaperBody(
            sha256 = from.must("sha256", TextForm),
            bytes = from.must("bytes", WholeForm),
            type = from.must("type", AddPaperBodyTypeForm),
        )
    }

    override fun write(value: AddPaperBody): Json = fieldsOf(
        "sha256" to TextForm.write(value.sha256),
        "bytes" to WholeForm.write(value.bytes),
        "type" to AddPaperBodyTypeForm.write(value.type),
    )
}

enum class AddPaperBodyType(override val text: String) : Word {
    APPLICATION_PDF("application/pdf"),
    IMAGE_JPEG("image/jpeg"),
    IMAGE_PNG("image/png"),
}

internal object AddPaperBodyTypeForm : Form<AddPaperBodyType> by WordForm(AddPaperBodyType.entries)

data class AddPaperAnswer(
    val missing: List<EnterOrderMissing>,
    val upload: AddPaperUpload?,
)

internal object AddPaperAnswerForm : Form<AddPaperAnswer> {
    override fun read(json: Json): AddPaperAnswer {
        val from = json.fields()
        return AddPaperAnswer(
            missing = from.must("missing", ListForm(EnterOrderMissingForm)),
            upload = from.must("upload", MaybeForm(AddPaperUploadForm)),
        )
    }

    override fun write(value: AddPaperAnswer): Json = fieldsOf(
        "missing" to ListForm(EnterOrderMissingForm).write(value.missing),
        "upload" to MaybeForm(AddPaperUploadForm).write(value.upload),
    )
}

data class AddPaperUpload(
    val url: String,
    val headers: Map<String, String>,
)

internal object AddPaperUploadForm : Form<AddPaperUpload> {
    override fun read(json: Json): AddPaperUpload {
        val from = json.fields()
        return AddPaperUpload(
            url = from.must("url", TextForm),
            headers = from.must("headers", MapForm(TextForm)),
        )
    }

    override fun write(value: AddPaperUpload): Json = fieldsOf(
        "url" to TextForm.write(value.url),
        "headers" to MapForm(TextForm).write(value.headers),
    )
}

data class LabelDramaBody(
    val ai: Boolean,
    val reason: LabelDramaBodyReason,
    val place: DecideCaseBodyPlace? = null,
)

internal object LabelDramaBodyForm : Form<LabelDramaBody> {
    override fun read(json: Json): LabelDramaBody {
        val from = json.fields()
        return LabelDramaBody(
            ai = from.must("ai", FlagForm),
            reason = from.must("reason", LabelDramaBodyReasonForm),
            place = from.may("place", DecideCaseBodyPlaceForm),
        )
    }

    override fun write(value: LabelDramaBody): Json = fieldsOf(
        "ai" to FlagForm.write(value.ai),
        "reason" to LabelDramaBodyReasonForm.write(value.reason),
        "place" to value.place?.let { DecideCaseBodyPlaceForm.write(it) },
    )
}

enum class LabelDramaBodyReason(override val text: String) : Word {
    FILE_MARK("file_mark"),
    VIEWER_REPORT("viewer_report"),
    OWN_LOOK("own_look"),
    WRONG_LABEL("wrong_label"),
}

internal object LabelDramaBodyReasonForm : Form<LabelDramaBodyReason> by WordForm(LabelDramaBodyReason.entries)

data class RateDramaBody(
    val rating: CreateDramaBodyRating,
    val descriptors: List<CreateDramaBodyDescriptor>,
    val place: DecideCaseBodyPlace? = null,
)

internal object RateDramaBodyForm : Form<RateDramaBody> {
    override fun read(json: Json): RateDramaBody {
        val from = json.fields()
        return RateDramaBody(
            rating = from.must("rating", CreateDramaBodyRatingForm),
            descriptors = from.must("descriptors", ListForm(CreateDramaBodyDescriptorForm)),
            place = from.may("place", DecideCaseBodyPlaceForm),
        )
    }

    override fun write(value: RateDramaBody): Json = fieldsOf(
        "rating" to CreateDramaBodyRatingForm.write(value.rating),
        "descriptors" to ListForm(CreateDramaBodyDescriptorForm).write(value.descriptors),
        "place" to value.place?.let { DecideCaseBodyPlaceForm.write(it) },
    )
}

data class GetGrievanceOfficerAnswer(
    val name: String,
    val email: String,
    val phone: String,
    val address: String,
    val acknowledgeHours: Long,
    val decideDays: Long,
) {
    override fun toString(): String = "GetGrievanceOfficerAnswer"
}

internal object GetGrievanceOfficerAnswerForm : Form<GetGrievanceOfficerAnswer> {
    override fun read(json: Json): GetGrievanceOfficerAnswer {
        val from = json.fields()
        return GetGrievanceOfficerAnswer(
            name = from.must("name", TextForm),
            email = from.must("email", TextForm),
            phone = from.must("phone", TextForm),
            address = from.must("address", TextForm),
            acknowledgeHours = from.must("acknowledgeHours", WholeForm),
            decideDays = from.must("decideDays", WholeForm),
        )
    }

    override fun write(value: GetGrievanceOfficerAnswer): Json = fieldsOf(
        "name" to TextForm.write(value.name),
        "email" to TextForm.write(value.email),
        "phone" to TextForm.write(value.phone),
        "address" to TextForm.write(value.address),
        "acknowledgeHours" to WholeForm.write(value.acknowledgeHours),
        "decideDays" to WholeForm.write(value.decideDays),
    )
}

data class GetMonthlyReportAnswer(
    val month: String,
    val reports: Long,
    val cases: List<GetMonthlyReportCase>,
    val orders: Long,
    val foundByMachine: Long,
    val appeals: Long,
    val overturned: Long,
    val claims: Long,
    val returned: Long,
    val late: List<GetMonthlyReportLate>,
)

internal object GetMonthlyReportAnswerForm : Form<GetMonthlyReportAnswer> {
    override fun read(json: Json): GetMonthlyReportAnswer {
        val from = json.fields()
        return GetMonthlyReportAnswer(
            month = from.must("month", TextForm),
            reports = from.must("reports", WholeForm),
            cases = from.must("cases", ListForm(GetMonthlyReportCaseForm)),
            orders = from.must("orders", WholeForm),
            foundByMachine = from.must("foundByMachine", WholeForm),
            appeals = from.must("appeals", WholeForm),
            overturned = from.must("overturned", WholeForm),
            claims = from.must("claims", WholeForm),
            returned = from.must("returned", WholeForm),
            late = from.must("late", ListForm(GetMonthlyReportLateForm)),
        )
    }

    override fun write(value: GetMonthlyReportAnswer): Json = fieldsOf(
        "month" to TextForm.write(value.month),
        "reports" to WholeForm.write(value.reports),
        "cases" to ListForm(GetMonthlyReportCaseForm).write(value.cases),
        "orders" to WholeForm.write(value.orders),
        "foundByMachine" to WholeForm.write(value.foundByMachine),
        "appeals" to WholeForm.write(value.appeals),
        "overturned" to WholeForm.write(value.overturned),
        "claims" to WholeForm.write(value.claims),
        "returned" to WholeForm.write(value.returned),
        "late" to ListForm(GetMonthlyReportLateForm).write(value.late),
    )
}

data class GetMonthlyReportCase(
    val category: String,
    val opened: Long,
    val decided: Long,
    val removed: Long,
    val labelled: Long,
    val late: Long,
)

internal object GetMonthlyReportCaseForm : Form<GetMonthlyReportCase> {
    override fun read(json: Json): GetMonthlyReportCase {
        val from = json.fields()
        return GetMonthlyReportCase(
            category = from.must("category", TextForm),
            opened = from.must("opened", WholeForm),
            decided = from.must("decided", WholeForm),
            removed = from.must("removed", WholeForm),
            labelled = from.must("labelled", WholeForm),
            late = from.must("late", WholeForm),
        )
    }

    override fun write(value: GetMonthlyReportCase): Json = fieldsOf(
        "category" to TextForm.write(value.category),
        "opened" to WholeForm.write(value.opened),
        "decided" to WholeForm.write(value.decided),
        "removed" to WholeForm.write(value.removed),
        "labelled" to WholeForm.write(value.labelled),
        "late" to WholeForm.write(value.late),
    )
}

data class GetMonthlyReportLate(
    val id: String,
    val category: String,
    val dueAt: String,
    val decidedAt: String?,
)

internal object GetMonthlyReportLateForm : Form<GetMonthlyReportLate> {
    override fun read(json: Json): GetMonthlyReportLate {
        val from = json.fields()
        return GetMonthlyReportLate(
            id = from.must("id", TextForm),
            category = from.must("category", TextForm),
            dueAt = from.must("dueAt", TextForm),
            decidedAt = from.must("decidedAt", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetMonthlyReportLate): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "category" to TextForm.write(value.category),
        "dueAt" to TextForm.write(value.dueAt),
        "decidedAt" to MaybeForm(TextForm).write(value.decidedAt),
    )
}

data class GetCaseAccessAnswer(
    val since: String,
    val status: String,
    val grants: List<GetCaseAccessGrant>,
)

internal object GetCaseAccessAnswerForm : Form<GetCaseAccessAnswer> {
    override fun read(json: Json): GetCaseAccessAnswer {
        val from = json.fields()
        return GetCaseAccessAnswer(
            since = from.must("since", TextForm),
            status = from.must("status", TextForm),
            grants = from.must("grants", ListForm(GetCaseAccessGrantForm)),
        )
    }

    override fun write(value: GetCaseAccessAnswer): Json = fieldsOf(
        "since" to TextForm.write(value.since),
        "status" to TextForm.write(value.status),
        "grants" to ListForm(GetCaseAccessGrantForm).write(value.grants),
    )
}

data class GetCaseAccessGrant(
    val id: String,
    val dramaId: String,
    val title: String,
    /** Null: the whole drama */
    val episode: Long?,
    val source: String,
    val state: GetCaseAccessGrantState,
    val from: String,
    val until: String?,
    val takenBackAt: String?,
    val lines: List<GetCaseAccessGrantLine>,
    val watched: List<GetCaseAccessGrantWatched>,
)

internal object GetCaseAccessGrantForm : Form<GetCaseAccessGrant> {
    override fun read(json: Json): GetCaseAccessGrant {
        val from = json.fields()
        return GetCaseAccessGrant(
            id = from.must("id", TextForm),
            dramaId = from.must("dramaId", TextForm),
            title = from.must("title", TextForm),
            episode = from.must("episode", MaybeForm(WholeForm)),
            source = from.must("source", TextForm),
            state = from.must("state", GetCaseAccessGrantStateForm),
            from = from.must("from", TextForm),
            until = from.must("until", MaybeForm(TextForm)),
            takenBackAt = from.must("takenBackAt", MaybeForm(TextForm)),
            lines = from.must("lines", ListForm(GetCaseAccessGrantLineForm)),
            watched = from.must("watched", ListForm(GetCaseAccessGrantWatchedForm)),
        )
    }

    override fun write(value: GetCaseAccessGrant): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "dramaId" to TextForm.write(value.dramaId),
        "title" to TextForm.write(value.title),
        "episode" to MaybeForm(WholeForm).write(value.episode),
        "source" to TextForm.write(value.source),
        "state" to GetCaseAccessGrantStateForm.write(value.state),
        "from" to TextForm.write(value.from),
        "until" to MaybeForm(TextForm).write(value.until),
        "takenBackAt" to MaybeForm(TextForm).write(value.takenBackAt),
        "lines" to ListForm(GetCaseAccessGrantLineForm).write(value.lines),
        "watched" to ListForm(GetCaseAccessGrantWatchedForm).write(value.watched),
    )
}

enum class GetCaseAccessGrantState(override val text: String) : Word {
    OPEN("open"),
    LATER("later"),
    ENDED("ended"),
    TAKEN_BACK("taken_back"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetCaseAccessGrantStateForm : Form<GetCaseAccessGrantState> by WordForm(GetCaseAccessGrantState.entries, GetCaseAccessGrantState.UNKNOWN)

data class GetCaseAccessGrantLine(
    val at: String,
    val move: String,
    val until: String?,
    val why: String?,
)

internal object GetCaseAccessGrantLineForm : Form<GetCaseAccessGrantLine> {
    override fun read(json: Json): GetCaseAccessGrantLine {
        val from = json.fields()
        return GetCaseAccessGrantLine(
            at = from.must("at", TextForm),
            move = from.must("move", TextForm),
            until = from.must("until", MaybeForm(TextForm)),
            why = from.must("why", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetCaseAccessGrantLine): Json = fieldsOf(
        "at" to TextForm.write(value.at),
        "move" to TextForm.write(value.move),
        "until" to MaybeForm(TextForm).write(value.until),
        "why" to MaybeForm(TextForm).write(value.why),
    )
}

data class GetCaseAccessGrantWatched(
    val number: Long,
    val finished: Boolean,
    val at: String,
) {
    override fun toString(): String = "GetCaseAccessGrantWatched"
}

internal object GetCaseAccessGrantWatchedForm : Form<GetCaseAccessGrantWatched> {
    override fun read(json: Json): GetCaseAccessGrantWatched {
        val from = json.fields()
        return GetCaseAccessGrantWatched(
            number = from.must("number", WholeForm),
            finished = from.must("finished", FlagForm),
            at = from.must("at", TextForm),
        )
    }

    override fun write(value: GetCaseAccessGrantWatched): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "finished" to FlagForm.write(value.finished),
        "at" to TextForm.write(value.at),
    )
}

data class ListDutyAnswer(
    val items: List<ListDutyItem>,
)

internal object ListDutyAnswerForm : Form<ListDutyAnswer> {
    override fun read(json: Json): ListDutyAnswer {
        val from = json.fields()
        return ListDutyAnswer(
            items = from.must("items", ListForm(ListDutyItemForm)),
        )
    }

    override fun write(value: ListDutyAnswer): Json = fieldsOf(
        "items" to ListForm(ListDutyItemForm).write(value.items),
    )
}

data class ListDutyItem(
    val day: String,
    val reviewers: List<String>,
    val night: String,
)

internal object ListDutyItemForm : Form<ListDutyItem> {
    override fun read(json: Json): ListDutyItem {
        val from = json.fields()
        return ListDutyItem(
            day = from.must("day", TextForm),
            reviewers = from.must("reviewers", ListForm(TextForm)),
            night = from.must("night", TextForm),
        )
    }

    override fun write(value: ListDutyItem): Json = fieldsOf(
        "day" to TextForm.write(value.day),
        "reviewers" to ListForm(TextForm).write(value.reviewers),
        "night" to TextForm.write(value.night),
    )
}

data class SaveDutyBody(
    val month: String,
    val days: List<SaveDutyBodyDay>,
)

internal object SaveDutyBodyForm : Form<SaveDutyBody> {
    override fun read(json: Json): SaveDutyBody {
        val from = json.fields()
        return SaveDutyBody(
            month = from.must("month", TextForm),
            days = from.must("days", ListForm(SaveDutyBodyDayForm)),
        )
    }

    override fun write(value: SaveDutyBody): Json = fieldsOf(
        "month" to TextForm.write(value.month),
        "days" to ListForm(SaveDutyBodyDayForm).write(value.days),
    )
}

data class SaveDutyBodyDay(
    val day: Day,
    val reviewers: List<String>,
    val night: String?,
)

internal object SaveDutyBodyDayForm : Form<SaveDutyBodyDay> {
    override fun read(json: Json): SaveDutyBodyDay {
        val from = json.fields()
        return SaveDutyBodyDay(
            day = from.must("day", DayForm),
            reviewers = from.must("reviewers", ListForm(TextForm)),
            night = from.must("night", MaybeForm(TextForm)),
        )
    }

    override fun write(value: SaveDutyBodyDay): Json = fieldsOf(
        "day" to DayForm.write(value.day),
        "reviewers" to ListForm(TextForm).write(value.reviewers),
        "night" to MaybeForm(TextForm).write(value.night),
    )
}

data class SaveDutyAnswer(
    val days: Long,
)

internal object SaveDutyAnswerForm : Form<SaveDutyAnswer> {
    override fun read(json: Json): SaveDutyAnswer {
        val from = json.fields()
        return SaveDutyAnswer(
            days = from.must("days", WholeForm),
        )
    }

    override fun write(value: SaveDutyAnswer): Json = fieldsOf(
        "days" to WholeForm.write(value.days),
    )
}

data class ListMyNoticesAnswer(
    val items: List<ListMyNoticesItem>,
)

internal object ListMyNoticesAnswerForm : Form<ListMyNoticesAnswer> {
    override fun read(json: Json): ListMyNoticesAnswer {
        val from = json.fields()
        return ListMyNoticesAnswer(
            items = from.must("items", ListForm(ListMyNoticesItemForm)),
        )
    }

    override fun write(value: ListMyNoticesAnswer): Json = fieldsOf(
        "items" to ListForm(ListMyNoticesItemForm).write(value.items),
    )
}

data class ListMyNoticesItem(
    val id: String,
    val targetKind: String,
    val targetId: String,
    val drama: String?,
    val episode: Long?,
    val second: Long?,
    val appeal: ListMyNoticesItemAppeal?,
    val canCounter: Boolean,
    val kind: String,
    val rule: String,
    val until: String?,
    val detail: String?,
    val createdAt: String,
    val appealUntil: String?,
    val left: String?,
    val level: String?,
    val link: String?,
    val count: Long,
    val en: ListMyNoticesItemEn,
    val hi: ListMyNoticesItemEn,
)

internal object ListMyNoticesItemForm : Form<ListMyNoticesItem> {
    override fun read(json: Json): ListMyNoticesItem {
        val from = json.fields()
        return ListMyNoticesItem(
            id = from.must("id", TextForm),
            targetKind = from.must("targetKind", TextForm),
            targetId = from.must("targetId", TextForm),
            drama = from.must("drama", MaybeForm(TextForm)),
            episode = from.must("episode", MaybeForm(WholeForm)),
            second = from.must("second", MaybeForm(WholeForm)),
            appeal = from.must("appeal", MaybeForm(ListMyNoticesItemAppealForm)),
            canCounter = from.must("canCounter", FlagForm),
            kind = from.must("kind", TextForm),
            rule = from.must("rule", TextForm),
            until = from.must("until", MaybeForm(TextForm)),
            detail = from.must("detail", MaybeForm(TextForm)),
            createdAt = from.must("createdAt", TextForm),
            appealUntil = from.must("appealUntil", MaybeForm(TextForm)),
            left = from.must("left", MaybeForm(TextForm)),
            level = from.must("level", MaybeForm(TextForm)),
            link = from.must("link", MaybeForm(TextForm)),
            count = from.must("count", WholeForm),
            en = from.must("en", ListMyNoticesItemEnForm),
            hi = from.must("hi", ListMyNoticesItemEnForm),
        )
    }

    override fun write(value: ListMyNoticesItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "targetKind" to TextForm.write(value.targetKind),
        "targetId" to TextForm.write(value.targetId),
        "drama" to MaybeForm(TextForm).write(value.drama),
        "episode" to MaybeForm(WholeForm).write(value.episode),
        "second" to MaybeForm(WholeForm).write(value.second),
        "appeal" to MaybeForm(ListMyNoticesItemAppealForm).write(value.appeal),
        "canCounter" to FlagForm.write(value.canCounter),
        "kind" to TextForm.write(value.kind),
        "rule" to TextForm.write(value.rule),
        "until" to MaybeForm(TextForm).write(value.until),
        "detail" to MaybeForm(TextForm).write(value.detail),
        "createdAt" to TextForm.write(value.createdAt),
        "appealUntil" to MaybeForm(TextForm).write(value.appealUntil),
        "left" to MaybeForm(TextForm).write(value.left),
        "level" to MaybeForm(TextForm).write(value.level),
        "link" to MaybeForm(TextForm).write(value.link),
        "count" to WholeForm.write(value.count),
        "en" to ListMyNoticesItemEnForm.write(value.en),
        "hi" to ListMyNoticesItemEnForm.write(value.hi),
    )
}

enum class ListMyNoticesItemAppeal(override val text: String) : Word {
    POSSIBLE("possible"),
    OPEN("open"),
    UPHELD("upheld"),
    OVERTURNED("overturned"),
    RATED("rated"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object ListMyNoticesItemAppealForm : Form<ListMyNoticesItemAppeal> by WordForm(ListMyNoticesItemAppeal.entries, ListMyNoticesItemAppeal.UNKNOWN)

data class ListMyNoticesItemEn(
    val title: String,
    val body: String,
)

internal object ListMyNoticesItemEnForm : Form<ListMyNoticesItemEn> {
    override fun read(json: Json): ListMyNoticesItemEn {
        val from = json.fields()
        return ListMyNoticesItemEn(
            title = from.must("title", TextForm),
            body = from.must("body", TextForm),
        )
    }

    override fun write(value: ListMyNoticesItemEn): Json = fieldsOf(
        "title" to TextForm.write(value.title),
        "body" to TextForm.write(value.body),
    )
}

data class GetMyNoticeAnswer(
    val id: String,
    val targetKind: String,
    val targetId: String,
    val drama: String?,
    val episode: Long?,
    val second: Long?,
    val appeal: ListMyNoticesItemAppeal?,
    val canCounter: Boolean,
    val kind: String,
    val rule: String,
    val until: String?,
    val detail: String?,
    val createdAt: String,
    val appealUntil: String?,
    val left: String?,
    val level: String?,
    val link: String?,
    val count: Long,
    val en: ListMyNoticesItemEn,
    val hi: ListMyNoticesItemEn,
    val lines: List<GetMyNoticeLine>,
)

internal object GetMyNoticeAnswerForm : Form<GetMyNoticeAnswer> {
    override fun read(json: Json): GetMyNoticeAnswer {
        val from = json.fields()
        return GetMyNoticeAnswer(
            id = from.must("id", TextForm),
            targetKind = from.must("targetKind", TextForm),
            targetId = from.must("targetId", TextForm),
            drama = from.must("drama", MaybeForm(TextForm)),
            episode = from.must("episode", MaybeForm(WholeForm)),
            second = from.must("second", MaybeForm(WholeForm)),
            appeal = from.must("appeal", MaybeForm(ListMyNoticesItemAppealForm)),
            canCounter = from.must("canCounter", FlagForm),
            kind = from.must("kind", TextForm),
            rule = from.must("rule", TextForm),
            until = from.must("until", MaybeForm(TextForm)),
            detail = from.must("detail", MaybeForm(TextForm)),
            createdAt = from.must("createdAt", TextForm),
            appealUntil = from.must("appealUntil", MaybeForm(TextForm)),
            left = from.must("left", MaybeForm(TextForm)),
            level = from.must("level", MaybeForm(TextForm)),
            link = from.must("link", MaybeForm(TextForm)),
            count = from.must("count", WholeForm),
            en = from.must("en", ListMyNoticesItemEnForm),
            hi = from.must("hi", ListMyNoticesItemEnForm),
            lines = from.must("lines", ListForm(GetMyNoticeLineForm)),
        )
    }

    override fun write(value: GetMyNoticeAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "targetKind" to TextForm.write(value.targetKind),
        "targetId" to TextForm.write(value.targetId),
        "drama" to MaybeForm(TextForm).write(value.drama),
        "episode" to MaybeForm(WholeForm).write(value.episode),
        "second" to MaybeForm(WholeForm).write(value.second),
        "appeal" to MaybeForm(ListMyNoticesItemAppealForm).write(value.appeal),
        "canCounter" to FlagForm.write(value.canCounter),
        "kind" to TextForm.write(value.kind),
        "rule" to TextForm.write(value.rule),
        "until" to MaybeForm(TextForm).write(value.until),
        "detail" to MaybeForm(TextForm).write(value.detail),
        "createdAt" to TextForm.write(value.createdAt),
        "appealUntil" to MaybeForm(TextForm).write(value.appealUntil),
        "left" to MaybeForm(TextForm).write(value.left),
        "level" to MaybeForm(TextForm).write(value.level),
        "link" to MaybeForm(TextForm).write(value.link),
        "count" to WholeForm.write(value.count),
        "en" to ListMyNoticesItemEnForm.write(value.en),
        "hi" to ListMyNoticesItemEnForm.write(value.hi),
        "lines" to ListForm(GetMyNoticeLineForm).write(value.lines),
    )
}

data class GetMyNoticeLine(
    val id: String,
    val targetKind: String,
    val targetId: String,
    val drama: String?,
    val episode: Long?,
    val second: Long?,
    val appeal: ListMyNoticesItemAppeal?,
    val canCounter: Boolean,
)

internal object GetMyNoticeLineForm : Form<GetMyNoticeLine> {
    override fun read(json: Json): GetMyNoticeLine {
        val from = json.fields()
        return GetMyNoticeLine(
            id = from.must("id", TextForm),
            targetKind = from.must("targetKind", TextForm),
            targetId = from.must("targetId", TextForm),
            drama = from.must("drama", MaybeForm(TextForm)),
            episode = from.must("episode", MaybeForm(WholeForm)),
            second = from.must("second", MaybeForm(WholeForm)),
            appeal = from.must("appeal", MaybeForm(ListMyNoticesItemAppealForm)),
            canCounter = from.must("canCounter", FlagForm),
        )
    }

    override fun write(value: GetMyNoticeLine): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "targetKind" to TextForm.write(value.targetKind),
        "targetId" to TextForm.write(value.targetId),
        "drama" to MaybeForm(TextForm).write(value.drama),
        "episode" to MaybeForm(WholeForm).write(value.episode),
        "second" to MaybeForm(WholeForm).write(value.second),
        "appeal" to MaybeForm(ListMyNoticesItemAppealForm).write(value.appeal),
        "canCounter" to FlagForm.write(value.canCounter),
    )
}

data class AppealNoticeBody(
    val text: String,
    val line: String? = null,
)

internal object AppealNoticeBodyForm : Form<AppealNoticeBody> {
    override fun read(json: Json): AppealNoticeBody {
        val from = json.fields()
        return AppealNoticeBody(
            text = from.must("text", TextForm),
            line = from.may("line", TextForm),
        )
    }

    override fun write(value: AppealNoticeBody): Json = fieldsOf(
        "text" to TextForm.write(value.text),
        "line" to value.line?.let { TextForm.write(it) },
    )
}

data class AppealNoticeAnswer(
    val id: String,
    val lines: Long,
)

internal object AppealNoticeAnswerForm : Form<AppealNoticeAnswer> {
    override fun read(json: Json): AppealNoticeAnswer {
        val from = json.fields()
        return AppealNoticeAnswer(
            id = from.must("id", TextForm),
            lines = from.must("lines", WholeForm),
        )
    }

    override fun write(value: AppealNoticeAnswer): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "lines" to WholeForm.write(value.lines),
    )
}

data class GetMyStandingAnswer(
    val uploadsPerDay: Long,
    val pausedUntil: String?,
    val strikes: List<GetMyStandingStrike>,
)

internal object GetMyStandingAnswerForm : Form<GetMyStandingAnswer> {
    override fun read(json: Json): GetMyStandingAnswer {
        val from = json.fields()
        return GetMyStandingAnswer(
            uploadsPerDay = from.must("uploadsPerDay", WholeForm),
            pausedUntil = from.must("pausedUntil", MaybeForm(TextForm)),
            strikes = from.must("strikes", ListForm(GetMyStandingStrikeForm)),
        )
    }

    override fun write(value: GetMyStandingAnswer): Json = fieldsOf(
        "uploadsPerDay" to WholeForm.write(value.uploadsPerDay),
        "pausedUntil" to MaybeForm(TextForm).write(value.pausedUntil),
        "strikes" to ListForm(GetMyStandingStrikeForm).write(value.strikes),
    )
}

data class GetMyStandingStrike(
    val level: String,
    val rule: String,
    val createdAt: String,
    val endsAt: String,
    val pausedUntil: String?,
)

internal object GetMyStandingStrikeForm : Form<GetMyStandingStrike> {
    override fun read(json: Json): GetMyStandingStrike {
        val from = json.fields()
        return GetMyStandingStrike(
            level = from.must("level", TextForm),
            rule = from.must("rule", TextForm),
            createdAt = from.must("createdAt", TextForm),
            endsAt = from.must("endsAt", TextForm),
            pausedUntil = from.must("pausedUntil", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetMyStandingStrike): Json = fieldsOf(
        "level" to TextForm.write(value.level),
        "rule" to TextForm.write(value.rule),
        "createdAt" to TextForm.write(value.createdAt),
        "endsAt" to TextForm.write(value.endsAt),
        "pausedUntil" to MaybeForm(TextForm).write(value.pausedUntil),
    )
}

data class GetRulesAnswer(
    val items: List<GetRulesItem>,
)

internal object GetRulesAnswerForm : Form<GetRulesAnswer> {
    override fun read(json: Json): GetRulesAnswer {
        val from = json.fields()
        return GetRulesAnswer(
            items = from.must("items", ListForm(GetRulesItemForm)),
        )
    }

    override fun write(value: GetRulesAnswer): Json = fieldsOf(
        "items" to ListForm(GetRulesItemForm).write(value.items),
    )
}

data class GetRulesItem(
    val scope: String,
    val edition: Long,
    val locale: String,
    val body: String,
    val digest: String,
    val publishedAt: String,
)

internal object GetRulesItemForm : Form<GetRulesItem> {
    override fun read(json: Json): GetRulesItem {
        val from = json.fields()
        return GetRulesItem(
            scope = from.must("scope", TextForm),
            edition = from.must("edition", WholeForm),
            locale = from.must("locale", TextForm),
            body = from.must("body", TextForm),
            digest = from.must("digest", TextForm),
            publishedAt = from.must("publishedAt", TextForm),
        )
    }

    override fun write(value: GetRulesItem): Json = fieldsOf(
        "scope" to TextForm.write(value.scope),
        "edition" to WholeForm.write(value.edition),
        "locale" to TextForm.write(value.locale),
        "body" to TextForm.write(value.body),
        "digest" to TextForm.write(value.digest),
        "publishedAt" to TextForm.write(value.publishedAt),
    )
}

data class GetOpenRulesAnswer(
    val open: List<String>,
)

internal object GetOpenRulesAnswerForm : Form<GetOpenRulesAnswer> {
    override fun read(json: Json): GetOpenRulesAnswer {
        val from = json.fields()
        return GetOpenRulesAnswer(
            open = from.must("open", ListForm(TextForm)),
        )
    }

    override fun write(value: GetOpenRulesAnswer): Json = fieldsOf(
        "open" to ListForm(TextForm).write(value.open),
    )
}

data class AcceptRulesBody(
    val scope: AcceptRulesBodyScope,
    val edition: Long,
    val digest: String,
)

internal object AcceptRulesBodyForm : Form<AcceptRulesBody> {
    override fun read(json: Json): AcceptRulesBody {
        val from = json.fields()
        return AcceptRulesBody(
            scope = from.must("scope", AcceptRulesBodyScopeForm),
            edition = from.must("edition", WholeForm),
            digest = from.must("digest", TextForm),
        )
    }

    override fun write(value: AcceptRulesBody): Json = fieldsOf(
        "scope" to AcceptRulesBodyScopeForm.write(value.scope),
        "edition" to WholeForm.write(value.edition),
        "digest" to TextForm.write(value.digest),
    )
}

enum class AcceptRulesBodyScope(override val text: String) : Word {
    COMMUNITY("community"),
    CREATOR("creator"),
    PRIVACY("privacy"),
}

internal object AcceptRulesBodyScopeForm : Form<AcceptRulesBodyScope> by WordForm(AcceptRulesBodyScope.entries)

data class AcceptRulesAnswer(
    val accepted: Boolean,
)

internal object AcceptRulesAnswerForm : Form<AcceptRulesAnswer> {
    override fun read(json: Json): AcceptRulesAnswer {
        val from = json.fields()
        return AcceptRulesAnswer(
            accepted = from.must("accepted", FlagForm),
        )
    }

    override fun write(value: AcceptRulesAnswer): Json = fieldsOf(
        "accepted" to FlagForm.write(value.accepted),
    )
}

data class PublishRulesBody(
    val scope: AcceptRulesBodyScope,
    val en: String,
    val hi: String,
)

internal object PublishRulesBodyForm : Form<PublishRulesBody> {
    override fun read(json: Json): PublishRulesBody {
        val from = json.fields()
        return PublishRulesBody(
            scope = from.must("scope", AcceptRulesBodyScopeForm),
            en = from.must("en", TextForm),
            hi = from.must("hi", TextForm),
        )
    }

    override fun write(value: PublishRulesBody): Json = fieldsOf(
        "scope" to AcceptRulesBodyScopeForm.write(value.scope),
        "en" to TextForm.write(value.en),
        "hi" to TextForm.write(value.hi),
    )
}

data class PublishRulesAnswer(
    val edition: Long,
)

internal object PublishRulesAnswerForm : Form<PublishRulesAnswer> {
    override fun read(json: Json): PublishRulesAnswer {
        val from = json.fields()
        return PublishRulesAnswer(
            edition = from.must("edition", WholeForm),
        )
    }

    override fun write(value: PublishRulesAnswer): Json = fieldsOf(
        "edition" to WholeForm.write(value.edition),
    )
}

data class GetConsentsAnswer(
    val messages: Boolean,
    val suggestions: Boolean,
    val research: Boolean,
    val offers: Boolean,
)

internal object GetConsentsAnswerForm : Form<GetConsentsAnswer> {
    override fun read(json: Json): GetConsentsAnswer {
        val from = json.fields()
        return GetConsentsAnswer(
            messages = from.must("messages", FlagForm),
            suggestions = from.must("suggestions", FlagForm),
            research = from.must("research", FlagForm),
            offers = from.must("offers", FlagForm),
        )
    }

    override fun write(value: GetConsentsAnswer): Json = fieldsOf(
        "messages" to FlagForm.write(value.messages),
        "suggestions" to FlagForm.write(value.suggestions),
        "research" to FlagForm.write(value.research),
        "offers" to FlagForm.write(value.offers),
    )
}

data class SetConsentBody(
    val purpose: SetConsentBodyPurpose,
    val given: Boolean,
    val edition: Long,
    val locale: SetScreenLanguageBodyLanguage,
    val at: Moment,
)

internal object SetConsentBodyForm : Form<SetConsentBody> {
    override fun read(json: Json): SetConsentBody {
        val from = json.fields()
        return SetConsentBody(
            purpose = from.must("purpose", SetConsentBodyPurposeForm),
            given = from.must("given", FlagForm),
            edition = from.must("edition", WholeForm),
            locale = from.must("locale", SetScreenLanguageBodyLanguageForm),
            at = from.must("at", MomentForm),
        )
    }

    override fun write(value: SetConsentBody): Json = fieldsOf(
        "purpose" to SetConsentBodyPurposeForm.write(value.purpose),
        "given" to FlagForm.write(value.given),
        "edition" to WholeForm.write(value.edition),
        "locale" to SetScreenLanguageBodyLanguageForm.write(value.locale),
        "at" to MomentForm.write(value.at),
    )
}

enum class SetConsentBodyPurpose(override val text: String) : Word {
    MESSAGES("messages"),
    SUGGESTIONS("suggestions"),
    RESEARCH("research"),
    OFFERS("offers"),
}

internal object SetConsentBodyPurposeForm : Form<SetConsentBodyPurpose> by WordForm(SetConsentBodyPurpose.entries)

data class GetDeletionAnswer(
    val state: GetDeletionState,
    val receipt: String?,
    val askedAt: String?,
    val eraseAt: String?,
    val dueAt: String?,
    val dramas: Long,
    val planned: Long,
    val uploads: Long,
    val holders: Long,
    /** Numbered records of access that stay by law, without the person */
    val accessRecords: Long,
)

internal object GetDeletionAnswerForm : Form<GetDeletionAnswer> {
    override fun read(json: Json): GetDeletionAnswer {
        val from = json.fields()
        return GetDeletionAnswer(
            state = from.must("state", GetDeletionStateForm),
            receipt = from.must("receipt", MaybeForm(TextForm)),
            askedAt = from.must("askedAt", MaybeForm(TextForm)),
            eraseAt = from.must("eraseAt", MaybeForm(TextForm)),
            dueAt = from.must("dueAt", MaybeForm(TextForm)),
            dramas = from.must("dramas", WholeForm),
            planned = from.must("planned", WholeForm),
            uploads = from.must("uploads", WholeForm),
            holders = from.must("holders", WholeForm),
            accessRecords = from.must("accessRecords", WholeForm),
        )
    }

    override fun write(value: GetDeletionAnswer): Json = fieldsOf(
        "state" to GetDeletionStateForm.write(value.state),
        "receipt" to MaybeForm(TextForm).write(value.receipt),
        "askedAt" to MaybeForm(TextForm).write(value.askedAt),
        "eraseAt" to MaybeForm(TextForm).write(value.eraseAt),
        "dueAt" to MaybeForm(TextForm).write(value.dueAt),
        "dramas" to WholeForm.write(value.dramas),
        "planned" to WholeForm.write(value.planned),
        "uploads" to WholeForm.write(value.uploads),
        "holders" to WholeForm.write(value.holders),
        "accessRecords" to WholeForm.write(value.accessRecords),
    )
}

enum class GetDeletionState(override val text: String) : Word {
    NONE("none"),
    WAITING("waiting"),
    ERASING("erasing"),
    DONE("done"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetDeletionStateForm : Form<GetDeletionState> by WordForm(GetDeletionState.entries, GetDeletionState.UNKNOWN)

data object DeleteAccountBody

internal object DeleteAccountBodyForm : Form<DeleteAccountBody> {
    override fun read(json: Json): DeleteAccountBody = DeleteAccountBody

    override fun write(value: DeleteAccountBody): Json = fieldsOf(
        "confirm" to Json.Flag(true),
    )
}

data class UndoDeletionAnswer(
    val undone: Boolean,
)

internal object UndoDeletionAnswerForm : Form<UndoDeletionAnswer> {
    override fun read(json: Json): UndoDeletionAnswer {
        val from = json.fields()
        return UndoDeletionAnswer(
            undone = from.must("undone", FlagForm),
        )
    }

    override fun write(value: UndoDeletionAnswer): Json = fieldsOf(
        "undone" to FlagForm.write(value.undone),
    )
}

data class ListExportsAnswer(
    val items: List<ListExportsItem>,
)

internal object ListExportsAnswerForm : Form<ListExportsAnswer> {
    override fun read(json: Json): ListExportsAnswer {
        val from = json.fields()
        return ListExportsAnswer(
            items = from.must("items", ListForm(ListExportsItemForm)),
        )
    }

    override fun write(value: ListExportsAnswer): Json = fieldsOf(
        "items" to ListForm(ListExportsItemForm).write(value.items),
    )
}

data class ListExportsItem(
    val id: String,
    val state: ListExportsItemState,
    val askedAt: String,
    val endsAt: String?,
    val bytes: Long?,
    val downloadsLeft: Long,
)

internal object ListExportsItemForm : Form<ListExportsItem> {
    override fun read(json: Json): ListExportsItem {
        val from = json.fields()
        return ListExportsItem(
            id = from.must("id", TextForm),
            state = from.must("state", ListExportsItemStateForm),
            askedAt = from.must("askedAt", TextForm),
            endsAt = from.must("endsAt", MaybeForm(TextForm)),
            bytes = from.must("bytes", MaybeForm(WholeForm)),
            downloadsLeft = from.must("downloadsLeft", WholeForm),
        )
    }

    override fun write(value: ListExportsItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "state" to ListExportsItemStateForm.write(value.state),
        "askedAt" to TextForm.write(value.askedAt),
        "endsAt" to MaybeForm(TextForm).write(value.endsAt),
        "bytes" to MaybeForm(WholeForm).write(value.bytes),
        "downloadsLeft" to WholeForm.write(value.downloadsLeft),
    )
}

enum class ListExportsItemState(override val text: String) : Word {
    ASKED("asked"),
    READY("ready"),
    GONE("gone"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object ListExportsItemStateForm : Form<ListExportsItemState> by WordForm(ListExportsItemState.entries, ListExportsItemState.UNKNOWN)

data class FileClaimBody(
    val kind: FileClaimBodyKind,
    val ids: List<String>,
    val work: String,
    val proof: String,
    val claimant: FileClaimBodyClaimant,
    val signature: String,
)

internal object FileClaimBodyForm : Form<FileClaimBody> {
    override fun read(json: Json): FileClaimBody {
        val from = json.fields()
        return FileClaimBody(
            kind = from.must("kind", FileClaimBodyKindForm),
            ids = from.must("ids", ListForm(TextForm)),
            work = from.must("work", TextForm),
            proof = from.must("proof", TextForm),
            claimant = from.must("claimant", FileClaimBodyClaimantForm),
            signature = from.must("signature", TextForm),
        )
    }

    override fun write(value: FileClaimBody): Json = fieldsOf(
        "kind" to FileClaimBodyKindForm.write(value.kind),
        "ids" to ListForm(TextForm).write(value.ids),
        "work" to TextForm.write(value.work),
        "proof" to TextForm.write(value.proof),
        "claimant" to FileClaimBodyClaimantForm.write(value.claimant),
        "goodFaith" to Json.Flag(true),
        "accurate" to Json.Flag(true),
        "signature" to TextForm.write(value.signature),
    )
}

enum class FileClaimBodyKind(override val text: String) : Word {
    DRAMA("drama"),
    EPISODE("episode"),
}

internal object FileClaimBodyKindForm : Form<FileClaimBodyKind> by WordForm(FileClaimBodyKind.entries)

data class FileClaimBodyClaimant(
    val name: String,
    val address: String,
    val email: String,
) {
    override fun toString(): String = "FileClaimBodyClaimant"
}

internal object FileClaimBodyClaimantForm : Form<FileClaimBodyClaimant> {
    override fun read(json: Json): FileClaimBodyClaimant {
        val from = json.fields()
        return FileClaimBodyClaimant(
            name = from.must("name", TextForm),
            address = from.must("address", TextForm),
            email = from.must("email", TextForm),
        )
    }

    override fun write(value: FileClaimBodyClaimant): Json = fieldsOf(
        "name" to TextForm.write(value.name),
        "address" to TextForm.write(value.address),
        "email" to TextForm.write(value.email),
    )
}

data class GetClaimStateAnswer(
    val work: String,
    val createdAt: String,
    val targets: List<GetClaimStateTarget>,
)

internal object GetClaimStateAnswerForm : Form<GetClaimStateAnswer> {
    override fun read(json: Json): GetClaimStateAnswer {
        val from = json.fields()
        return GetClaimStateAnswer(
            work = from.must("work", TextForm),
            createdAt = from.must("createdAt", TextForm),
            targets = from.must("targets", ListForm(GetClaimStateTargetForm)),
        )
    }

    override fun write(value: GetClaimStateAnswer): Json = fieldsOf(
        "work" to TextForm.write(value.work),
        "createdAt" to TextForm.write(value.createdAt),
        "targets" to ListForm(GetClaimStateTargetForm).write(value.targets),
    )
}

data class GetClaimStateTarget(
    val kind: String,
    val id: String,
    val state: GetClaimStateTargetState,
    val dueAt: String,
    val returnAt: String?,
    val courtOrder: Boolean,
    val counter: String?,
    val counteredAt: String?,
)

internal object GetClaimStateTargetForm : Form<GetClaimStateTarget> {
    override fun read(json: Json): GetClaimStateTarget {
        val from = json.fields()
        return GetClaimStateTarget(
            kind = from.must("kind", TextForm),
            id = from.must("id", TextForm),
            state = from.must("state", GetClaimStateTargetStateForm),
            dueAt = from.must("dueAt", TextForm),
            returnAt = from.must("returnAt", MaybeForm(TextForm)),
            courtOrder = from.must("courtOrder", FlagForm),
            counter = from.must("counter", MaybeForm(TextForm)),
            counteredAt = from.must("counteredAt", MaybeForm(TextForm)),
        )
    }

    override fun write(value: GetClaimStateTarget): Json = fieldsOf(
        "kind" to TextForm.write(value.kind),
        "id" to TextForm.write(value.id),
        "state" to GetClaimStateTargetStateForm.write(value.state),
        "dueAt" to TextForm.write(value.dueAt),
        "returnAt" to MaybeForm(TextForm).write(value.returnAt),
        "courtOrder" to FlagForm.write(value.courtOrder),
        "counter" to MaybeForm(TextForm).write(value.counter),
        "counteredAt" to MaybeForm(TextForm).write(value.counteredAt),
    )
}

enum class GetClaimStateTargetState(override val text: String) : Word {
    OPEN("open"),
    REMOVED("removed"),
    REJECTED("rejected"),
    WITHDRAWN("withdrawn"),
    RETURNED("returned"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetClaimStateTargetStateForm : Form<GetClaimStateTargetState> by WordForm(GetClaimStateTargetState.entries, GetClaimStateTargetState.UNKNOWN)

data class WithdrawClaimAnswer(
    val withdrawn: Boolean,
)

internal object WithdrawClaimAnswerForm : Form<WithdrawClaimAnswer> {
    override fun read(json: Json): WithdrawClaimAnswer {
        val from = json.fields()
        return WithdrawClaimAnswer(
            withdrawn = from.must("withdrawn", FlagForm),
        )
    }

    override fun write(value: WithdrawClaimAnswer): Json = fieldsOf(
        "withdrawn" to FlagForm.write(value.withdrawn),
    )
}

data class CounterClaimBody(
    val text: String,
    val contact: FileClaimBodyClaimant,
) {
    override fun toString(): String = "CounterClaimBody"
}

internal object CounterClaimBodyForm : Form<CounterClaimBody> {
    override fun read(json: Json): CounterClaimBody {
        val from = json.fields()
        return CounterClaimBody(
            text = from.must("text", TextForm),
            contact = from.must("contact", FileClaimBodyClaimantForm),
        )
    }

    override fun write(value: CounterClaimBody): Json = fieldsOf(
        "text" to TextForm.write(value.text),
        "accurate" to Json.Flag(true),
        "contact" to FileClaimBodyClaimantForm.write(value.contact),
    )
}

data class GetDramaRightsAnswer(
    val picture: String,
    val story: String,
    val music: String,
    val proof: String?,
    val realPerson: Boolean,
    val personConsent: Boolean,
    val declaredAt: String,
)

internal object GetDramaRightsAnswerForm : Form<GetDramaRightsAnswer> {
    override fun read(json: Json): GetDramaRightsAnswer {
        val from = json.fields()
        return GetDramaRightsAnswer(
            picture = from.must("picture", TextForm),
            story = from.must("story", TextForm),
            music = from.must("music", TextForm),
            proof = from.must("proof", MaybeForm(TextForm)),
            realPerson = from.must("realPerson", FlagForm),
            personConsent = from.must("personConsent", FlagForm),
            declaredAt = from.must("declaredAt", TextForm),
        )
    }

    override fun write(value: GetDramaRightsAnswer): Json = fieldsOf(
        "picture" to TextForm.write(value.picture),
        "story" to TextForm.write(value.story),
        "music" to TextForm.write(value.music),
        "proof" to MaybeForm(TextForm).write(value.proof),
        "realPerson" to FlagForm.write(value.realPerson),
        "personConsent" to FlagForm.write(value.personConsent),
        "declaredAt" to TextForm.write(value.declaredAt),
    )
}

data class DeclareDramaRightsBody(
    val picture: DeclareDramaRightsBodyPicture,
    val story: DeclareDramaRightsBodyPicture,
    val music: DeclareDramaRightsBodyMusic,
    val proof: String? = null,
    val realPerson: Boolean? = null,
    val personConsent: Boolean? = null,
)

internal object DeclareDramaRightsBodyForm : Form<DeclareDramaRightsBody> {
    override fun read(json: Json): DeclareDramaRightsBody {
        val from = json.fields()
        return DeclareDramaRightsBody(
            picture = from.must("picture", DeclareDramaRightsBodyPictureForm),
            story = from.must("story", DeclareDramaRightsBodyPictureForm),
            music = from.must("music", DeclareDramaRightsBodyMusicForm),
            proof = from.may("proof", TextForm),
            realPerson = from.may("realPerson", FlagForm),
            personConsent = from.may("personConsent", FlagForm),
        )
    }

    override fun write(value: DeclareDramaRightsBody): Json = fieldsOf(
        "picture" to DeclareDramaRightsBodyPictureForm.write(value.picture),
        "story" to DeclareDramaRightsBodyPictureForm.write(value.story),
        "music" to DeclareDramaRightsBodyMusicForm.write(value.music),
        "proof" to value.proof?.let { TextForm.write(it) },
        "realPerson" to value.realPerson?.let { FlagForm.write(it) },
        "personConsent" to value.personConsent?.let { FlagForm.write(it) },
    )
}

enum class DeclareDramaRightsBodyPicture(override val text: String) : Word {
    OWN("own"),
    LICENSED("licensed"),
    UNSURE("unsure"),
}

internal object DeclareDramaRightsBodyPictureForm : Form<DeclareDramaRightsBodyPicture> by WordForm(DeclareDramaRightsBodyPicture.entries)

enum class DeclareDramaRightsBodyMusic(override val text: String) : Word {
    OWN("own"),
    LICENSED("licensed"),
    LIBRARY("library"),
    NONE("none"),
    UNSURE("unsure"),
}

internal object DeclareDramaRightsBodyMusicForm : Form<DeclareDramaRightsBodyMusic> by WordForm(DeclareDramaRightsBodyMusic.entries)

data class GetStudioHomeAnswer(
    val channel: String,
    val card: GetStudioHomeCard,
    val dramas: List<GetStudioHomeDrama>,
)

internal object GetStudioHomeAnswerForm : Form<GetStudioHomeAnswer> {
    override fun read(json: Json): GetStudioHomeAnswer {
        val from = json.fields()
        return GetStudioHomeAnswer(
            channel = from.must("channel", TextForm),
            card = from.must("card", GetStudioHomeCardForm),
            dramas = from.must("dramas", ListForm(GetStudioHomeDramaForm)),
        )
    }

    override fun write(value: GetStudioHomeAnswer): Json = fieldsOf(
        "channel" to TextForm.write(value.channel),
        "card" to GetStudioHomeCardForm.write(value.card),
        "dramas" to ListForm(GetStudioHomeDramaForm).write(value.dramas),
    )
}

data class GetStudioHomeCard(
    val day: String,
    val views: Long,
    val watchMs: Long,
    val followers: Long,
    val unanswered: Long,
)

internal object GetStudioHomeCardForm : Form<GetStudioHomeCard> {
    override fun read(json: Json): GetStudioHomeCard {
        val from = json.fields()
        return GetStudioHomeCard(
            day = from.must("day", TextForm),
            views = from.must("views", WholeForm),
            watchMs = from.must("watch_ms", WholeForm),
            followers = from.must("followers", WholeForm),
            unanswered = from.must("unanswered", WholeForm),
        )
    }

    override fun write(value: GetStudioHomeCard): Json = fieldsOf(
        "day" to TextForm.write(value.day),
        "views" to WholeForm.write(value.views),
        "watch_ms" to WholeForm.write(value.watchMs),
        "followers" to WholeForm.write(value.followers),
        "unanswered" to WholeForm.write(value.unanswered),
    )
}

data class GetStudioHomeDrama(
    val id: String,
    val title: String,
    val state: GetStudioHomeDramaState,
    val reason: GetStudioHomeDramaReason?,
)

internal object GetStudioHomeDramaForm : Form<GetStudioHomeDrama> {
    override fun read(json: Json): GetStudioHomeDrama {
        val from = json.fields()
        return GetStudioHomeDrama(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            state = from.must("state", GetStudioHomeDramaStateForm),
            reason = from.must("reason", MaybeForm(GetStudioHomeDramaReasonForm)),
        )
    }

    override fun write(value: GetStudioHomeDrama): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "state" to GetStudioHomeDramaStateForm.write(value.state),
        "reason" to MaybeForm(GetStudioHomeDramaReasonForm).write(value.reason),
    )
}

enum class GetStudioHomeDramaState(override val text: String) : Word {
    LIVE("live"),
    DRAFT("draft"),
    SCHEDULED("scheduled"),
    HIDDEN("hidden"),
    HELD("held"),
    REMOVED("removed"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetStudioHomeDramaStateForm : Form<GetStudioHomeDramaState> by WordForm(GetStudioHomeDramaState.entries, GetStudioHomeDramaState.UNKNOWN)

data class GetStudioHomeDramaReason(
    val code: GetStudioHomeDramaReasonCode,
    /** Nothing to do for the creator: we or the clock end it */
    val wait: Boolean,
    val field: String?,
    val episode: Long?,
    val detail: String?,
    val percent: Long?,
    val secondsLeft: Long?,
) {
    override fun toString(): String = "GetStudioHomeDramaReason"
}

internal object GetStudioHomeDramaReasonForm : Form<GetStudioHomeDramaReason> {
    override fun read(json: Json): GetStudioHomeDramaReason {
        val from = json.fields()
        return GetStudioHomeDramaReason(
            code = from.must("code", GetStudioHomeDramaReasonCodeForm),
            wait = from.must("wait", FlagForm),
            field = from.must("field", MaybeForm(TextForm)),
            episode = from.must("episode", MaybeForm(WholeForm)),
            detail = from.must("detail", MaybeForm(TextForm)),
            percent = from.must("percent", MaybeForm(WholeForm)),
            secondsLeft = from.must("seconds_left", MaybeForm(WholeForm)),
        )
    }

    override fun write(value: GetStudioHomeDramaReason): Json = fieldsOf(
        "code" to GetStudioHomeDramaReasonCodeForm.write(value.code),
        "wait" to FlagForm.write(value.wait),
        "field" to MaybeForm(TextForm).write(value.field),
        "episode" to MaybeForm(WholeForm).write(value.episode),
        "detail" to MaybeForm(TextForm).write(value.detail),
        "percent" to MaybeForm(WholeForm).write(value.percent),
        "seconds_left" to MaybeForm(WholeForm).write(value.secondsLeft),
    )
}

enum class GetStudioHomeDramaReasonCode(override val text: String) : Word {
    VIDEO_FORMAT("VIDEO_FORMAT"),
    VIDEO_SOUND("VIDEO_SOUND"),
    VIDEO_LENGTH("VIDEO_LENGTH"),
    VIDEO_REFUSED("VIDEO_REFUSED"),
    CONVERSION_FAILED("CONVERSION_FAILED"),
    COVER_MISSING("COVER_MISSING"),
    TITLE_REFUSED("TITLE_REFUSED"),
    LANGUAGE_NOT_OPEN("LANGUAGE_NOT_OPEN"),
    GENRE_MISSING("GENRE_MISSING"),
    RATING_MISSING("RATING_MISSING"),
    RATING_REASON_MISSING("RATING_REASON_MISSING"),
    AI_ANSWER_MISSING("AI_ANSWER_MISSING"),
    RIGHTS_MISSING("RIGHTS_MISSING"),
    UPLOAD_UNFINISHED("UPLOAD_UNFINISHED"),
    FREE_FIVE_MISSING("FREE_FIVE_MISSING"),
    RULES_NOT_ACCEPTED("RULES_NOT_ACCEPTED"),
    MISSED_TIME("MISSED_TIME"),
    NOT_RELEASED("NOT_RELEASED"),
    HIDDEN("HIDDEN"),
    REMOVED("REMOVED"),
    WAITING_FOR_CHECK("WAITING_FOR_CHECK"),
    CONVERTING("CONVERTING"),
    HELD("HELD"),
    PAUSED("PAUSED"),
    SCHEDULED("SCHEDULED"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetStudioHomeDramaReasonCodeForm : Form<GetStudioHomeDramaReasonCode> by WordForm(GetStudioHomeDramaReasonCode.entries, GetStudioHomeDramaReasonCode.UNKNOWN)

enum class FindInStudioState(override val text: String) : Word {
    LIVE("live"),
    DRAFT("draft"),
    SCHEDULED("scheduled"),
    HIDDEN("hidden"),
    HELD("held"),
    REMOVED("removed"),
}

internal object FindInStudioStateForm : Form<FindInStudioState> by WordForm(FindInStudioState.entries)

enum class FindInStudioSort(override val text: String) : Word {
    NEWEST("newest"),
    VIEWS("views"),
    COMMENTS("comments"),
}

internal object FindInStudioSortForm : Form<FindInStudioSort> by WordForm(FindInStudioSort.entries)

data class FindInStudioAnswer(
    val items: List<FindInStudioItem>,
    val next: String?,
)

internal object FindInStudioAnswerForm : Form<FindInStudioAnswer> {
    override fun read(json: Json): FindInStudioAnswer {
        val from = json.fields()
        return FindInStudioAnswer(
            items = from.must("items", ListForm(FindInStudioItemForm)),
            next = from.must("next", MaybeForm(TextForm)),
        )
    }

    override fun write(value: FindInStudioAnswer): Json = fieldsOf(
        "items" to ListForm(FindInStudioItemForm).write(value.items),
        "next" to MaybeForm(TextForm).write(value.next),
    )
}

data class FindInStudioItem(
    val kind: FindInStudioItemKind,
    val id: String,
    val dramaId: String,
    val number: Long?,
    val title: String,
    val drama: String,
    val state: GetStudioHomeDramaState,
    val views: Long,
    val comments: Long,
    val createdAt: Moment,
) {
    override fun toString(): String = "FindInStudioItem"
}

internal object FindInStudioItemForm : Form<FindInStudioItem> {
    override fun read(json: Json): FindInStudioItem {
        val from = json.fields()
        return FindInStudioItem(
            kind = from.must("kind", FindInStudioItemKindForm),
            id = from.must("id", TextForm),
            dramaId = from.must("drama_id", TextForm),
            number = from.must("number", MaybeForm(WholeForm)),
            title = from.must("title", TextForm),
            drama = from.must("drama", TextForm),
            state = from.must("state", GetStudioHomeDramaStateForm),
            views = from.must("views", WholeForm),
            comments = from.must("comments", WholeForm),
            createdAt = from.must("created_at", MomentForm),
        )
    }

    override fun write(value: FindInStudioItem): Json = fieldsOf(
        "kind" to FindInStudioItemKindForm.write(value.kind),
        "id" to TextForm.write(value.id),
        "drama_id" to TextForm.write(value.dramaId),
        "number" to MaybeForm(WholeForm).write(value.number),
        "title" to TextForm.write(value.title),
        "drama" to TextForm.write(value.drama),
        "state" to GetStudioHomeDramaStateForm.write(value.state),
        "views" to WholeForm.write(value.views),
        "comments" to WholeForm.write(value.comments),
        "created_at" to MomentForm.write(value.createdAt),
    )
}

enum class FindInStudioItemKind(override val text: String) : Word {
    DRAMA("drama"),
    EPISODE("episode"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object FindInStudioItemKindForm : Form<FindInStudioItemKind> by WordForm(FindInStudioItemKind.entries, FindInStudioItemKind.UNKNOWN)

data class GetDramaWalkAnswer(
    val asOf: Moment,
    val week: Day?,
    val weeks: List<Day>,
    val episodes: List<GetDramaWalkEpisode>,
    /** The episode after which most stop, of those that a hundred people watched */
    val loss: GetDramaWalkLoss?,
    val walls: List<GetDramaWalkWall>,
)

internal object GetDramaWalkAnswerForm : Form<GetDramaWalkAnswer> {
    override fun read(json: Json): GetDramaWalkAnswer {
        val from = json.fields()
        return GetDramaWalkAnswer(
            asOf = from.must("as_of", MomentForm),
            week = from.must("week", MaybeForm(DayForm)),
            weeks = from.must("weeks", ListForm(DayForm)),
            episodes = from.must("episodes", ListForm(GetDramaWalkEpisodeForm)),
            loss = from.must("loss", MaybeForm(GetDramaWalkLossForm)),
            walls = from.must("walls", ListForm(GetDramaWalkWallForm)),
        )
    }

    override fun write(value: GetDramaWalkAnswer): Json = fieldsOf(
        "as_of" to MomentForm.write(value.asOf),
        "week" to MaybeForm(DayForm).write(value.week),
        "weeks" to ListForm(DayForm).write(value.weeks),
        "episodes" to ListForm(GetDramaWalkEpisodeForm).write(value.episodes),
        "loss" to MaybeForm(GetDramaWalkLossForm).write(value.loss),
        "walls" to ListForm(GetDramaWalkWallForm).write(value.walls),
    )
}

data class GetDramaWalkEpisode(
    val number: Long,
    /** Each person once; null when they are fewer than ten */
    val people: Long?,
    /** Each person once; null when they are fewer than ten */
    val wentOn: Long?,
    /** The group of fewer than ten people for whom went_on is null */
    val few: GetDramaWalkEpisodeFew?,
) {
    override fun toString(): String = "GetDramaWalkEpisode"
}

internal object GetDramaWalkEpisodeForm : Form<GetDramaWalkEpisode> {
    override fun read(json: Json): GetDramaWalkEpisode {
        val from = json.fields()
        return GetDramaWalkEpisode(
            number = from.must("number", WholeForm),
            people = from.must("people", MaybeForm(WholeForm)),
            wentOn = from.must("went_on", MaybeForm(WholeForm)),
            few = from.must("few", MaybeForm(GetDramaWalkEpisodeFewForm)),
        )
    }

    override fun write(value: GetDramaWalkEpisode): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "people" to MaybeForm(WholeForm).write(value.people),
        "went_on" to MaybeForm(WholeForm).write(value.wentOn),
        "few" to MaybeForm(GetDramaWalkEpisodeFewForm).write(value.few),
    )
}

enum class GetDramaWalkEpisodeFew(override val text: String) : Word {
    WENT_ON("went_on"),
    STAYED("stayed"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetDramaWalkEpisodeFewForm : Form<GetDramaWalkEpisodeFew> by WordForm(GetDramaWalkEpisodeFew.entries, GetDramaWalkEpisodeFew.UNKNOWN)

data class GetDramaWalkLoss(
    val episode: Long,
    val of100: Long,
)

internal object GetDramaWalkLossForm : Form<GetDramaWalkLoss> {
    override fun read(json: Json): GetDramaWalkLoss {
        val from = json.fields()
        return GetDramaWalkLoss(
            episode = from.must("episode", WholeForm),
            of100 = from.must("of_100", WholeForm),
        )
    }

    override fun write(value: GetDramaWalkLoss): Json = fieldsOf(
        "episode" to WholeForm.write(value.episode),
        "of_100" to WholeForm.write(value.of100),
    )
}

data class GetDramaWalkWall(
    val after: Long,
    val since: Moment,
    val until: Moment?,
    /** Each person once; null when they are fewer than ten */
    val finished: Long?,
    /** Each person once; null when they are fewer than ten */
    val saw: Long?,
    /** Each person once; null when they are fewer than ten */
    val tapped: Long?,
    /** Each person once; null when they are fewer than ten */
    val opened: Long?,
)

internal object GetDramaWalkWallForm : Form<GetDramaWalkWall> {
    override fun read(json: Json): GetDramaWalkWall {
        val from = json.fields()
        return GetDramaWalkWall(
            after = from.must("after", WholeForm),
            since = from.must("since", MomentForm),
            until = from.must("until", MaybeForm(MomentForm)),
            finished = from.must("finished", MaybeForm(WholeForm)),
            saw = from.must("saw", MaybeForm(WholeForm)),
            tapped = from.must("tapped", MaybeForm(WholeForm)),
            opened = from.must("opened", MaybeForm(WholeForm)),
        )
    }

    override fun write(value: GetDramaWalkWall): Json = fieldsOf(
        "after" to WholeForm.write(value.after),
        "since" to MomentForm.write(value.since),
        "until" to MaybeForm(MomentForm).write(value.until),
        "finished" to MaybeForm(WholeForm).write(value.finished),
        "saw" to MaybeForm(WholeForm).write(value.saw),
        "tapped" to MaybeForm(WholeForm).write(value.tapped),
        "opened" to MaybeForm(WholeForm).write(value.opened),
    )
}

enum class GetDramaInterestDays(override val text: String) : Word {
    N7("7"),
    N28("28"),
    N90("90"),
}

internal object GetDramaInterestDaysForm : Form<GetDramaInterestDays> by WordForm(GetDramaInterestDays.entries)

data class GetDramaInterestAnswer(
    val asOf: Moment,
    val days: List<GetDramaInterestDay>,
)

internal object GetDramaInterestAnswerForm : Form<GetDramaInterestAnswer> {
    override fun read(json: Json): GetDramaInterestAnswer {
        val from = json.fields()
        return GetDramaInterestAnswer(
            asOf = from.must("as_of", MomentForm),
            days = from.must("days", ListForm(GetDramaInterestDayForm)),
        )
    }

    override fun write(value: GetDramaInterestAnswer): Json = fieldsOf(
        "as_of" to MomentForm.write(value.asOf),
        "days" to ListForm(GetDramaInterestDayForm).write(value.days),
    )
}

data class GetDramaInterestDay(
    val day: Day,
    /** Each person once; null when they are fewer than ten */
    val finished: Long?,
    /** Each person once; null when they are fewer than ten */
    val asked: Long?,
    val episodes: List<GetDramaInterestDayEpisode>,
)

internal object GetDramaInterestDayForm : Form<GetDramaInterestDay> {
    override fun read(json: Json): GetDramaInterestDay {
        val from = json.fields()
        return GetDramaInterestDay(
            day = from.must("day", DayForm),
            finished = from.must("finished", MaybeForm(WholeForm)),
            asked = from.must("asked", MaybeForm(WholeForm)),
            episodes = from.must("episodes", ListForm(GetDramaInterestDayEpisodeForm)),
        )
    }

    override fun write(value: GetDramaInterestDay): Json = fieldsOf(
        "day" to DayForm.write(value.day),
        "finished" to MaybeForm(WholeForm).write(value.finished),
        "asked" to MaybeForm(WholeForm).write(value.asked),
        "episodes" to ListForm(GetDramaInterestDayEpisodeForm).write(value.episodes),
    )
}

data class GetDramaInterestDayEpisode(
    val number: Long,
    val people: Long,
    val of100: Long?,
) {
    override fun toString(): String = "GetDramaInterestDayEpisode"
}

internal object GetDramaInterestDayEpisodeForm : Form<GetDramaInterestDayEpisode> {
    override fun read(json: Json): GetDramaInterestDayEpisode {
        val from = json.fields()
        return GetDramaInterestDayEpisode(
            number = from.must("number", WholeForm),
            people = from.must("people", WholeForm),
            of100 = from.must("of_100", MaybeForm(WholeForm)),
        )
    }

    override fun write(value: GetDramaInterestDayEpisode): Json = fieldsOf(
        "number" to WholeForm.write(value.number),
        "people" to WholeForm.write(value.people),
        "of_100" to MaybeForm(WholeForm).write(value.of100),
    )
}

enum class CompareDramasFirst(override val text: String) : Word {
    N24H("24h"),
    N7D("7d"),
    N28D("28d"),
}

internal object CompareDramasFirstForm : Form<CompareDramasFirst> by WordForm(CompareDramasFirst.entries)

data class CompareDramasAnswer(
    val unit: CompareDramasUnit,
    val units: Long,
    val countedTo: Moment,
    val items: List<CompareDramasItem>,
    val best: CompareDramasBest,
)

internal object CompareDramasAnswerForm : Form<CompareDramasAnswer> {
    override fun read(json: Json): CompareDramasAnswer {
        val from = json.fields()
        return CompareDramasAnswer(
            unit = from.must("unit", CompareDramasUnitForm),
            units = from.must("units", WholeForm),
            countedTo = from.must("counted_to", MomentForm),
            items = from.must("items", ListForm(CompareDramasItemForm)),
            best = from.must("best", CompareDramasBestForm),
        )
    }

    override fun write(value: CompareDramasAnswer): Json = fieldsOf(
        "unit" to CompareDramasUnitForm.write(value.unit),
        "units" to WholeForm.write(value.units),
        "counted_to" to MomentForm.write(value.countedTo),
        "items" to ListForm(CompareDramasItemForm).write(value.items),
        "best" to CompareDramasBestForm.write(value.best),
    )
}

enum class CompareDramasUnit(override val text: String) : Word {
    HOUR("hour"),
    DAY("day"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object CompareDramasUnitForm : Form<CompareDramasUnit> by WordForm(CompareDramasUnit.entries, CompareDramasUnit.UNKNOWN)

data class CompareDramasItem(
    val id: String,
    val title: String,
    /** The title of the drama */
    val drama: String,
    /** The number of an episode */
    val number: Long?,
    val releasedAt: Moment?,
    /** false: it was not out for all of the period, so it is not finished yet */
    val complete: Boolean,
    val views: Long,
    /** Milliseconds of the episodes that were shown */
    val watchedMs: Long,
    /** Plays to the end by plays begun; null without a play */
    val finishShare: Double?,
    /** The share that went on to the next episode; null while it is not counted */
    val nextShare: Double?,
    /** A whole day in which it was open, and how many there were; null for hours */
    val average: CompareDramasItemAverage?,
    val line: List<CompareDramasItemLine>,
) {
    override fun toString(): String = "CompareDramasItem"
}

internal object CompareDramasItemForm : Form<CompareDramasItem> {
    override fun read(json: Json): CompareDramasItem {
        val from = json.fields()
        return CompareDramasItem(
            id = from.must("id", TextForm),
            title = from.must("title", TextForm),
            drama = from.must("drama", TextForm),
            number = from.must("number", MaybeForm(WholeForm)),
            releasedAt = from.must("released_at", MaybeForm(MomentForm)),
            complete = from.must("complete", FlagForm),
            views = from.must("views", WholeForm),
            watchedMs = from.must("watched_ms", WholeForm),
            finishShare = from.must("finish_share", MaybeForm(NumberForm)),
            nextShare = from.must("next_share", MaybeForm(NumberForm)),
            average = from.must("average", MaybeForm(CompareDramasItemAverageForm)),
            line = from.must("line", ListForm(CompareDramasItemLineForm)),
        )
    }

    override fun write(value: CompareDramasItem): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "title" to TextForm.write(value.title),
        "drama" to TextForm.write(value.drama),
        "number" to MaybeForm(WholeForm).write(value.number),
        "released_at" to MaybeForm(MomentForm).write(value.releasedAt),
        "complete" to FlagForm.write(value.complete),
        "views" to WholeForm.write(value.views),
        "watched_ms" to WholeForm.write(value.watchedMs),
        "finish_share" to MaybeForm(NumberForm).write(value.finishShare),
        "next_share" to MaybeForm(NumberForm).write(value.nextShare),
        "average" to MaybeForm(CompareDramasItemAverageForm).write(value.average),
        "line" to ListForm(CompareDramasItemLineForm).write(value.line),
    )
}

data class CompareDramasItemAverage(
    val units: Long,
    val views: Double,
    val watchedMs: Long,
)

internal object CompareDramasItemAverageForm : Form<CompareDramasItemAverage> {
    override fun read(json: Json): CompareDramasItemAverage {
        val from = json.fields()
        return CompareDramasItemAverage(
            units = from.must("units", WholeForm),
            views = from.must("views", NumberForm),
            watchedMs = from.must("watched_ms", WholeForm),
        )
    }

    override fun write(value: CompareDramasItemAverage): Json = fieldsOf(
        "units" to WholeForm.write(value.units),
        "views" to NumberForm.write(value.views),
        "watched_ms" to WholeForm.write(value.watchedMs),
    )
}

data class CompareDramasItemLine(
    /** The place in the period, from 1 */
    val at: Long,
    /** null: fewer than ten people in this hour */
    val views: Long?,
    val watchedMs: Long?,
    /** It was hidden or held, so this is no fall */
    val closed: Boolean,
)

internal object CompareDramasItemLineForm : Form<CompareDramasItemLine> {
    override fun read(json: Json): CompareDramasItemLine {
        val from = json.fields()
        return CompareDramasItemLine(
            at = from.must("at", WholeForm),
            views = from.must("views", MaybeForm(WholeForm)),
            watchedMs = from.must("watched_ms", MaybeForm(WholeForm)),
            closed = from.must("closed", FlagForm),
        )
    }

    override fun write(value: CompareDramasItemLine): Json = fieldsOf(
        "at" to WholeForm.write(value.at),
        "views" to MaybeForm(WholeForm).write(value.views),
        "watched_ms" to MaybeForm(WholeForm).write(value.watchedMs),
        "closed" to FlagForm.write(value.closed),
    )
}

data class CompareDramasBest(
    /** The id of the one with most, or null: one is not finished yet, or two are equal */
    val views: String?,
    /** The id of the one with most, or null: one is not finished yet, or two are equal */
    val watchedMs: String?,
    /** The id of the one with most, or null: one is not finished yet, or two are equal */
    val finishShare: String?,
    /** The id of the one with most, or null: one is not finished yet, or two are equal */
    val nextShare: String?,
)

internal object CompareDramasBestForm : Form<CompareDramasBest> {
    override fun read(json: Json): CompareDramasBest {
        val from = json.fields()
        return CompareDramasBest(
            views = from.must("views", MaybeForm(TextForm)),
            watchedMs = from.must("watched_ms", MaybeForm(TextForm)),
            finishShare = from.must("finish_share", MaybeForm(TextForm)),
            nextShare = from.must("next_share", MaybeForm(TextForm)),
        )
    }

    override fun write(value: CompareDramasBest): Json = fieldsOf(
        "views" to MaybeForm(TextForm).write(value.views),
        "watched_ms" to MaybeForm(TextForm).write(value.watchedMs),
        "finish_share" to MaybeForm(TextForm).write(value.finishShare),
        "next_share" to MaybeForm(TextForm).write(value.nextShare),
    )
}

data class GetUsualAnswer(
    val countedTo: Moment,
    val episodes: List<GetUsualEpisode>,
)

internal object GetUsualAnswerForm : Form<GetUsualAnswer> {
    override fun read(json: Json): GetUsualAnswer {
        val from = json.fields()
        return GetUsualAnswer(
            countedTo = from.must("counted_to", MomentForm),
            episodes = from.must("episodes", ListForm(GetUsualEpisodeForm)),
        )
    }

    override fun write(value: GetUsualAnswer): Json = fieldsOf(
        "counted_to" to MomentForm.write(value.countedTo),
        "episodes" to ListForm(GetUsualEpisodeForm).write(value.episodes),
    )
}

data class GetUsualEpisode(
    val id: String,
    val number: Long,
    val title: String,
    /** The hours since its release that are held side by side */
    val hours: Long,
    val views: Long,
    val usual: SearchDramasChannelDramaTypedTitle?,
    val mark: GetUsualEpisodeMark?,
    val why: GetUsualEpisodeWhy?,
) {
    override fun toString(): String = "GetUsualEpisode"
}

internal object GetUsualEpisodeForm : Form<GetUsualEpisode> {
    override fun read(json: Json): GetUsualEpisode {
        val from = json.fields()
        return GetUsualEpisode(
            id = from.must("id", TextForm),
            number = from.must("number", WholeForm),
            title = from.must("title", TextForm),
            hours = from.must("hours", WholeForm),
            views = from.must("views", WholeForm),
            usual = from.must("usual", MaybeForm(SearchDramasChannelDramaTypedTitleForm)),
            mark = from.must("mark", MaybeForm(GetUsualEpisodeMarkForm)),
            why = from.must("why", MaybeForm(GetUsualEpisodeWhyForm)),
        )
    }

    override fun write(value: GetUsualEpisode): Json = fieldsOf(
        "id" to TextForm.write(value.id),
        "number" to WholeForm.write(value.number),
        "title" to TextForm.write(value.title),
        "hours" to WholeForm.write(value.hours),
        "views" to WholeForm.write(value.views),
        "usual" to MaybeForm(SearchDramasChannelDramaTypedTitleForm).write(value.usual),
        "mark" to MaybeForm(GetUsualEpisodeMarkForm).write(value.mark),
        "why" to MaybeForm(GetUsualEpisodeWhyForm).write(value.why),
    )
}

enum class GetUsualEpisodeMark(override val text: String) : Word {
    BETTER("better"),
    USUAL("usual"),
    WORSE("worse"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetUsualEpisodeMarkForm : Form<GetUsualEpisodeMark> by WordForm(GetUsualEpisodeMark.entries, GetUsualEpisodeMark.UNKNOWN)

enum class GetUsualEpisodeWhy(override val text: String) : Word {
    FEW_EPISODES("few_episodes"),
    TOO_NEW("too_new"),
    CLOSED("closed"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetUsualEpisodeWhyForm : Form<GetUsualEpisodeWhy> by WordForm(GetUsualEpisodeWhy.entries, GetUsualEpisodeWhy.UNKNOWN)

data class GetEarningsPreviewAnswer(
    /** These words stand beside every number of this answer, in the same size */
    val label: GetEarningsPreviewLabel,
    val state: GetEarningsPreviewState,
    val countedTo: Moment,
    /** Under 100 people a band, and their exact count nowhere */
    val people: SearchDramasChannelDramaTypedTitle,
    val price: GetEarningsPreviewPrice?,
    val share: GetEarningsPreviewShare,
    /** Whole rupees, never rounded up */
    val beforeFeesAndTax: SearchDramasChannelDramaTypedTitle?,
)

internal object GetEarningsPreviewAnswerForm : Form<GetEarningsPreviewAnswer> {
    override fun read(json: Json): GetEarningsPreviewAnswer {
        val from = json.fields()
        return GetEarningsPreviewAnswer(
            label = from.must("label", GetEarningsPreviewLabelForm),
            state = from.must("state", GetEarningsPreviewStateForm),
            countedTo = from.must("counted_to", MomentForm),
            people = from.must("people", SearchDramasChannelDramaTypedTitleForm),
            price = from.must("price", MaybeForm(GetEarningsPreviewPriceForm)),
            share = from.must("share", GetEarningsPreviewShareForm),
            beforeFeesAndTax = from.must("before_fees_and_tax", MaybeForm(SearchDramasChannelDramaTypedTitleForm)),
        )
    }

    override fun write(value: GetEarningsPreviewAnswer): Json = fieldsOf(
        "label" to GetEarningsPreviewLabelForm.write(value.label),
        "state" to GetEarningsPreviewStateForm.write(value.state),
        "counted_to" to MomentForm.write(value.countedTo),
        "people" to SearchDramasChannelDramaTypedTitleForm.write(value.people),
        "price" to MaybeForm(GetEarningsPreviewPriceForm).write(value.price),
        "share" to GetEarningsPreviewShareForm.write(value.share),
        "before_fees_and_tax" to MaybeForm(SearchDramasChannelDramaTypedTitleForm).write(value.beforeFeesAndTax),
    )
}

enum class GetEarningsPreviewLabel(override val text: String) : Word {
    PREVIEW_NOT_MONEY_OWED("preview_not_money_owed"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetEarningsPreviewLabelForm : Form<GetEarningsPreviewLabel> by WordForm(GetEarningsPreviewLabel.entries, GetEarningsPreviewLabel.UNKNOWN)

enum class GetEarningsPreviewState(override val text: String) : Word {
    TOO_EARLY("too_early"),
    PRICE_MISSING("price_missing"),
    RANGE("range"),
    NUMBER("number"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetEarningsPreviewStateForm : Form<GetEarningsPreviewState> by WordForm(GetEarningsPreviewState.entries, GetEarningsPreviewState.UNKNOWN)

data class GetEarningsPreviewPrice(
    val rupees: Long,
    val since: Day?,
)

internal object GetEarningsPreviewPriceForm : Form<GetEarningsPreviewPrice> {
    override fun read(json: Json): GetEarningsPreviewPrice {
        val from = json.fields()
        return GetEarningsPreviewPrice(
            rupees = from.must("rupees", WholeForm),
            since = from.must("since", MaybeForm(DayForm)),
        )
    }

    override fun write(value: GetEarningsPreviewPrice): Json = fieldsOf(
        "rupees" to WholeForm.write(value.rupees),
        "since" to MaybeForm(DayForm).write(value.since),
    )
}

data class GetEarningsPreviewShare(
    val percent: Double,
    val source: GetEarningsPreviewShareSource,
    val since: Day?,
)

internal object GetEarningsPreviewShareForm : Form<GetEarningsPreviewShare> {
    override fun read(json: Json): GetEarningsPreviewShare {
        val from = json.fields()
        return GetEarningsPreviewShare(
            percent = from.must("percent", NumberForm),
            source = from.must("source", GetEarningsPreviewShareSourceForm),
            since = from.must("since", MaybeForm(DayForm)),
        )
    }

    override fun write(value: GetEarningsPreviewShare): Json = fieldsOf(
        "percent" to NumberForm.write(value.percent),
        "source" to GetEarningsPreviewShareSourceForm.write(value.source),
        "since" to MaybeForm(DayForm).write(value.since),
    )
}

enum class GetEarningsPreviewShareSource(override val text: String) : Word {
    OWN_ASSUMPTION("own_assumption"),
    ASKED("asked"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetEarningsPreviewShareSourceForm : Form<GetEarningsPreviewShareSource> by WordForm(GetEarningsPreviewShareSource.entries, GetEarningsPreviewShareSource.UNKNOWN)

data class GetSalesAnswer(
    val state: GetSalesState,
    val statement: GetSalesStatement?,
)

internal object GetSalesAnswerForm : Form<GetSalesAnswer> {
    override fun read(json: Json): GetSalesAnswer {
        val from = json.fields()
        return GetSalesAnswer(
            state = from.must("state", GetSalesStateForm),
            statement = from.must("statement", MaybeForm(GetSalesStatementForm)),
        )
    }

    override fun write(value: GetSalesAnswer): Json = fieldsOf(
        "state" to GetSalesStateForm.write(value.state),
        "statement" to MaybeForm(GetSalesStatementForm).write(value.statement),
    )
}

enum class GetSalesState(override val text: String) : Word {
    NOT_OPEN("not_open"),
    OPEN("open"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetSalesStateForm : Form<GetSalesState> by WordForm(GetSalesState.entries, GetSalesState.UNKNOWN)

data class GetSalesStatement(
    val sales: GetSalesStatementSales,
    val refunds: GetSalesStatementSales,
    val feesPaise: Long,
    val taxPaise: Long,
    val totalPaise: Long,
    val payouts: List<GetSalesStatementPayout>,
    val unmatched: List<GetSalesStatementUnmatched>,
)

internal object GetSalesStatementForm : Form<GetSalesStatement> {
    override fun read(json: Json): GetSalesStatement {
        val from = json.fields()
        return GetSalesStatement(
            sales = from.must("sales", GetSalesStatementSalesForm),
            refunds = from.must("refunds", GetSalesStatementSalesForm),
            feesPaise = from.must("fees_paise", WholeForm),
            taxPaise = from.must("tax_paise", WholeForm),
            totalPaise = from.must("total_paise", WholeForm),
            payouts = from.must("payouts", ListForm(GetSalesStatementPayoutForm)),
            unmatched = from.must("unmatched", ListForm(GetSalesStatementUnmatchedForm)),
        )
    }

    override fun write(value: GetSalesStatement): Json = fieldsOf(
        "sales" to GetSalesStatementSalesForm.write(value.sales),
        "refunds" to GetSalesStatementSalesForm.write(value.refunds),
        "fees_paise" to WholeForm.write(value.feesPaise),
        "tax_paise" to WholeForm.write(value.taxPaise),
        "total_paise" to WholeForm.write(value.totalPaise),
        "payouts" to ListForm(GetSalesStatementPayoutForm).write(value.payouts),
        "unmatched" to ListForm(GetSalesStatementUnmatchedForm).write(value.unmatched),
    )
}

data class GetSalesStatementSales(
    val lines: Long,
    val paise: Long,
)

internal object GetSalesStatementSalesForm : Form<GetSalesStatementSales> {
    override fun read(json: Json): GetSalesStatementSales {
        val from = json.fields()
        return GetSalesStatementSales(
            lines = from.must("lines", WholeForm),
            paise = from.must("paise", WholeForm),
        )
    }

    override fun write(value: GetSalesStatementSales): Json = fieldsOf(
        "lines" to WholeForm.write(value.lines),
        "paise" to WholeForm.write(value.paise),
    )
}

data class GetSalesStatementPayout(
    val on: Day?,
    val paise: Long,
)

internal object GetSalesStatementPayoutForm : Form<GetSalesStatementPayout> {
    override fun read(json: Json): GetSalesStatementPayout {
        val from = json.fields()
        return GetSalesStatementPayout(
            on = from.must("on", MaybeForm(DayForm)),
            paise = from.must("paise", WholeForm),
        )
    }

    override fun write(value: GetSalesStatementPayout): Json = fieldsOf(
        "on" to MaybeForm(DayForm).write(value.on),
        "paise" to WholeForm.write(value.paise),
    )
}

data class GetSalesStatementUnmatched(
    val line: Long,
    val why: GetSalesStatementUnmatchedWhy,
)

internal object GetSalesStatementUnmatchedForm : Form<GetSalesStatementUnmatched> {
    override fun read(json: Json): GetSalesStatementUnmatched {
        val from = json.fields()
        return GetSalesStatementUnmatched(
            line = from.must("line", WholeForm),
            why = from.must("why", GetSalesStatementUnmatchedWhyForm),
        )
    }

    override fun write(value: GetSalesStatementUnmatched): Json = fieldsOf(
        "line" to WholeForm.write(value.line),
        "why" to GetSalesStatementUnmatchedWhyForm.write(value.why),
    )
}

enum class GetSalesStatementUnmatchedWhy(override val text: String) : Word {
    UNREADABLE("unreadable"),
    UNKNOWN_DRAMA("unknown_drama"),
    TWICE("twice"),

    /** Came after this app: say that the app has to be updated to see it. */
    UNKNOWN("unknown"),
}

internal object GetSalesStatementUnmatchedWhyForm : Form<GetSalesStatementUnmatchedWhy> by WordForm(GetSalesStatementUnmatchedWhy.entries, GetSalesStatementUnmatchedWhy.UNKNOWN)

data class OpenLiveAnswer(
    val pass: String?,
)

internal object OpenLiveAnswerForm : Form<OpenLiveAnswer> {
    override fun read(json: Json): OpenLiveAnswer {
        val from = json.fields()
        return OpenLiveAnswer(
            pass = from.must("pass", MaybeForm(TextForm)),
        )
    }

    override fun write(value: OpenLiveAnswer): Json = fieldsOf(
        "pass" to MaybeForm(TextForm).write(value.pass),
    )
}

enum class ReadLiveRange(override val text: String) : Word {
    HOUR("hour"),
    FORTNIGHT("fortnight"),
    YEAR("year"),
}

internal object ReadLiveRangeForm : Form<ReadLiveRange> by WordForm(ReadLiveRange.entries)

data class ReadLiveAnswer(
    val now: String,
    val range: String,
    val figures: List<ReadLiveFigure>,
    val line: List<ReadLiveLine>,
    val marks: List<ReadLiveMark>,
)

internal object ReadLiveAnswerForm : Form<ReadLiveAnswer> {
    override fun read(json: Json): ReadLiveAnswer {
        val from = json.fields()
        return ReadLiveAnswer(
            now = from.must("now", TextForm),
            range = from.must("range", TextForm),
            figures = from.must("figures", ListForm(ReadLiveFigureForm)),
            line = from.must("line", ListForm(ReadLiveLineForm)),
            marks = from.must("marks", ListForm(ReadLiveMarkForm)),
        )
    }

    override fun write(value: ReadLiveAnswer): Json = fieldsOf(
        "now" to TextForm.write(value.now),
        "range" to TextForm.write(value.range),
        "figures" to ListForm(ReadLiveFigureForm).write(value.figures),
        "line" to ListForm(ReadLiveLineForm).write(value.line),
        "marks" to ListForm(ReadLiveMarkForm).write(value.marks),
    )
}

data class ReadLiveFigure(
    val figure: String,
    val value: Double?,
    val basis: Long?,
    val at: String?,
)

internal object ReadLiveFigureForm : Form<ReadLiveFigure> {
    override fun read(json: Json): ReadLiveFigure {
        val from = json.fields()
        return ReadLiveFigure(
            figure = from.must("figure", TextForm),
            value = from.must("value", MaybeForm(NumberForm)),
            basis = from.must("basis", MaybeForm(WholeForm)),
            at = from.must("at", MaybeForm(TextForm)),
        )
    }

    override fun write(value: ReadLiveFigure): Json = fieldsOf(
        "figure" to TextForm.write(value.figure),
        "value" to MaybeForm(NumberForm).write(value.value),
        "basis" to MaybeForm(WholeForm).write(value.basis),
        "at" to MaybeForm(TextForm).write(value.at),
    )
}

data class ReadLiveLine(
    val at: String,
    val viewers: Given<Double?>? = null,
    val success: Given<Double?>? = null,
    val startP95: Given<Double?>? = null,
    val stalls: Given<Double?>? = null,
    val errors: Given<Double?>? = null,
)

internal object ReadLiveLineForm : Form<ReadLiveLine> {
    override fun read(json: Json): ReadLiveLine {
        val from = json.fields()
        return ReadLiveLine(
            at = from.must("at", TextForm),
            viewers = from.given("viewers", MaybeForm(NumberForm)),
            success = from.given("success", MaybeForm(NumberForm)),
            startP95 = from.given("start_p95", MaybeForm(NumberForm)),
            stalls = from.given("stalls", MaybeForm(NumberForm)),
            errors = from.given("errors", MaybeForm(NumberForm)),
        )
    }

    override fun write(value: ReadLiveLine): Json = fieldsOf(
        "at" to TextForm.write(value.at),
        "viewers" to value.viewers?.let { MaybeForm(NumberForm).write(it.value) },
        "success" to value.success?.let { MaybeForm(NumberForm).write(it.value) },
        "start_p95" to value.startP95?.let { MaybeForm(NumberForm).write(it.value) },
        "stalls" to value.stalls?.let { MaybeForm(NumberForm).write(it.value) },
        "errors" to value.errors?.let { MaybeForm(NumberForm).write(it.value) },
    )
}

data class ReadLiveMark(
    val at: String,
    val kind: String,
    val what: String,
    val who: String,
)

internal object ReadLiveMarkForm : Form<ReadLiveMark> {
    override fun read(json: Json): ReadLiveMark {
        val from = json.fields()
        return ReadLiveMark(
            at = from.must("at", TextForm),
            kind = from.must("kind", TextForm),
            what = from.must("what", TextForm),
            who = from.must("who", TextForm),
        )
    }

    override fun write(value: ReadLiveMark): Json = fieldsOf(
        "at" to TextForm.write(value.at),
        "kind" to TextForm.write(value.kind),
        "what" to TextForm.write(value.what),
        "who" to TextForm.write(value.who),
    )
}

data class SplitLiveAnswer(
    val minute: String?,
    val inside: String,
    val rows: List<SplitLiveRow>,
)

internal object SplitLiveAnswerForm : Form<SplitLiveAnswer> {
    override fun read(json: Json): SplitLiveAnswer {
        val from = json.fields()
        return SplitLiveAnswer(
            minute = from.must("minute", MaybeForm(TextForm)),
            inside = from.must("inside", TextForm),
            rows = from.must("rows", ListForm(SplitLiveRowForm)),
        )
    }

    override fun write(value: SplitLiveAnswer): Json = fieldsOf(
        "minute" to MaybeForm(TextForm).write(value.minute),
        "inside" to TextForm.write(value.inside),
        "rows" to ListForm(SplitLiveRowForm).write(value.rows),
    )
}

data class SplitLiveRow(
    val way: String,
    val value: String,
    val title: String?,
    val people: Long,
    val tries: Long,
    val failed: Long,
    val starts: Long,
    val slow: Long,
    val watchedMs: Long,
    val stallMs: Long,
)

internal object SplitLiveRowForm : Form<SplitLiveRow> {
    override fun read(json: Json): SplitLiveRow {
        val from = json.fields()
        return SplitLiveRow(
            way = from.must("way", TextForm),
            value = from.must("value", TextForm),
            title = from.must("title", MaybeForm(TextForm)),
            people = from.must("people", WholeForm),
            tries = from.must("tries", WholeForm),
            failed = from.must("failed", WholeForm),
            starts = from.must("starts", WholeForm),
            slow = from.must("slow", WholeForm),
            watchedMs = from.must("watched_ms", WholeForm),
            stallMs = from.must("stall_ms", WholeForm),
        )
    }

    override fun write(value: SplitLiveRow): Json = fieldsOf(
        "way" to TextForm.write(value.way),
        "value" to TextForm.write(value.value),
        "title" to MaybeForm(TextForm).write(value.title),
        "people" to WholeForm.write(value.people),
        "tries" to WholeForm.write(value.tries),
        "failed" to WholeForm.write(value.failed),
        "starts" to WholeForm.write(value.starts),
        "slow" to WholeForm.write(value.slow),
        "watched_ms" to WholeForm.write(value.watchedMs),
        "stall_ms" to WholeForm.write(value.stallMs),
    )
}

typealias SignInAnswer = SignUpAnswer
typealias CreateDraftProbeAnswer = ListDraftProbesItem
typealias GetDraftProbeAnswer = ListDraftProbesItem
typealias CreateChannelAnswer = GetMyChannelAnswer
typealias CreateChannelState = GetMyChannelState
typealias CreateChannelHeldText = GetMyChannelHeldText
typealias CreateChannelHeldTextField = GetMyChannelHeldTextField
typealias CreateChannelHeldTextReason = GetMyChannelHeldTextReason
typealias EditChannelAnswer = GetMyChannelAnswer
typealias EditChannelState = GetMyChannelState
typealias EditChannelHeldText = GetMyChannelHeldText
typealias EditChannelHeldTextField = GetMyChannelHeldTextField
typealias EditChannelHeldTextReason = GetMyChannelHeldTextReason
typealias CreateDramaHeldText = GetMyChannelHeldText
typealias CreateDramaHeldTextField = GetMyChannelHeldTextField
typealias CreateDramaHeldTextReason = GetMyChannelHeldTextReason
typealias ListMyDramasDrama = CreateDramaAnswer
typealias ListMyDramasDramaMark = CreateDramaMark
typealias ListMyDramasDramaMarkWord = CreateDramaMarkWord
typealias ListMyDramasDramaState = CreateDramaState
typealias ListMyDramasDramaHeldText = GetMyChannelHeldText
typealias ListMyDramasDramaHeldTextField = GetMyChannelHeldTextField
typealias ListMyDramasDramaHeldTextReason = GetMyChannelHeldTextReason
typealias GetDramaAnswer = CreateDramaAnswer
typealias GetDramaMark = CreateDramaMark
typealias GetDramaMarkWord = CreateDramaMarkWord
typealias GetDramaState = CreateDramaState
typealias GetDramaHeldText = GetMyChannelHeldText
typealias GetDramaHeldTextField = GetMyChannelHeldTextField
typealias GetDramaHeldTextReason = GetMyChannelHeldTextReason
typealias EditDramaBodyLanguage = CreateDramaBodyLanguage
typealias EditDramaBodyGenre = CreateDramaBodyGenre
typealias EditDramaBodyRating = CreateDramaBodyRating
typealias EditDramaBodyDescriptor = CreateDramaBodyDescriptor
typealias EditDramaAnswer = CreateDramaAnswer
typealias EditDramaMark = CreateDramaMark
typealias EditDramaMarkWord = CreateDramaMarkWord
typealias EditDramaState = CreateDramaState
typealias EditDramaHeldText = GetMyChannelHeldText
typealias EditDramaHeldTextField = GetMyChannelHeldTextField
typealias EditDramaHeldTextReason = GetMyChannelHeldTextReason
typealias ReleaseDramaAnswer = CreateDramaAnswer
typealias ReleaseDramaMark = CreateDramaMark
typealias ReleaseDramaMarkWord = CreateDramaMarkWord
typealias ReleaseDramaState = CreateDramaState
typealias ReleaseDramaHeldText = GetMyChannelHeldText
typealias ReleaseDramaHeldTextField = GetMyChannelHeldTextField
typealias ReleaseDramaHeldTextReason = GetMyChannelHeldTextReason
typealias ScheduleDramaAnswer = CreateDramaAnswer
typealias ScheduleDramaMark = CreateDramaMark
typealias ScheduleDramaMarkWord = CreateDramaMarkWord
typealias ScheduleDramaState = CreateDramaState
typealias ScheduleDramaHeldText = GetMyChannelHeldText
typealias ScheduleDramaHeldTextField = GetMyChannelHeldTextField
typealias ScheduleDramaHeldTextReason = GetMyChannelHeldTextReason
typealias HideDramaAnswer = CreateDramaAnswer
typealias HideDramaMark = CreateDramaMark
typealias HideDramaMarkWord = CreateDramaMarkWord
typealias HideDramaState = CreateDramaState
typealias HideDramaHeldText = GetMyChannelHeldText
typealias HideDramaHeldTextField = GetMyChannelHeldTextField
typealias HideDramaHeldTextReason = GetMyChannelHeldTextReason
typealias ShowDramaAnswer = CreateDramaAnswer
typealias ShowDramaMark = CreateDramaMark
typealias ShowDramaMarkWord = CreateDramaMarkWord
typealias ShowDramaState = CreateDramaState
typealias ShowDramaHeldText = GetMyChannelHeldText
typealias ShowDramaHeldTextField = GetMyChannelHeldTextField
typealias ShowDramaHeldTextReason = GetMyChannelHeldTextReason
typealias ListEpisodesEpisodeState = CreateDramaState
typealias ListEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias ListEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias ListEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias AddEpisodesAnswer = ListEpisodesAnswer
typealias AddEpisodesEpisode = ListEpisodesEpisode
typealias AddEpisodesEpisodeState = CreateDramaState
typealias AddEpisodesEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias AddEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias AddEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias AddEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias RenameEpisodesAnswer = ListEpisodesAnswer
typealias RenameEpisodesEpisode = ListEpisodesEpisode
typealias RenameEpisodesEpisodeState = CreateDramaState
typealias RenameEpisodesEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias RenameEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias RenameEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias RenameEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias OrderEpisodesAnswer = ListEpisodesAnswer
typealias OrderEpisodesEpisode = ListEpisodesEpisode
typealias OrderEpisodesEpisodeState = CreateDramaState
typealias OrderEpisodesEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias OrderEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias OrderEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias OrderEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias EditEpisodeBodyRating = CreateDramaBodyRating
typealias EditEpisodeBodyDescriptor = CreateDramaBodyDescriptor
typealias EditEpisodeAnswer = ListEpisodesEpisode
typealias EditEpisodeState = CreateDramaState
typealias EditEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias EditEpisodeHeldText = GetMyChannelHeldText
typealias EditEpisodeHeldTextField = GetMyChannelHeldTextField
typealias EditEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias ReleaseEpisodesAnswer = ListEpisodesAnswer
typealias ReleaseEpisodesEpisode = ListEpisodesEpisode
typealias ReleaseEpisodesEpisodeState = CreateDramaState
typealias ReleaseEpisodesEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias ReleaseEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias ReleaseEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias ReleaseEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias ScheduleEpisodesAnswer = ListEpisodesAnswer
typealias ScheduleEpisodesEpisode = ListEpisodesEpisode
typealias ScheduleEpisodesEpisodeState = CreateDramaState
typealias ScheduleEpisodesEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias ScheduleEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias ScheduleEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias ScheduleEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias HideEpisodesBody = ReleaseEpisodesBody
typealias HideEpisodesAnswer = ListEpisodesAnswer
typealias HideEpisodesEpisode = ListEpisodesEpisode
typealias HideEpisodesEpisodeState = CreateDramaState
typealias HideEpisodesEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias HideEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias HideEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias HideEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias ShowEpisodesBody = ReleaseEpisodesBody
typealias ShowEpisodesAnswer = ListEpisodesAnswer
typealias ShowEpisodesEpisode = ListEpisodesEpisode
typealias ShowEpisodesEpisodeState = CreateDramaState
typealias ShowEpisodesEpisodeWaiting = ListEpisodesEpisodeWaiting
typealias ShowEpisodesEpisodeHeldText = GetMyChannelHeldText
typealias ShowEpisodesEpisodeHeldTextField = GetMyChannelHeldTextField
typealias ShowEpisodesEpisodeHeldTextReason = GetMyChannelHeldTextReason
typealias GetPublicChannelDramaMark = CreateDramaMark
typealias GetPublicChannelDramaMarkWord = CreateDramaMarkWord
typealias GetPublicDramaMark = CreateDramaMark
typealias GetPublicDramaMarkWord = CreateDramaMarkWord
typealias GetPublicDramaCover = GetPublicChannelDramaCover
typealias GetPublicDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias GetPublicDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetPublicDramaTrailer = GetPublicChannelDramaCover
typealias GetPublicDramaTrailerPlay = GetPublicChannelDramaCoverPlay
typealias GetPublicDramaTrailerPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetPublicDramaWallWords = GetPublicDramaAwayWords
typealias GetPublicDramaEpisodePlay = GetPublicChannelDramaCoverPlay
typealias GetPublicDramaEpisodePlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias ListPublicEpisodesEpisode = GetPublicDramaEpisode
typealias ListPublicEpisodesEpisodePlay = GetPublicChannelDramaCoverPlay
typealias ListPublicEpisodesEpisodePlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias OpenShareCodeMark = CreateDramaMark
typealias OpenShareCodeMarkWord = CreateDramaMarkWord
typealias OpenShareCodeChannel = GetPublicDramaChannel
typealias OpenShareCodeCover = GetPublicChannelDramaCover
typealias OpenShareCodeCoverPlay = GetPublicChannelDramaCoverPlay
typealias OpenShareCodeCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias OpenShareCodeWall = GetPublicDramaWall
typealias OpenShareCodeWallWords = GetPublicDramaAwayWords
typealias GetUploadAnswer = StartUploadUpload
typealias GetUploadKind = StartUploadUploadKind
typealias GetUploadJob = StartUploadUploadJob
typealias CancelUploadAnswer = StartUploadUpload
typealias CancelUploadKind = StartUploadUploadKind
typealias CancelUploadJob = StartUploadUploadJob
typealias FinishUploadAnswer = StartUploadUpload
typealias FinishUploadKind = StartUploadUploadKind
typealias FinishUploadJob = StartUploadUploadJob
typealias GetCaptionsLanguage = ListCaptionsTrackLanguage
typealias GetCaptionsState = ListCaptionsTrackState
typealias PutCaptionsLanguage = ListCaptionsTrackLanguage
typealias PutCaptionsState = ListCaptionsTrackState
typealias MendCaptionsAnswer = PutCaptionsAnswer
typealias MendCaptionsLanguage = ListCaptionsTrackLanguage
typealias MendCaptionsState = ListCaptionsTrackState
typealias RemoveCaptionsAnswer = PutCaptionsAnswer
typealias RemoveCaptionsLanguage = ListCaptionsTrackLanguage
typealias RemoveCaptionsState = ListCaptionsTrackState
typealias SetPlayerChoiceAnswer = GetPlayerChoiceAnswer
typealias CreatePassDownload = PutCaptionsSure
typealias RenewPassPasse = CreatePassPasse
typealias ListNextEpisodesEpisode = GetPublicDramaEpisode
typealias ListNextEpisodesEpisodePlay = GetPublicChannelDramaCoverPlay
typealias ListNextEpisodesEpisodePlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias ListNextEpisodesWall = GetPublicDramaWall
typealias ListNextEpisodesWallWords = GetPublicDramaAwayWords
typealias SendWatchRecordsBodyBeaconFirst = SendWatchRecordsBodyBeaconSource
typealias GetFeedPageLanguage = CreateDramaBodyLanguage
typealias GetFeedPageGenre = CreateDramaBodyGenre
typealias GetFeedPageDramaMark = CreateDramaMark
typealias GetFeedPageDramaMarkWord = CreateDramaMarkWord
typealias GetFeedPageDramaChannel = GetPublicDramaChannel
typealias GetFeedPageDramaCover = GetPublicChannelDramaCover
typealias GetFeedPageDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias GetFeedPageDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetFeedPageDramaEpisodePlay = GetPublicChannelDramaCoverPlay
typealias GetFeedPageDramaEpisodePlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetFeedPageDramaWall = GetPublicDramaWall
typealias GetFeedPageDramaWallWords = GetPublicDramaAwayWords
typealias GetContinueItemDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias GetContinueItemDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetContinueItemEpisodePlay = GetPublicChannelDramaCoverPlay
typealias GetContinueItemEpisodePlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias PutDramaHideAnswer = ClearHidesAnswer
typealias DeleteDramaHideAnswer = ClearHidesAnswer
typealias PutChannelHideBody = PutDramaHideBody
typealias PutChannelHideBodyReason = PutDramaHideBodyReason
typealias PutChannelHideAnswer = ClearHidesAnswer
typealias DeleteChannelHideAnswer = ClearHidesAnswer
typealias SetChoicesBodyLanguage = CreateDramaBodyLanguage
typealias SetChoicesBodyGenre = CreateDramaBodyGenre
typealias SetChoicesAnswer = GetChoicesAnswer
typealias SetScreenLanguageAnswer = GetChoicesAnswer
typealias SetFollowingSeenAnswer = GetFollowingSeenAnswer
typealias GetHomeShelfTitle = GetPublicDramaAwayWords
typealias GetHomeShelfDrama = GetFeedPageDrama
typealias GetHomeShelfDramaMark = CreateDramaMark
typealias GetHomeShelfDramaMarkWord = CreateDramaMarkWord
typealias GetHomeShelfDramaChannel = GetPublicDramaChannel
typealias GetHomeShelfDramaCover = GetPublicChannelDramaCover
typealias GetHomeShelfDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias GetHomeShelfDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetHomeShelfDramaEpisode = GetFeedPageDramaEpisode
typealias GetHomeShelfDramaEpisodePlay = GetPublicChannelDramaCoverPlay
typealias GetHomeShelfDramaEpisodePlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetHomeShelfDramaWall = GetPublicDramaWall
typealias GetHomeShelfDramaWallWords = GetPublicDramaAwayWords
typealias GetRelatedDrama = GetFeedPageDrama
typealias GetRelatedDramaMark = CreateDramaMark
typealias GetRelatedDramaMarkWord = CreateDramaMarkWord
typealias GetRelatedDramaChannel = GetPublicDramaChannel
typealias GetRelatedDramaCover = GetPublicChannelDramaCover
typealias GetRelatedDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias GetRelatedDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetRelatedDramaEpisode = GetFeedPageDramaEpisode
typealias GetRelatedDramaEpisodePlay = GetPublicChannelDramaCoverPlay
typealias GetRelatedDramaEpisodePlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias GetRelatedDramaWall = GetPublicDramaWall
typealias GetRelatedDramaWallWords = GetPublicDramaAwayWords
typealias SetPicksBodyPick = GetPicksPick
typealias SetPicksAnswer = GetPicksAnswer
typealias SetPicksPick = GetPicksPick
typealias SearchDramasLanguage = CreateDramaBodyLanguage
typealias SearchDramasGenre = CreateDramaBodyGenre
typealias SearchDramasUa16 = SearchDramasComplete
typealias SearchDramasExact = SearchDramasComplete
typealias SearchDramasChannelDramaTypedOther = SearchDramasChannelDramaTypedTitle
typealias SearchDramasChannelDramaMark = CreateDramaMark
typealias SearchDramasChannelDramaMarkWord = CreateDramaMarkWord
typealias SearchDramasChannelDramaCover = GetPublicChannelDramaCover
typealias SearchDramasChannelDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias SearchDramasChannelDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias SearchDramasChannelDramaChannel = GetPublicDramaChannel
typealias SearchDramasChannelDramaWall = GetPublicDramaWall
typealias SearchDramasChannelDramaWallWords = GetPublicDramaAwayWords
typealias SearchDramasDrama = SearchDramasChannelDrama
typealias SearchDramasDramaTitleOther = SearchDramasChannelDramaTitleOther
typealias SearchDramasDramaTyped = SearchDramasChannelDramaTyped
typealias SearchDramasDramaTypedTitle = SearchDramasChannelDramaTypedTitle
typealias SearchDramasDramaTypedOther = SearchDramasChannelDramaTypedTitle
typealias SearchDramasDramaMark = CreateDramaMark
typealias SearchDramasDramaMarkWord = CreateDramaMarkWord
typealias SearchDramasDramaCover = GetPublicChannelDramaCover
typealias SearchDramasDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias SearchDramasDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias SearchDramasDramaChannel = GetPublicDramaChannel
typealias SearchDramasDramaWall = GetPublicDramaWall
typealias SearchDramasDramaWallWords = GetPublicDramaAwayWords
typealias SearchDramasEmptyInsteadDrama = SearchDramasChannelDrama
typealias SearchDramasEmptyInsteadDramaTitleOther = SearchDramasChannelDramaTitleOther
typealias SearchDramasEmptyInsteadDramaTyped = SearchDramasChannelDramaTyped
typealias SearchDramasEmptyInsteadDramaTypedTitle = SearchDramasChannelDramaTypedTitle
typealias SearchDramasEmptyInsteadDramaTypedOther = SearchDramasChannelDramaTypedTitle
typealias SearchDramasEmptyInsteadDramaMark = CreateDramaMark
typealias SearchDramasEmptyInsteadDramaMarkWord = CreateDramaMarkWord
typealias SearchDramasEmptyInsteadDramaCover = GetPublicChannelDramaCover
typealias SearchDramasEmptyInsteadDramaCoverPlay = GetPublicChannelDramaCoverPlay
typealias SearchDramasEmptyInsteadDramaCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias SearchDramasEmptyInsteadDramaChannel = GetPublicDramaChannel
typealias SearchDramasEmptyInsteadDramaWall = GetPublicDramaWall
typealias SearchDramasEmptyInsteadDramaWallWords = GetPublicDramaAwayWords
typealias GetDramaNamesTitle = SearchDramasChannelDramaTitleOther
typealias SetDramaNamesBodyTitleLanguage = CreateDramaBodyLanguage
typealias SetDramaNamesAnswer = GetDramaNamesAnswer
typealias SetDramaNamesTitle = SearchDramasChannelDramaTitleOther
typealias SuggestWordsLanguage = CreateDramaBodyLanguage
typealias GetTrendingWordsLanguage = CreateDramaBodyLanguage
typealias GetTrendingWordsWordCover = GetPublicChannelDramaCover
typealias GetTrendingWordsWordCoverPlay = GetPublicChannelDramaCoverPlay
typealias GetTrendingWordsWordCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias KeepMySearchesBodyLanguage = CreateDramaBodyLanguage
typealias KeepMySearchesAnswer = GetMySearchesAnswer
typealias KeepMySearchesSearche = GetMySearchesSearche
typealias ClearMySearchesBodyRangeRange = ClearHistorySpan
typealias ClearMySearchesAnswer = GetMySearchesAnswer
typealias ClearMySearchesSearche = GetMySearchesSearche
typealias SetMySearchesAnswer = GetMySearchesAnswer
typealias SetMySearchesSearche = GetMySearchesSearche
typealias RemoveMarkAnswer = PutMarkAnswer
typealias FollowChannelBody = PutMarkBody
typealias FollowChannelBodyAlerts = PutMarkBodyAlerts
typealias FollowChannelAnswer = PutMarkAnswer
typealias UnfollowChannelAnswer = PutMarkAnswer
typealias LikeEpisodeAnswer = PutMarkAnswer
typealias UnlikeEpisodeAnswer = PutMarkAnswer
typealias MyListItemEpisode = OpenShareCodeEpisode
typealias MyListItemCover = GetPublicChannelDramaCover
typealias MyListItemCoverPlay = GetPublicChannelDramaCoverPlay
typealias MyListItemCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias PlaceInMyListAnswer = PutMarkAnswer
typealias OpenedFromMyListAnswer = PutMarkAnswer
typealias MyPlaylistsItemCover = GetPublicChannelDramaCover
typealias MyPlaylistsItemCoverPlay = GetPublicChannelDramaCoverPlay
typealias MyPlaylistsItemCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias SavePlaylistVisibility = MyPlaylistsItemVisibility
typealias RemovePlaylistAnswer = PutMarkAnswer
typealias PlaylistItemsVisibility = MyPlaylistsItemVisibility
typealias PlaylistItemsCover = GetPublicChannelDramaCover
typealias PlaylistItemsCoverPlay = GetPublicChannelDramaCoverPlay
typealias PlaylistItemsCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias PlaylistItemsItemEpisode = OpenShareCodeEpisode
typealias PlaylistItemsItemGone = MyListItemGone
typealias PlaylistItemsItemCover = GetPublicChannelDramaCover
typealias PlaylistItemsItemCoverPlay = GetPublicChannelDramaCoverPlay
typealias PlaylistItemsItemCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias RemovePlaylistItemAnswer = AddPlaylistItemAnswer
typealias PlacePlaylistItemBody = PlaceInMyListBody
typealias PlacePlaylistItemAnswer = AddPlaylistItemAnswer
typealias PublicPlaylistBy = GetPublicDramaChannel
typealias PublicPlaylistCover = GetPublicChannelDramaCover
typealias PublicPlaylistCoverPlay = GetPublicChannelDramaCoverPlay
typealias PublicPlaylistCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias PublicPlaylistItem = PlaylistItemsItem
typealias PublicPlaylistItemEpisode = OpenShareCodeEpisode
typealias PublicPlaylistItemGone = MyListItemGone
typealias PublicPlaylistItemCover = GetPublicChannelDramaCover
typealias PublicPlaylistItemCoverPlay = GetPublicChannelDramaCoverPlay
typealias PublicPlaylistItemCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias ChannelPlaylistsItemCover = GetPublicChannelDramaCover
typealias ChannelPlaylistsItemCoverPlay = GetPublicChannelDramaCoverPlay
typealias ChannelPlaylistsItemCoverPlaySpare = GetPublicChannelDramaCoverPlaySpare
typealias OneCommentComment = EpisodeCommentsItem
typealias OneCommentCommentBy = EpisodeCommentsItemBy
typealias OneCommentReply = EpisodeCommentsItem
typealias OneCommentReplyBy = EpisodeCommentsItemBy
typealias CommentRepliesItem = EpisodeCommentsItem
typealias CommentRepliesItemBy = EpisodeCommentsItemBy
typealias MyCommentsItem = PostCommentAnswer
typealias EditCommentAnswer = PostCommentAnswer
typealias DeleteCommentAnswer = PutMarkAnswer
typealias LikeCommentAnswer = PutMarkAnswer
typealias UnlikeCommentAnswer = PutMarkAnswer
typealias BlockWriterAnswer = PutMarkAnswer
typealias UnblockAnswer = PutMarkAnswer
typealias UseCommentToolAnswer = PutMarkAnswer
typealias UndoCommentToolAnswer = PutMarkAnswer
typealias OpenCommentsAnswer = OpenCommentsBody
typealias ReplaceWordsBody = MyWordsAnswer
typealias ReplaceWordsAnswer = MyWordsAnswer
typealias SeenInboxAnswer = PutMarkAnswer
typealias KeepDeviceAnswer = TakeOutWordAnswer
typealias ForgetDeviceAnswer = PutMarkAnswer
typealias MyPostsItemDrama = ChannelPostsItemDrama
typealias SavePostAnswer = MyPostsItem
typealias SavePostDrama = ChannelPostsItemDrama
typealias SavePostState = MyPostsItemState
typealias DeletePostAnswer = PutMarkAnswer
typealias AnnouncePremiereAnswer = PutMarkAnswer
typealias TakePremiereBackAnswer = PutMarkAnswer
typealias VoteAnswer = VoteBody
typealias AskSecondLookBody = GetReportStateBody
typealias AskSecondLookAnswer = GetReportStateAnswer
typealias AskSecondLookState = GetReportStateState
typealias AskSecondLookResult = GetReportStateResult
typealias AskSecondLookSecondLook = GetReportStateSecondLook
typealias AskMySecondLookAnswer = GetReportStateAnswer
typealias AskMySecondLookState = GetReportStateState
typealias AskMySecondLookResult = GetReportStateResult
typealias AskMySecondLookSecondLook = GetReportStateSecondLook
typealias ListMyReportsItemState = GetReportStateState
typealias ListMyReportsItemResult = GetReportStateResult
typealias ListMyReportsItemSecondLook = GetReportStateSecondLook
typealias OpenCaseAnswer = TakeOutWordAnswer
typealias ClaimCaseAnswer = ClaimCaseBody
typealias OutsideCaseAnswer = ClaimCaseBody
typealias SetLegalHoldAnswer = TakeOutWordAnswer
typealias EndLegalHoldAnswer = EndSessionAnswer
typealias StaffLogoutAnswer = EndSessionAnswer
typealias AskStaffRoleAnswer = TakeOutWordAnswer
typealias GiveStaffRoleAnswer = EndStaffSessionsAnswer
typealias EndStaffRoleAnswer = EndStaffSessionsAnswer
typealias GetAppealAnswer = TakeNextAppealAnswer
typealias TakeAppealAnswer = TakeNextAppealAnswer
typealias DecideAppealBodyRatedDescriptor = CreateDramaBodyDescriptor
typealias EnterOrderBodyKind = SetLegalHoldBodyKind
typealias AddPaperMissing = EnterOrderMissing
typealias LabelDramaBodyPlace = DecideCaseBodyPlace
typealias LabelDramaAnswer = EndStaffSessionsAnswer
typealias RateDramaBodyRating = CreateDramaBodyRating
typealias RateDramaBodyDescriptor = CreateDramaBodyDescriptor
typealias RateDramaBodyPlace = DecideCaseBodyPlace
typealias RateDramaAnswer = EndStaffSessionsAnswer
typealias ListMyNoticesItemHi = ListMyNoticesItemEn
typealias GetMyNoticeAppeal = ListMyNoticesItemAppeal
typealias GetMyNoticeEn = ListMyNoticesItemEn
typealias GetMyNoticeHi = ListMyNoticesItemEn
typealias GetMyNoticeLineAppeal = ListMyNoticesItemAppeal
typealias PublishRulesBodyScope = AcceptRulesBodyScope
typealias SetConsentBodyLocale = SetScreenLanguageBodyLanguage
typealias SetConsentAnswer = GetConsentsAnswer
typealias DeleteAccountAnswer = GetDeletionAnswer
typealias DeleteAccountState = GetDeletionState
typealias AskExportAnswer = TakeOutWordAnswer
typealias FileClaimAnswer = FileReportAnswer
typealias GetClaimStateBody = GetReportStateBody
typealias WithdrawClaimBody = GetReportStateBody
typealias CounterClaimBodyContact = FileClaimBodyClaimant
typealias CounterClaimAnswer = TakeOutWordAnswer
typealias DeclareDramaRightsBodyStory = DeclareDramaRightsBodyPicture
typealias DeclareDramaRightsAnswer = GetDramaRightsAnswer
typealias FindInStudioItemState = GetStudioHomeDramaState
typealias GetUsualEpisodeUsual = SearchDramasChannelDramaTypedTitle
typealias GetEarningsPreviewPeople = SearchDramasChannelDramaTypedTitle
typealias GetEarningsPreviewBeforeFeesAndTax = SearchDramasChannelDramaTypedTitle
typealias GetSalesStatementRefunds = GetSalesStatementSales
