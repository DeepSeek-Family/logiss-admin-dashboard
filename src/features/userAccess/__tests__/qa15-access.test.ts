import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, visiblePermissions } from "../permissions";
import { isEmptyDataScope } from "../components/DataScopePicker";
import { telHref } from "@/features/bookings/components/RiderCallLog";

describe("QA 25 Dec 2026: access", () => {
  it("counts only permissions the role editor can show", () => {
    expect(
      visiblePermissions(["/bookings:view", "/bookings:approve", "/coverage:view", "/support:edit", "/fleet/:id:view"]),
    ).toEqual(["/bookings:view", "/bookings:approve", "/fleet/:id:view"]);
  });

  it("Notification Management can be given to dispatch", () => {
    expect(ALL_PERMISSIONS).toContain("/settings/notifications");
  });

  it("an empty restricted scope is refused", () => {
    expect(isEmptyDataScope({ all: false, payerIds: [], countyIds: [] } as never)).toBe(true);
  });

  it("only a real phone number can be dialled", () => {
    expect(telHref("(804) 555-0123")).toBe("tel:8045550123");
    expect(telHref("+1 804 555 0123")).toBe("tel:+18045550123");
    expect(telHref("N/A")).toBe("");
    expect(telHref(undefined)).toBe("");
  });
});
