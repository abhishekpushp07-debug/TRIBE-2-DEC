package dev.tribe.app.shell

import dev.tribe.app.watch.DraftRow
import dev.tribe.app.watch.Viewers
import java.util.UUID

private const val PUT = "put:"

/** The drafts of [DraftStore] in the database of their viewer. */
internal class ViewerDrafts(private val viewers: Viewers) : DraftRows {
    override suspend fun write(owner: SessionRoutes.Session, draft: Draft) = viewers.now().drafts.keep(
        DraftRow(PUT + draft.id, draft.body, draft.ifMatch, draft.operation?.toString()),
    )

    override suspend fun readAll(owner: SessionRoutes.Session): List<Draft> =
        viewers.now().drafts.begins(PUT).map { row ->
            val operation = row.operation?.let(UUID::fromString)
            Draft(UUID.fromString(row.name.removePrefix(PUT)), row.body, checkNotNull(row.version), operation)
        }

    override suspend fun discard(id: UUID) = viewers.now().drafts.drop(PUT + id)

    /** Each viewer has a file of his own, and signing out deletes it whole. */
    override suspend fun clear(): Boolean = true
}
