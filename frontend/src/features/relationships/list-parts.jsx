// The shared states of Blocked accounts and Muted accounts (mirrors the two Expo screens, which repeat them):
// loading, error with Retry, empty, the rows and "Show more".
import { Group, Loading, Small } from "../auth/manage";
import { Button, ErrorText } from "../auth/ui";
import { t } from "../../i18n";

export function ListStates({ id, list, rows, failedKey, emptyKey, children }) {
  return (
    <>
      {list.status === "loading" ? <Loading testId={`${id}-loading`} /> : null}
      {list.status === "error" ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId={`${id}-error`} text={t(failedKey)} />
          <Button testId={`${id}-retry-button`} label={t("profile.retry")} onClick={list.retry} />
        </div>
      ) : null}
      {list.status === "ok" && rows.length === 0 ? (
        <p data-testid={`${id}-empty`} className="tr-type-ui tr-fg-text-muted">{t(emptyKey)}</p>
      ) : null}
      {rows.length ? <Group testId={`${id}-list`}>{children}</Group> : null}
    </>
  );
}

export function Row({ testId, first, children, below = null }) {
  return (
    <li data-testid={testId}>
      {first ? null : <div aria-hidden="true" className="tr-bg-hairline h-px" />}
      <div className="flex min-h-14 items-center gap-2 px-4 py-2">{children}</div>
      {below}
    </li>
  );
}

export function MoreButton({ id, list, label = t("relationships.loadMore") }) {
  if (!list.next || list.status === "error") return null;
  return <Small testId={`${id}-more-button`} label={label} busy={list.fetchingMore} onClick={list.more} />;
}
