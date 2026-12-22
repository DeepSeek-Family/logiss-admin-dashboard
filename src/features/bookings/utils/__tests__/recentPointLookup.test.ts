import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/serverMaps", () => ({
  newPlacesSessionToken: () => "session-1",
  serverAutocomplete: vi.fn(),
  serverPlaceDetails: vi.fn(),
}));

import { serverAutocomplete, serverPlaceDetails } from "@/utils/serverMaps";
import { clearAddressPointCache, lookupAddressPoint } from "../recentPointLookup";

const autocomplete = vi.mocked(serverAutocomplete);
const details = vi.mocked(serverPlaceDetails);

const FULL = "6501 Iron Bridge Rd, North Chesterfield, VA 23234, USA";
const suggestion = (placeId: string, text: string) => ({ placeId, text, main: "", secondary: "" });
const place = (lat: number | null, lng: number | null, formattedAddress: string | null = FULL) => ({
  placeId: "p1",
  formattedAddress,
  displayName: null,
  lat,
  lng,
});

describe("lookupAddressPoint (QA round 3, R3-1)", () => {
  beforeEach(() => {
    clearAddressPointCache();
    autocomplete.mockReset();
    details.mockReset();
  });

  it("returns [lat, lng] of the suggestion that is the address, one search per address", async () => {
    autocomplete.mockResolvedValue([
      suggestion("p0", "6501 Iron Bridge Pkwy, Chester, VA, USA"),
      suggestion("p1", "6501 Iron Bridge Rd, North Chesterfield, VA, USA"),
    ]);
    details.mockResolvedValue(place(37.4376, -77.4568));
    expect(await lookupAddressPoint(FULL)).toEqual([37.4376, -77.4568]);
    expect(details).toHaveBeenCalledWith("p1", "session-1");
    expect(await lookupAddressPoint(`  ${FULL.toUpperCase()} `)).toEqual([37.4376, -77.4568]);
    expect(autocomplete).toHaveBeenCalledTimes(1);
  });

  it("null when no suggestion is the address (no details call)", async () => {
    autocomplete.mockResolvedValue([suggestion("x", "11400 Huguenot Rd, Midlothian, VA, USA")]);
    expect(await lookupAddressPoint(FULL)).toBeNull();
    expect(details).not.toHaveBeenCalled();
  });

  it("null when the place found is another address or has no point", async () => {
    autocomplete.mockResolvedValue([suggestion("p1", "6501 Iron Bridge Rd, North Chesterfield, VA, USA")]);
    details.mockResolvedValue(place(36.1, -87.0, "6501 Iron Bridge Rd, Columbia, TN 38401, USA"));
    expect(await lookupAddressPoint(FULL)).toBeNull();
    clearAddressPointCache();
    details.mockResolvedValue(place(null, null));
    expect(await lookupAddressPoint(FULL)).toBeNull();
  });

  it("a failed server call is null and is tried again next time", async () => {
    autocomplete.mockResolvedValueOnce(null);
    expect(await lookupAddressPoint(FULL)).toBeNull();
    autocomplete.mockResolvedValue([suggestion("p1", "6501 Iron Bridge Rd, North Chesterfield, VA, USA")]);
    details.mockResolvedValue(place(37.4376, -77.4568));
    expect(await lookupAddressPoint(FULL)).toEqual([37.4376, -77.4568]);
  });
});
