import type { ICompanySupport, ICompanySupportBody } from "@/redux/api/supportApi";

export interface OrgSettings {
  name: string;
  supportEmail: string;
  helplinePhone: string;
  dispatcherPhone: string;
  emergencyPhone: string;
  generalPhone: string;
  address: string;
  timezone: string;
  status: string;
}

export const defaultOrgSettings = (): OrgSettings => ({
  name: "",
  supportEmail: "",
  helplinePhone: "",
  dispatcherPhone: "",
  emergencyPhone: "",
  generalPhone: "",
  address: "",
  timezone: "Eastern Time (ET)",
  status: "Operational",
});

export const mapApiCompanySupportToOrg = (record?: ICompanySupport | null): OrgSettings => ({
  ...defaultOrgSettings(),
  name: record?.organizationName || "",
  supportEmail: record?.supportEmail || "",
  helplinePhone: record?.helplineNumber || "",
  dispatcherPhone: record?.dispatcherDirectLine || "",
  emergencyPhone: record?.emergencyHotline || "",
  generalPhone: record?.generalOfficeLine || "",
  address: record?.headquartersAddress || "",
});

export const mapOrgSettingsToApiBody = (org: OrgSettings): ICompanySupportBody => ({
  organizationName: org.name.trim(),
  supportEmail: org.supportEmail.trim(),
  helplineNumber: org.helplinePhone.trim(),
  dispatcherDirectLine: org.dispatcherPhone.trim(),
  emergencyHotline: org.emergencyPhone.trim(),
  generalOfficeLine: org.generalPhone.trim(),
  headquartersAddress: org.address.trim(),
});

/**
 * QA 12/22 #12: why the form can't be saved (null = ok). Checked before the
 * request so a blocked save shows one error toast and no "saved" toast.
 */
export const orgSettingsError = (body: ICompanySupportBody): string | null =>
  !body.organizationName || !body.supportEmail ? "Organization name and support email are required." : null;

/**
 * QA round 6 #11: true when the server has a record with at least one value.
 * GET /company-support answers `data: {}` when nothing was ever saved, and a
 * record of empty strings when it was saved blank; both load as an empty form,
 * so the page says so instead of showing only placeholders.
 */
export const hasSavedOrgSupport = (record?: ICompanySupport | null): boolean =>
  Boolean(record?._id) &&
  Object.values(mapOrgSettingsToApiBody(mapApiCompanySupportToOrg(record))).some(Boolean);
