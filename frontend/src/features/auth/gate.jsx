// The auth gate (mirrors mobile gate.tsx). Active only while a sign-in method's flag is on in the verified flags;
// production builds trust no preview key, so the identity flags stay off there and the five-tab app shows (REQ-13).
// While active: a signed-out person lands on Welcome with no tabs; a signed-in person never sees sign-in screens.
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { bootstrap, skipAuth, useAuth } from "./session";
import { isOn, refreshFlags, useFlags } from "../../flags";

const AUTH_ROUTES = new Set(["welcome", "sign-in", "auth-callback"]);
const signInOn = (f) => isOn(f, "identity.email_otp") || isOn(f, "identity.google");

export function useSignInEnabled() {
  return signInOn(useFlags());
}

export function AuthGate({ children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const auth = useAuth();
  const enabled = useSignInEnabled();
  const [flagsSettled, setFlagsSettled] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void refreshFlags()
      .then((f) => (signInOn(f) ? bootstrap() : skipAuth()))
      .catch(() => skipAuth())
      .finally(() => setFlagsSettled(true));
  }, []);

  const segment = pathname.split("/")[1] ?? "";
  const inAuth = AUTH_ROUTES.has(segment);
  const ready = flagsSettled && auth.status !== "loading";
  const leaveAuth = inAuth && (!enabled || (auth.status === "signed_in" && segment !== "auth-callback"));
  const toWelcome = enabled && auth.status === "signed_out" && !inAuth;

  useEffect(() => {
    if (!ready) return;
    if (leaveAuth) navigate("/", { replace: true });
    else if (toWelcome) navigate("/welcome", { replace: true });
  }, [ready, leaveAuth, toWelcome, navigate]);

  // Until the flags and the session are known, show the plain ground: never a flash of tabs before Welcome.
  if (!ready || toWelcome || leaveAuth) return <div data-testid="auth-gate-hold" className="tr-bg-ground min-h-dvh" />;
  return children;
}
