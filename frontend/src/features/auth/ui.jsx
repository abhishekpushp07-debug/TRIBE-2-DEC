// Building blocks of the sign-in screens: the button, the page shell, the inline error and the spinner.
import { clsx as cn } from "clsx";

export function Spinner({ className }) {
  return <span aria-hidden="true" className={cn("tr-spinner inline-block size-4 rounded-[var(--radius-pill)] border-2 border-current border-r-transparent", className)} />;
}

export function Button({ testId, label, onClick, primary, busy, disabled, type = "button" }) {
  const off = disabled || busy;
  return (
    <button
      type={type}
      data-testid={testId}
      onClick={off ? (e) => e.preventDefault() : onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      className={cn(
        "tr-press tr-type-ui-strong flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] px-4",
        primary ? "tr-bg-accent tr-fg-on-accent disabled:opacity-50" : "tr-bg-surface tr-fg-text-primary tr-bd-hairline tr-hover border",
      )}
    >
      {busy ? <Spinner /> : null}
      {label}
    </button>
  );
}

export function Shell({ testId, children, below }) {
  return (
    <main data-testid={testId} className={cn("flex flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+24px)]", below ? "flex-1 pt-8" : "min-h-dvh pt-[calc(env(safe-area-inset-top)+32px)]")}>
      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col gap-4">{children}</div>
    </main>
  );
}

export function ErrorText({ id, testId, text }) {
  if (!text) return null;
  return <p id={id} data-testid={testId} role="alert" className="tr-type-meta tr-fg-danger">{text}</p>;
}

export const field = "tr-bg-sunken tr-fg-text-primary tr-type-body min-h-11 w-full rounded-[var(--radius-control)] border px-3 py-2";
