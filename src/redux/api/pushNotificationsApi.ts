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

/** Recipients per audience card, from the same server rule as preview/send. */
export type BroadcastAudienceCounts = Record<"USER" | "DRIVER" | "DISPATCHER" | "ALL", number>;

export interface IAudienceCountsArgs {
  countyIds?: string[];
  channels?: BroadcastChannel[];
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
    /** Count per audience option (USER / DRIVER / DISPATCHER / ALL); sends nothing. */
    getBroadcastAudienceCounts: builder.query<BroadcastAudienceCounts, IAudienceCountsArgs>({
      query: (body) => ({
        url: "/notifications/audience-counts",
        method: "POST",
        body,
      }),
      transformResponse: (r: { data: BroadcastAudienceCounts }) => r.data,
      keepUnusedDataFor: 0,
    }),
  }),
  overrideExisting: false,
});

export const {
  useSendPushNotificationMutation,
  usePreviewBroadcastMutation,
  useGetBroadcastAudienceCountsQuery,
} = pushNotificationsApi;
