import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { bookByFor, createPickupTimeTracker, pickupAfterSuggestion } from "../utils/pickupTime";
import {
  ArrowLeft,
  User as UserIcon,
  Navigation,
  Clock,
  ShieldCheck,
  Car,
  Plus,
  Minus,
  Search,
  X,
  Info,
  ArrowRight,
  Repeat,
  Accessibility,
  Bed,
  User,
  Disc,
  Zap,
  FileText,
  DollarSign,
  Activity,
  Mail,
  Tag,
  Lock,
  HeartPulse,
  ChevronDown,
  Check,
  Loader2,
  UserPlus,
} from "lucide-react";
import {
  Card,
  Badge,
  Avatar,
  Button,
  MultiDatePicker,
  UsDateInput,
  GoogleAddressInput,
  EntitySearchSelect,
  ConfirmationModal,
} from "@/shared/components/ui";
import {
  assignReasonConfirm,
  isAssignReasonRefusal,
  withAssignReason,
} from "../utils/assignWarnings";
import { driverToSelectItem } from "@/features/fleet/utils/entitySelectMappers";
import { money, formatUsDate } from "@/utils/helpers";
import toast from "react-hot-toast";
import { actionToast, responseWarnings } from "@/shared/feedback/actionToast";
import {
  useGetAllBookingsQuery,
  useCalculateBookingPriceMutation,
  useCheckBookingRulesMutation,
  useSuggestPickupMutation,
  useManualCreateBookingMutation,
  useGetRecentAddressesQuery,
  ICreateBookingPayload,
  ICalculatedBookingPrice,
  ICalculateBookingPriceBody,
  IBookingRulesCheckBody,
  IPickupSuggestion,
  IPickupSuggestionBody,
  ISelectedRouteMiles,
  PickupTimeSource,
} from "@/redux/api/bookingApi";
import { useGetCountyNamesQuery } from "@/redux/api/coverageApi";
import { useGetRiderApprovedFundingSourcesQuery } from "@/redux/api/riderEligibilityApi";
import { useGetRidersQuery } from "@/redux/api/ridersApi";
import { useGetDriversQuery } from "@/redux/api/driversApi";
import { useGetMobilitiesQuery } from "@/redux/api/mobilityApi";
import { riderFullName } from "@/features/riders/utils/helpers";
import { CreateRiderModal } from "@/features/riders/components/CreateRiderModal";
import type { IRider } from "@/redux/api/ridersApi";
import {
  extractBookingPeople,
  resolveMediaUrl,
  toApiTime,
  toGeoJsonPosition,
  toLocationValue,
  toYmd,
  weekdayKeysToNames,
  isMongoId,
  apiErrorMessage,
  validateServiceScheduleTimes,
  fareTotal,
  toMoney,
  TRIP_REASONS,
  tripRef,
} from "../utils/helpers";
import {
  usePricing,
  evaluateTripBoundary,
  detectCountyFromAddress,
  findFundingPolicy,
} from "@/hooks/usePricing";
import { geocodeAddress } from "@/utils/geofenceEngine";
import { useAppSelector } from "@/redux/hooks";
import { BOOKING_PRICE_PERMISSION } from "@/features/userAccess/permissions";
import { useAccessScope } from "@/features/userAccess/useAccessScope";
import { FarePaymentSection } from "./FarePaymentSection";
import { RouteSelectMap, type RouteSelection } from "./RouteSelectMap";
import { RecentAddressChips } from "./RecentAddressChips";
import { addressTextForBooking } from "../utils/recentAddresses";
import { lookupAddressPoint } from "../utils/recentPointLookup";
import {
  chooseTripAddress,
  fillMissingPoints,
  quoteInputsKey,
  resolveRecentPoint,
  routeForPoints,
  routePointsKey,
} from "../utils/addressChoice";
import { businessTodayDate } from "@/features/tripHistory/utils/dateTime";
import {
  BUSINESS_TIME_ZONE,
  businessNow,
  minutesUntil,
  timeZoneLabel,
} from "../utils/businessTime";
import type { LatLngPoint } from "@/utils/googleDrivingRoute";

const inputClass =
  "w-full px-3 py-1.5 bg-white border border-line-2 rounded-lg text-sm text-ink outline-none focus:ring-1 focus:ring-primary/20 focus:border-primary transition-colors placeholder:text-ink-4 h-9 shadow-sm";
const disabledInputClass =
  "w-full px-3 py-1.5 bg-bg border border-line-2 rounded-lg text-sm text-ink-3 outline-none opacity-50 cursor-not-allowed h-9 shadow-none";

const MOBILITY_ICON_MAP: { [key: string]: any } = {
  User,
  Accessibility,
  Bed,
  Disc,
  Zap,
  Info,
  HeartPulse,
  Shield: ShieldCheck,
  Activity,
};

export const BookingForm = ({ role }: { role?: string | null } = {}) => {
  const navigate = useNavigate();
  const reduxRole = useAppSelector((state) => state.auth.role);
  const accessScope = useAccessScope();
  const isDispatcher = String(role ?? reduxRole ?? "")
    .toLowerCase()
    .includes("dispatch");
  // Admin decides whether a dispatcher may see / calculate the fare. Without it
  // the dispatcher can still book; the server prices the trip on create.
  const canSeePrice = !isDispatcher || accessScope.includes(BOOKING_PRICE_PERMISSION);
  const { pricing } = usePricing();
  const [manualCreateBooking, { isLoading: isCreating }] = useManualCreateBookingMutation();
  // Covers the per-date rule checks before the first create request.
  const [submitting, setSubmitting] = useState(false);
  const [calculateBookingPrice, { isLoading: isCalculatingPrice }] =
    useCalculateBookingPriceMutation();
  const [calculatedPrice, setCalculatedPrice] = useState<ICalculatedBookingPrice | null>(null);
  const [priceAgreed, setPriceAgreed] = useState(false);
  const { data: bookingsResponse } = useGetAllBookingsQuery({ page: 1, limit: 100 });
  const { data: mobilitiesResponse } = useGetMobilitiesQuery();
  // County contracts for the picker — name (+ payersId) only; no geofence payload.
  const { data: countyNamesResponse } = useGetCountyNamesQuery();
  const countyOptions = useMemo(
    () => (countyNamesResponse?.data || []).filter((c) => c.isActive !== false && isMongoId(c._id)),
    [countyNamesResponse],
  );

  // Rider backend search state
  const [existingSearch, setExistingSearch] = useState("");
  const [debouncedRiderSearch, setDebouncedRiderSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRiderSearch(existingSearch.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [existingSearch]);

  const riderQueryParams = useMemo(() => {
    const params: Record<string, any> = { page: 1, limit: 100 };
    if (debouncedRiderSearch) {
      params.searchTerm = debouncedRiderSearch;
    }
    return params;
  }, [debouncedRiderSearch]);

  const {
    data: ridersResponse,
    isLoading: ridersLoading,
    isFetching: ridersFetching,
  } = useGetRidersQuery(riderQueryParams, { refetchOnMountOrArgChange: true });

  // Driver backend search state
  const [driverSearch, setDriverSearch] = useState("");
  const [debouncedDriverSearch, setDebouncedDriverSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDriverSearch(driverSearch.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [driverSearch]);

  const driverQueryParams = useMemo(() => {
    const params: Record<string, any> = { limit: 100 };
    if (debouncedDriverSearch) {
      params.searchTerm = debouncedDriverSearch;
    }
    return params;
  }, [debouncedDriverSearch]);

  const {
    data: driversResponse,
    isLoading: driversLoading,
    isFetching: driversFetching,
  } = useGetDriversQuery(driverQueryParams, { refetchOnMountOrArgChange: true });
  const apiPeople = useMemo(
    () => extractBookingPeople(bookingsResponse?.data || []),
    [bookingsResponse],
  );

  const [form, setForm] = useState({
    firstName: "",
    middleName: "",
    lastName: "",
    phone: "",
    email: "",
    authId: "",
    passengerId: "",
    fundingSourceId: "",
    fundingSource: "",
    payerSourceId: "",
    countyId: "",
    program: "",
    source: "",
    authNotes: "",
    county: "",
    insideCounty: true,
    pickup: "",
    dropoff: "",
    stops: [] as string[],
    appointmentTime: "",
    requestedPickup: "",
    returnPickup: "",
    /** Return pickup this many days after the trip (0 same day, 1 next day). */
    returnDayOffset: 0,
    tripType: "one-way",
    isWillCall: false,
    mobility: "Ambulatory",
    tripReason: "",
    totalSeats: 1,
    additionalNotes: "",
    privateNotes: "",
    mobilityId: "",
    grossFare: 0,
    countyContribution: 0,
    manualFareOverride: false,
    overrideReason: "",
    estMiles: 10,
    actualMiles: 0,
  });

  // Local service areas feed only the on-screen boundary hint; the server
  // decides the real zone when it prices the trip.
  const availableCounties = useMemo(
    () => (pricing.counties || []).filter((c) => c.status === "active"),
    [pricing.counties],
  );

  const availableMobility = useMemo(() => {
    const rawMobilities: any[] = Array.isArray(mobilitiesResponse?.data)
      ? mobilitiesResponse.data
      : Array.isArray(mobilitiesResponse)
        ? mobilitiesResponse
        : [];

    const apiMobilities = rawMobilities
      .filter((m) => isMongoId(m._id) && m.status !== false)
      .map((m) => ({
        id: m._id,
        _id: m._id,
        name: m.name,
        fee: Number(m.price) || 0,
        iconUrl: resolveMediaUrl(m.icon),
        iconKey: undefined as string | undefined,
        status: "active",
      }));

    if (apiMobilities.length > 0) return apiMobilities;

    if (apiPeople.mobility.length > 0) {
      return apiPeople.mobility
        .filter((m) => isMongoId(m._id))
        .map((m) => ({
          id: m._id,
          _id: m._id,
          name: m.name,
          fee: m.price,
          iconUrl: resolveMediaUrl(m.icon),
          iconKey: undefined as string | undefined,
          status: m.status === false ? "inactive" : "active",
        }));
    }

    return (pricing.mobilityTypes || []).filter((m) => m.status === "active");
  }, [mobilitiesResponse, apiPeople.mobility, pricing.mobilityTypes]);

  const [isRiderDropdownOpen, setIsRiderDropdownOpen] = useState(false);
  const [showCreateRider, setShowCreateRider] = useState(false);
  const riderDropdownRef = useRef<HTMLDivElement>(null);
  const [selectedDriver, setSelectedDriver] = useState<any>(null);
  /** The chosen driver has a conflict: the save waits for a reason. */
  const [assignAsk, setAssignAsk] = useState<{
    message: string;
    retry: (reason?: string) => Promise<void>;
  } | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  // QA-02: the Funding Sources this passenger is approved under (referral list).
  const { data: approvedSourcesResponse } = useGetRiderApprovedFundingSourcesQuery(selectedUserId, {
    skip: !isMongoId(selectedUserId),
  });
  const approvedCountyIds = useMemo(
    () =>
      isMongoId(selectedUserId) ? (approvedSourcesResponse?.data || []).map((a) => a.countyId) : [],
    [approvedSourcesResponse, selectedUserId],
  );
  // Approved passenger: only their approved Funding Sources can be picked
  // (the server refuses any other). Otherwise all, and the server decides.
  const pickableCounties = useMemo(
    () =>
      approvedCountyIds.length
        ? countyOptions.filter((c) => approvedCountyIds.includes(c._id))
        : countyOptions,
    [approvedCountyIds, countyOptions],
  );
  const [riderCounty, setRiderCounty] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (riderDropdownRef.current && !riderDropdownRef.current.contains(event.target as Node)) {
        setIsRiderDropdownOpen(false);
      }
    };
    if (isRiderDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isRiderDropdownOpen]);

  // Recurring Booking state
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringDays, setRecurringDays] = useState<string[]>([]);
  const [recurringEndDate, setRecurringEndDate] = useState("");
  /** Holidays and other days left out of the recurring booking ("YYYY-MM-DD"). */
  const [skippedDates, setSkippedDates] = useState<string[]>([]);
  const prevDayRef = useRef<string>("");

  const [selectedDates, setSelectedDates] = useState<Date[]>(() => [businessTodayDate()]);

  const [tripGps, setTripGps] = useState<{ pickup?: [number, number]; dropoff?: [number, number] }>(
    {},
  );
  const [stopsGps, setStopsGps] = useState<([number, number] | undefined)[]>([]);

  // Driving route picked on the map: its miles price and bill the trip.
  const [routeSelection, setRouteSelection] = useState<RouteSelection>({
    status: "idle",
    outbound: null,
    return: null,
  });
  const asLatLng = (pair?: [number, number] | null): LatLngPoint | null => {
    if (!pair) return null;
    const [lng, lat] = toGeoJsonPosition(pair);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  };
  // The chosen passenger's recent addresses (chips under pickup / dropoff).
  const recentForUserId = selectedUserId || form.passengerId.trim();
  const { data: recentAddresses } = useGetRecentAddressesQuery(recentForUserId, {
    skip: !isMongoId(recentForUserId),
  });
  // Text in the address fields right now (async lookups check it before they
  // set a point, so a point never lands on text it was not found for).
  const tripTextRef = useRef({ pickup: form.pickup, dropoff: form.dropoff });
  tripTextRef.current = { pickup: form.pickup, dropoff: form.dropoff };
  /**
   * A recent-address chip (QA round 3, R3-1). The saved point (null when it is
   * flagged) is used at once, then checked against where the address text
   * itself is found; a point far from its own address is replaced. The route
   * and the quote follow the point, so nothing is priced on the old one.
   */
  const pickRecentAddress = (
    field: "pickup" | "dropoff",
    address: string,
    coords: [number, number] | null,
  ) => {
    setForm((prev) => ({ ...prev, [field]: address }));
    setTripGps((prev) => chooseTripAddress(prev, field, coords));
    // Before the next render too (a cached answer comes back at once).
    tripTextRef.current = { ...tripTextRef.current, [field]: address };
    void lookupAddressPoint(address).then((lookedUp) => {
      if (tripTextRef.current[field] !== address) return;
      const next = resolveRecentPoint({ stored: coords, flagged: coords == null, lookedUp });
      if (next.source === "lookup") {
        setTripGps((prev) => chooseTripAddress(prev, field, next.coords));
      }
    });
  };
  const routePickupPair = tripGps.pickup || toLocationValue(form.pickup);
  const routeDropoffPair = tripGps.dropoff || toLocationValue(form.dropoff);
  const routeStopIdx = form.stops.findIndex((s) => s.trim());
  const routeStopPair =
    routeStopIdx >= 0
      ? stopsGps[routeStopIdx] || toLocationValue(form.stops[routeStopIdx].trim())
      : null;
  const routePickupKey = routePickupPair?.join(",") ?? "";
  const routeDropoffKey = routeDropoffPair?.join(",") ?? "";
  const routeStopKey = routeStopPair?.join(",") ?? "";
  const routePickup = useMemo(() => asLatLng(routePickupPair), [routePickupKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const routeDropoff = useMemo(() => asLatLng(routeDropoffPair), [routeDropoffKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const routeStop = useMemo(() => asLatLng(routeStopPair), [routeStopKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // QA 2026-12-22 Bug 2: only the route measured for these exact points counts;
  // the previous drop-off's route reads as "loading" until the map has the new one.
  const route = routeForPoints(
    routeSelection,
    routePointsKey(routePickup, routeStop, routeDropoff),
    Boolean(routePickup && routeDropoff),
  );

  /** Picked route miles for the API; undefined lets the server measure them. */
  const selectedRouteMiles = (): ISelectedRouteMiles | undefined => {
    if (route.status !== "ready" || route.outbound == null) return undefined;
    const miles: ISelectedRouteMiles = { outbound: route.outbound };
    if (form.tripType === "round-trip" && route.return != null) {
      miles.return = route.return;
    }
    return miles;
  };

  // Contract the quote is priced under: the explicit county pick, else the
  // selected rider's own county. Never guessed — no pick means no county.
  const quoteCounty = useMemo(() => {
    const byId = (id: string) => countyOptions.find((c) => c._id === id);
    if (isMongoId(form.countyId)) {
      const known = byId(form.countyId);
      return {
        id: form.countyId,
        name: known?.name || form.county || "",
        payersId: known?.payersId || form.payerSourceId || "",
      };
    }
    if (riderCounty) {
      const known = byId(riderCounty.id);
      return {
        id: riderCounty.id,
        name: known?.name || riderCounty.name,
        payersId: known?.payersId || "",
      };
    }
    return null;
  }, [riderCounty, countyOptions, form.county, form.countyId, form.payerSourceId]);
  const apiCountyId = quoteCounty?.id || "";
  const apiPayerId = isMongoId(quoteCounty?.payersId)
    ? String(quoteCounty?.payersId)
    : isMongoId(form.payerSourceId)
      ? form.payerSourceId
      : "";

  useEffect(() => {
    if (availableMobility.length > 0) {
      const match = availableMobility.find(
        (m: any) => isMongoId(m.id) && (m.id === form.mobilityId || m.name === form.mobility),
      );
      const firstValid = match || availableMobility.find((m: any) => isMongoId(m.id));
      if (firstValid && (!form.mobilityId || !isMongoId(form.mobilityId))) {
        setForm((prev) => ({
          ...prev,
          mobility: firstValid.name,
          mobilityId: firstValid.id,
        }));
      }
    }
  }, [availableMobility, form.mobilityId, form.mobility]);

  // On-screen boundary hint follows the trip's Funding Source, never simply
  // the first service area in the list (QA-02). No Funding Source yet = the
  // area is detected from the pickup address below.
  useEffect(() => {
    if (!availableCounties.length || !quoteCounty?.name) return;
    const match = availableCounties.find(
      (c) => c.name.trim().toLowerCase() === quoteCounty.name.trim().toLowerCase(),
    );
    if (!match) return;
    setForm((prev) => (prev.county === match.name ? prev : { ...prev, county: match.name }));
  }, [availableCounties, quoteCounty?.name]);

  // Approved under exactly one Funding Source and none on the profile: use it.
  useEffect(() => {
    if (form.countyId || approvedCountyIds.length !== 1) return;
    const only = countyOptions.find((c) => c._id === approvedCountyIds[0]);
    if (!only) return;
    setForm((prev) =>
      prev.countyId
        ? prev
        : {
            ...prev,
            countyId: only._id,
            county: String(only.name || "").trim(),
            payerSourceId: only.payersId || "",
            fundingSource: String(only.name || "").trim(),
            manualFareOverride: false,
          },
    );
  }, [approvedCountyIds, countyOptions, form.countyId]);

  const fundingPolicies = (pricing.fundingPolicies || []).filter((p) => p.active);
  const selectedPolicy =
    findFundingPolicy(form.fundingSourceId || form.fundingSource, pricing) ||
    fundingPolicies[0] ||
    null;

  const apiRiders = (ridersResponse?.data || [])
    .filter((r) => isMongoId(r._id))
    .map((r) => ({
      id: r._id,
      _id: r._id,
      name: riderFullName(r),
      firstName: r.firstName,
      middleName: r.middleName,
      lastName: r.lastName,
      profile: r.profile,
      email: r.email || "",
      phone: r.contact || "",
      authorizationId: r.authorizationID || "",
      countyId: (typeof r.county === "string" ? r.county : r.county?._id) || "",
      countyName: (typeof r.county === "object" && r.county?.name) || "",
      homeAddress: r.homeAddress || null,
    }));

  const apiDriversList = useMemo(() => {
    const rawList: any[] = Array.isArray(driversResponse?.data)
      ? driversResponse.data
      : Array.isArray(driversResponse)
        ? driversResponse
        : Array.isArray((driversResponse as any)?.data?.data)
          ? (driversResponse as any).data.data
          : [];

    return rawList.map((d: any) => {
      const dName =
        [d.firstName, d.middleName, d.lastName]
          .filter(Boolean)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim() || "Driver";
      const initials = `${d.firstName?.[0] || ""}${d.lastName?.[0] || ""}`.toUpperCase() || "D";
      return {
        id: d._id || d.id || "",
        _id: d._id || d.id || "",
        name: dName,
        initials,
        phone: d.contact || d.phone || "",
        email: d.email || "",
        onDuty: Boolean(d.isOnDuty),
        profile: d.profile,
        vehicle: { plate: d.driverData?.licenseNumber || "", type: "Van" },
      };
    });
  }, [driversResponse]);

  const driverOptions = useMemo(() => {
    const list = [...apiDriversList];
    apiPeople.drivers.forEach((d) => {
      if (isMongoId(d._id) && !list.some((item) => String(item.id) === String(d._id))) {
        list.push({
          id: d._id,
          _id: d._id,
          name: [d.firstName, d.lastName].filter(Boolean).join(" ").trim() || "Driver",
          initials: `${d.firstName?.[0] || ""}${d.lastName?.[0] || ""}`.toUpperCase() || "D",
          phone: "",
          email: "",
          onDuty: true,
          profile: d.profile,
          vehicle: { plate: "", type: "Van" },
        });
      }
    });
    return list;
  }, [apiDriversList, apiPeople.drivers]);

  const filteredDriverOptions = useMemo(() => {
    if (!driverSearch.trim()) return driverOptions;
    const q = driverSearch.toLowerCase();
    return driverOptions.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.phone && d.phone.toLowerCase().includes(q)) ||
        (d.email && d.email.toLowerCase().includes(q)) ||
        String(d.id).toLowerCase().includes(q),
    );
  }, [driverOptions, driverSearch]);

  const driverSelectItems = useMemo(
    () => filteredDriverOptions.map((d) => driverToSelectItem(d)),
    [filteredDriverOptions],
  );

  const filteredRiders = useMemo(() => {
    if (!existingSearch.trim()) {
      return apiRiders.slice(0, 20);
    }
    const q = existingSearch.toLowerCase().trim();
    const matched = apiRiders.filter(
      (r) =>
        (r.name || "").toLowerCase().includes(q) ||
        (r.phone || "").toLowerCase().includes(q) ||
        (r.email || "").toLowerCase().includes(q) ||
        (r.authorizationId || "").toLowerCase().includes(q) ||
        (r.id || "").toLowerCase().includes(q),
    );
    return matched.length > 0 ? matched : apiRiders;
  }, [apiRiders, existingSearch]);

  /** Pickup text that was auto-filled from the selected rider's home address. */
  const autoPickupRef = useRef("");

  const handleSelectRider = (rider: any) => {
    setSelectedUserId(rider._id || rider.id || "");
    const riderCountyId = isMongoId(rider.countyId) ? rider.countyId : "";
    const knownCounty = riderCountyId
      ? countyOptions.find((c) => c._id === riderCountyId)
      : undefined;
    setRiderCounty(
      riderCountyId
        ? { id: riderCountyId, name: knownCounty?.name || rider.countyName || "" }
        : null,
    );
    setForm((prev) => ({
      ...prev,
      firstName: rider.firstName || (rider.name || "").split(" ")[0] || "",
      middleName: rider.middleName || "",
      lastName: rider.lastName || (rider.name || "").split(" ").slice(1).join(" ") || "",
      phone: rider.phone || "",
      email: rider.email || "",
      passengerId: rider._id || rider.id || "",
      authId: rider.authorizationId || rider.authId || prev.authId,
      // The rider's own funding source; a rider without one leaves it empty so
      // the dispatcher picks it (never the previous rider's or the first one).
      ...(riderCountyId
        ? {
            countyId: riderCountyId,
            county: knownCounty?.name || rider.countyName || prev.county,
            payerSourceId: knownCounty?.payersId || "",
            fundingSource: knownCounty?.name || rider.countyName || "",
          }
        : { countyId: "", payerSourceId: "", fundingSource: "" }),
      manualFareOverride: false,
    }));
    // Home address → default pickup. Only replaces an empty pickup or one that was
    // itself auto-filled from a rider, never an address the admin typed.
    const home = rider.homeAddress;
    const homeText = String(home?.address || "").trim();
    const pickupIsAuto = !form.pickup.trim() || form.pickup === autoPickupRef.current;
    if (pickupIsAuto) {
      if (homeText) {
        const c = home?.coordinates;
        // Stored as [lng, lat]; the form keeps picker order [lat, lng].
        const gps: [number, number] | undefined =
          Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) ? [c[1], c[0]] : undefined;
        autoPickupRef.current = homeText;
        setForm((prev) => ({ ...prev, pickup: homeText }));
        setTripGps((prev) => ({ ...prev, pickup: gps }));
      } else if (autoPickupRef.current) {
        // Switched to a rider with no home address: drop the previous rider's home.
        autoPickupRef.current = "";
        setForm((prev) => ({ ...prev, pickup: "" }));
        setTripGps((prev) => ({ ...prev, pickup: undefined }));
      }
    }
    setExistingSearch("");
    setDebouncedRiderSearch("");
    setIsRiderDropdownOpen(false);
    // No "Selected …" toast: the rider shows in the form, and a rider just
    // created here already got its own toast (one action, one toast).
  };

  // A rider just created from the "New passenger" modal: map it to the same
  // shape as the search results and select it for this booking.
  const handleRiderCreated = (r: IRider) => {
    const countyId = (typeof r.county === "string" ? r.county : r.county?._id) || "";
    handleSelectRider({
      id: r._id,
      _id: r._id,
      name: riderFullName(r),
      firstName: r.firstName,
      middleName: r.middleName,
      lastName: r.lastName,
      profile: r.profile,
      email: r.email || "",
      phone: r.contact || "",
      authorizationId: r.authorizationID || "",
      countyId,
      countyName: (typeof r.county === "object" && r.county?.name) || "",
      homeAddress: r.homeAddress || null,
    });
  };

  const boundaryEval = evaluateTripBoundary(
    form.pickup,
    form.dropoff,
    form.county,
    availableCounties,
    selectedPolicy?.serviceAreaIds,
    {
      pickupGps: tripGps.pickup,
      dropoffGps: tripGps.dropoff,
      payerPolygons: selectedPolicy?.geofencePolygons,
    },
  );

  // Calculate the dates for repeating booking
  const getRecurringDates = () => {
    if (
      selectedDates.length === 0 ||
      selectedDates.length > 1 ||
      !recurringEndDate ||
      recurringDays.length === 0
    )
      return [];

    // Use the first selected date as the start for recurring logic
    const startDate = new Date(selectedDates[0]);
    startDate.setHours(0, 0, 0, 0);

    const end = new Date(recurringEndDate + "T00:00:00");
    const dates: Date[] = [];
    const current = new Date(startDate);

    // Limit check to avoid infinite loops if end date is set far in the future
    let iterations = 0;
    while (current <= end && iterations < 365) {
      const day = current.getDay().toString();
      if (recurringDays.includes(day)) {
        dates.push(new Date(current));
      }
      current.setDate(current.getDate() + 1);
      iterations++;
    }
    return dates;
  };

  const allRecurringDates = isRecurring ? getRecurringDates() : [];
  const recurringDates = allRecurringDates.filter((d) => !skippedDates.includes(toYmd(d)));
  const recurringLegs = form.tripType === "round-trip" ? 2 : 1;

  useEffect(() => {
    let alive = true;
    (async () => {
      const pickupGps =
        !tripGps.pickup && form.pickup.trim() ? await geocodeAddress(form.pickup) : tripGps.pickup;
      const dropoffGps =
        !tripGps.dropoff && form.dropoff.trim()
          ? await geocodeAddress(form.dropoff)
          : tripGps.dropoff;
      if (!alive) return;
      setTripGps((prev) => {
        const nextPickup = prev.pickup || pickupGps || undefined;
        const nextDropoff = prev.dropoff || dropoffGps || undefined;
        if (nextPickup === prev.pickup && nextDropoff === prev.dropoff) return prev;
        return { pickup: nextPickup, dropoff: nextDropoff };
      });
    })();
    return () => {
      alive = false;
    };
  }, [form.pickup, form.dropoff]);

  useEffect(() => {
    if (!form.pickup || !form.dropoff) return;
    const detected = detectCountyFromAddress(form.pickup, availableCounties, tripGps.pickup);
    const evaluation = evaluateTripBoundary(
      form.pickup,
      form.dropoff,
      form.county || detected.countyName,
      availableCounties,
      selectedPolicy?.serviceAreaIds,
      {
        pickupGps: tripGps.pickup,
        dropoffGps: tripGps.dropoff,
        payerPolygons: selectedPolicy?.geofencePolygons,
      },
    );

    setForm((prev) => {
      let updated = { ...prev };
      if (prev.insideCounty !== evaluation.isInsideCounty) {
        updated.insideCounty = evaluation.isInsideCounty;
      }
      if (!prev.county && detected.countyName) {
        updated.county = detected.countyName;
      }
      return updated;
    });
  }, [
    form.pickup,
    form.dropoff,
    form.county,
    availableCounties,
    selectedPolicy?.serviceAreaIds,
    selectedPolicy?.geofencePolygons,
    tripGps.pickup,
    tripGps.dropoff,
  ]);

  // A quote is only valid for the inputs it was priced with. Trip reason, seats,
  // rider and service date all feed the contract rules, so they drop it too.
  const quoteServiceDate = selectedDates[0] != null ? toYmd(selectedDates[0]) : "";
  const priceInputsKey = quoteInputsKey({
    pickup: form.pickup,
    dropoff: form.dropoff,
    stops: form.stops,
    gps: tripGps,
    stopsGps,
    routeOutbound: route.outbound,
    routeReturn: route.return,
    other: [
      form.countyId,
      form.payerSourceId,
      form.tripType,
      form.mobilityId,
      form.tripReason,
      form.totalSeats,
      selectedUserId,
      quoteServiceDate,
      form.requestedPickup,
      apiCountyId,
    ],
  });
  // A quote that comes back after the inputs changed is not shown (Bug 2).
  const priceInputsKeyRef = useRef(priceInputsKey);
  priceInputsKeyRef.current = priceInputsKey;
  useEffect(() => {
    setCalculatedPrice(null);
    setPriceAgreed(false);
  }, [priceInputsKey]);

  // Auto-select the day of the week of the first Service Date
  useEffect(() => {
    if (isRecurring && selectedDates.length > 0) {
      const dayOfWeek = selectedDates[0].getDay().toString();
      setRecurringDays((prev) => {
        let updated = [...prev];
        // If we auto-selected a day before, remove it
        if (prevDayRef.current && prevDayRef.current !== dayOfWeek) {
          updated = updated.filter((d) => d !== prevDayRef.current);
        }
        // Add the new day if it's not already there
        if (!updated.includes(dayOfWeek)) {
          updated.push(dayOfWeek);
        }
        return updated;
      });
      prevDayRef.current = dayOfWeek;
    }
  }, [isRecurring, selectedDates]);

  // Seed local fare payer (quotes) separately from API payerSource
  useEffect(() => {
    if (!form.fundingSourceId && fundingPolicies[0]) {
      setForm((prev) => ({
        ...prev,
        fundingSourceId: fundingPolicies[0].id,
        fundingSource: fundingPolicies[0].name,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only seed once when policies exist
  }, [form.fundingSourceId, pricing.fundingPolicies?.length]);

  useEffect(() => {
    if (form.mobilityId || availableMobility.length === 0) return;
    const match =
      availableMobility.find((m: any) => m.name === form.mobility) || availableMobility[0];
    if (match) {
      setForm((prev) => ({ ...prev, mobility: match.name, mobilityId: match.id }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableMobility.length, form.mobilityId]);

  const selectedCountyLabel = quoteCounty?.name || form.county || "County";

  // Backend hard-blocks any reason not listed on the county contract.
  // TEST county currently has only "asdf" — never fall back to the full enum
  // while a contract with its own list is selected.
  const selectedCountyMeta = useMemo(
    () => countyOptions.find((c) => c._id === apiCountyId),
    [countyOptions, apiCountyId],
  );
  // Every known reason is listed; ones the selected contract doesn't support are
  // flagged right away by `contractViolations` instead of being silently swapped.
  const allowedTripReasons = useMemo(() => {
    const configured = selectedCountyMeta?.tripReasons || [];
    const seen = new Set<string>();
    return [...configured, ...TRIP_REASONS].filter((reason) => {
      const key = reason.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [selectedCountyMeta]);

  const resolveMobilityId = () => {
    const mobilityOption = availableMobility.find(
      (m: any) => m.id === form.mobilityId || m.name === form.mobility,
    );
    if (isMongoId(form.mobilityId)) return form.mobilityId;
    if (isMongoId(mobilityOption?.id)) return String(mobilityOption?.id);
    return "";
  };

  /** What still blocks Show Price — county is enough; payer is optional when countyId is set. */
  const priceBlockers = useMemo(() => {
    const blockers: string[] = [];
    if (!form.pickup.trim() && !tripGps.pickup) blockers.push("pickup location");
    if (!form.dropoff.trim() && !tripGps.dropoff) blockers.push("dropoff location");
    if (!isMongoId(apiCountyId)) blockers.push("county / funding source");
    if (!isMongoId(resolveMobilityId())) blockers.push("mobility");
    if (!form.tripReason.trim()) blockers.push("trip reason");
    // Wait for the map so the quote uses the picked route's miles.
    if (route.status === "loading") blockers.push("driving route (loading)");
    return blockers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    route.status,
    form.pickup,
    form.dropoff,
    form.mobilityId,
    form.mobility,
    form.tripReason,
    tripGps.pickup,
    tripGps.dropoff,
    apiCountyId,
    availableMobility,
    selectedCountyMeta,
  ]);

  /**
   * Funding-source contract rules, checked on the client as soon as the county,
   * trip reason, trip type, stops or seats change. Mirrors the backend's
   * `assertContractRulesBeforePrice`, so the admin sees the problem at selection
   * time instead of only after "Show Price" / submit.
   */
  const localContractViolations = useMemo(() => {
    const meta = selectedCountyMeta;
    if (!meta) return [] as string[];
    const label = meta.name || selectedCountyLabel;
    const violations: string[] = [];

    const rules = meta.tripReasonRules || [];
    const reason = form.tripReason.trim();
    if (meta.tripReasonsLoaded && reason) {
      if (!rules.length) {
        violations.push(
          `${label} has no trip reasons configured — add "${reason}" in Funding Source Setup.`,
        );
      } else {
        const match = rules.find((r) => r.name.toLowerCase() === reason.toLowerCase());
        if (!match) {
          violations.push(`Trip reason "${reason}" is not supported by ${label}.`);
        } else if (match.inside === "blocked" && match.outside === "blocked") {
          violations.push(`Trip reason "${match.name}" is blocked by ${label}.`);
        }
        // Inside/outside permission needs the real geofence — see `serverRules` below.
      }
    }

    if (meta.extraStopsAllowed === false && form.stops.some((st) => st.trim())) {
      violations.push(`Additional stops are not permitted by ${label}.`);
    }

    const companions = Math.max(0, (form.totalSeats || 1) - 1);
    if (companions > 0) {
      if (meta.companionsAllowed === false) {
        violations.push(`Companions are not permitted by ${label}.`);
      } else if (meta.maximumCompanions != null && companions > meta.maximumCompanions) {
        violations.push(`${label} allows at most ${meta.maximumCompanions} companion(s).`);
      }
    }
    return violations;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedCountyMeta,
    selectedCountyLabel,
    form.tripReason,
    form.tripType,
    form.stops.join("|"),
    form.totalSeats,
  ]);

  // Server check: the backend resolves inside/outside from the funding source's
  // real geofence (the local boundary estimate does not know those fences), so
  // e.g. "Personal blocked outside" is caught as soon as the reason is picked.
  const [checkBookingRules] = useCheckBookingRulesMutation();
  const [serverRules, setServerRules] = useState<{
    key: string;
    zone: "inside" | "outside";
    violations: string[];
    allowAdminOverride: boolean;
  } | null>(null);
  // Admin override of a funding-source rule (minimum notice, etc.): only when
  // the Funding Source allows it, and always with a reason (kept in the audit).
  const [overrideOn, setOverrideOn] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const rulesCheckUserId = selectedUserId || form.passengerId.trim();
  const rulesCheckKey = JSON.stringify([
    apiCountyId,
    form.tripReason.trim(),
    form.pickup.trim(),
    form.dropoff.trim(),
    tripGps.pickup,
    tripGps.dropoff,
    form.stops,
    stopsGps,
    form.totalSeats,
    rulesCheckUserId,
    quoteServiceDate,
    form.requestedPickup,
  ]);
  useEffect(() => {
    if (!isMongoId(apiCountyId) || !form.pickup.trim() || !form.dropoff.trim()) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let pickupRaw = tripGps.pickup || toLocationValue(form.pickup);
      let dropoffRaw = tripGps.dropoff || toLocationValue(form.dropoff);
      if (!pickupRaw) pickupRaw = await geocodeAddress(form.pickup);
      if (!dropoffRaw) dropoffRaw = await geocodeAddress(form.dropoff);
      if (cancelled || !pickupRaw || !dropoffRaw) return;
      const stopIdx = form.stops.findIndex((st) => st.trim());
      const stopRaw =
        stopIdx >= 0 ? stopsGps[stopIdx] || toLocationValue(form.stops[stopIdx].trim()) : undefined;
      const body: IBookingRulesCheckBody = {
        pickupLocation: toGeoJsonPosition(pickupRaw),
        dropOffLocation: toGeoJsonPosition(dropoffRaw),
        countyId: apiCountyId,
        passengerSeats: form.totalSeats,
      };
      if (form.tripReason.trim()) body.tripReason = form.tripReason.trim();
      if (stopRaw != null) body.stopAddress = toGeoJsonPosition(stopRaw);
      if (isMongoId(rulesCheckUserId)) body.userId = rulesCheckUserId;
      if (quoteServiceDate) body.serviceDate = quoteServiceDate;
      if (form.requestedPickup) body.pickupTime = toApiTime(form.requestedPickup);
      try {
        const res = await checkBookingRules(body).unwrap();
        if (cancelled) return;
        setServerRules({
          key: rulesCheckKey,
          zone: res.data.zone,
          violations: res.data.violations || [],
          allowAdminOverride: Boolean(res.data.allowAdminOverride),
        });
      } catch {
        // Network / county errors surface on Show Price; keep the local checks.
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesCheckKey]);

  // Pickup is suggested from the appointment (arrival) time: appointment −
  // driving time with traffic − the funding source's arrival buffer. Filled
  // in automatically until the dispatcher types their own pickup time.
  const [suggestPickup] = useSuggestPickupMutation();
  const [pickupSuggestion, setPickupSuggestion] = useState<
    (IPickupSuggestion & { key: string }) | null
  >(null);
  const [pickupSuggestionError, setPickupSuggestionError] = useState("");
  const [pickupEditedManually, setPickupEditedManually] = useState(false);
  // Read when a suggestion ARRIVES (the state above is stale inside its request).
  const pickupTracker = useRef(createPickupTimeTracker()).current;
  const pickupSuggestKey = JSON.stringify([
    apiCountyId,
    form.pickup.trim(),
    form.dropoff.trim(),
    tripGps.pickup,
    tripGps.dropoff,
    form.stops,
    stopsGps,
    rulesCheckUserId,
    quoteServiceDate,
    form.appointmentTime,
    route.status === "ready" ? (route.outboundMinutes ?? null) : null,
  ]);
  useEffect(() => {
    setPickupSuggestionError("");
    if (!form.appointmentTime || !quoteServiceDate || !form.pickup.trim() || !form.dropoff.trim()) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      let pickupRaw = tripGps.pickup || toLocationValue(form.pickup);
      let dropoffRaw = tripGps.dropoff || toLocationValue(form.dropoff);
      if (!pickupRaw) pickupRaw = await geocodeAddress(form.pickup);
      if (!dropoffRaw) dropoffRaw = await geocodeAddress(form.dropoff);
      if (cancelled || !pickupRaw || !dropoffRaw) return;
      const stopIdx = form.stops.findIndex((st) => st.trim());
      const stopRaw =
        stopIdx >= 0 ? stopsGps[stopIdx] || toLocationValue(form.stops[stopIdx].trim()) : undefined;
      const body: IPickupSuggestionBody = {
        pickupLocation: toGeoJsonPosition(pickupRaw),
        dropOffLocation: toGeoJsonPosition(dropoffRaw),
        serviceDate: quoteServiceDate,
        appointmentTime: toApiTime(form.appointmentTime),
      };
      if (isMongoId(apiCountyId)) body.countyId = apiCountyId;
      if (stopRaw != null) body.stopAddress = toGeoJsonPosition(stopRaw);
      if (isMongoId(rulesCheckUserId)) body.userId = rulesCheckUserId;
      // QA 2026-12-19: the same drive time as the picked route card.
      if (route.status === "ready" && route.outboundMinutes) {
        body.routeDurationMinutes = route.outboundMinutes;
      }
      try {
        const res = await suggestPickup(body).unwrap();
        if (cancelled) return;
        setPickupSuggestion({ ...res.data, key: pickupSuggestKey });
        // QA round 6 #3: a time typed while this request was in flight stays.
        setForm((prev) => ({
          ...prev,
          requestedPickup: pickupAfterSuggestion(
            prev.requestedPickup,
            res.data.pickupTime24,
            pickupTracker.isManual(),
          ),
        }));
      } catch (err: any) {
        if (cancelled) return;
        setPickupSuggestion(null);
        setPickupSuggestionError(
          err?.data?.message || "Could not calculate the pickup time. Please enter it manually.",
        );
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickupSuggestKey]);
  const freshPickupSuggestion =
    pickupSuggestion?.key === pickupSuggestKey ? pickupSuggestion : null;
  // QA 2026-12-22 (D): "manual" = staff typed a time other than the suggestion.
  // The server then keeps it on a route / appointment change (and warns if late).
  const pickupTimeSource: PickupTimeSource =
    pickupEditedManually &&
    (!freshPickupSuggestion || form.requestedPickup !== freshPickupSuggestion.pickupTime24)
      ? "manual"
      : "suggested";

  const serverRulesFresh = serverRules?.key === rulesCheckKey;
  // Fresh server result wins (it already includes stop/companion/limit checks);
  // until it arrives, show the instant local checks.
  const contractViolations = useMemo(
    () => (serverRulesFresh ? serverRules!.violations : localContractViolations),
    [serverRulesFresh, serverRules, localContractViolations],
  );

  // Toast the moment a selection introduces a new violation (not on every render).
  const violationKey = contractViolations.join("|");
  const lastViolationKey = useRef("");
  useEffect(() => {
    if (violationKey && violationKey !== lastViolationKey.current) {
      toast.error(contractViolations[0], { id: "booking-contract-rule" });
    }
    lastViolationKey.current = violationKey;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [violationKey]);

  const overrideAllowed =
    serverRulesFresh && Boolean(serverRules?.allowAdminOverride) && contractViolations.length > 0;
  const overrideActive = overrideAllowed && overrideOn && overrideReason.trim().length > 0;
  /** Rule problems that still stop pricing / saving (none once an override with a reason is on). */
  const blockingViolations = overrideActive ? [] : contractViolations;
  const withOverride = <T extends object>(payload: T): T =>
    overrideActive
      ? { ...payload, adminOverride: true, adminOverrideReason: overrideReason.trim() }
      : payload;

  const canCalculatePrice = priceBlockers.length === 0 && blockingViolations.length === 0;

  const buildCalculatePricePayload = (
    pickupRaw: [number, number],
    dropoffRaw: [number, number],
  ): ICalculateBookingPriceBody | null => {
    const mobilityId = resolveMobilityId();
    if (!isMongoId(mobilityId) || !isMongoId(apiCountyId)) return null;

    const stopIdx = form.stops.findIndex((s) => s.trim());
    const stopValue = stopIdx >= 0 ? form.stops[stopIdx].trim() : "";
    const stopRaw = stopIdx >= 0 ? stopsGps[stopIdx] || toLocationValue(stopValue) : undefined;

    const userId = selectedUserId || form.passengerId.trim();
    const serviceDate = quoteServiceDate || undefined;

    const payload: ICalculateBookingPriceBody = {
      pickupLocation: toGeoJsonPosition(pickupRaw),
      dropOffLocation: toGeoJsonPosition(dropoffRaw),
      tripType: form.tripType,
      mobilityRequirements: mobilityId,
      countyId: apiCountyId,
      tripReason: form.tripReason,
      passengerSeats: form.totalSeats,
    };
    if (isMongoId(apiPayerId)) payload.payerSource = apiPayerId;
    if (stopRaw != null) payload.stopAddress = toGeoJsonPosition(stopRaw);
    if (isMongoId(userId)) payload.userId = userId;
    if (serviceDate) payload.serviceDate = serviceDate;
    if (form.requestedPickup) payload.pickupTime = toApiTime(form.requestedPickup);
    const routeMiles = selectedRouteMiles();
    if (routeMiles) payload.selectedRouteMiles = routeMiles;
    return withOverride(payload);
  };

  const handleShowPrice = async () => {
    if (blockingViolations.length) {
      toast.error(
        overrideAllowed
          ? `${blockingViolations[0]} Tick "Admin override" and give a reason to continue.`
          : blockingViolations[0],
      );
      return;
    }
    if (priceBlockers.length) {
      toast.error(`Add ${priceBlockers.join(", ")} before calculating price`);
      return;
    }

    const requestedFor = priceInputsKey;
    let pickupRaw = tripGps.pickup || toLocationValue(form.pickup);
    let dropoffRaw = tripGps.dropoff || toLocationValue(form.dropoff);

    if (!pickupRaw && form.pickup.trim()) {
      pickupRaw = await geocodeAddress(form.pickup);
    }
    if (!dropoffRaw && form.dropoff.trim()) {
      dropoffRaw = await geocodeAddress(form.dropoff);
    }

    if (!pickupRaw || !dropoffRaw) {
      toast.error(
        "Could not locate pickup/dropoff. Pick an address from search, or enter a fuller address.",
      );
      return;
    }

    // Only for the text that was looked up (it may have changed meanwhile).
    setTripGps((prev) =>
      fillMissingPoints(
        prev,
        { pickup: pickupRaw, dropoff: dropoffRaw },
        {
          pickup: tripTextRef.current.pickup === form.pickup,
          dropoff: tripTextRef.current.dropoff === form.dropoff,
        },
      ),
    );

    const payload = buildCalculatePricePayload(pickupRaw, dropoffRaw);
    if (!payload) {
      toast.error("Please select county and mobility before calculating price");
      return;
    }

    try {
      const res = await calculateBookingPrice(payload).unwrap();
      if (priceInputsKeyRef.current !== requestedFor) {
        toast.error("The trip changed while pricing. Click Show Price again.", {
          id: "booking-price-stale",
        });
        return;
      }
      setCalculatedPrice(res.data);
      setPriceAgreed(false);
      toast.success(res.message || "Price calculated");
    } catch (err: any) {
      toast.error(apiErrorMessage(err, "Could not calculate price"));
    }
  };

  // The three fare amounts, exactly as the booking stores them:
  //   passengerCoPay            rider pays
  //   organizationContribution  funding source pays (full charge, copay not netted out)
  //   totalPrice                organizationContribution + passengerCoPay
  const passengerCopay = toMoney(calculatedPrice?.passengerCoPay);
  const payerCharge = toMoney(calculatedPrice?.organizationContribution);
  const totalPrice = fareTotal(payerCharge, passengerCopay);

  const quoteLegs = calculatedPrice?.legs ?? [];
  // Companion fees are added to the funding-source charge on top of the legs.
  const companionFee = quoteLegs.length
    ? Math.max(
        0,
        toMoney(
          payerCharge - quoteLegs.reduce((sum, leg) => sum + toMoney(leg.fundingSourceCharge), 0),
        ),
      )
    : 0;
  const quoteZone = calculatedPrice ? String(calculatedPrice.zone || "").toLowerCase() : "";
  // Before a quote the pill shows the local boundary estimate; after, the priced zone.
  const pillInside = quoteZone
    ? quoteZone === "inside"
    : serverRulesFresh
      ? serverRules!.zone === "inside"
      : boundaryEval.isInsideCounty;

  // "Now" in the business time zone (Virginia), refreshed every 30 s so a
  // pickup that runs out while the form is open turns red.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  // Times are wall clock in the trip's Funding Source time zone (per program).
  const tripTimeZone = selectedCountyMeta?.timezone || BUSINESS_TIME_ZONE;
  const tripTimeLabel = timeZoneLabel(tripTimeZone);
  const bizNow = useMemo(
    () => businessNow(new Date(nowTick), tripTimeZone),
    [nowTick, tripTimeZone],
  );

  // Earliest selected date + pickup time, compared with business "now".
  const minutesToPickup = useMemo(() => {
    if (!form.requestedPickup || selectedDates.length === 0) return null;
    const values = selectedDates
      .map((d) => minutesUntil(toYmd(d), form.requestedPickup, bizNow))
      .filter((v): v is number => v != null);
    return values.length ? Math.min(...values) : null;
  }, [form.requestedPickup, selectedDates, bizNow]);

  const noticeHours = freshPickupSuggestion?.minimumNoticeHours ?? 0;
  const bookBy = bookByFor(freshPickupSuggestion, form.requestedPickup, tripTimeZone, nowTick);
  const pickupTimeError =
    minutesToPickup != null && minutesToPickup < 0
      ? `This pickup time has already passed (${tripTimeLabel} now ${bizNow.label}). Choose a later time or date.`
      : null;
  const pickupNoticeWarning =
    !pickupTimeError &&
    minutesToPickup != null &&
    noticeHours > 0 &&
    minutesToPickup < noticeHours * 60
      ? `Less than ${noticeHours} h before pickup: this funding source needs ${noticeHours} h notice${
          bookBy ? ` (book by ${bookBy.label})` : ""
        }, so saving will be refused unless an admin override is used.`
      : null;

  const scheduleTimeValidation = useMemo(() => {
    const base = validateServiceScheduleTimes({
      requestedPickup: form.requestedPickup,
      appointmentTime: form.appointmentTime,
      returnPickup: form.returnPickup,
      tripType: form.tripType,
      isWillCall: form.isWillCall,
      suggestedPickup: freshPickupSuggestion?.pickupTime24,
      returnDayOffset: form.returnDayOffset,
      minReturnGapMinutes: selectedCountyMeta?.minReturnGapMinutes,
    });
    return {
      ...base,
      errors: pickupTimeError ? [pickupTimeError, ...base.errors] : base.errors,
      warnings: pickupNoticeWarning ? [pickupNoticeWarning, ...base.warnings] : base.warnings,
    };
  }, [
    form.requestedPickup,
    form.appointmentTime,
    form.returnPickup,
    form.tripType,
    form.isWillCall,
    form.returnDayOffset,
    selectedCountyMeta?.minReturnGapMinutes,
    freshPickupSuggestion?.pickupTime24,
    pickupTimeError,
    pickupNoticeWarning,
  ]);

  const scheduleHasErrors = scheduleTimeValidation.errors.length > 0;
  // "May arrive late" sits right under the pickup field (staff-chosen time);
  // the other schedule warnings stay in the list below the times.
  const pickupLateWarning =
    scheduleTimeValidation.warnings.find((w) => /may arrive late/i.test(w)) ?? null;
  const otherScheduleWarnings = scheduleTimeValidation.warnings.filter(
    (w) => w !== pickupLateWarning,
  );

  const pickupApptScheduleError = scheduleTimeValidation.errors.some(
    (e) => !e.toLowerCase().includes("return"),
  );
  const returnScheduleError = scheduleTimeValidation.errors.some((e) =>
    e.toLowerCase().includes("return"),
  );

  const timeInputClass = (field: "pickup" | "appointment" | "return") => {
    if (field === "return" && returnScheduleError) {
      return `${inputClass} border-urgent/60 ring-1 ring-urgent/20`;
    }
    if ((field === "pickup" || field === "appointment") && pickupApptScheduleError) {
      return `${inputClass} border-urgent/60 ring-1 ring-urgent/20`;
    }
    return inputClass;
  };

  const resetManualDispatchForm = () => {
    const defaultMobility = availableMobility.find((m: any) => isMongoId(m.id));
    const defaultPolicy = fundingPolicies[0];
    pickupTracker.followSuggestion();
    setPickupEditedManually(false);
    setPickupSuggestion(null);
    setForm({
      firstName: "",
      middleName: "",
      lastName: "",
      phone: "",
      email: "",
      authId: "",
      passengerId: "",
      fundingSourceId: defaultPolicy?.id || "",
      // Funding source starts empty: it comes from the selected rider or a manual pick.
      fundingSource: "",
      payerSourceId: "",
      countyId: "",
      program: "",
      source: "",
      authNotes: "",
      county: "",
      insideCounty: true,
      pickup: "",
      dropoff: "",
      stops: [],
      appointmentTime: "",
      requestedPickup: "",
      returnPickup: "",
      returnDayOffset: 0,
      tripType: "one-way",
      isWillCall: false,
      mobility: defaultMobility?.name || "Ambulatory",
      tripReason: "",
      totalSeats: 1,
      additionalNotes: "",
      privateNotes: "",
      mobilityId: defaultMobility?.id || "",
      grossFare: 0,
      countyContribution: 0,
      manualFareOverride: false,
      overrideReason: "",
      estMiles: 10,
      actualMiles: 0,
    });
    setTripGps({});
    setStopsGps([]);
    setSelectedDriver(null);
    setSelectedUserId("");
    setRiderCounty(null);
    setIsRecurring(false);
    setRecurringDays([]);
    setRecurringEndDate("");
    setSkippedDates([]);
    setSelectedDates([businessTodayDate()]);
    setCalculatedPrice(null);
    setPriceAgreed(false);
    setExistingSearch("");
    setDebouncedRiderSearch("");
    setDriverSearch("");
    setDebouncedDriverSearch("");
    setIsRiderDropdownOpen(false);
    prevDayRef.current = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockingViolations.length) {
      toast.error(
        overrideAllowed
          ? `${blockingViolations[0]} Tick "Admin override" and give a reason to continue.`
          : blockingViolations[0],
      );
      return;
    }
    const userId = selectedUserId || form.passengerId.trim();
    if (!userId) {
      toast.error("Please select an existing passenger");
      return;
    }
    // Typed address text (no suggestion picked) is looked up, never read as numbers.
    let pickupLocation = tripGps.pickup || toLocationValue(form.pickup);
    let dropOffLocation = tripGps.dropoff || toLocationValue(form.dropoff);
    if (!pickupLocation && form.pickup.trim()) pickupLocation = await geocodeAddress(form.pickup);
    if (!dropOffLocation && form.dropoff.trim())
      dropOffLocation = await geocodeAddress(form.dropoff);
    if (pickupLocation == null || dropOffLocation == null) {
      toast.error("Please enter or select valid pickup and dropoff locations from Google Maps");
      return;
    }
    if (!form.mobilityId && !form.mobility) {
      toast.error("Please select mobility requirement");
      return;
    }
    if (!form.requestedPickup) {
      toast.error("Please select a pickup time");
      return;
    }
    if (!form.appointmentTime) {
      toast.error("Please select an appointment time");
      return;
    }
    if (scheduleTimeValidation.errors.length > 0) {
      toast.error(scheduleTimeValidation.errors[0]);
      return;
    }
    // Driver is optional — the booking can be created unassigned and allocated later.
    const rawDriverId = selectedDriver?.id || selectedDriver?._id;
    const driverId = isMongoId(rawDriverId) ? rawDriverId : undefined;
    if (!isMongoId(apiCountyId)) {
      toast.error("Please select a county / funding source contract");
      return;
    }
    const payerSource = apiPayerId || undefined;
    if (isRecurring && recurringDays.length === 0) {
      toast.error("Please select at least one day for recurring booking");
      return;
    }
    if (isRecurring && !recurringEndDate) {
      toast.error("Please select an end date for recurring booking");
      return;
    }
    if (isRecurring && selectedDates[0] && new Date(recurringEndDate) < selectedDates[0]) {
      toast.error("End date cannot be earlier than start date");
      return;
    }
    if (isRecurring && allRecurringDates.length > 0 && recurringDates.length === 0) {
      toast.error("Every date of the recurring booking is skipped. Keep at least one.");
      return;
    }
    if (selectedDates.length === 0) {
      toast.error("Please select at least one service date");
      return;
    }
    if (route.status === "loading") {
      toast.error("Please wait for the driving route to load");
      return;
    }
    if (canSeePrice && !calculatedPrice) {
      toast.error("Please calculate the trip price before completing the booking");
      return;
    }
    if (canSeePrice && !priceAgreed) {
      toast.error("Please confirm you agree with the quoted price");
      return;
    }

    const isRound = form.tripType === "round-trip";
    const stopIdx = form.stops.findIndex((s) => s.trim());
    const stopValue = stopIdx >= 0 ? form.stops[stopIdx].trim() : "";
    const stopAddress =
      (stopIdx >= 0 && stopsGps[stopIdx]) ||
      (stopValue ? toLocationValue(stopValue) || (await geocodeAddress(stopValue)) : undefined);
    if (stopValue && stopAddress == null) {
      toast.error("Please enter a valid stop address location");
      return;
    }
    const mobilityOption = availableMobility.find(
      (m: any) => m.id === form.mobilityId || m.name === form.mobility,
    );
    const mobilityId = isMongoId(form.mobilityId)
      ? form.mobilityId
      : isMongoId(mobilityOption?.id)
        ? mobilityOption?.id
        : undefined;
    if (!isMongoId(mobilityId)) {
      toast.error("Please select a valid mobility requirement");
      return;
    }

    const buildPayload = (serviceDate: string): ICreateBookingPayload => {
      const payload: ICreateBookingPayload = {
        userId,
        pickupLocation: toGeoJsonPosition(pickupLocation),
        dropOffLocation: toGeoJsonPosition(dropOffLocation),
        tripType: form.tripType,
        tripReason: form.tripReason,
        passengerSeats: form.totalSeats,
        serviceDate,
        pickupTime: toApiTime(form.requestedPickup),
        pickupTimeSource,
        appointmentTime: toApiTime(form.appointmentTime),
        recurringBooking: isRecurring,
        countyId: apiCountyId,
      };
      if (driverId) payload.driverId = driverId;
      if (isMongoId(payerSource)) payload.payerSource = payerSource;
      if (stopAddress != null) payload.stopAddress = toGeoJsonPosition(stopAddress);
      // Address text: shown on the trip and kept in the passenger's recent list.
      const pickupText = addressTextForBooking(form.pickup);
      const dropoffText = addressTextForBooking(form.dropoff);
      const stopText = stopAddress != null ? addressTextForBooking(stopValue) : undefined;
      if (pickupText) payload.pickupAddress = pickupText;
      if (dropoffText) payload.dropOffAddress = dropoffText;
      if (stopText) payload.stopAddressText = stopText;
      if (mobilityId) payload.mobilityRequirements = mobilityId;
      const routeMiles = selectedRouteMiles();
      if (routeMiles) payload.selectedRouteMiles = routeMiles;
      if (form.additionalNotes.trim()) payload.tripNote = form.additionalNotes.trim();
      if (form.privateNotes.trim()) payload.internalPrivateNote = form.privateNotes.trim();
      if (form.program.trim()) payload.programContext = form.program.trim();
      if (isRound && !form.isWillCall && form.returnPickup) {
        payload.returnTime = toApiTime(form.returnPickup);
        // Next-day / multi-day return: the date follows each trip's date.
        if (form.returnDayOffset > 0) {
          const d = new Date(`${serviceDate}T12:00:00`);
          d.setDate(d.getDate() + form.returnDayOffset);
          (payload as any).returnDate = toYmd(d);
        }
      }
      if (isRecurring) {
        payload.selectedDate = weekdayKeysToNames(recurringDays);
        payload.endDate = recurringEndDate;
        const skipped = allRecurringDates.map(toYmd).filter((d) => skippedDates.includes(d));
        if (skipped.length) (payload as any).excludeDates = skipped;
      }
      return withOverride(payload);
    };

    const datesToSend = isRecurring ? [selectedDates[0]] : selectedDates;
    // One toast for the whole save (the button shows the progress).
    setSubmitting(true);
    try {
      // Several dates are created one by one: check every date's funding-source
      // rules first (effective dates, trip limits, advance hours), so a bad
      // date does not leave the earlier ones half-created.
      if (datesToSend.length > 1) {
        const dateErrors: string[] = [];
        for (const date of datesToSend) {
          const ymd = toYmd(date);
          const body: IBookingRulesCheckBody = {
            pickupLocation: toGeoJsonPosition(pickupLocation),
            dropOffLocation: toGeoJsonPosition(dropOffLocation),
            countyId: apiCountyId,
            passengerSeats: form.totalSeats,
            serviceDate: ymd,
            pickupTime: toApiTime(form.requestedPickup),
          };
          if (form.tripReason.trim()) body.tripReason = form.tripReason.trim();
          if (stopAddress != null) body.stopAddress = toGeoJsonPosition(stopAddress);
          if (isMongoId(userId)) body.userId = userId;
          try {
            const res = await checkBookingRules(body).unwrap();
            const v = res.data.violations || [];
            if (v.length) dateErrors.push(`${formatUsDate(ymd)}: ${v[0]}`);
          } catch (err: any) {
            dateErrors.push(`${formatUsDate(ymd)}: ${apiErrorMessage(err, "rule check failed")}`);
          }
        }
        if (dateErrors.length) {
          actionToast({
            key: "create-booking",
            ok: false,
            title: `No bookings created. ${dateErrors.join(" | ")}`,
          });
          return;
        }
      }

      const created: { _id?: string; tripNumber?: string }[] = [];
      const warnings: string[] = [];
      let left = datesToSend;
      const createLeft = async (reason?: string) => {
        setSubmitting(true);
        try {
          while (left.length) {
            const res: any = await manualCreateBooking(
              withAssignReason({ ...buildPayload(toYmd(left[0])) }, reason),
            ).unwrap();
            left = left.slice(1);
            const row = Array.isArray(res?.data) ? res.data[0] : res?.data;
            if (row?._id) created.push(row);
            warnings.push(...responseWarnings(res));
          }
          // QA 2026-12-19 / 22: say which trip was made (server trip number when sent).
          const tripNos = created
            .map((b) => tripRef({ id: b._id, tripNumber: b.tripNumber }))
            .join(", ");
          actionToast({
            key: "create-booking",
            ok: true,
            title: isRecurring
              ? `Recurring booking created${tripNos ? ` (${tripNos})` : ""}`
              : datesToSend.length > 1
                ? `${datesToSend.length} bookings created${tripNos ? `: ${tripNos}` : ""}`
                : `Booking created${tripNos ? `: ${tripNos}` : ""}`,
            warnings,
          });
          resetManualDispatchForm();
          navigate("/bookings?tab=confirmed");
        } catch (err: any) {
          const saved = created.length
            ? ` ${created.length} of ${datesToSend.length} dates are already booked.`
            : "";
          // The driver has a conflict: ask why, then go on with the dates left.
          if (!reason && isAssignReasonRefusal(err)) {
            setAssignAsk({
              message: `${formatUsDate(toYmd(left[0]))}: ${apiErrorMessage(err)}${saved}`,
              retry: createLeft,
            });
            return;
          }
          actionToast({
            key: "create-booking",
            ok: false,
            title: `${apiErrorMessage(err, "Failed to create booking")}${saved}`,
          });
        } finally {
          setSubmitting(false);
        }
      };
      await createLeft();
    } finally {
      setSubmitting(false);
    }
  };

  const SectionHeader = ({ title, icon: Icon }: { title: string; icon: any }) => (
    <div className="flex items-center gap-2 mb-4">
      <div className="w-1 h-3.5 bg-primary rounded-full" />
      {Icon && <Icon size={16} className="text-primary/80" />}
      <h3 className="text-xs font-medium text-ink">{title}</h3>
    </div>
  );

  return (
    <div className="max-w-[1300px] mx-auto pb-6   duration-300">
      <div className="flex items-center justify-between mb-6 border-b border-line-2 pb-4">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 bg-white border border-line-2 rounded-lg text-ink-2 hover:text-primary transition-colors shadow-sm"
          >
            <ArrowLeft size={16} />
          </button>
          <h1 className="text-xl font-semibold text-ink">Manual Dispatch</h1>
        </div>
        <Badge variant="bg" className="bg-bg text-ink-2 border border-line-2 px-4 py-1 text-xs">
          Live Console
        </Badge>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-6">
          <Card className="p-6 border-line-2 bg-white shadow-none !overflow-visible relative z-40">
            <div className="flex justify-between items-center mb-4">
              <SectionHeader title="1. Passenger Identification" icon={UserIcon} />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsRiderDropdownOpen(false);
                    setShowCreateRider(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  <UserPlus size={14} /> New passenger
                </button>
                {selectedUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUserId("");
                      setRiderCounty(null);
                      setExistingSearch("");
                      setDebouncedRiderSearch("");
                      setForm((prev) => ({
                        ...prev,
                        firstName: "",
                        middleName: "",
                        lastName: "",
                        phone: "",
                        email: "",
                        passengerId: "",
                        authId: "",
                        countyId: "",
                        payerSourceId: "",
                        fundingSource: "",
                        manualFareOverride: false,
                      }));
                      setIsRiderDropdownOpen(true);
                    }}
                    className="text-xs text-urgent hover:underline font-medium"
                  >
                    Clear passenger
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {selectedUserId && (
                <div
                  onClick={() => setIsRiderDropdownOpen(true)}
                  className="flex items-center justify-between p-3 rounded-xl border border-primary/30 bg-primary/5 cursor-pointer hover:border-primary transition-colors group"
                  title="Click to change passenger"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      initials={`${form.firstName?.[0] || ""}${form.lastName?.[0] || "R"}`}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-ink group-hover:text-primary transition-colors truncate">
                          {form.firstName} {form.lastName}
                        </p>
                        <span className="text-xs bg-primary text-white px-1.5 py-0.5 rounded font-medium">
                          Selected
                        </span>
                      </div>
                      <p className="text-xs text-ink-4 truncate">
                        {form.phone ||
                          form.email ||
                          (form.authId ? `Auth: ${form.authId}` : selectedUserId)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-primary font-medium group-hover:underline ml-2 shrink-0">
                    Change
                  </span>
                </div>
              )}

              <div className="relative" ref={riderDropdownRef}>
                <div className="relative">
                  <input
                    className={`${inputClass} pr-8`}
                    placeholder={
                      selectedUserId
                        ? "Click to search or change passenger..."
                        : "Search passengers by name, phone..."
                    }
                    value={existingSearch}
                    onChange={(e) => {
                      setExistingSearch(e.target.value);
                      setIsRiderDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        setDebouncedRiderSearch(existingSearch.trim());
                      }
                    }}
                    onFocus={() => setIsRiderDropdownOpen(true)}
                    onClick={() => setIsRiderDropdownOpen(true)}
                  />
                  <Search
                    size={16}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-4"
                  />
                  {existingSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setExistingSearch("");
                        setDebouncedRiderSearch("");
                      }}
                      className="absolute right-8 top-1/2 -translate-y-1/2 text-ink-4 hover:text-ink"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Dropdown list - closes when rider selected, opens when field clicked */}
                {isRiderDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-50 border border-line-2 rounded-xl bg-white shadow-md divide-y divide-line-2 max-h-56 overflow-y-auto p-1 custom-scrollbar    duration-150">
                    {ridersLoading || ridersFetching ? (
                      <div className="flex items-center justify-center gap-2 p-4 text-xs text-ink-3">
                        <Loader2 size={16} className="animate-spin text-primary" />
                        <span>Searching passengers...</span>
                      </div>
                    ) : filteredRiders.length > 0 ? (
                      filteredRiders.map((rider) => {
                        const isSelected =
                          selectedUserId === rider.id || selectedUserId === rider._id;
                        return (
                          <button
                            key={rider.id}
                            type="button"
                            onClick={() => handleSelectRider(rider)}
                            className={`w-full text-left p-2.5 hover:bg-bg rounded-lg transition-colors flex items-center justify-between group ${
                              isSelected ? "bg-primary/5 ring-1 ring-primary/30" : ""
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar
                                initials={`${rider.firstName?.[0] || ""}${rider.lastName?.[0] || "R"}`}
                                src={resolveMediaUrl(rider.profile)}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-semibold truncate ${isSelected ? "text-primary" : "text-ink group-hover:text-primary transition-colors"}`}
                                >
                                  {rider.name}
                                </p>
                                <p className="text-xs text-ink-4 truncate">
                                  {rider.phone ||
                                    rider.email ||
                                    rider.authorizationId ||
                                    "Passenger"}
                                </p>
                              </div>
                            </div>
                            <Badge
                              variant="bg"
                              className={`border text-xs font-medium ${isSelected ? "bg-primary text-white border-primary" : "bg-white border-line-2 text-ink-3"}`}
                            >
                              {isSelected ? "Selected" : "Select"}
                            </Badge>
                          </button>
                        );
                      })
                    ) : (
                      <div className="text-center p-4 text-xs text-ink-4 space-y-2">
                        <p>
                          {existingSearch.trim()
                            ? "No matching passengers found."
                            : "No passengers available."}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsRiderDropdownOpen(false);
                            setShowCreateRider(true);
                          }}
                          className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                        >
                          <UserPlus size={14} /> Create a new passenger
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {!selectedUserId && (
                <p className="text-xs font-medium text-urgent px-1">
                  A passenger is required to create this booking
                </p>
              )}
            </div>
          </Card>

          <Card className="p-6 border-line-2 bg-white shadow-none">
            <SectionHeader title="2. Pickup, Dropoff & County Coverage" icon={Navigation} />
            <div className="space-y-4">
              {/* Service area (commented out for now, can be re-enabled when needed) */}
              {/* <div>
                <label className="text-xs font-medium text-ink-2 mb-1 block">Service area</label>
                <select
                  className={inputClass}
                  value={form.county}
                  onChange={e => setForm({ ...form, county: e.target.value })}
                >
                  {availableCounties.map(c => (
                    <option key={c.id} value={c.name}>
                      {c.name} ({c.state || 'VA'})
                    </option>
                  ))}
                </select>
              </div> */}

              <div className="relative pl-9">
                <div className="absolute left-0 top-3 w-4 h-4 rounded-full border border-primary bg-white flex items-center justify-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                </div>
                <div className="absolute left-1.5 top-8 bottom-[-32px] w-0.5 border-l border-dashed border-line-2" />
                <label className="text-xs font-medium text-ink-2 mb-1 block">
                  Pickup Location (Google Maps Search)
                </label>
                <GoogleAddressInput
                  required
                  value={form.pickup}
                  onChange={(address) => {
                    setForm((prev) => ({ ...prev, pickup: address }));
                    // Old coords belong to the previous text (e.g. the rider's home).
                    setTripGps((prev) => chooseTripAddress(prev, "pickup", null));
                  }}
                  onSelectCoords={(coords) =>
                    setTripGps((prev) => chooseTripAddress(prev, "pickup", coords))
                  }
                  placeholder="Search address, landmark or Google Maps..."
                  className={inputClass}
                />
                <RecentAddressChips
                  rows={recentAddresses}
                  current={form.pickup}
                  onPick={(address, coords) => pickRecentAddress("pickup", address, coords)}
                />
              </div>
              {form.stops.map((stop, idx) => (
                <div key={idx} className="relative pl-9">
                  <div className="absolute left-0 top-3 w-4 h-4 rounded-full border border-warning bg-white flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-warning" />
                  </div>
                  <div className="absolute left-1.5 top-8 bottom-[-32px] w-0.5 border-l border-dashed border-line-2" />
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-medium text-ink-3">Stop {idx + 1}</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({
                          ...prev,
                          stops: prev.stops.filter((_, i) => i !== idx),
                        }));
                        setStopsGps((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="text-xs font-medium text-urgent"
                    >
                      Remove
                    </button>
                  </div>
                  <GoogleAddressInput
                    value={stop}
                    onChange={(val) => {
                      setForm((prev) => {
                        const s = [...prev.stops];
                        s[idx] = val;
                        return { ...prev, stops: s };
                      });
                    }}
                    onSelectCoords={(coords) => {
                      setStopsGps((prev) => {
                        const g = [...prev];
                        g[idx] = coords;
                        return g;
                      });
                    }}
                    placeholder="Search stop address or Google Maps..."
                    className={inputClass}
                  />
                </div>
              ))}
              <div className="relative pl-9">
                <div className="absolute left-0 top-3 w-4 h-4 rounded-full border border-urgent bg-white flex items-center justify-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-urgent" />
                </div>
                <label className="text-xs font-medium text-ink-2 mb-1 block">
                  Dropoff Location (Google Maps Search)
                </label>
                <GoogleAddressInput
                  required
                  value={form.dropoff}
                  onChange={(address) => {
                    setForm((prev) => ({ ...prev, dropoff: address }));
                    setTripGps((prev) => chooseTripAddress(prev, "dropoff", null));
                  }}
                  onSelectCoords={(coords) =>
                    setTripGps((prev) => chooseTripAddress(prev, "dropoff", coords))
                  }
                  placeholder="Search address, landmark or Google Maps..."
                  className={inputClass}
                />
                <RecentAddressChips
                  rows={recentAddresses}
                  current={form.dropoff}
                  onPick={(address, coords) => pickRecentAddress("dropoff", address, coords)}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  // Block up front when the funding source has extra stops turned off.
                  if (selectedCountyMeta?.extraStopsAllowed === false) {
                    toast.error(
                      `Additional stops are not permitted by ${selectedCountyMeta.name || selectedCountyLabel}.`,
                      { id: "booking-stop-blocked" },
                    );
                    return;
                  }
                  setForm({ ...form, stops: [...form.stops, ""] });
                }}
                className={`ml-9 text-xs font-medium hover:underline ${
                  selectedCountyMeta?.extraStopsAllowed === false
                    ? "text-ink-4 cursor-not-allowed"
                    : "text-primary"
                }`}
                aria-disabled={selectedCountyMeta?.extraStopsAllowed === false}
              >
                + Add Stop
              </button>
              {selectedCountyMeta?.extraStopsAllowed === false && (
                <p className="ml-9 text-xs text-ink-4">
                  Stops are turned off for {selectedCountyMeta.name || selectedCountyLabel}.
                </p>
              )}

              {/* Zone pill: the priced zone and copay once quoted, a local estimate before */}
              {form.pickup && form.dropoff && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                    pillInside
                      ? "bg-accent-light/40 border-accent/30 text-ink"
                      : "bg-primary/5 border-primary/20 text-ink"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${pillInside ? "bg-accent" : "bg-primary"}`}
                    />
                    <span className="font-semibold">
                      {calculatedPrice
                        ? quoteCounty?.name || "Priced zone"
                        : boundaryEval.boundaryLabel}
                    </span>
                  </div>
                  <span className={`font-bold ${pillInside ? "text-accent" : "text-primary"}`}>
                    {calculatedPrice
                      ? `${pillInside ? "Inside" : "Outside"} · Copay ${money(passengerCopay)}`
                      : `${pillInside ? "Inside" : "Outside"}${serverRulesFresh ? "" : " (estimate)"}`}
                  </span>
                </div>
              )}

              <RouteSelectMap
                pickup={routePickup}
                dropoff={routeDropoff}
                stop={routeStop}
                pickupAddress={form.pickup}
                dropoffAddress={form.dropoff}
                stopAddress={routeStopIdx >= 0 ? form.stops[routeStopIdx] : undefined}
                roundTrip={form.tripType === "round-trip"}
                onChange={setRouteSelection}
              />
            </div>
          </Card>

          <Card className="p-6 border-line-2 bg-white shadow-none">
            <SectionHeader title="3. Mobility Requirements" icon={ShieldCheck} />
            <div className="flex items-center gap-2 flex-wrap">
              {availableMobility.map((opt) => {
                const IconComp =
                  MOBILITY_ICON_MAP[(opt as any).iconKey || "Accessibility"] || Accessibility;
                const isSelected =
                  form.mobilityId === opt.id ||
                  form.mobility === opt.name ||
                  form.mobility === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm({ ...form, mobility: opt.name, mobilityId: opt.id })}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border transition-colors whitespace-nowrap ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary font-semibold text-primary"
                        : "border-line-2 bg-bg hover:border-primary/20 text-ink"
                    }`}
                  >
                    {opt.iconUrl ? (
                      <img src={opt.iconUrl} alt={opt.name} className="w-4 h-4 object-contain" />
                    ) : (
                      <IconComp size={16} className={isSelected ? "text-primary" : "text-ink-2"} />
                    )}
                    <span className="text-xs font-medium">{opt.name}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="p-6 border-line-2 bg-white shadow-none">
            <SectionHeader title="4. Trip Notes & Instructions" icon={FileText} />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="text-xs font-semibold text-ink-3 flex items-center gap-1.5 mb-2">
                  <User size={14} /> Instructions for Driver
                </label>
                <textarea
                  className={`${inputClass} min-h-[120px] resize-none py-3 text-sm leading-relaxed`}
                  value={form.additionalNotes}
                  onChange={(e) => setForm({ ...form, additionalNotes: e.target.value })}
                  placeholder="Enter special instructions for the driver (e.g. Call when arrived)..."
                />
                <p className="text-xs text-ink-4 mt-1.5">Visible in Driver App</p>
              </div>

              <div>
                <label className="text-xs font-bold text-urgent flex items-center gap-1.5 mb-2">
                  <Lock size={14} /> Internal Private Notes
                </label>
                <textarea
                  className={`${inputClass} min-h-[120px] resize-none py-3 text-sm leading-relaxed bg-urgent/5 border-urgent/20 focus:ring-urgent/10 focus:border-urgent`}
                  value={form.privateNotes}
                  onChange={(e) => setForm({ ...form, privateNotes: e.target.value })}
                  placeholder="Enter internal notes for dispatchers (e.g. Billing issues, specific client habits)..."
                />
                <p className="text-xs text-urgent/70 mt-1.5 font-medium">
                  Hidden from drivers and riders
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-6 border-line-2 bg-white shadow-none !overflow-visible relative z-30">
            <SectionHeader title="5. Driver Allocation" icon={Car} />
            <div className="space-y-4">
              <EntitySearchSelect
                label="Driver (optional)"
                entityKind="person"
                triggerIcon={User}
                items={driverSelectItems}
                valueId={selectedDriver?.id ? String(selectedDriver.id) : null}
                onChange={(id) => {
                  if (!id) {
                    setSelectedDriver(null);
                    return;
                  }
                  const d = driverOptions.find((x) => String(x.id) === id);
                  setSelectedDriver(d || null);
                }}
                placeholder="Select a driver from list..."
                searchPlaceholder="Search drivers by name, phone..."
                searchValue={driverSearch}
                onSearchValueChange={setDriverSearch}
                loading={driversLoading || driversFetching}
                selectedBadge="Assigned"
                emptyListText="No drivers available"
              />

              {!selectedDriver && (
                <p className="text-xs text-ink-4 px-1">
                  No driver selected — the booking will be created unassigned and a driver can be
                  assigned later.
                </p>
              )}
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6">
          <Card className="p-6 border-line-2 bg-white shadow-none">
            <SectionHeader title="6. Trip Configuration" icon={Activity} />
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-3">Trip Type</label>
                <div className="flex bg-bg p-1 rounded-lg border border-line-2">
                  {["one-way", "round-trip"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setForm({ ...form, tripType: t as any })}
                      className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${form.tripType === t ? "bg-primary text-white shadow-md" : "text-ink-4"}`}
                    >
                      {t === "one-way" ? "One Way" : "Round Trip"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-3">Trip Reason</label>
                <select
                  className={inputClass}
                  value={form.tripReason}
                  onChange={(e) => setForm({ ...form, tripReason: e.target.value })}
                >
                  {!form.tripReason && <option value="">Select trip reason…</option>}
                  {allowedTripReasons.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
                {contractViolations.length > 0 && (
                  <div
                    role="alert"
                    className="mt-2 rounded-lg border border-urgent/30 bg-urgent/5 px-3 py-2 space-y-1"
                  >
                    {contractViolations.map((v) => (
                      <p key={v} className="text-xs font-medium text-urgent">
                        {v}
                      </p>
                    ))}
                    {overrideAllowed && (
                      <div className="pt-2 space-y-2">
                        <label className="flex items-center gap-2 text-xs font-medium text-ink-2">
                          <input
                            type="checkbox"
                            checked={overrideOn}
                            onChange={(e) => setOverrideOn(e.target.checked)}
                          />
                          Admin override
                        </label>
                        {overrideOn && (
                          <input
                            type="text"
                            className={inputClass}
                            value={overrideReason}
                            maxLength={500}
                            placeholder="Reason for the override (required, saved in the audit trail)"
                            onChange={(e) => setOverrideReason(e.target.value)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between pt-5 border-t border-line-2 mt-5">
              <label className="text-xs font-medium text-ink-2">Passenger Seats</label>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, totalSeats: Math.max(1, form.totalSeats - 1) })}
                  className="p-2 bg-white border border-line-2 rounded-lg hover:bg-bg"
                >
                  <Minus size={16} />
                </button>
                <span className="text-base font-semibold text-ink w-6 text-center">
                  {form.totalSeats}
                </span>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, totalSeats: form.totalSeats + 1 })}
                  className="p-2 bg-white border border-line-2 rounded-lg hover:bg-bg"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            {/* County contract & Program Context */}
            <div className="pt-5 border-t border-line-2 mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-3">
                  County / Funding Source <span className="text-urgent">*</span>
                </label>
                <div className="relative">
                  <DollarSign
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4"
                  />
                  <select
                    required
                    className={`${inputClass} pl-8`}
                    value={form.countyId}
                    onChange={(e) => {
                      const county = countyOptions.find((c) => c._id === e.target.value);
                      setForm({
                        ...form,
                        countyId: e.target.value,
                        county: String(county?.name || "").trim(),
                        payerSourceId: county?.payersId || "",
                        fundingSource: String(county?.name || "").trim(),
                        manualFareOverride: false,
                      });
                    }}
                  >
                    {pickableCounties.length === 0 ? (
                      <option value="">No county contracts from API</option>
                    ) : (
                      <option value="" disabled>
                        Select funding source
                      </option>
                    )}
                    {pickableCounties.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name || c._id}
                      </option>
                    ))}
                  </select>
                </div>
                {approvedCountyIds.length ? (
                  <p className="text-xs text-ink-4">
                    Only the Funding Sources this passenger is approved under.
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-3">Program Context</label>
                <div className="relative">
                  <Activity
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4"
                  />
                  <input
                    type="text"
                    className={`${inputClass} pl-8`}
                    value={form.program}
                    onChange={(e) => setForm({ ...form, program: e.target.value })}
                    placeholder="e.g. Medicaid NEMT"
                    maxLength={200}
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-6 border-line-2 bg-white shadow-none !overflow-visible">
            <SectionHeader title="7. Service Scheduling" icon={Clock} />
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3 gap-6">
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-3">Service Date(s)</label>
                <MultiDatePicker
                  selected={selectedDates}
                  onSelect={(days) => setSelectedDates(days || [])}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-3">Appt Time</label>
                <input
                  type="time"
                  required
                  className={timeInputClass("appointment")}
                  value={form.appointmentTime}
                  onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink-3">Pickup Time</label>
                <input
                  type="time"
                  required
                  className={timeInputClass("pickup")}
                  value={form.requestedPickup}
                  onChange={(e) => {
                    // Cleared, or typed the same as the suggestion → it follows the
                    // suggestion again ("suggested"); anything else is "manual".
                    setPickupEditedManually(
                      pickupTracker.typed(e.target.value, freshPickupSuggestion?.pickupTime24),
                    );
                    setForm({
                      ...form,
                      requestedPickup: e.target.value || freshPickupSuggestion?.pickupTime24 || "",
                    });
                  }}
                />
                {freshPickupSuggestion ? (
                  <p
                    className={`text-xs leading-snug ${
                      freshPickupSuggestion.pickupInPast ? "text-urgent" : "text-ink-4"
                    }`}
                  >
                    Suggested {freshPickupSuggestion.pickupTime}
                    {freshPickupSuggestion.pickupInPast ? " (already passed)" : ""} ·{" "}
                    {freshPickupSuggestion.driveMinutes} min drive
                    {freshPickupSuggestion.durationSource === "estimate"
                      ? " (traffic estimate)"
                      : ""}{" "}
                    + {freshPickupSuggestion.arrivalBufferMinutes} min buffer
                    {bookBy && (
                      <>
                        {" "}
                        ·{" "}
                        <span className={bookBy.missed ? "text-urgent font-medium" : undefined}>
                          Book by {bookBy.label}
                          {bookBy.missed ? " (missed)" : ""}
                        </span>
                      </>
                    )}
                    {form.requestedPickup !== freshPickupSuggestion.pickupTime24 && (
                      <>
                        {" "}
                        ·{" "}
                        <button
                          type="button"
                          className="text-primary font-medium hover:underline"
                          onClick={() => {
                            pickupTracker.followSuggestion();
                            setPickupEditedManually(false);
                            setForm({
                              ...form,
                              requestedPickup: freshPickupSuggestion.pickupTime24,
                            });
                          }}
                        >
                          Use suggested
                        </button>
                      </>
                    )}
                  </p>
                ) : pickupSuggestionError ? (
                  <p className="text-xs text-ink-4 leading-snug">{pickupSuggestionError}</p>
                ) : null}
                {pickupLateWarning && (
                  <p className="flex items-start gap-1 text-xs font-medium text-warning-dark leading-snug">
                    <Info size={12} className="shrink-0 mt-0.5" />
                    <span>{pickupLateWarning}</span>
                  </p>
                )}
              </div>
            </div>

            <p className="mt-3 text-xs text-ink-4">
              All times are {tripTimeLabel} · now {bizNow.label}
            </p>

            {(scheduleTimeValidation.errors.length > 0 || otherScheduleWarnings.length > 0) && (
              <div className="mt-4 space-y-2">
                {scheduleTimeValidation.errors.map((msg) => (
                  <div
                    key={msg}
                    className="flex items-start gap-2 rounded-xl border border-urgent/30 bg-urgent/5 px-3 py-2.5 text-xs text-urgent font-medium"
                  >
                    <Info size={14} className="shrink-0 mt-0.5" />
                    <span>{msg}</span>
                  </div>
                ))}
                {otherScheduleWarnings.map((msg) => (
                  <div
                    key={msg}
                    className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs text-ink font-medium"
                  >
                    <Info size={14} className="shrink-0 mt-0.5 text-warning" />
                    <span>{msg}</span>
                  </div>
                ))}
              </div>
            )}

            {form.tripType === "round-trip" && (
              <div className="mt-6 pt-5 border-t border-line-2">
                <div className="flex justify-between items-center mb-3">
                  <label className="text-xs font-medium text-ink-2">Return Time</label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-ink-3">Will Call</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, isWillCall: !form.isWillCall })}
                      className={`w-9 h-5 rounded-full relative transition-colors ${form.isWillCall ? "bg-primary" : "bg-line-2"}`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-colors ${form.isWillCall ? "right-0.5" : "left-0.5"}`}
                      />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Return date"
                    disabled={form.isWillCall}
                    className={form.isWillCall ? disabledInputClass : inputClass}
                    value={form.returnDayOffset}
                    onChange={(e) => setForm({ ...form, returnDayOffset: Number(e.target.value) })}
                  >
                    {[0, 1, 2, 3].map((n) => {
                      const label = ["Same day", "Next day", "2 days later", "3 days later"][n];
                      const base = selectedDates.length === 1 ? new Date(selectedDates[0]) : null;
                      if (base) base.setDate(base.getDate() + n);
                      return (
                        <option key={n} value={n}>
                          {base ? `${label} (${formatUsDate(toYmd(base))})` : label}
                        </option>
                      );
                    })}
                  </select>
                  <input
                    type="time"
                    aria-label="Return pickup time"
                    disabled={form.isWillCall}
                    className={form.isWillCall ? disabledInputClass : timeInputClass("return")}
                    value={form.isWillCall ? "" : form.returnPickup}
                    onChange={(e) => setForm({ ...form, returnPickup: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* Recurring Booking Option */}
            <div className="mt-6 pt-5 border-t border-line-2">
              <div className="flex justify-between items-center">
                <div
                  className={`flex items-center gap-2 ${selectedDates.length > 1 ? "opacity-50" : ""}`}
                >
                  <Repeat
                    size={14}
                    className={selectedDates.length > 1 ? "text-ink-4" : "text-primary"}
                  />
                  <div>
                    <p className="text-xs font-medium text-ink-2">Recurring Booking</p>
                    <p className="text-xs font-medium text-ink-4">
                      {selectedDates.length > 1
                        ? "Disabled because multiple custom dates are selected"
                        : "Schedule repeating trips for dialysis, therapy, etc."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={selectedDates.length > 1}
                  onClick={() => setIsRecurring(!isRecurring)}
                  className={`w-9 h-5 rounded-full relative transition-colors ${selectedDates.length > 1 ? "bg-line-2 cursor-not-allowed" : isRecurring ? "bg-primary" : "bg-line-2"}`}
                >
                  <div
                    className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-colors ${isRecurring && selectedDates.length <= 1 ? "right-0.5" : "left-0.5"}`}
                  />
                </button>
              </div>

              {isRecurring && selectedDates.length <= 1 && (
                <div className="mt-5 space-y-5   duration-300">
                  {/* Select Days of the Week */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-ink-3">
                      Select Days of the Week
                    </label>
                    <div className="flex justify-between gap-1 bg-bg p-1.5 rounded-xl border border-line-2">
                      {[
                        { key: "1", short: "Mon", label: "M" },
                        { key: "2", short: "Tue", label: "T" },
                        { key: "3", short: "Wed", label: "W" },
                        { key: "4", short: "Thu", label: "T" },
                        { key: "5", short: "Fri", label: "F" },
                        { key: "6", short: "Sat", label: "S" },
                        { key: "0", short: "Sun", label: "S" },
                      ].map((day) => {
                        const isSelected = recurringDays.includes(day.key);
                        return (
                          <button
                            key={day.key}
                            type="button"
                            onClick={() => {
                              setRecurringDays((prev) =>
                                prev.includes(day.key)
                                  ? prev.filter((k) => k !== day.key)
                                  : [...prev, day.key],
                              );
                            }}
                            className={`flex-1 aspect-square md:h-9 flex items-center justify-center text-xs font-medium rounded-lg transition-colors ${isSelected ? "bg-primary text-white shadow-md" : "text-ink-4 hover:bg-white"}`}
                            title={day.short}
                          >
                            {day.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* End Date */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-ink-3">
                      Repeat Until (End Date)
                    </label>
                    <UsDateInput
                      min={selectedDates.length > 0 ? toYmd(selectedDates[0]) : undefined}
                      className={inputClass}
                      value={recurringEndDate}
                      onChange={setRecurringEndDate}
                    />
                  </div>

                  {/* Real-time schedule preview */}
                  {allRecurringDates.length > 0 && (
                    <div className="bg-primary/5 border border-primary/10 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-primary">
                          🗓️ Schedule Preview
                        </span>
                        <Badge variant="primary" className="text-xs font-medium px-2 py-0.5">
                          {recurringDates.length} {recurringDates.length === 1 ? "day" : "days"} ·{" "}
                          {recurringDates.length * recurringLegs}{" "}
                          {recurringDates.length * recurringLegs === 1 ? "trip" : "trips"}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1 custom-scrollbar">
                        {allRecurringDates.map((date) => {
                          const ymd = toYmd(date);
                          const skipped = skippedDates.includes(ymd);
                          return (
                            <button
                              key={ymd}
                              type="button"
                              aria-pressed={skipped}
                              title={skipped ? "Add this day back" : "Skip this day"}
                              onClick={() =>
                                setSkippedDates((prev) =>
                                  skipped ? prev.filter((d) => d !== ymd) : [...prev, ymd],
                                )
                              }
                              className={`border border-line-2 text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${skipped ? "bg-bg text-ink-4 line-through" : "bg-white text-ink shadow-sm hover:border-urgent/40"}`}
                            >
                              {date.toLocaleDateString("en-US", { weekday: "short" })},{" "}
                              {formatUsDate(date)}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-ink-4">
                        Click a day to skip it, for example a holiday. Recurring trips start in
                        Pending Review, so the whole series is checked before it is dispatched.
                      </p>

                      <p className="text-xs text-ink-4 font-semibold italic">
                        * Recurring trips will be generated at the scheduled time of{" "}
                        {form.requestedPickup || form.appointmentTime || "N/A"} for each date above.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Custom Multi-Date Schedule Preview (when NOT recurring) */}
            {!isRecurring && selectedDates.length > 0 && (
              <div className="mt-6 pt-5 border-t border-line-2">
                <div className="bg-primary/5 border border-primary/10 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-primary">
                      🗓️ Selected Dates Preview
                    </span>
                    <Badge variant="primary" className="text-xs font-medium px-2 py-0.5">
                      {selectedDates.length} {selectedDates.length === 1 ? "Trip" : "Trips"} Total
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1 custom-scrollbar">
                    {selectedDates.map((date, idx) => (
                      <span
                        key={idx}
                        className="flex items-center gap-1 bg-white border border-line-2 text-ink text-xs font-medium px-2 py-0.5 rounded-md shadow-sm whitespace-nowrap"
                      >
                        {date.toLocaleDateString("en-US", { weekday: "short" })},{" "}
                        {formatUsDate(date)}
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDates(
                              selectedDates.filter((d) => d.getTime() !== date.getTime()),
                            )
                          }
                          className="hover:bg-urgent/10 hover:text-urgent p-0.5 rounded-full transition-colors ml-0.5"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Step 8 — admin, or a dispatcher the admin gave "/bookings/fare-payment". */}
          {canSeePrice && (
            <FarePaymentSection
              calculatedPrice={calculatedPrice}
              canCalculatePrice={canCalculatePrice}
              isCalculatingPrice={isCalculatingPrice}
              priceBlockers={priceBlockers}
              onShowPrice={handleShowPrice}
              selectedCountyLabel={selectedCountyLabel}
              passengerCopay={passengerCopay}
              payerCharge={payerCharge}
              totalPrice={totalPrice}
              companionFee={companionFee}
              companionCount={form.totalSeats - 1}
              recurringCount={isRecurring ? recurringDates.length : 0}
              priceAgreed={priceAgreed}
              onPriceAgreedChange={setPriceAgreed}
            />
          )}

          <Button
            variant="primary"
            type="submit"
            disabled={
              isCreating ||
              submitting ||
              (canSeePrice && (!calculatedPrice || !priceAgreed)) ||
              scheduleHasErrors
            }
            className="w-full py-4 text-sm font-medium shadow-lg shadow-primary/10 transition-colors"
            icon={ArrowRight}
          >
            {isCreating || submitting ? "Creating booking..." : "Complete & Dispatch"}
          </Button>
        </div>
      </form>
      <ConfirmationModal
        {...assignReasonConfirm(assignAsk?.message ?? "")}
        isOpen={Boolean(assignAsk)}
        cancelText="Go back"
        isLoading={submitting}
        onConfirm={async (reason) => {
          await assignAsk?.retry(reason);
          setAssignAsk(null);
        }}
        onClose={() => setAssignAsk(null)}
      />
      {showCreateRider && (
        <CreateRiderModal
          initialName={existingSearch}
          countyOptions={countyOptions}
          onClose={() => setShowCreateRider(false)}
          onCreated={handleRiderCreated}
        />
      )}
    </div>
  );
};
