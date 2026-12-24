import { baseApi } from "../baseApi";
import type { IDriverUser } from "./driversApi";

export interface Vehicle {
  _id: string;
  manufacturer: string;
  model: string;
  year: number;
  licensePlateNumber: string;
  vinNumber: string;
  configurationType: string;
  maxPassengers: number;
  wheelchairCapacity?: number;
  rampOrLift?: "none" | "ramp" | "lift";
  hasSecurement?: boolean;
  depotAddress?: string;
  /** [longitude, latitude] */
  depotLocation?: number[];
  odometer: number;
  nextServiceDate: string;
  carrierProvider: string;
  policyNumber: string;
  insuranceExpirationDate: string;
  isActive?: boolean;
  driverId?: string | IDriverUser;
  driver?: IDriverUser | null;
  assignedDriverId?: string;
  createdAt?: string;
  updatedAt?: string;
  __v?: number;
}

export type CreateVehicleRequest = Omit<
  Vehicle,
  "_id" | "isActive" | "createdAt" | "updatedAt" | "__v"
>;

export interface VehiclesListResponse {
  success: boolean;
  message: string;
  data: Vehicle[];
}

export interface SingleVehicleResponse {
  success: boolean;
  message: string;
  data: Vehicle;
}

export interface IVehicleAssignPayload {
  driverId: string;
  vehicleId: string;
}

/** PATCH `/vehicle-assign/:id` — send `driverId` and/or `vehicleId` to update. */
export interface IVehicleAssignUpdateBody {
  driverId?: string;
  vehicleId?: string;
}

export interface IVehicleAssignUpdateArgs {
  id: string;
  body: IVehicleAssignUpdateBody;
}

export interface IVehicleAssignResponse {
  success: boolean;
  message?: string;
  data?: Vehicle & { driverId?: string; assignedDriverId?: string };
}

const vehicleManageApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    addNewVehicles: builder.mutation<SingleVehicleResponse, CreateVehicleRequest>({
      query: (data) => ({
        url: "/vehicle",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Vehicles"],
    }),
    getAllVehicles: builder.query<VehiclesListResponse, Record<string, any> | void>({
      query: (params) => ({
        url: "/vehicle",
        method: "GET",
        params: params || {},
      }),
      providesTags: ["Vehicles"],
    }),
    getVehicleById: builder.query<SingleVehicleResponse, string>({
      query: (id) => `/vehicle/${id}`,
      providesTags: ["Vehicles"],
    }),
    updateVehicle: builder.mutation<
      SingleVehicleResponse,
      { id: string; data: Partial<CreateVehicleRequest> }
    >({
      query: ({ id, data }) => ({
        url: `/vehicle/${id}`,
        method: "PATCH",
        body: data,
      }),
      invalidatesTags: ["Vehicles"],
    }),
    deleteVehicle: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({
        url: `/vehicle/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Vehicles"],
    }),
    assignVehicleDriver: builder.mutation<IVehicleAssignResponse, IVehicleAssignPayload>({
      query: (body) => ({
        url: "/vehicle-assign",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Vehicles", "Drivers"],
    }),
    updateVehicleAssign: builder.mutation<IVehicleAssignResponse, IVehicleAssignUpdateArgs>({
      query: ({ id, body }) => ({
        url: `/vehicle-assign/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Vehicles", "Drivers"],
    }),
  }),
  overrideExisting: false,
});

export const {
  useAddNewVehiclesMutation,
  useGetAllVehiclesQuery,
  useGetVehicleByIdQuery,
  useUpdateVehicleMutation,
  useDeleteVehicleMutation,
  useAssignVehicleDriverMutation,
  useUpdateVehicleAssignMutation,
} = vehicleManageApi;
