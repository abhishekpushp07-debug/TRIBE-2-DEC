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
        appVersion: String? = null,
    ): Answer<SignUpAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/sign-up",
            Signed.NEVER,
            headers = listOf("X-App-Version" to appVersion),
            body = SignUpBodyForm.write(body),
        ),
        json(SignUpAnswerForm),
    )

    /** Enter the PIN on a phone that is bound to the number, or right after its code */
    suspend fun signIn(
        body: SignInBody,
        appVersion: String? = null,
    ): Answer<SignUpAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/sign-in",
            Signed.NEVER,
            headers = listOf("X-App-Version" to appVersion),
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
    suspend fun refreshAccess(
        appVersion: String? = null,
    ): Answer<RefreshAccessAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/auth/refresh",
            Signed.ALWAYS,
            headers = listOf("X-App-Version" to appVersion),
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

    /** The caller's channel */
    suspend fun getMyChannel(): Answer<GetMyChannelAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/channel",
            Signed.ALWAYS,
        ),
        json(GetMyChannelAnswerForm),
    )

    /** Make the caller's one channel and claim its handle */
    suspend fun createChannel(
        retryKey: RetryKey,
        body: CreateChannelBody,
    ): Answer<GetMyChannelAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/channel",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = CreateChannelBodyForm.write(body),
        ),
        json(GetMyChannelAnswerForm),
    )

    /** Change the name, the text or the handle; an old handle keeps pointing here */
    suspend fun editChannel(
        ifMatch: String,
        body: EditChannelBody,
    ): Answer<GetMyChannelAnswer> = calls.ask(
        Ask(
            "PATCH",
            "/api/v1/me/channel",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
            body = EditChannelBodyForm.write(body),
        ),
        json(GetMyChannelAnswerForm),
    )

    /** Whether the caller may have this handle, and never why not; 30 questions a minute */
    suspend fun askHandle(
        handle: String,
    ): Answer<AskHandleAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/handles/${part(handle)}",
            Signed.ALWAYS,
        ),
        json(AskHandleAnswerForm),
    )

    /** Make a draft */
    suspend fun createDrama(
        retryKey: RetryKey,
        body: CreateDramaBody,
    ): Answer<CreateDramaAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = CreateDramaBodyForm.write(body),
        ),
        json(CreateDramaAnswerForm),
    )

    /** The caller's dramas in every state, newest first, 30 to a page */
    suspend fun listMyDramas(
        after: String? = null,
    ): Answer<ListMyDramasAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/dramas",
            Signed.ALWAYS,
            query = listOf("after" to after),
        ),
        json(ListMyDramasAnswerForm),
    )

    /** One of the caller's dramas */
    suspend fun getDrama(
        id: String,
    ): Answer<CreateDramaAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/dramas/${part(id)}",
            Signed.ALWAYS,
        ),
        json(CreateDramaAnswerForm),
    )

    /** Change the details named in the body; a 412 holds the newer drama as `current` */
    suspend fun editDrama(
        id: String,
        ifMatch: String,
        body: EditDramaBody,
    ): Answer<CreateDramaAnswer> = calls.ask(
        Ask(
            "PATCH",
            "/api/v1/dramas/${part(id)}",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
            body = EditDramaBodyForm.write(body),
        ),
        json(CreateDramaAnswerForm),
    )

    /** Delete a drama that never went out, with its slots and files */
    suspend fun deleteDrama(
        id: String,
        ifMatch: String,
    ): Answer<DeleteDramaAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/dramas/${part(id)}",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
        ),
        json(DeleteDramaAnswerForm),
    )

    /** Release a drama now */
    suspend fun releaseDrama(
        id: String,
        retryKey: RetryKey,
    ): Answer<CreateDramaAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/release",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
        ),
        json(CreateDramaAnswerForm),
    )

    /** Release a drama at a time, or take the plan back with null */
    suspend fun scheduleDrama(
        id: String,
        retryKey: RetryKey,
        body: ScheduleDramaBody,
    ): Answer<CreateDramaAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/schedule",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = ScheduleDramaBodyForm.write(body),
        ),
        json(CreateDramaAnswerForm),
    )

    /** Take a released drama out of sight */
    suspend fun hideDrama(
        id: String,
        retryKey: RetryKey,
    ): Answer<CreateDramaAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/hide",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
        ),
        json(CreateDramaAnswerForm),
    )

    /** Show a hidden drama again */
    suspend fun showDrama(
        id: String,
        retryKey: RetryKey,
    ): Answer<CreateDramaAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/show",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
        ),
        json(CreateDramaAnswerForm),
    )

    /** What the caller may play of a released drama, in ranges of episode numbers */
    suspend fun getDramaAccess(
        id: String,
        wait: Long? = null,
    ): Answer<GetDramaAccessAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/dramas/${part(id)}/access",
            Signed.ALWAYS,
            query = listOf("wait" to wait?.toString()),
        ),
        json(GetDramaAccessAnswerForm),
    )

    /** Every slot of one of the caller's dramas */
    suspend fun listEpisodes(
        id: String,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/dramas/${part(id)}/episodes",
            Signed.ALWAYS,
        ),
        json(ListEpisodesAnswerForm),
    )

    /** Make 1 to 100 slots; one without a number gets the lowest free number, one without a season that of the slot before it */
    suspend fun addEpisodes(
        id: String,
        retryKey: RetryKey,
        body: AddEpisodesBody,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/episodes",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = AddEpisodesBodyForm.write(body),
        ),
        json(ListEpisodesAnswerForm),
    )

    /** Change the title or season of 1 to 100 slots, all or none */
    suspend fun renameEpisodes(
        id: String,
        retryKey: RetryKey,
        body: RenameEpisodesBody,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/episodes/rename",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = RenameEpisodesBodyForm.write(body),
        ),
        json(ListEpisodesAnswerForm),
    )

    /** Give the named drafts, in this order, the numbers they hold between them, each with its season */
    suspend fun orderEpisodes(
        id: String,
        retryKey: RetryKey,
        body: OrderEpisodesBody,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/episodes/order",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = OrderEpisodesBodyForm.write(body),
        ),
        json(ListEpisodesAnswerForm),
    )

    /** Change one slot; a released episode keeps its number */
    suspend fun editEpisode(
        id: String,
        episode: String,
        ifMatch: String,
        body: EditEpisodeBody,
    ): Answer<ListEpisodesEpisode> = calls.ask(
        Ask(
            "PATCH",
            "/api/v1/dramas/${part(id)}/episodes/${part(episode)}",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
            body = EditEpisodeBodyForm.write(body),
        ),
        json(ListEpisodesEpisodeForm),
    )

    /** Release a range now, all or none */
    suspend fun releaseEpisodes(
        id: String,
        retryKey: RetryKey,
        body: ReleaseEpisodesBody,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/episodes/release",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = ReleaseEpisodesBodyForm.write(body),
        ),
        json(ListEpisodesAnswerForm),
    )

    /** Release a range at a time, or take the plan back with null */
    suspend fun scheduleEpisodes(
        id: String,
        retryKey: RetryKey,
        body: ScheduleEpisodesBody,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/episodes/schedule",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = ScheduleEpisodesBodyForm.write(body),
        ),
        json(ListEpisodesAnswerForm),
    )

    /** Take a range out of sight; the numbers stay */
    suspend fun hideEpisodes(
        id: String,
        retryKey: RetryKey,
        body: ReleaseEpisodesBody,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/episodes/hide",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = ReleaseEpisodesBodyForm.write(body),
        ),
        json(ListEpisodesAnswerForm),
    )

    /** Show a hidden range again */
    suspend fun showEpisodes(
        id: String,
        retryKey: RetryKey,
        body: ReleaseEpisodesBody,
    ): Answer<ListEpisodesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/episodes/show",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = ReleaseEpisodesBodyForm.write(body),
        ),
        json(ListEpisodesAnswerForm),
    )

    /** A channel and 30 of its released dramas, newest first */
    suspend fun getPublicChannel(
        handle: String,
        after: String? = null,
    ): Answer<GetPublicChannelAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/channels/${part(handle)}",
            Signed.NEVER,
            query = listOf("after" to after),
        ),
        json(GetPublicChannelAnswerForm),
    )

    /** A released drama with its first 50 released episodes */
    suspend fun getPublicDrama(
        id: String,
    ): Answer<GetPublicDramaAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/dramas/${part(id)}",
            Signed.NEVER,
        ),
        json(GetPublicDramaAnswerForm),
    )

    /** The next 50 released episodes after a number */
    suspend fun listPublicEpisodes(
        id: String,
        after: Long? = null,
    ): Answer<ListPublicEpisodesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/dramas/${part(id)}/episodes",
            Signed.NEVER,
            query = listOf("after" to after?.toString()),
        ),
        json(ListPublicEpisodesAnswerForm),
    )

    /** What a share code leads to, with a preview */
    suspend fun openShareCode(
        code: String,
    ): Answer<OpenShareCodeAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/s/${part(code)}",
            Signed.NEVER,
        ),
        json(OpenShareCodeAnswerForm),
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

    /** The caption tracks of my drama, by episode and language */
    suspend fun listCaptions(
        id: String,
    ): Answer<ListCaptionsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/dramas/${part(id)}/captions",
            Signed.ALWAYS,
        ),
        json(ListCaptionsAnswerForm),
    )

    /** One track of mine: the lines of its newest version, or of ?version=, and its history */
    suspend fun getCaptions(
        id: String,
        episode: String,
        language: String,
        version: Long? = null,
    ): Answer<GetCaptionsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/dramas/${part(id)}/episodes/${part(episode)}/captions/${part(language)}",
            Signed.ALWAYS,
            query = listOf("version" to version?.toString()),
        ),
        json(GetCaptionsAnswerForm),
    )

    /** A SubRip or WebVTT file in UTF-8 or UTF-16, up to 1 MB, as the captions of one language; If-Match replaces the version it names */
    suspend fun putCaptions(
        id: String,
        episode: String,
        language: String,
        body: ByteArray,
        ifMatch: String? = null,
        sure: PutCaptionsSure? = null,
    ): Answer<PutCaptionsAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/dramas/${part(id)}/episodes/${part(episode)}/captions/${part(language)}",
            Signed.ALWAYS,
            query = listOf("sure" to sure?.text),
            headers = listOf("If-Match" to ifMatch),
            file = body,
        ),
        json(PutCaptionsAnswerForm),
    )

    /** Change some lines of my track, or bring an older version back; both make a new version */
    suspend fun mendCaptions(
        id: String,
        episode: String,
        language: String,
        ifMatch: String,
        body: MendCaptionsBody,
    ): Answer<PutCaptionsAnswer> = calls.ask(
        Ask(
            "PATCH",
            "/api/v1/dramas/${part(id)}/episodes/${part(episode)}/captions/${part(language)}",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
            body = MendCaptionsBodyForm.write(body),
        ),
        json(PutCaptionsAnswerForm),
    )

    /** Take the captions of one language away */
    suspend fun removeCaptions(
        id: String,
        episode: String,
        language: String,
        ifMatch: String,
    ): Answer<PutCaptionsAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/dramas/${part(id)}/episodes/${part(episode)}/captions/${part(language)}",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
        ),
        json(PutCaptionsAnswerForm),
    )

    /** Whether the next episode starts by itself; chosen_at is null before the first tap */
    suspend fun getPlayerChoice(): Answer<GetPlayerChoiceAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/player",
            Signed.ALWAYS,
        ),
        json(GetPlayerChoiceAnswerForm),
    )

    /** The caller's tap; the newest chosen_at stands, whichever phone sends it last */
    suspend fun setPlayerChoice(
        body: SetPlayerChoiceBody,
    ): Answer<GetPlayerChoiceAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/player",
            Signed.ALWAYS,
            body = SetPlayerChoiceBodyForm.write(body),
        ),
        json(GetPlayerChoiceAnswerForm),
    )

    /** Signed addresses for the episodes the caller may play; ask again after renew_after */
    suspend fun createPass(
        id: String,
        viewerTicket: String? = null,
        download: PutCaptionsSure? = null,
        from: Long? = null,
    ): Answer<CreatePassAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/pass",
            Signed.IF_POSSIBLE,
            query = listOf("download" to download?.text, "from" to from?.toString()),
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
        ),
        json(CreatePassAnswerForm),
    )

    /** While the database is away: the same passes again, from the renew text of the last answer */
    suspend fun renewPass(
        id: String,
        body: RenewPassBody,
    ): Answer<RenewPassAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/pass/renew",
            Signed.NEVER,
            body = RenewPassBodyForm.write(body),
        ),
        json(RenewPassAnswerForm),
    )

    /** The next five released episodes after a number; none when the drama is at its end */
    suspend fun listNextEpisodes(
        id: String,
        after: Long? = null,
    ): Answer<ListNextEpisodesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/dramas/${part(id)}/next",
            Signed.NEVER,
            query = listOf("after" to after?.toString()),
        ),
        json(ListNextEpisodesAnswerForm),
    )

    /** A ticket for whoever watches: the account, the guest of the old ticket, or a new guest */
    suspend fun createViewerTicket(
        viewerTicket: String? = null,
        body: CreateViewerTicketBody? = null,
    ): Answer<CreateViewerTicketAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/viewer/ticket",
            Signed.IF_POSSIBLE,
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
            body = body?.let(CreateViewerTicketBodyForm::write),
        ),
        json(CreateViewerTicketAnswerForm),
    )

    /** Give what this phone's guest watched and saved to the signed-in account, when no record of his is under way; may be repeated. Records sent later with his ticket follow */
    suspend fun mergeGuestHistory(
        viewerTicket: String,
        body: MergeGuestHistoryBody? = null,
    ): Answer<MergeGuestHistoryAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/viewer/merge",
            Signed.ALWAYS,
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
            body = body?.let(MergeGuestHistoryBodyForm::write),
        ),
        json(MergeGuestHistoryAnswerForm),
    )

    /** Up to 20 watch records, signals and the cards shown; 200 means stored. stop names episodes that were taken down */
    suspend fun sendWatchRecords(
        viewerTicket: String,
        body: SendWatchRecordsBody,
    ): Answer<SendWatchRecordsAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/viewer/beacons",
            Signed.NEVER,
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
            body = SendWatchRecordsBodyForm.write(body),
        ),
        json(SendWatchRecordsAnswerForm),
    )

    /** What the viewer watched, newest first */
    suspend fun listHistory(
        viewerTicket: String? = null,
        before: String? = null,
    ): Answer<ListHistoryAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/viewer/history",
            Signed.IF_POSSIBLE,
            query = listOf("before" to before),
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
        ),
        json(ListHistoryAnswerForm),
    )

    /** Clear the last hour, the last day or everything, for records still on their way too */
    suspend fun clearHistory(
        viewerTicket: String? = null,
        span: ClearHistorySpan? = null,
    ): Answer<Unit> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/viewer/history",
            Signed.IF_POSSIBLE,
            query = listOf("span" to span?.text),
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
        ),
        nothing,
    )

    /** Remove one episode or one whole drama from the history */
    suspend fun removeFromHistory(
        id: String,
        viewerTicket: String? = null,
    ): Answer<Unit> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/viewer/history/${part(id)}",
            Signed.IF_POSSIBLE,
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
        ),
        nothing,
    )

    /** Pause or resume the history on every phone; with minutes the pause ends by itself */
    suspend fun pauseHistory(
        body: PauseHistoryBody,
        viewerTicket: String? = null,
    ): Answer<PauseHistoryAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/viewer/history/paused",
            Signed.IF_POSSIBLE,
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
            body = PauseHistoryBodyForm.write(body),
        ),
        json(PauseHistoryAnswerForm),
    )

    /** Where the viewer stands in the episodes of one drama */
    suspend fun readProgress(
        drama: String,
        viewerTicket: String? = null,
    ): Answer<ReadProgressAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/viewer/progress",
            Signed.IF_POSSIBLE,
            query = listOf("drama" to drama),
            headers = listOf("X-Viewer-Ticket" to viewerTicket),
        ),
        json(ReadProgressAnswerForm),
    )

    /** One page of a shared list of dramas: the feed or trending or a genre of it, the newest, the trial pool, or those rated UA16 */
    suspend fun getFeedPage(
        language: CreateDramaBodyLanguage,
        list: GetFeedPageList? = null,
        genre: CreateDramaBodyGenre? = null,
        version: String? = null,
        page: String? = null,
    ): Answer<GetFeedPageAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/feed",
            Signed.NEVER,
            query = listOf("language" to language.text, "list" to list?.text, "genre" to genre?.text, "version" to version, "page" to page),
        ),
        json(GetFeedPageAnswerForm),
    )

    /** The caller's own order of places in the shared lists; trending when it cannot be made in time */
    suspend fun getMyFeed(
        language: String,
    ): Answer<GetMyFeedAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/feed",
            Signed.ALWAYS,
            query = listOf("language" to language),
        ),
        json(GetMyFeedAnswerForm),
    )

    /** Continue watching: one card per drama, 20 to a page, the newest first */
    suspend fun getContinue(
        before: String? = null,
    ): Answer<GetContinueAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/continue",
            Signed.ALWAYS,
            query = listOf("before" to before),
        ),
        json(GetContinueAnswerForm),
    )

    /** Takes a drama out of the row until it is played again; the history keeps it */
    suspend fun removeFromContinue(
        id: String,
    ): Answer<RemoveFromContinueAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/continue/${part(id)}",
            Signed.ALWAYS,
        ),
        json(RemoveFromContinueAnswerForm),
    )

    /** The dramas and channels the caller hid, 100 to a page */
    suspend fun getHides(
        after: String? = null,
    ): Answer<GetHidesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/hides",
            Signed.ALWAYS,
            query = listOf("after" to after),
        ),
        json(GetHidesAnswerForm),
    )

    /** Takes every hiding back */
    suspend fun clearHides(): Answer<ClearHidesAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/hides",
            Signed.ALWAYS,
        ),
        json(ClearHidesAnswerForm),
    )

    /** Hides a drama from every list of the caller */
    suspend fun putDramaHide(
        id: String,
        body: PutDramaHideBody,
    ): Answer<ClearHidesAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/hides/dramas/${part(id)}",
            Signed.ALWAYS,
            body = PutDramaHideBodyForm.write(body),
        ),
        json(ClearHidesAnswerForm),
    )

    /** Takes the hiding of a drama back */
    suspend fun deleteDramaHide(
        id: String,
    ): Answer<ClearHidesAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/hides/dramas/${part(id)}",
            Signed.ALWAYS,
        ),
        json(ClearHidesAnswerForm),
    )

    /** Hides every drama of a channel, also later ones */
    suspend fun putChannelHide(
        id: String,
        body: PutDramaHideBody,
    ): Answer<ClearHidesAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/hides/channels/${part(id)}",
            Signed.ALWAYS,
            body = PutDramaHideBodyForm.write(body),
        ),
        json(ClearHidesAnswerForm),
    )

    /** Takes the hiding of a channel back */
    suspend fun deleteChannelHide(
        id: String,
    ): Answer<ClearHidesAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/hides/channels/${part(id)}",
            Signed.ALWAYS,
        ),
        json(ClearHidesAnswerForm),
    )

    /** The languages and genres the caller chose; chosen_at is null before the first answer */
    suspend fun getChoices(): Answer<GetChoicesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/choices",
            Signed.ALWAYS,
        ),
        json(GetChoicesAnswerForm),
    )

    /** Chosen languages and genres; the newest chosen_at stands, whichever phone sends it last */
    suspend fun setChoices(
        body: SetChoicesBody,
    ): Answer<GetChoicesAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/choices",
            Signed.ALWAYS,
            body = SetChoicesBodyForm.write(body),
        ),
        json(GetChoicesAnswerForm),
    )

    /** The language of the app, on every phone of the caller; the newest chosen_at stands */
    suspend fun setScreenLanguage(
        body: SetScreenLanguageBody,
    ): Answer<GetChoicesAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/choices/screen",
            Signed.ALWAYS,
            body = SetScreenLanguageBodyForm.write(body),
        ),
        json(GetChoicesAnswerForm),
    )

    /** How many cards of the following feed came after the caller last saw it */
    suspend fun getFollowingSeen(): Answer<GetFollowingSeenAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/following/seen",
            Signed.ALWAYS,
        ),
        json(GetFollowingSeenAnswerForm),
    )

    /** The following feed was seen up to this moment; an older one changes nothing */
    suspend fun setFollowingSeen(
        body: SetFollowingSeenBody,
    ): Answer<GetFollowingSeenAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/following/seen",
            Signed.ALWAYS,
            body = SetFollowingSeenBodyForm.write(body),
        ),
        json(GetFollowingSeenAnswerForm),
    )

    /** Home of one language: its shelves in order with their first ten cards, and the chips with something behind them */
    suspend fun getHome(
        language: String,
    ): Answer<GetHomeAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/home",
            Signed.NEVER,
            query = listOf("language" to language),
        ),
        json(GetHomeAnswerForm),
    )

    /** Twenty dramas beside a drama; one in another language shows it by its own language */
    suspend fun getRelated(
        id: String,
    ): Answer<GetRelatedAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/dramas/${part(id)}/related",
            Signed.NEVER,
        ),
        json(GetRelatedAnswerForm),
    )

    /** The house shelf of a language with its revision */
    suspend fun getPicks(
        language: String,
    ): Answer<GetPicksAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/picks/${part(language)}",
            Signed.ALWAYS,
        ),
        json(GetPicksAnswerForm),
    )

    /** Saves the house shelf of a language as a whole; If-Match is the revision that was read, 0 for the first */
    suspend fun setPicks(
        language: String,
        ifMatch: String,
        body: SetPicksBody,
    ): Answer<GetPicksAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/staff/picks/${part(language)}",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
            body = SetPicksBodyForm.write(body),
        ),
        json(GetPicksAnswerForm),
    )

    /** Dramas and channels for a typed text and filters, the best match first */
    suspend fun searchDramas(
        q: String? = null,
        kind: SearchDramasKind? = null,
        language: CreateDramaBodyLanguage? = null,
        genre: CreateDramaBodyGenre? = null,
        length: SearchDramasLength? = null,
        complete: SearchDramasComplete? = null,
        sort: SearchDramasSort? = null,
        ua16: SearchDramasComplete? = null,
        exact: SearchDramasComplete? = null,
        after: String? = null,
    ): Answer<SearchDramasAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/search",
            Signed.NEVER,
            query = listOf("q" to q, "kind" to kind?.text, "language" to language?.text, "genre" to genre?.text, "length" to length?.text, "complete" to complete?.text, "sort" to sort?.text, "ua16" to ua16?.text, "exact" to exact?.text, "after" to after),
        ),
        json(SearchDramasAnswerForm),
    )

    /** What else the creator calls this drama: every one of these names finds it */
    suspend fun getDramaNames(
        id: String,
    ): Answer<GetDramaNamesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/dramas/${part(id)}/names",
            Signed.ALWAYS,
        ),
        json(GetDramaNamesAnswerForm),
    )

    /** Replaces the other names of a drama: a second title, 5 spellings, 10 actors, 5 story words */
    suspend fun setDramaNames(
        id: String,
        retryKey: RetryKey,
        body: SetDramaNamesBody,
    ): Answer<GetDramaNamesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/dramas/${part(id)}/names",
            Signed.ALWAYS,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = SetDramaNamesBodyForm.write(body),
        ),
        json(GetDramaNamesAnswerForm),
    )

    /** Titles, channels and popular words for the start of a word */
    suspend fun suggestWords(
        language: CreateDramaBodyLanguage,
        q: String? = null,
    ): Answer<SuggestWordsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/suggest",
            Signed.NEVER,
            query = listOf("q" to q, "language" to language.text),
        ),
        json(SuggestWordsAnswerForm),
    )

    /** The words most people of one language search for today */
    suspend fun getTrendingWords(
        language: CreateDramaBodyLanguage,
    ): Answer<GetTrendingWordsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/trending-words",
            Signed.NEVER,
            query = listOf("language" to language.text),
        ),
        json(GetTrendingWordsAnswerForm),
    )

    /** My own searches: nobody else reads them */
    suspend fun getMySearches(): Answer<GetMySearchesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/searches",
            Signed.ALWAYS,
        ),
        json(GetMySearchesAnswerForm),
    )

    /** Keeps what I typed, once per word; nothing while paused, and nothing of a cleared time */
    suspend fun keepMySearches(
        body: KeepMySearchesBody,
    ): Answer<GetMySearchesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/searches",
            Signed.ALWAYS,
            body = KeepMySearchesBodyForm.write(body),
        ),
        json(GetMySearchesAnswerForm),
    )

    /** Removes one word, or the last hour, the last day or all, for good and on every phone */
    suspend fun clearMySearches(
        body: ClearMySearchesBody,
    ): Answer<GetMySearchesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/searches/clear",
            Signed.ALWAYS,
            body = ClearMySearchesBodyForm.write(body),
        ),
        json(GetMySearchesAnswerForm),
    )

    /** Pauses my search history, or erases searches older than 3, 18 or 36 months */
    suspend fun setMySearches(
        body: SetMySearchesBody,
    ): Answer<GetMySearchesAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/searches/settings",
            Signed.ALWAYS,
            body = SetMySearchesBodyForm.write(body),
        ),
        json(GetMySearchesAnswerForm),
    )

    /** Reviewers and seniors: a word leaves suggestions and trending words in every spelling */
    suspend fun takeOutWord(
        body: TakeOutWordBody,
    ): Answer<TakeOutWordAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/words-out",
            Signed.ALWAYS,
            body = TakeOutWordBodyForm.write(body),
        ),
        json(TakeOutWordAnswerForm),
    )

    /** Set like, save or follow on a drama; a follow may carry the bell */
    suspend fun putMark(
        id: String,
        mark: String,
        body: PutMarkBody,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/dramas/${part(id)}/${part(mark)}",
            Signed.ALWAYS,
            body = PutMarkBodyForm.write(body),
        ),
        json(PutMarkAnswerForm),
    )

    /** Take a like, save or follow back */
    suspend fun removeMark(
        id: String,
        mark: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/dramas/${part(id)}/${part(mark)}",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Follow a channel; the body may carry the bell */
    suspend fun followChannel(
        id: String,
        body: PutMarkBody,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/channels/${part(id)}/follow",
            Signed.ALWAYS,
            body = PutMarkBodyForm.write(body),
        ),
        json(PutMarkAnswerForm),
    )

    /** Stop following a channel */
    suspend fun unfollowChannel(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/channels/${part(id)}/follow",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** My own marks for up to 50 dramas, episodes, comments or channels */
    suspend fun myReactions(
        ids: String? = null,
    ): Answer<MyReactionsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/reactions",
            Signed.ALWAYS,
            query = listOf("ids" to ids),
        ),
        json(MyReactionsAnswerForm),
    )

    /** The dramas and channels I follow */
    suspend fun myFollows(
        after: String? = null,
    ): Answer<MyFollowsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/follows",
            Signed.ALWAYS,
            query = listOf("after" to after),
        ),
        json(MyFollowsAnswerForm),
    )

    /** Like an episode */
    suspend fun likeEpisode(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/episodes/${part(id)}/like",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Take the like of an episode back */
    suspend fun unlikeEpisode(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/episodes/${part(id)}/like",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** The counts of up to 50 dramas, episodes or channels, a few seconds late */
    suspend fun publicCounts(
        ids: String? = null,
    ): Answer<PublicCountsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/counts",
            Signed.NEVER,
            query = listOf("ids" to ids),
        ),
        json(PublicCountsAnswerForm),
    )

    /** My saved dramas in my own order, by when they were added or by when they were last watched; new: an episode came out since the drama was last opened */
    suspend fun myList(
        after: String? = null,
        sort: String? = null,
    ): Answer<MyListAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/list",
            Signed.ALWAYS,
            query = listOf("after" to after, "sort" to sort),
        ),
        json(MyListAnswerForm),
    )

    /** Move a saved drama behind another one, or on top with null */
    suspend fun placeInMyList(
        id: String,
        body: PlaceInMyListBody,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/list/${part(id)}/place",
            Signed.ALWAYS,
            body = PlaceInMyListBodyForm.write(body),
        ),
        json(PutMarkAnswerForm),
    )

    /** A saved drama was opened: its New mark goes on every phone */
    suspend fun openedFromMyList(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/list/${part(id)}/opened",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Take out every finished drama, or every one that went away; undo is how many come back */
    suspend fun clearMyList(
        body: ClearMyListBody,
    ): Answer<ClearMyListAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/list/clear",
            Signed.ALWAYS,
            body = ClearMyListBodyForm.write(body),
        ),
        json(ClearMyListAnswerForm),
    )

    /** Bring back what the last clearing took out, to its old places; for 30 seconds */
    suspend fun undoMyList(): Answer<UndoMyListAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/list/undo",
            Signed.ALWAYS,
        ),
        json(UndoMyListAnswerForm),
    )

    /** My playlists, newest first */
    suspend fun myPlaylists(): Answer<MyPlaylistsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/playlists",
            Signed.ALWAYS,
        ),
        json(MyPlaylistsAnswerForm),
    )

    /** Make or change a playlist under an id the phone made */
    suspend fun savePlaylist(
        id: String,
        body: SavePlaylistBody,
    ): Answer<SavePlaylistAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/playlists/${part(id)}",
            Signed.ALWAYS,
            body = SavePlaylistBodyForm.write(body),
        ),
        json(SavePlaylistAnswerForm),
    )

    /** Delete a playlist, not its dramas */
    suspend fun removePlaylist(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/playlists/${part(id)}",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** My playlist: its words, how much is in it, and its items page by page */
    suspend fun playlistItems(
        id: String,
        after: String? = null,
    ): Answer<PlaylistItemsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/playlists/${part(id)}/items",
            Signed.ALWAYS,
            query = listOf("after" to after),
        ),
        json(PlaylistItemsAnswerForm),
    )

    /** Add a drama, or one episode, at the end */
    suspend fun addPlaylistItem(
        id: String,
        item: String,
    ): Answer<AddPlaylistItemAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/playlists/${part(id)}/items/${part(item)}",
            Signed.ALWAYS,
        ),
        json(AddPlaylistItemAnswerForm),
    )

    /** Take a drama or an episode out of my playlist */
    suspend fun removePlaylistItem(
        id: String,
        item: String,
    ): Answer<AddPlaylistItemAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/playlists/${part(id)}/items/${part(item)}",
            Signed.ALWAYS,
        ),
        json(AddPlaylistItemAnswerForm),
    )

    /** Move an item behind another one, or on top with null */
    suspend fun placePlaylistItem(
        id: String,
        item: String,
        ifMatch: String,
        body: PlaceInMyListBody,
    ): Answer<AddPlaylistItemAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/playlists/${part(id)}/items/${part(item)}/place",
            Signed.ALWAYS,
            headers = listOf("If-Match" to ifMatch),
            body = PlaceInMyListBodyForm.write(body),
        ),
        json(AddPlaylistItemAnswerForm),
    )

    /** A public or unlisted playlist by its code; what is away is counted, not shown */
    suspend fun publicPlaylist(
        code: String,
        after: String? = null,
    ): Answer<PublicPlaylistAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/playlists/${part(code)}",
            Signed.NEVER,
            query = listOf("after" to after),
        ),
        json(PublicPlaylistAnswerForm),
    )

    /** The public playlists of a channel's owner */
    suspend fun channelPlaylists(
        id: String,
    ): Answer<ChannelPlaylistsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/channels/${part(id)}/playlists",
            Signed.NEVER,
        ),
        json(ChannelPlaylistsAnswerForm),
    )

    /** Comments on an episode, 20 a page, the same for everyone; the creator's pin comes first */
    suspend fun episodeComments(
        id: String,
        order: String? = null,
        after: String? = null,
    ): Answer<EpisodeCommentsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/episodes/${part(id)}/comments",
            Signed.NEVER,
            query = listOf("order" to order, "after" to after),
        ),
        json(EpisodeCommentsAnswerForm),
    )

    /** One shown comment; a reply comes with the comment it stands under */
    suspend fun oneComment(
        id: String,
    ): Answer<OneCommentAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/comments/${part(id)}",
            Signed.NEVER,
        ),
        json(OneCommentAnswerForm),
    )

    /** The replies to a comment, oldest first */
    suspend fun commentReplies(
        id: String,
        after: String? = null,
    ): Answer<CommentRepliesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/comments/${part(id)}/replies",
            Signed.NEVER,
            query = listOf("after" to after),
        ),
        json(CommentRepliesAnswerForm),
    )

    /** Comment on an episode I can watch, under an id the phone made */
    suspend fun postComment(
        id: String,
        body: PostCommentBody,
    ): Answer<PostCommentAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/episodes/${part(id)}/comments",
            Signed.ALWAYS,
            body = PostCommentBodyForm.write(body),
        ),
        json(PostCommentAnswerForm),
    )

    /** My comments on one episode, and the ids there that I liked or that people I blocked wrote */
    suspend fun myComments(
        episode: String? = null,
    ): Answer<MyCommentsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/comments",
            Signed.ALWAYS,
            query = listOf("episode" to episode),
        ),
        json(MyCommentsAnswerForm),
    )

    /** Change my comment within 15 minutes */
    suspend fun editComment(
        id: String,
        body: EditCommentBody,
    ): Answer<PostCommentAnswer> = calls.ask(
        Ask(
            "PATCH",
            "/api/v1/me/comments/${part(id)}",
            Signed.ALWAYS,
            body = EditCommentBodyForm.write(body),
        ),
        json(PostCommentAnswerForm),
    )

    /** Wipe my comment; its replies stay */
    suspend fun deleteComment(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/comments/${part(id)}",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Like a comment */
    suspend fun likeComment(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/comments/${part(id)}/like",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Take the like of a comment back */
    suspend fun unlikeComment(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/comments/${part(id)}/like",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Block the writer of a comment; for a creator this covers all their dramas */
    suspend fun blockWriter(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/comments/${part(id)}/block",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Whom I blocked */
    suspend fun myBlocks(): Answer<MyBlocksAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/blocks",
            Signed.ALWAYS,
        ),
        json(MyBlocksAnswerForm),
    )

    /** Lift a block */
    suspend fun unblock(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/blocks/${part(id)}",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Comments on my dramas, with the reason when one is held */
    suspend fun waitingComments(
        state: String? = null,
        drama: String? = null,
        word: String? = null,
        after: String? = null,
    ): Answer<WaitingCommentsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/creator/comments",
            Signed.ALWAYS,
            query = listOf("state" to state, "drama" to drama, "word" to word, "after" to after),
        ),
        json(WaitingCommentsAnswerForm),
    )

    /** Let up to 50 comments on my dramas through, or hide them; a text edited after read_at is not let through */
    suspend fun settleComments(
        body: SettleCommentsBody,
    ): Answer<SettleCommentsAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/creator/comments",
            Signed.ALWAYS,
            body = SettleCommentsBodyForm.write(body),
        ),
        json(SettleCommentsAnswerForm),
    )

    /** hide, pin or heart a comment on my drama */
    suspend fun useCommentTool(
        id: String,
        tool: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/creator/comments/${part(id)}/${part(tool)}",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Undo hide, pin or heart; undoing hide also lets a held comment through, unless it was edited after read_at */
    suspend fun undoCommentTool(
        id: String,
        tool: String,
        readAt: String? = null,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/creator/comments/${part(id)}/${part(tool)}",
            Signed.ALWAYS,
            query = listOf("read_at" to readAt),
        ),
        json(PutMarkAnswerForm),
    )

    /** Open or close comments on my drama */
    suspend fun openComments(
        id: String,
        body: OpenCommentsBody,
    ): Answer<OpenCommentsBody> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/creator/dramas/${part(id)}/comments",
            Signed.ALWAYS,
            body = OpenCommentsBodyForm.write(body),
        ),
        json(OpenCommentsBodyForm),
    )

    /** The words I hold comments for */
    suspend fun myWords(): Answer<MyWordsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/creator/words",
            Signed.ALWAYS,
        ),
        json(MyWordsAnswerForm),
    )

    /** Replace my word list, up to 1,000 words */
    suspend fun replaceWords(
        body: MyWordsAnswer,
    ): Answer<MyWordsAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/creator/words",
            Signed.ALWAYS,
            body = MyWordsAnswerForm.write(body),
        ),
        json(MyWordsAnswerForm),
    )

    /** Replies, mentions, hearts and account notices, newest first, and how many are unread */
    suspend fun myInbox(
        after: String? = null,
    ): Answer<MyInboxAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/inbox",
            Signed.ALWAYS,
            query = listOf("after" to after),
        ),
        json(MyInboxAnswerForm),
    )

    /** Everything up to now is read, entries and releases */
    suspend fun seenInbox(): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/inbox/seen",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** New episodes of what I follow in the last 30 days; what came out together is one line */
    suspend fun myAlerts(): Answer<MyAlertsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/alerts",
            Signed.ALWAYS,
        ),
        json(MyAlertsAnswerForm),
    )

    /** This phone's push address and time zone, for the session that is signed in on it */
    suspend fun keepDevice(
        body: KeepDeviceBody,
    ): Answer<TakeOutWordAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/devices",
            Signed.ALWAYS,
            body = KeepDeviceBodyForm.write(body),
        ),
        json(TakeOutWordAnswerForm),
    )

    /** No more pushes to this phone */
    suspend fun forgetDevice(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/me/devices/${part(id)}",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Record a share of a drama or an episode under a link id the phone made */
    suspend fun share(
        body: ShareBody,
    ): Answer<ShareAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/viewer/share",
            Signed.ALWAYS,
            body = ShareBodyForm.write(body),
        ),
        json(ShareAnswerForm),
    )

    /** Where a shared link leads; never who shared it */
    suspend fun sharedLink(
        link: String,
    ): Answer<SharedLinkAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/links/${part(link)}",
            Signed.NEVER,
        ),
        json(SharedLinkAnswerForm),
    )

    /** A channel's posts, newest first; votes only once a poll has closed */
    suspend fun channelPosts(
        id: String,
        after: String? = null,
    ): Answer<ChannelPostsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/channels/${part(id)}/posts",
            Signed.NEVER,
            query = listOf("after" to after),
        ),
        json(ChannelPostsAnswerForm),
    )

    /** My posts, planned and waiting ones too */
    suspend fun myPosts(
        after: String? = null,
    ): Answer<MyPostsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/creator/posts",
            Signed.ALWAYS,
            query = listOf("after" to after),
        ),
        json(MyPostsAnswerForm),
    )

    /** Write or change a post; a poll has 2 to 4 choices, fixed from the first vote on */
    suspend fun savePost(
        id: String,
        body: SavePostBody,
    ): Answer<MyPostsItem> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/creator/posts/${part(id)}",
            Signed.ALWAYS,
            body = SavePostBodyForm.write(body),
        ),
        json(MyPostsItemForm),
    )

    /** Wipe my post */
    suspend fun deletePost(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/creator/posts/${part(id)}",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** An announced episode: its start, the server's time and whether comments are open */
    suspend fun premiere(
        id: String,
    ): Answer<PremiereAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/premieres/${part(id)}",
            Signed.NEVER,
        ),
        json(PremiereAnswerForm),
    )

    /** Announce my planned episode as a premiere, an hour ahead at least */
    suspend fun announcePremiere(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/creator/episodes/${part(id)}/premiere",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** Take the premiere back; the plan stays */
    suspend fun takePremiereBack(
        id: String,
    ): Answer<PutMarkAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/creator/episodes/${part(id)}/premiere",
            Signed.ALWAYS,
        ),
        json(PutMarkAnswerForm),
    )

    /** My vote in up to 20 polls, with the totals of those I voted in */
    suspend fun myPolls(
        ids: String? = null,
    ): Answer<MyPollsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/polls",
            Signed.ALWAYS,
            query = listOf("ids" to ids),
        ),
        json(MyPollsAnswerForm),
    )

    /** Vote, or change my vote until the poll closes */
    suspend fun vote(
        id: String,
        body: VoteBody,
    ): Answer<VoteBody> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/me/polls/${part(id)}",
            Signed.ALWAYS,
            body = VoteBodyForm.write(body),
        ),
        json(VoteBodyForm),
    )

    /** Report a drama, episode, channel, comment, account or the service; signed in or not */
    suspend fun fileReport(
        retryKey: RetryKey,
        body: FileReportBody,
    ): Answer<FileReportAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/public/reports",
            Signed.NEVER,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = FileReportBodyForm.write(body),
        ),
        json(FileReportAnswerForm),
    )

    /** The state of a report, for whoever holds its number and its code */
    suspend fun getReportState(
        body: GetReportStateBody,
    ): Answer<GetReportStateAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/public/reports/state",
            Signed.NEVER,
            body = GetReportStateBodyForm.write(body),
        ),
        json(GetReportStateAnswerForm),
    )

    /** One more look by another person at a report that was turned down, with its ticket */
    suspend fun askSecondLook(
        body: GetReportStateBody,
    ): Answer<GetReportStateAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/public/reports/second-look",
            Signed.NEVER,
            body = GetReportStateBodyForm.write(body),
        ),
        json(GetReportStateAnswerForm),
    )

    /** The same for the caller's own report */
    suspend fun askMySecondLook(
        receipt: String,
    ): Answer<GetReportStateAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/reports/${part(receipt)}/second-look",
            Signed.ALWAYS,
        ),
        json(GetReportStateAnswerForm),
    )

    /** The caller's own reports, newest first */
    suspend fun listMyReports(): Answer<ListMyReportsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/reports",
            Signed.ALWAYS,
        ),
        json(ListMyReportsAnswerForm),
    )

    /** Staff: open cases, child safety first, then what is due first */
    suspend fun listCases(): Answer<ListCasesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/cases",
            Signed.ALWAYS,
        ),
        json(ListCasesAnswerForm),
    )

    /** Staff: open a case without a report, for a court order */
    suspend fun openCase(
        body: OpenCaseBody,
    ): Answer<TakeOutWordAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/cases",
            Signed.ALWAYS,
            body = OpenCaseBodyForm.write(body),
        ),
        json(TakeOutWordAnswerForm),
    )

    /** Staff: one case with its reports; every reading is written down */
    suspend fun getCase(
        id: String,
    ): Answer<Json.Fields> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/cases/${part(id)}",
            Signed.ALWAYS,
        ),
        json(FreeForm),
    )

    /** Staff: take the case; the version stops a second reviewer */
    suspend fun claimCase(
        id: String,
        body: ClaimCaseBody,
    ): Answer<ClaimCaseBody> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/cases/${part(id)}/claim",
            Signed.ALWAYS,
            body = ClaimCaseBodyForm.write(body),
        ),
        json(ClaimCaseBodyForm),
    )

    /** Staff: the one decision, by the owner of the case */
    suspend fun decideCase(
        id: String,
        body: DecideCaseBody,
    ): Answer<DecideCaseAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/cases/${part(id)}/decide",
            Signed.ALWAYS,
            body = DecideCaseBodyForm.write(body),
        ),
        json(DecideCaseAnswerForm),
    )

    /** Child safety: the report to the authorities */
    suspend fun outsideCase(
        id: String,
        body: OutsideCaseBody,
    ): Answer<ClaimCaseBody> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/cases/${part(id)}/outside",
            Signed.ALWAYS,
            body = OutsideCaseBodyForm.write(body),
        ),
        json(ClaimCaseBodyForm),
    )

    /** Staff: every hold on a thing, under it and over it, oldest first; the look is logged */
    suspend fun readHolds(
        kind: String,
        id: String,
    ): Answer<ReadHoldsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/holds/${part(kind)}/${part(id)}",
            Signed.ALWAYS,
        ),
        json(ReadHoldsAnswerForm),
    )

    /** Staff: the sealed files of a case; every look is written down */
    suspend fun listCaseFiles(
        id: String,
    ): Answer<ListCaseFilesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/cases/${part(id)}/files",
            Signed.ALWAYS,
        ),
        json(ListCaseFilesAnswerForm),
    )

    /** Seniors: end one reason; every other reason keeps its hold */
    suspend fun liftRestriction(
        id: String,
        body: LiftRestrictionBody,
    ): Answer<LiftRestrictionAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/restrictions/${part(id)}/lift",
            Signed.ALWAYS,
            body = LiftRestrictionBodyForm.write(body),
        ),
        json(LiftRestrictionAnswerForm),
    )

    /** Seniors: end the first hides of up to 200 cases of one attack; each case stays open */
    suspend fun undoHides(
        body: UndoHidesBody,
    ): Answer<UndoHidesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/hides/undo",
            Signed.ALWAYS,
            body = UndoHidesBodyForm.write(body),
        ),
        json(UndoHidesAnswerForm),
    )

    /** Admins: keep something beyond 180 days, with a review date */
    suspend fun setLegalHold(
        body: SetLegalHoldBody,
    ): Answer<TakeOutWordAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/legal-holds",
            Signed.ALWAYS,
            body = SetLegalHoldBodyForm.write(body),
        ),
        json(TakeOutWordAnswerForm),
    )

    /** Admins: end a legal hold */
    suspend fun endLegalHold(
        id: String,
    ): Answer<EndSessionAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/staff/legal-holds/${part(id)}",
            Signed.ALWAYS,
        ),
        json(EndSessionAnswerForm),
    )

    /** Staff: name, password and a code from the authenticator app; 12 hours at most */
    suspend fun staffLogin(
        body: StaffLoginBody,
    ): Answer<StaffLoginAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/login",
            Signed.ALWAYS,
            body = StaffLoginBodyForm.write(body),
        ),
        json(StaffLoginAnswerForm),
    )

    /** Staff: end this session */
    suspend fun staffLogout(): Answer<EndSessionAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/logout",
            Signed.ALWAYS,
        ),
        json(EndSessionAnswerForm),
    )

    /** The invited person sets a password and gets the authenticator secret, once */
    suspend fun enrolStaff(
        body: EnrolStaffBody,
    ): Answer<EnrolStaffAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/staff",
            Signed.ALWAYS,
            body = EnrolStaffBodyForm.write(body),
        ),
        json(EnrolStaffAnswerForm),
    )

    /** Admins: an invitation that one person can use once within 24 hours */
    suspend fun inviteStaff(
        body: InviteStaffBody,
    ): Answer<InviteStaffAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/members",
            Signed.ALWAYS,
            body = InviteStaffBodyForm.write(body),
        ),
        json(InviteStaffAnswerForm),
    )

    /** Admins: end every staff session of one person */
    suspend fun endStaffSessions(
        id: String,
    ): Answer<EndStaffSessionsAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/staff/members/${part(id)}/sessions",
            Signed.ALWAYS,
        ),
        json(EndStaffSessionsAnswerForm),
    )

    /** Admins: roles that are asked for or live */
    suspend fun listStaffRoles(): Answer<ListStaffRolesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/roles",
            Signed.ALWAYS,
        ),
        json(ListStaffRolesAnswerForm),
    )

    /** Admins: ask for a role of 90 days at most for somebody else */
    suspend fun askStaffRole(
        body: AskStaffRoleBody,
    ): Answer<TakeOutWordAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/roles",
            Signed.ALWAYS,
            body = AskStaffRoleBodyForm.write(body),
        ),
        json(TakeOutWordAnswerForm),
    )

    /** Admins: a second admin gives the role that another one asked for */
    suspend fun giveStaffRole(
        id: String,
    ): Answer<EndStaffSessionsAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/roles/${part(id)}/approve",
            Signed.ALWAYS,
        ),
        json(EndStaffSessionsAnswerForm),
    )

    /** Admins: end somebody else's role; the next call is refused */
    suspend fun endStaffRole(
        id: String,
    ): Answer<EndStaffSessionsAnswer> = calls.ask(
        Ask(
            "DELETE",
            "/api/v1/staff/roles/${part(id)}",
            Signed.ALWAYS,
        ),
        json(EndStaffSessionsAnswerForm),
    )

    /** Staff: open appeals the caller may decide, what is due first; opening one is logged */
    suspend fun listAppeals(): Answer<ListAppealsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/appeals",
            Signed.ALWAYS,
        ),
        json(ListAppealsAnswerForm),
    )

    /** Staff: the next appeal, for the caller alone during 15 minutes; 404 when none is left */
    suspend fun takeNextAppeal(): Answer<TakeNextAppealAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/appeals/next",
            Signed.ALWAYS,
        ),
        json(TakeNextAppealAnswerForm),
    )

    /** Staff: one appeal with its words; every reading is written down */
    suspend fun getAppeal(
        id: String,
    ): Answer<TakeNextAppealAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/appeals/${part(id)}",
            Signed.ALWAYS,
        ),
        json(TakeNextAppealAnswerForm),
    )

    /** Staff: take this appeal; nobody else can take or decide it for 15 minutes */
    suspend fun takeAppeal(
        id: String,
    ): Answer<TakeNextAppealAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/appeals/${part(id)}/take",
            Signed.ALWAYS,
        ),
        json(TakeNextAppealAnswerForm),
    )

    /** Staff: keep the decision, end exactly what it did, or bring hidden content back with a higher age rating; caseId is the new case of a report that was right */
    suspend fun decideAppeal(
        id: String,
        body: DecideAppealBody,
    ): Answer<DecideAppealAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/appeals/${part(id)}/decide",
            Signed.ALWAYS,
            body = DecideAppealBodyForm.write(body),
        ),
        json(DecideAppealAnswerForm),
    )

    /** Staff: an order of a court or officer; 3 hours from its arrival, missing parts named */
    suspend fun enterOrder(
        body: EnterOrderBody,
    ): Answer<EnterOrderAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/orders",
            Signed.ALWAYS,
            body = EnterOrderBodyForm.write(body),
        ),
        json(EnterOrderAnswerForm),
    )

    /** Staff: a paper of the order: where to send it, or entered once the store has it */
    suspend fun addPaper(
        id: String,
        body: AddPaperBody,
    ): Answer<AddPaperAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/orders/${part(id)}/papers",
            Signed.ALWAYS,
            body = AddPaperBodyForm.write(body),
        ),
        json(AddPaperAnswerForm),
    )

    /** Staff: put the AI label on, or take a wrong one off; the creator is told */
    suspend fun labelDrama(
        id: String,
        body: LabelDramaBody,
    ): Answer<EndStaffSessionsAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/dramas/${part(id)}/label",
            Signed.ALWAYS,
            body = LabelDramaBodyForm.write(body),
        ),
        json(EndStaffSessionsAnswerForm),
    )

    /** Staff: set the age rating; the creator cannot go below it */
    suspend fun rateDrama(
        id: String,
        body: RateDramaBody,
    ): Answer<EndStaffSessionsAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/dramas/${part(id)}/rating",
            Signed.ALWAYS,
            body = RateDramaBodyForm.write(body),
        ),
        json(EndStaffSessionsAnswerForm),
    )

    /** The grievance officer, how to write, and how long an answer takes */
    suspend fun getGrievanceOfficer(): Answer<GetGrievanceOfficerAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/grievance",
            Signed.NEVER,
        ),
        json(GetGrievanceOfficerAnswerForm),
    )

    /** Staff: what came in and what was done in one month (?month=2026-12, else the present one), late cases named */
    suspend fun getMonthlyReport(): Answer<GetMonthlyReportAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/monthly-report",
            Signed.ALWAYS,
        ),
        json(GetMonthlyReportAnswerForm),
    )

    /** Staff: what the person behind a case was given, watched and lost; every opening is written down */
    suspend fun getCaseAccess(
        id: String,
    ): Answer<GetCaseAccessAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/cases/${part(id)}/access",
            Signed.ALWAYS,
        ),
        json(GetCaseAccessAnswerForm),
    )

    /** Staff: who is on duty on each day of a month (?month=2027-02) */
    suspend fun listDuty(): Answer<ListDutyAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/duty",
            Signed.ALWAYS,
        ),
        json(ListDutyAnswerForm),
    )

    /** Admin: a whole month at once; a day without two different reviewers or a person for the night is named and nothing is saved */
    suspend fun saveDuty(
        body: SaveDutyBody,
    ): Answer<SaveDutyAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/duty",
            Signed.ALWAYS,
            body = SaveDutyBodyForm.write(body),
        ),
        json(SaveDutyAnswerForm),
    )

    /** What was hidden, removed, lifted or counted against the caller, in Hindi and English */
    suspend fun listMyNotices(): Answer<ListMyNoticesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/notices",
            Signed.ALWAYS,
        ),
        json(ListMyNoticesAnswerForm),
    )

    /** One notice with everything it is about; an inbox entry of kind strike or decision has its id */
    suspend fun getMyNotice(
        id: String,
    ): Answer<GetMyNoticeAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/notices/${part(id)}",
            Signed.ALWAYS,
        ),
        json(GetMyNoticeAnswerForm),
    )

    /** One appeal against a decision, for one line of the notice or for all; another person decides */
    suspend fun appealNotice(
        id: String,
        body: AppealNoticeBody,
    ): Answer<AppealNoticeAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/notices/${part(id)}/appeal",
            Signed.ALWAYS,
            body = AppealNoticeBodyForm.write(body),
        ),
        json(AppealNoticeAnswerForm),
    )

    /** The caller's strikes that still count, a pause, and how many uploads a day are open */
    suspend fun getMyStanding(): Answer<GetMyStandingAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/standing",
            Signed.ALWAYS,
        ),
        json(GetMyStandingAnswerForm),
    )

    /** The current community rules, creator terms and privacy notice in both languages */
    suspend fun getRules(): Answer<GetRulesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/public/rules",
            Signed.NEVER,
        ),
        json(GetRulesAnswerForm),
    )

    /** Which rules the caller has to accept before the next upload, release or comment */
    suspend fun getOpenRules(): Answer<GetOpenRulesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/rules",
            Signed.ALWAYS,
        ),
        json(GetOpenRulesAnswerForm),
    )

    /** Accept the current edition, named by its number and the digest of the text that was read */
    suspend fun acceptRules(
        body: AcceptRulesBody,
    ): Answer<AcceptRulesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/rules",
            Signed.ALWAYS,
            body = AcceptRulesBodyForm.write(body),
        ),
        json(AcceptRulesAnswerForm),
    )

    /** Staff: publish the next edition of a text in both languages at once */
    suspend fun publishRules(
        body: PublishRulesBody,
    ): Answer<PublishRulesAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/rules",
            Signed.ALWAYS,
            body = PublishRulesBodyForm.write(body),
        ),
        json(PublishRulesAnswerForm),
    )

    /** What the caller allows: messages, suggestions from history, research, offers */
    suspend fun getConsents(): Answer<GetConsentsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/consents",
            Signed.ALWAYS,
        ),
        json(GetConsentsAnswerForm),
    )

    /** One choice; a no always counts, a yes only if it is newer and saw the current text */
    suspend fun setConsent(
        body: SetConsentBody,
    ): Answer<GetConsentsAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/consents",
            Signed.ALWAYS,
            body = SetConsentBodyForm.write(body),
        ),
        json(GetConsentsAnswerForm),
    )

    /** Whether the caller is leaving, until when they can stay, and what leaving would touch */
    suspend fun getDeletion(): Answer<GetDeletionAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/deletion",
            Signed.ALWAYS,
        ),
        json(GetDeletionAnswerForm),
    )

    /** Leave: hidden and signed out at once, 14 days to undo, erased by day 30 */
    suspend fun deleteAccount(
        body: DeleteAccountBody,
    ): Answer<GetDeletionAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/deletion",
            Signed.ALWAYS,
            body = DeleteAccountBodyForm.write(body),
        ),
        json(GetDeletionAnswerForm),
    )

    /** Stay: everything is back as it was */
    suspend fun undoDeletion(): Answer<UndoDeletionAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/deletion/undo",
            Signed.ALWAYS,
        ),
        json(UndoDeletionAnswerForm),
    )

    /** The caller's data files and how long each can be fetched */
    suspend fun listExports(): Answer<ListExportsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/exports",
            Signed.ALWAYS,
        ),
        json(ListExportsAnswerForm),
    )

    /** Ask for one zip with everything we keep about the caller; one request at a time */
    suspend fun askExport(): Answer<TakeOutWordAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/exports",
            Signed.ALWAYS,
        ),
        json(TakeOutWordAnswerForm),
    )

    /** The zip itself, for its owner, 7 days and 5 times */
    suspend fun getExportFile(
        id: String,
    ): Answer<ByteArray> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/exports/${part(id)}/file",
            Signed.ALWAYS,
            accept = "*/*",
        ),
        bytes,
    )

    /** A copyright claim on a drama or on exactly these episodes; decided within 36 hours */
    suspend fun fileClaim(
        retryKey: RetryKey,
        body: FileClaimBody,
    ): Answer<FileReportAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/public/claims",
            Signed.NEVER,
            headers = listOf("Idempotency-Key" to retryKey.text),
            body = FileClaimBodyForm.write(body),
        ),
        json(FileReportAnswerForm),
    )

    /** How far a claim is, for whoever holds its number and its code */
    suspend fun getClaimState(
        body: GetReportStateBody,
    ): Answer<GetClaimStateAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/public/claims/state",
            Signed.NEVER,
            body = GetReportStateBodyForm.write(body),
        ),
        json(GetClaimStateAnswerForm),
    )

    /** Take a claim back; what it alone held comes back at once */
    suspend fun withdrawClaim(
        body: GetReportStateBody,
    ): Answer<WithdrawClaimAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/public/claims/withdraw",
            Signed.NEVER,
            body = GetReportStateBodyForm.write(body),
        ),
        json(WithdrawClaimAnswerForm),
    )

    /** The creator's one answer to a claim; the claimant reads the words, not the contact */
    suspend fun counterClaim(
        id: String,
        body: CounterClaimBody,
    ): Answer<TakeOutWordAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/me/notices/${part(id)}/counter",
            Signed.ALWAYS,
            body = CounterClaimBodyForm.write(body),
        ),
        json(TakeOutWordAnswerForm),
    )

    /** What the caller declared about their own drama */
    suspend fun getDramaRights(
        id: String,
    ): Answer<GetDramaRightsAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/dramas/${part(id)}/rights",
            Signed.ALWAYS,
        ),
        json(GetDramaRightsAnswerForm),
    )

    /** Whose picture, story and music it is; a release waits until all three are answered */
    suspend fun declareDramaRights(
        id: String,
        body: DeclareDramaRightsBody,
    ): Answer<GetDramaRightsAnswer> = calls.ask(
        Ask(
            "PUT",
            "/api/v1/dramas/${part(id)}/rights",
            Signed.ALWAYS,
            body = DeclareDramaRightsBodyForm.write(body),
        ),
        json(GetDramaRightsAnswerForm),
    )

    /** Every drama of the channel with its state and the first open item its creator can mend */
    suspend fun getStudioHome(
        channel: String? = null,
    ): Answer<GetStudioHomeAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/home",
            Signed.ALWAYS,
            query = listOf("channel" to channel),
        ),
        json(GetStudioHomeAnswerForm),
    )

    /** The channel's dramas and episodes by title or number, 50 to a page */
    suspend fun findInStudio(
        channel: String? = null,
        q: String? = null,
        state: FindInStudioState? = null,
        sort: FindInStudioSort? = null,
        after: String? = null,
    ): Answer<FindInStudioAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/find",
            Signed.ALWAYS,
            query = listOf("channel" to channel, "q" to q, "state" to state?.text, "sort" to sort?.text, "after" to after),
        ),
        json(FindInStudioAnswerForm),
    )

    /** How people walk from episode to episode, all or by the week they began, and what the wall does */
    suspend fun getDramaWalk(
        id: String,
        week: Day? = null,
    ): Answer<GetDramaWalkAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/dramas/${part(id)}/walk",
            Signed.ALWAYS,
            query = listOf("week" to week?.text),
        ),
        json(GetDramaWalkAnswerForm),
    )

    /** Which locked episodes people tapped or asked for, day by day */
    suspend fun getDramaInterest(
        id: String,
        days: GetDramaInterestDays,
    ): Answer<GetDramaInterestAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/dramas/${part(id)}/interest",
            Signed.ALWAYS,
            query = listOf("days" to days.text),
        ),
        json(GetDramaInterestAnswerForm),
    )

    /** Two to five dramas or episodes of one channel over the same days, or each from its own release */
    suspend fun compareDramas(
        dramas: String? = null,
        episodes: String? = null,
        first: CompareDramasFirst? = null,
        from: Day? = null,
        to: Day? = null,
    ): Answer<CompareDramasAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/compare",
            Signed.ALWAYS,
            query = listOf("dramas" to dramas, "episodes" to episodes, "first" to first?.text, "from" to from?.text, "to" to to?.text),
        ),
        json(CompareDramasAnswerForm),
    )

    /** Each episode's views beside what is usual for its drama at the same age */
    suspend fun getUsual(
        id: String,
    ): Answer<GetUsualAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/dramas/${part(id)}/usual",
            Signed.ALWAYS,
        ),
        json(GetUsualAnswerForm),
    )

    /** What a drama might earn: people who wanted its locked episodes, times a price, times a share. For the owner alone; nothing is stored */
    suspend fun getEarningsPreview(
        id: String,
        price: Long? = null,
        share: Double? = null,
    ): Answer<GetEarningsPreviewAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/dramas/${part(id)}/earnings",
            Signed.ALWAYS,
            query = listOf("price" to price?.toString(), "share" to share?.toString()),
        ),
        json(GetEarningsPreviewAnswerForm),
    )

    /** The real sales of a channel by the supplier's report, for its owner alone */
    suspend fun getSales(
        id: String,
    ): Answer<GetSalesAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/me/studio/channels/${part(id)}/sales",
            Signed.ALWAYS,
        ),
        json(GetSalesAnswerForm),
    )

    /** Opens the live page: one line in the staff log, and a pass for the watcher outside */
    suspend fun openLive(): Answer<OpenLiveAnswer> = calls.ask(
        Ask(
            "POST",
            "/api/v1/staff/live",
            Signed.ALWAYS,
        ),
        json(OpenLiveAnswerForm),
    )

    /** The nine figures with their age, their line and the marks on it */
    suspend fun readLive(
        range: ReadLiveRange? = null,
    ): Answer<ReadLiveAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/live",
            Signed.ALWAYS,
            query = listOf("range" to range?.text),
        ),
        json(ReadLiveAnswerForm),
    )

    /** The last five minutes split seven ways, for everybody or inside one value */
    suspend fun splitLive(
        inside: String? = null,
    ): Answer<SplitLiveAnswer> = calls.ask(
        Ask(
            "GET",
            "/api/v1/staff/live/splits",
            Signed.ALWAYS,
            query = listOf("inside" to inside),
        ),
        json(SplitLiveAnswerForm),
    )
}
