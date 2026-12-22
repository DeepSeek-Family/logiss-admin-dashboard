import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  defaultOrgSettings,
  hasSavedOrgSupport,
  mapApiCompanySupportToOrg,
  mapOrgSettingsToApiBody,
  orgSettingsError,
} from "../supportHelpers";

const saved = {
  _id: "s1",
  organizationName: "LOGISS RIDES LLC",
  supportEmail: "help@example.org",
  helplineNumber: "(804) 100-2000",
  dispatcherDirectLine: "(804) 100-2001",
  emergencyHotline: "(804) 100-2002",
  generalOfficeLine: "(804) 100-2003",
  headquartersAddress: "1 Main St, Richmond VA",
};

describe("QA 12/22 #12: CMS Organization & Support", () => {
  it("loads every saved field back into the form (same keys as the save body)", () => {
    const org = mapApiCompanySupportToOrg(saved);
    const { _id, ...fields } = saved;
    void _id;
    expect(mapOrgSettingsToApiBody(org)).toEqual(fields);
  });

  it("an empty record loads empty values, never placeholder text", () => {
    const body = mapOrgSettingsToApiBody(mapApiCompanySupportToOrg({ _id: "s1" }));
    expect(Object.values(body).every((v) => v === "")).toBe(true);
    expect(JSON.stringify(mapOrgSettingsToApiBody(defaultOrgSettings()))).not.toMatch(/555|logiss\.com|Loggiskabir/i);
  });

  it("blocks an incomplete save before the request", () => {
    expect(orgSettingsError(mapOrgSettingsToApiBody(defaultOrgSettings()))).toMatch(/required/);
    expect(orgSettingsError(mapOrgSettingsToApiBody(mapApiCompanySupportToOrg(saved)))).toBeNull();
  });

  it("a blocked save shows only the error toast, not also 'saved'", () => {
    const page = readFileSync(resolve(__dirname, "../../CmsPage.tsx"), "utf8");
    expect(page).toMatch(/if \(!\(await saveOrgSupport\(\)\)\) return;\s*\n\s*toast\.success\("Organization & support settings saved\."\)/);
  });
});

describe("QA round 6 #11: Organization & Support loads the live response", () => {
  it("hydrates every field from the real GET envelope", async () => {
    const { normalizeCompanySupportResponse } = await import("@/redux/api/supportApi");
    const res = normalizeCompanySupportResponse({
      success: true,
      message: "Company support fetched successfully",
      data: saved,
    });
    expect(mapOrgSettingsToApiBody(mapApiCompanySupportToOrg(res.data))).toEqual(
      mapOrgSettingsToApiBody(mapApiCompanySupportToOrg(saved)),
    );
    expect(hasSavedOrgSupport(res.data)).toBe(true);
  });

  it("nothing saved (data {} / blank record) is reported, not shown as a load error", async () => {
    const { normalizeCompanySupportResponse } = await import("@/redux/api/supportApi");
    const none = normalizeCompanySupportResponse({ success: true, data: {} });
    expect(hasSavedOrgSupport(none.data)).toBe(false);
    const blank = { _id: "s1", supportEmail: "", organizationName: "", helplineNumber: "" };
    expect(hasSavedOrgSupport(blank)).toBe(false);
  });
});
