import { baseApi } from "../baseApi";

/** QA-14 Notification Management (`/notify/*`). */

export type NotifyAudience = "rider" | "driver" | "user" | "dispatch" | "admin";
export type NotifyChannel = "push" | "email" | "sms" | "dashboard";
export type NotifyUrgency = "passive" | "normal" | "urgent";
export type TemplateWho = "rider" | "driver" | "user" | "staff";
export type NotifyTemplate = { title: string; body: string };
export type ChannelMap = Partial<Record<NotifyAudience, NotifyChannel[]>>;
export type TemplateMap = Partial<Record<TemplateWho, NotifyTemplate>>;

export interface NotifyEvent {
  key: string;
  ids: string[];
  label: string;
  category: string;
  mandatory: boolean;
  ackRequired: boolean;
  enabled: boolean;
  urgency: NotifyUrgency;
  defaultUrgency: NotifyUrgency;
  allowedChannels: ChannelMap;
  channels: ChannelMap;
  legacy: ChannelMap;
  templates: TemplateMap;
  defaultTemplates: TemplateMap;
  staffRoute: string | null;
}

export type NotifyTiming = Record<string, number>;

export interface NotifyRouting {
  dispatchEmails: string[];
  adminEmails: string[];
  financeEmails: string[];
  systemEmails: string[];
  dispatchPhones: string[];
  adminPhones: string[];
}

export interface NotifyTestMode {
  enabled: boolean;
  emails: string[];
  phones: string[];
}

export interface WillCallLimit {
  countyId: string;
  minutes: number;
}

export interface NotifyCatalog {
  events: NotifyEvent[];
  notApplicable: Record<string, { title: string; reason: string }>;
  categories: string[];
  settings: {
    timing: NotifyTiming;
    routing: NotifyRouting;
    testMode: NotifyTestMode;
    willCallLimits: WillCallLimit[];
  };
  providers: { sms: boolean; email: boolean; dispatchEmail: boolean };
  variables: string[];
}

export interface NotifyEventPatch {
  enabled?: boolean;
  urgency?: NotifyUrgency;
  channels?: ChannelMap;
  templates?: Partial<Record<TemplateWho, Partial<NotifyTemplate>>>;
}

export interface NotifySettingsPatch {
  events?: Record<string, NotifyEventPatch>;
  timing?: NotifyTiming;
  routing?: Partial<NotifyRouting>;
  testMode?: Partial<NotifyTestMode>;
  willCallLimits?: WillCallLimit[];
}

export interface NotifyPreview {
  title: string;
  body: string;
  sms: string;
  emailSubject: string;
}

export type DeliveryStatus = "queued" | "sent" | "failed" | "skipped";

export interface NotifyDelivery {
  _id: string;
  event: string;
  ids: string[];
  entityType?: string;
  entityId?: string;
  audience: NotifyAudience;
  channel: NotifyChannel;
  recipient: { _id?: string; firstName?: string; lastName?: string; role?: string } | null;
  to?: string;
  status: DeliveryStatus;
  reason?: string;
  attempts?: number;
  title?: string;
  body?: string;
  urgency?: NotifyUrgency;
  createdAt: string;
  sentAt?: string;
  failedAt?: string;
  resentBy?: string | null;
}

export interface DeliveriesQuery {
  event?: string;
  status?: DeliveryStatus | "";
  channel?: NotifyChannel | "";
  audience?: NotifyAudience | "";
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface DeliveriesResponse {
  items: NotifyDelivery[];
  last24h: Partial<Record<DeliveryStatus, number>>;
  pagination?: { page: number; limit: number; total: number; totalPage: number };
}

export type PrefChannel = "push" | "email" | "sms";

export interface NotifyPreferences {
  channels: Record<PrefChannel, Record<string, boolean>>;
  email: boolean;
  sms: boolean;
  push: boolean;
  smsConsent: { granted: boolean; at: string | null };
  hasPhone: boolean;
  smsAvailable: boolean;
  categories: string[];
  mandatoryNote: string;
}

export interface NotifyPreferencesPatch {
  channels?: Partial<Record<PrefChannel, Record<string, boolean>>>;
  email?: boolean;
  sms?: boolean;
  push?: boolean;
}

type Envelope<T> = { success: boolean; message?: string; data: T };

const clean = (q: DeliveriesQuery) =>
  Object.fromEntries(
    Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  ) as Record<string, string | number>;

export const notifyApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifySettings: builder.query<NotifyCatalog, void>({
      query: () => ({ url: "/notify/settings" }),
      transformResponse: (r: Envelope<NotifyCatalog>) => r.data,
      providesTags: ["NotifySettings"],
    }),
    updateNotifySettings: builder.mutation<NotifyCatalog, NotifySettingsPatch>({
      query: (body) => ({ url: "/notify/settings", method: "PATCH", body }),
      transformResponse: (r: Envelope<NotifyCatalog>) => r.data,
      // The response is the fresh catalog: write it into the cache.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(notifyApi.util.upsertQueryData("getNotifySettings", undefined, data));
        } catch {
          /* the caller shows the error */
        }
      },
    }),
    previewNotifyTemplate: builder.mutation<
      NotifyPreview,
      { event: string; audience: string; title?: string; body?: string }
    >({
      query: (body) => ({ url: "/notify/preview", method: "POST", body }),
      transformResponse: (r: Envelope<NotifyPreview>) => r.data,
    }),
    sendNotifyTest: builder.mutation<
      NotifyDelivery,
      { event: string; channel: "dashboard" | "email" | "sms" }
    >({
      query: (body) => ({ url: "/notify/test-send", method: "POST", body }),
      transformResponse: (r: Envelope<NotifyDelivery>) => r.data,
      invalidatesTags: [
        "NotifyDeliveries",
        { type: "Notifications", id: "LIST" },
        { type: "Notifications", id: "UNREAD_COUNT" },
      ],
    }),
    getNotifyDeliveries: builder.query<DeliveriesResponse, DeliveriesQuery>({
      query: (q) => ({ url: "/notify/deliveries", params: clean(q) }),
      transformResponse: (
        r: Envelope<{ items: NotifyDelivery[]; last24h: DeliveriesResponse["last24h"] }> & {
          pagination?: DeliveriesResponse["pagination"];
        },
      ) => ({
        items: r.data?.items ?? [],
        last24h: r.data?.last24h ?? {},
        pagination: r.pagination,
      }),
      providesTags: ["NotifyDeliveries"],
    }),
    resendNotifyDelivery: builder.mutation<NotifyDelivery, string>({
      query: (id) => ({
        url: `/notify/deliveries/${encodeURIComponent(id)}/resend`,
        method: "POST",
      }),
      transformResponse: (r: Envelope<NotifyDelivery>) => r.data,
      invalidatesTags: ["NotifyDeliveries"],
    }),
    getNotifyPreferences: builder.query<NotifyPreferences, void>({
      query: () => ({ url: "/notify/preferences" }),
      transformResponse: (r: Envelope<NotifyPreferences>) => r.data,
      providesTags: ["NotifyPrefs"],
    }),
    updateNotifyPreferences: builder.mutation<NotifyPreferences, NotifyPreferencesPatch>({
      query: (body) => ({ url: "/notify/preferences", method: "PATCH", body }),
      transformResponse: (r: Envelope<NotifyPreferences>) => r.data,
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(notifyApi.util.upsertQueryData("getNotifyPreferences", undefined, data));
        } catch {
          /* the caller shows the error */
        }
      },
    }),
    /** Staff: a rider's / driver's choices (the apps can't show Email / SMS switches). */
    getUserNotifyPreferences: builder.query<NotifyPreferences, string>({
      query: (userId) => ({ url: `/notify/preferences/${encodeURIComponent(userId)}` }),
      transformResponse: (r: Envelope<NotifyPreferences>) => r.data,
      providesTags: (_r, _e, userId) => [{ type: "NotifyPrefs", id: userId }],
    }),
    /** `sms: true` records consent with the staff member as source. */
    updateUserNotifyPreferences: builder.mutation<
      NotifyPreferences,
      { userId: string; body: NotifyPreferencesPatch }
    >({
      query: ({ userId, body }) => ({
        url: `/notify/preferences/${encodeURIComponent(userId)}`,
        method: "PATCH",
        body,
      }),
      transformResponse: (r: Envelope<NotifyPreferences>) => r.data,
      async onQueryStarted({ userId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(notifyApi.util.upsertQueryData("getUserNotifyPreferences", userId, data));
        } catch {
          /* the caller shows the error */
        }
      },
    }),
    /** Staff: mark an urgent notice handled (every copy of it). */
    acknowledgeNotification: builder.mutation<{ acknowledgedAt: string }, string>({
      query: (id) => ({ url: `/notify/acknowledge/${encodeURIComponent(id)}`, method: "POST" }),
      transformResponse: (r: Envelope<{ acknowledgedAt: string }>) => r.data,
      invalidatesTags: (_r, _e, id) => [
        { type: "Notifications", id },
        { type: "Notifications", id: "LIST" },
        { type: "Notifications", id: "UNREAD_COUNT" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetNotifySettingsQuery,
  useUpdateNotifySettingsMutation,
  usePreviewNotifyTemplateMutation,
  useSendNotifyTestMutation,
  useGetNotifyDeliveriesQuery,
  useResendNotifyDeliveryMutation,
  useGetNotifyPreferencesQuery,
  useUpdateNotifyPreferencesMutation,
  useAcknowledgeNotificationMutation,
  useGetUserNotifyPreferencesQuery,
  useUpdateUserNotifyPreferencesMutation,
} = notifyApi;
