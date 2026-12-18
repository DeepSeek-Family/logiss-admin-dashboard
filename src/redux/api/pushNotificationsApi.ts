import { baseApi } from "../baseApi";

export interface IPushNotificationPayload {
  title: string;
  description: string;
  audience: string;
  /** Only people in these Funding Sources (QA-14). */
  countyIds?: string[];
  userIds?: string[];
  /** Default push. */
  channels?: BroadcastChannel[];
  [key: string]: any;
}

export type BroadcastChannel = "push" | "email" | "sms";

export interface IBroadcastPreview {
  recipients: number;
  byRole: Record<string, number>;
  sample: { title: string; body: string; sms: string; smsIncludesTitle?: boolean };
}

export interface IPushNotificationResponse {
  success: boolean;
  message?: string;
  data?: any;
}

export const pushNotificationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    sendPushNotification: builder.mutation<IPushNotificationResponse, IPushNotificationPayload>({
      query: (body) => ({
        url: "/notifications/send",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Notifications"],
    }),
    /** Who would get it (count by role) and the sample text; sends nothing. */
    previewBroadcast: builder.mutation<IBroadcastPreview, IPushNotificationPayload>({
      query: (body) => ({
        url: "/notifications/preview",
        method: "POST",
        body,
      }),
      transformResponse: (r: { data: IBroadcastPreview }) => r.data,
    }),
  }),
  overrideExisting: false,
});

export const { useSendPushNotificationMutation, usePreviewBroadcastMutation } =
  pushNotificationsApi;
