import type { IGetBookingsQueryParams } from "./bookingApi";

/** Query string for the booking list endpoints. Only known keys are sent. */
export const buildQueryParams = (params?: IGetBookingsQueryParams | void) => {
  const queryParams: Record<string, string | number> = {};
  if (params && typeof params === "object") {
    if (params.page != null) queryParams.page = params.page;
    if (params.limit != null) queryParams.limit = params.limit;

    const searchVal = params.searchTerm || params.search;
    if (searchVal) {
      queryParams.searchTerm = searchVal;
    }

    if (params.countyId && params.countyId !== "all") {
      queryParams.countyId = params.countyId;
    }

    if (params.serviceDate) queryParams.serviceDate = params.serviceDate;
    if (params.startDate) queryParams.startDate = params.startDate;
    if (params.endDate) queryParams.endDate = params.endDate;
    if (params.driverId && params.driverId !== "all") queryParams.driverId = params.driverId;
    if (params.bookingStatus) queryParams.bookingStatus = params.bookingStatus;
    if (params.status && !queryParams.bookingStatus) queryParams.bookingStatus = params.status;
    if (params.sort) queryParams.sort = params.sort;
    if (params.unassign === true) queryParams.unassign = "true";
    else if (params.unassign === false) queryParams.unassign = "false";
    // QA-10 "Will Call pending" filter (was dropped here, so the list showed every trip).
    if (params.willCall) queryParams.willCall = params.willCall;
    // QA round 6 #2: was dropped here, so the Auto-Assign count asked for every
    // unassigned trip (past and future) and showed 26 instead of today+tomorrow.
    if (params.autoAssign === true) queryParams.autoAssign = "true";
  }
  return queryParams;
};
