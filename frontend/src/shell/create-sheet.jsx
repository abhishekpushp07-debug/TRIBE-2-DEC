// Create sheet (REQ-3, REQ-4): a Radix dialog over the current tab. Nothing navigates, so the selected tab and its
// scroll position stay. Five types, each with the "Campus" stamp and "Not available yet"; no row creates content.
// Drag the grabber/header down to dismiss (1:1); Close, Esc and a tap outside are the tap and keyboard paths.
// Reduced motion: opacity only, no translate. On close, focus returns to the Create control.
import * as Dialog from "@radix-ui/react-dialog";

import { AudienceStamp, Icon } from "./parts";
import { useReducedMotion } from "./media";
import { useSheetDrag } from "./sheet-drag";
import { t } from "../i18n";

export const createTypes = [
  { id: "post", labelKey: "create.post", icon: "post" },
  { id: "question", labelKey: "create.question", icon: "question" },
  { id: "event", labelKey: "create.event", icon: "event" },
  { id: "photo", labelKey: "create.photo", icon: "photo" },
  { id: "confession", labelKey: "create.confession", icon: "confession" },
];

function TypeRow({ x }) {
  return (
    <li data-testid={`create-type-${x.id}`} className="tr-bd-hairline flex min-h-14 items-center gap-3 border-t px-5 py-2 first:border-t-0">
      <Icon name={x.icon} className="tr-fg-text-secondary" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="tr-type-ui-strong tr-fg-text-primary">{t(x.labelKey)}</span>
        <AudienceStamp testId={`create-type-${x.id}-stamp`} />
      </div>
      <span data-testid={`create-type-${x.id}-state`} className="tr-type-meta tr-fg-text-muted shrink text-right">{t("create.notYet")}</span>
    </li>
  );
}

export function CreateSheet({ open, onClose, returnFocusTo }) {
  const reduced = useReducedMotion();
  const { sheetRef, style, handlers } = useSheetDrag({ open, reduced, onDismiss: onClose });
  return (
    <Dialog.Root open={open} onOpenChange={(o) => (o ? null : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay data-testid="create-sheet-scrim" className="tr-scrim tr-bg-scrim fixed inset-0 z-40" />
        <Dialog.Content
          ref={sheetRef}
          data-testid="create-sheet"
          style={style}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            returnFocusTo.current?.focus({ preventScroll: true });
          }}
          className="tr-sheet tr-bg-surface fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[calc(100dvh-24px)] w-full max-w-[560px] flex-col overscroll-contain rounded-t-[var(--radius-sheet)] pb-[calc(16px+env(safe-area-inset-bottom))]"
        >
          <div data-testid="create-sheet-handle" className="cursor-grab touch-none select-none" {...handlers}>
            <div aria-hidden="true" className="tr-bg-text-muted mx-auto mt-2 h-1 w-9 rounded-[var(--radius-pill)] opacity-[0.45]" />
            <div className="flex items-center pl-5 pr-2 pt-1">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Dialog.Title data-testid="create-sheet-title" className="tr-type-title tr-fg-text-primary">{t("create.title")}</Dialog.Title>
                <Dialog.Description className="tr-type-meta tr-fg-text-secondary">{t("create.subtitle")}</Dialog.Description>
              </div>
              <Dialog.Close data-testid="create-sheet-close-button" aria-label={t("action.close")}
                className="tr-press tr-press-icon tr-hover inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)]">
                <Icon name="close" className="tr-fg-text-primary" />
              </Dialog.Close>
            </div>
          </div>
          <ul data-testid="create-sheet-list" className="mt-2 min-h-0 shrink overflow-y-auto overscroll-contain">
            {createTypes.map((x) => <TypeRow key={x.id} x={x} />)}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
