import { Navigate, Outlet, RouterProvider, ScrollRestoration, createBrowserRouter } from "react-router-dom";

import { ErrorScreen, NotAvailable, StackedScreen, TabScreen } from "./shell/screens";
import { TabsLayout } from "./shell/tabs-layout";
import { tabs } from "./shell/registry";

function Root() {
  return (
    <>
      <Outlet />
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
      { path: "/profile", element: <StackedScreen id="profile" /> },
      { path: "*", element: <NotAvailable /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
