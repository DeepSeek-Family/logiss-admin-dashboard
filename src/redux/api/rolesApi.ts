import { baseApi } from "../baseApi";

/** QA-17 staff role: "<page>" (whole page) or "<page>:<action>" permissions. */
export interface IRole {
  _id: string;
  name: string;
  description?: string;
  permissions: string[];
  templateKey?: string;
  isActive: boolean;
  userCount?: number;
}

export interface IRoleInput {
  name: string;
  description?: string;
  permissions: string[];
  isActive?: boolean;
}

export const rolesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getRoles: builder.query<IRole[], void>({
      query: () => ({ url: "/roles", method: "GET" }),
      transformResponse: (res: { data?: IRole[] }) => res?.data ?? [],
      providesTags: [{ type: "Roles", id: "LIST" }],
    }),
    createRole: builder.mutation<{ data: IRole }, IRoleInput>({
      query: (body) => ({ url: "/roles", method: "POST", body }),
      invalidatesTags: [{ type: "Roles", id: "LIST" }],
    }),
    updateRole: builder.mutation<{ data: IRole }, { id: string; body: Partial<IRoleInput> }>({
      query: ({ id, body }) => ({ url: `/roles/${id}`, method: "PATCH", body }),
      invalidatesTags: [
        { type: "Roles", id: "LIST" },
        { type: "Dispatchers", id: "LIST" },
      ],
    }),
    deleteRole: builder.mutation<{ data: { _id: string } }, string>({
      query: (id) => ({ url: `/roles/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Roles", id: "LIST" }],
    }),
  }),
});

export const {
  useGetRolesQuery,
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
} = rolesApi;
