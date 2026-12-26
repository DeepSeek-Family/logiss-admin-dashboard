import { lazy } from "react";
import { ROUTES } from "@/constants/routes";
import type { AppRole, SessionRole } from "@/types/common.types";

export type { AppRole, SessionRole };
export { isAppRole } from "@/types/common.types";

export const getDefaultRoute = (role: SessionRole) =>
  role === "admin" ? ROUTES.dashboard : ROUTES.operations;

const Login = lazy(() => import("../pages/Login"));
const ForgotPassword = lazy(() => import("../pages/ForgotPassword"));
const VerifyEmail = lazy(() => import("../pages/VerifyEmail"));
const ResetPassword = lazy(() => import("../pages/ResetPassword"));
const Operations = lazy(() => import("../pages/Operations"));
const Bookings = lazy(() => import("../pages/Bookings"));
const LiveTrips = lazy(() => import("../pages/LiveTrips"));
const Drivers = lazy(() => import("../pages/Drivers"));
const Applications = lazy(() => import("../pages/Applications"));
const Reports = lazy(() => import("../pages/Reports"));
const TripHistory = lazy(() => import("../pages/TripHistory"));
const Settings = lazy(() => import("../pages/Settings"));
const NotificationManagement = lazy(() => import("../pages/NotificationManagement"));
const Fleet = lazy(() => import("../pages/Fleet"));
const FleetDetails = lazy(() => import("../pages/FleetDetails"));
const Notifications = lazy(() => import("../pages/Notifications"));
const Profile = lazy(() => import("../pages/Profile"));
const CMS = lazy(() => import("../pages/CMS"));
const AdminDashboard = lazy(() => import("../pages/AdminDashboard"));
const Transactions = lazy(() => import("../pages/Transactions"));
const UserAccess = lazy(() => import("../pages/UserAccess"));
const Riders = lazy(() => import("../pages/Riders"));
const CreateBooking = lazy(() => import("../pages/CreateBooking"));
const PushNotifications = lazy(() => import("../pages/PushNotifications"));
const SystemLogs = lazy(() => import("../pages/SystemLogs"));
const RecentActivities = lazy(() => import("../pages/RecentActivities"));
const FundingSources = lazy(() => import("../pages/FundingSources"));
const FundingSourceSetup = lazy(() => import("../pages/FundingSourceSetup"));
const DaySummary = lazy(() => import("../pages/DaySummary"));
const DriverTracking = lazy(() => import("../pages/DriverTracking"));

type LazyPage = React.LazyExoticComponent<React.ComponentType<any>>;

export interface AppRouteConfig {
  path?: string;
  index?: boolean;
  Component?: LazyPage;
  allowedRoles?: AppRole[];
  children?: AppRouteConfig[];
}

export const loginRoute = {
  path: ROUTES.login,
  Component: Login,
};

export const forgotPasswordRoute = {
  path: ROUTES.forgotPassword,
  Component: ForgotPassword,
};

export const verifyEmailRoute = {
  path: ROUTES.verifyEmail,
  Component: VerifyEmail,
};

export const resetPasswordRoute = {
  path: ROUTES.resetPassword,
  Component: ResetPassword,
};

export const authenticatedRoutes: AppRouteConfig[] = [
  { path: "operations", Component: Operations },
  { path: "bookings", Component: Bookings },
  { path: "live", Component: LiveTrips },
  { path: "drivers", Component: Drivers },
  { path: "riders", Component: Riders },
  { path: "create-booking", Component: CreateBooking },
  { path: "applications", Component: Applications },
  { path: "reports", Component: Reports },
  { path: "trips", Component: TripHistory },
  { path: "settings", Component: Settings },
  {
    path: "settings/notifications",
    Component: NotificationManagement,
    allowedRoles: ["admin", "dispatcher"],
  },
  { path: "profile", Component: Profile },
  {
    path: "fleet",
    children: [
      { index: true, Component: Fleet },
      { path: ":id", Component: FleetDetails },
    ],
  },
  { path: "schedule", Component: TripHistory },
  { path: "notifications", Component: Notifications },
  { path: "day-summary", Component: DaySummary },
  { path: "dashboard", Component: AdminDashboard, allowedRoles: ["admin"] },
  {
    path: "dashboard/recent-activities",
    Component: RecentActivities,
    allowedRoles: ["admin"],
  },
  {
    path: "dashboard/system-logs",
    Component: SystemLogs,
    allowedRoles: ["admin", "dispatcher"],
  },
  { path: "finance", Component: Transactions, allowedRoles: ["admin", "dispatcher"] },
  { path: "transactions", Component: Transactions, allowedRoles: ["admin", "dispatcher"] },
  { path: "staff", Component: UserAccess, allowedRoles: ["admin", "dispatcher"] },
  { path: "cms", Component: CMS, allowedRoles: ["admin", "dispatcher"] },
  { path: "support", Component: CMS, allowedRoles: ["admin", "dispatcher"] },
  { path: "push", Component: PushNotifications, allowedRoles: ["admin", "dispatcher"] },
  { path: "funding-sources", Component: FundingSources, allowedRoles: ["admin", "dispatcher"] },
  { path: "funding-source-setup", Component: FundingSourceSetup, allowedRoles: ["admin", "dispatcher"] },
  { path: "driver-tracking", Component: DriverTracking, allowedRoles: ["admin", "dispatcher"] },
];
