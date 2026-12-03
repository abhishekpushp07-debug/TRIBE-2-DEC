// Title bars. Tab screens: the wordmark (bar layout) or the tab title (rail layout), then Search, Inbox and the
// avatar, each a 44 px target. Stacked screens: an explicit labelled Back with a predictable path, then the title.
import { Link, useNavigate } from "react-router-dom";

import { stacked } from "./registry";
import { Icon, Wordmark } from "./parts";
import { t } from "../i18n";

const iconButton = "tr-press tr-press-icon tr-hover inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)]";

export function TitleBar({ id, wide, title }) {
  return (
    <header data-testid={`${id}-title-bar`} className="tr-bg-ground tr-bd-hairline sticky top-0 z-10 border-b pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex min-h-[52px] w-full max-w-[680px] items-center gap-1 pl-4 pr-2.5">
        <div className="min-w-0 flex-1">
          {wide ? <h1 data-testid={`${id}-title`} className="tr-type-title tr-fg-text-primary truncate">{title}</h1> : <Wordmark testId={`${id}-wordmark`} />}
        </div>
        <Link to={stacked.search.route} data-testid={`${id}-search-button`} aria-label={t("action.search")} className={iconButton}>
          <Icon name={stacked.search.icon} className="tr-fg-text-primary" />
        </Link>
        <Link to={stacked.inbox.route} data-testid={`${id}-inbox-button`} aria-label={t("action.inbox")} className={iconButton}>
          <Icon name={stacked.inbox.icon} className="tr-fg-text-primary" />
        </Link>
        <Link to={stacked.profile.route} data-testid={`${id}-avatar-button`} aria-label={t("action.profile")} className={`${iconButton} rounded-[var(--radius-pill)]`}>
          <span className="tr-bg-sunken inline-flex size-8 items-center justify-center rounded-[var(--radius-pill)]">
            <Icon name={stacked.profile.icon} size={20} className="tr-fg-text-secondary" />
          </span>
        </Link>
      </div>
    </header>
  );
}

export function BackButton({ testId }) {
  const navigate = useNavigate();
  // In-app history goes back; a cold deep link has nothing behind it, so it lands on Home (mobile: anchor "(tabs)").
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/home", { replace: true }));
  return (
    <button type="button" data-testid={testId} aria-label={t("action.back")} onClick={back} className={`${iconButton} ml-1`}>
      <Icon name="back" className="tr-fg-text-primary" />
    </button>
  );
}

export function StackedHeader({ id, title }) {
  return (
    <header data-testid={`${id}-header`} className="tr-bg-ground sticky top-0 z-10 pt-[env(safe-area-inset-top)]">
      <div className="flex min-h-16 items-center gap-2 pr-4">
        <BackButton testId={`${id}-back-button`} />
        {title ? <h1 data-testid={`${id}-title`} className="tr-fg-text-primary truncate text-[18px] font-medium leading-6">{title}</h1> : null}
      </div>
    </header>
  );
}
