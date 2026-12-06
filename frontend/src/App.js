import { Navigate, Outlet, RouterProvider, ScrollRestoration, createBrowserRouter } from "react-router-dom";

import { DeletionFrame } from "./features/account/banner";
import { DeleteAccountScreen } from "./features/account/delete-screen";
import { DeprecationFrame, UpgradeGate } from "./features/auth/client-build-ui";
import { AuthGate } from "./features/auth/gate";
import { AgeScreen, CallbackScreen, CodeScreen, EmailScreen, WelcomeScreen } from "./features/auth/screens";
import { DevicesScreen } from "./features/auth/devices";
import { MethodsScreen } from "./features/auth/methods";
import { EditProfileScreen } from "./features/profile/edit";
import { PreviewCardScreen } from "./features/profile/preview";
import { ProfileScreen } from "./pages/profile";
import { BlockedAccountsScreen } from "./features/relationships/blocked-screen";
import { MemberCardScreen } from "./features/relationships/card-screen";
import { MutedAccountsScreen } from "./features/relationships/muted-screen";
import { AppealCaseScreen } from "./features/safety/appeal-case-screen";
import { CaseScreen } from "./features/safety/case-screen";
import { MyReportsScreen } from "./features/safety/my-reports-screen";
import { NoticesScreen } from "./features/safety/notices-screen";
import { QueuesScreen } from "./features/safety/queues-screen";
import { ErrorScreen, NotAvailable, StackedScreen, TabScreen } from "./shell/screens";
import { TabsLayout } from "./shell/tabs-layout";
import { tabs } from "./shell/registry";

function Root() {
  return (
    <>
      <AuthGate>
        <UpgradeGate>
          <DeprecationFrame>
            <DeletionFrame>
              <Outlet />
            </DeletionFrame>
          </DeprecationFrame>
        </UpgradeGate>
      </AuthGate>
      <ScrollRestoration />
    </>
  );
}

const destinations = tabs.filter((e) => e.kind === "destination");

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorScreen />,
    children: [
      { index: true, element: <Navigate to="/home" replace /> },
      { element: <TabsLayout />, children: destinations.map((e) => ({ path: e.route, element: <TabScreen id={e.id} /> })) },
      { path: "/search", element: <StackedScreen id="search" /> },
      { path: "/inbox", element: <StackedScreen id="inbox" /> },
      { path: "/profile", element: <ProfileScreen /> },
      { path: "/devices", element: <DevicesScreen /> },
      { path: "/sign-in-methods", element: <MethodsScreen /> },
      { path: "/profile-edit", element: <EditProfileScreen /> },
      { path: "/profile-preview", element: <PreviewCardScreen /> },
      { path: "/u/:handle", element: <MemberCardScreen /> },
      { path: "/blocked-accounts", element: <BlockedAccountsScreen /> },
      { path: "/muted-accounts", element: <MutedAccountsScreen /> },
      { path: "/delete-account", element: <DeleteAccountScreen /> },
      { path: "/my-reports", element: <MyReportsScreen /> },
      { path: "/account-notices", element: <NoticesScreen /> },
      { path: "/moderation", element: <QueuesScreen /> },
      { path: "/moderation-case", element: <CaseScreen /> },
      { path: "/moderation-appeal", element: <AppealCaseScreen /> },
      { path: "/welcome", element: <WelcomeScreen /> },
      { path: "/sign-in/email", element: <EmailScreen /> },
      { path: "/sign-in/code", element: <CodeScreen /> },
      { path: "/sign-in/age", element: <AgeScreen /> },
      { path: "/auth-callback", element: <CallbackScreen /> },
      { path: "*", element: <NotAvailable /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
