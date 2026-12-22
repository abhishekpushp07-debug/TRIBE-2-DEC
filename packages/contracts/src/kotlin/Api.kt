// Generated from openapi.json by npm run contract:gen.
package dev.tribe.contracts

/** Every call of the contract. */
class Api(private val calls: Calls) {
    /** Readiness after a PostgreSQL round-trip */
    suspend fun getHealth(): Answer<GetHealthAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/health",
            Signed.NEVER,
        ),
        json(GetHealthAnswerForm),
    )

    /** For the host: may this machine serve? Yes from its first good database check on, also while the database is away */
    suspend fun getMachine(): Answer<GetMachineAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/health/machine",
            Signed.NEVER,
        ),
        json(GetMachineAnswerForm),
    )

    /** Send a one-time code to a number. The same answer for every number; a repeat within a minute sends nothing */
    suspend fun startSignIn(
        body: StartSignInBody,
    ): Answer<StartSignInAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/start",
            Signed.NEVER,
            body = StartSignInBodyForm.write(body),
        ),
        json(StartSignInAnswerForm),
    )

    /** Enter the code. It works once, on the phone that asked, for five minutes and five tries; a number has ten wrong ones a day */
    suspend fun verifyCode(
        body: VerifyCodeBody,
    ): Answer<VerifyCodeAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/verify",
            Signed.NEVER,
            body = VerifyCodeBodyForm.write(body),
        ),
        json(VerifyCodeAnswerForm),
    )

    /** Make the account after a verified code. The birth date is checked and not kept; under 18 waits 24 hours */
    suspend fun signUp(
        body: SignUpBody,
    ): Answer<SignUpAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/sign-up",
            Signed.NEVER,
            body = SignUpBodyForm.write(body),
        ),
        json(SignUpAnswerForm),
    )

    /** Enter the PIN on a phone that is bound to the number, or right after its code */
    suspend fun signIn(
        body: SignInBody,
    ): Answer<SignUpAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/sign-in",
            Signed.NEVER,
            body = SignInBodyForm.write(body),
        ),
        json(SignUpAnswerForm),
    )

    /** A new PIN after a code for pin_reset, on any phone. Every session ends; sign in with the same challenge and the new PIN */
    suspend fun resetPin(
        body: ResetPinBody,
    ): Answer<Unit> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/pin-reset",
            Signed.NEVER,
            body = ResetPinBodyForm.write(body),
        ),
        nothing,
    )

    /** A new ten-minute access token. The bearer is the session token from sign-in, never an access token */
    suspend fun refreshAccess(): Answer<RefreshAccessAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/refresh",
            Signed.ALWAYS,
        ),
        json(RefreshAccessAnswerForm),
    )

    /** Sign out every other device of the caller */
    suspend fun revokeSessions(
        retryKey: RetryKey,
    ): Answer<RevokeSessionsAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/sessions/revoke",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
        ),
        json(RevokeSessionsAnswerForm),
    )

    /** The signed-in account */
    suspend fun getMe(): Answer<GetMeAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me",
            Signed.ALWAYS,
        ),
        json(GetMeAnswerForm),
    )

    /** Change the PIN. This phone stays signed in; every other session ends, or with endOnly just that one (not me) */
    suspend fun changePin(
        body: ChangePinBody,
    ): Answer<ChangePinAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/pin",
            Signed.ALWAYS,
            body = ChangePinBodyForm.write(body),
        ),
        json(ChangePinAnswerForm),
    )

    /** Change the number with the PIN and a code for new_number entered on the new one. Closed for 24 hours after a forgotten PIN */
    suspend fun changeNumber(
        body: ChangeNumberBody,
    ): Answer<Unit> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/number",
            Signed.ALWAYS,
            body = ChangeNumberBodyForm.write(body),
        ),
        nothing,
    )

    /** The phones that are signed in to this account, newest first */
    suspend fun listSessions(): Answer<ListSessionsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/sessions",
            Signed.ALWAYS,
        ),
        json(ListSessionsAnswerForm),
    )

    /** Sign out one phone; it needs a code next time. Ending it again is the same 204 */
    suspend fun endOneSession(
        id: String,
    ): Answer<Unit> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/sessions/${part(id)}",
            Signed.ALWAYS,
        ),
        nothing,
    )

    /** Ask for help with a lost number or PIN. The same answer for every number; asked again, the same phone hears where its request stands */
    suspend fun openRecoveryRequest(
        body: OpenRecoveryRequestBody,
    ): Answer<OpenRecoveryRequestAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/recovery-requests",
            Signed.NEVER,
            body = OpenRecoveryRequestBodyForm.write(body),
        ),
        json(OpenRecoveryRequestAnswerForm),
    )

    /** Sign out this device */
    suspend fun endSession(
        retryKey: RetryKey,
    ): Answer<EndSessionAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/session/end",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
        ),
        json(EndSessionAnswerForm),
    )

    /** Declared deviation: account-owned probe rows standing in for B01 drafts */
    suspend fun listDraftProbes(): Answer<ListDraftProbesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/draft-probes",
            Signed.ALWAYS,
        ),
        json(ListDraftProbesAnswerForm),
    )

    /** Create a probe row */
    suspend fun createDraftProbe(
        retryKey: RetryKey,
        body: CreateDraftProbeBody,
    ): Answer<ListDraftProbesItem> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/draft-probes",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = CreateDraftProbeBodyForm.write(body),
        ),
        json(ListDraftProbesItemForm),
    )

    /** One of my probe rows */
    suspend fun getDraftProbe(
        id: String,
    ): Answer<ListDraftProbesItem> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/draft-probes/${part(id)}",
            Signed.ALWAYS,
        ),
        json(ListDraftProbesItemForm),
    )

    /** Start 1 to 100 uploads for my drama in one call: episodes, a trailer, covers */
    suspend fun startUpload(
        id: String,
        retryKey: RetryKey,
        body: StartUploadBody,
    ): Answer<StartUploadAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/uploads",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = StartUploadBodyForm.write(body),
        ),
        json(StartUploadAnswerForm),
    )

    /** One of my uploads: the parts that arrived, then the progress of its video */
    suspend fun getUpload(
        id: String,
    ): Answer<StartUploadUpload> = calls.ask(
        Ask(
            "GET",
            "/api/v1/uploads/${part(id)}",
            Signed.ALWAYS,
        ),
        json(StartUploadUploadForm),
    )

    /** Cancel an unfinished upload; safe to repeat */
    suspend fun cancelUpload(
        id: String,
    ): Answer<StartUploadUpload> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/uploads/${part(id)}",
            Signed.ALWAYS,
        ),
        json(StartUploadUploadForm),
    )

    /** Addresses for up to 100 parts, 15 minutes each; a part that arrived with this checksum is left out */
    suspend fun signUploadParts(
        id: String,
        body: SignUploadPartsBody,
    ): Answer<SignUploadPartsAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/uploads/${part(id)}/parts",
            Signed.ALWAYS,
            body = SignUploadPartsBodyForm.write(body),
        ),
        json(SignUploadPartsAnswerForm),
    )

    /** Join the parts and queue the video; safe to repeat */
    suspend fun finishUpload(
        id: String,
    ): Answer<StartUploadUpload> = calls.ask(
        Ask(
            "POST",
            "/api/v1/uploads/${part(id)}/finish",
            Signed.ALWAYS,
        ),
        json(StartUploadUploadForm),
    )
}
