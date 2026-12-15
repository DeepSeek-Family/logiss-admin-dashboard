import { baseApi } from "../baseApi";

/** QA-13: driver documents by category (server: /driver-documents). */
export type DocumentStatus = "pending" | "approved" | "rejected" | "replacement_requested";
export type ReviewDecision = "approved" | "rejected" | "replacement_requested";
export type ExpiredAction = "notify_only" | "block_duty";

export interface IDocumentCategory {
  _id: string;
  key: string;
  name: string;
  description?: string;
  required: boolean;
  expires: boolean;
  sides: "single" | "front_back";
  allowMultiple: boolean;
  fileKinds: ("image" | "pdf")[];
  captureLicenseFields?: boolean;
  system?: boolean;
  order: number;
  archived: boolean;
}

export interface IDocumentFile {
  side: "front" | "back" | "file";
  originalName: string;
  mimeType: string;
  size: number;
  /** API path (needs the sign-in token). */
  url: string;
}

export interface IDocumentHistory {
  at: string;
  role?: string;
  action: string;
  note?: string;
}

export interface IDriverDocument {
  _id: string;
  categoryKey: string;
  categoryName: string;
  status: DocumentStatus;
  expirationDate: string | null;
  /** MM/DD/YYYY from the server. */
  expirationDateText: string;
  expired: boolean;
  licenseNumber?: string;
  issuingState?: string;
  licenseClass?: string;
  reviewNote?: string;
  reviewedAt?: string;
  superseded: boolean;
  legacy: boolean;
  createdAt: string;
  files: IDocumentFile[];
  history?: IDocumentHistory[];
}

export interface IRequirement {
  key: string;
  name: string;
  problem: "missing" | "waiting_review" | "rejected" | "replacement_requested" | "expired";
}

export interface IDocumentPolicy {
  reminderDays: number[];
  requireForActivation: boolean;
  expiredAction: ExpiredAction;
}

export interface IDriverDocumentsOverview {
  categories: IDocumentCategory[];
  documents: IDriverDocument[];
  unmet: IRequirement[];
  submissionBlockers: IRequirement[];
  policy: IDocumentPolicy;
}

export type CategoryInput = Partial<
  Pick<IDocumentCategory, "name" | "description" | "required" | "expires" | "sides" | "allowMultiple" | "fileKinds" | "order">
>;

export const driverDocumentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDriverDocuments: builder.query<{ data: IDriverDocumentsOverview }, string>({
      query: (driverId) => ({ url: `/driver-documents/driver/${driverId}` }),
      providesTags: (_r, _e, id) => [{ type: "DriverDocuments", id }],
    }),
    reviewDriverDocument: builder.mutation<
      unknown,
      { id: string; driverId: string; decision: ReviewDecision; reason?: string }
    >({
      query: ({ id, decision, reason }) => ({
        url: `/driver-documents/${id}/review`,
        method: "PATCH",
        body: { decision, reason },
      }),
      invalidatesTags: (_r, _e, arg) => [{ type: "DriverDocuments", id: arg.driverId }],
    }),
    getDocumentCategories: builder.query<{ data: IDocumentCategory[] }, { includeArchived?: boolean } | void>({
      query: (args) => ({
        url: "/driver-documents/categories",
        params: args?.includeArchived ? { includeArchived: "true" } : undefined,
      }),
      providesTags: ["DriverDocuments"],
    }),
    createDocumentCategory: builder.mutation<unknown, CategoryInput>({
      query: (body) => ({ url: "/driver-documents/categories", method: "POST", body }),
      invalidatesTags: ["DriverDocuments"],
    }),
    updateDocumentCategory: builder.mutation<unknown, { id: string; body: CategoryInput }>({
      query: ({ id, body }) => ({ url: `/driver-documents/categories/${id}`, method: "PATCH", body }),
      invalidatesTags: ["DriverDocuments"],
    }),
    archiveDocumentCategory: builder.mutation<unknown, string>({
      query: (id) => ({ url: `/driver-documents/categories/${id}`, method: "DELETE" }),
      invalidatesTags: ["DriverDocuments"],
    }),
    getDocumentPolicy: builder.query<{ data: IDocumentPolicy }, void>({
      query: () => ({ url: "/driver-documents/policy" }),
      providesTags: ["DriverDocuments"],
    }),
    updateDocumentPolicy: builder.mutation<unknown, Partial<IDocumentPolicy>>({
      query: (body) => ({ url: "/driver-documents/policy", method: "PATCH", body }),
      invalidatesTags: ["DriverDocuments"],
    }),
  }),
});

export const {
  useGetDriverDocumentsQuery,
  useReviewDriverDocumentMutation,
  useGetDocumentCategoriesQuery,
  useCreateDocumentCategoryMutation,
  useUpdateDocumentCategoryMutation,
  useArchiveDocumentCategoryMutation,
  useGetDocumentPolicyQuery,
  useUpdateDocumentPolicyMutation,
} = driverDocumentsApi;
