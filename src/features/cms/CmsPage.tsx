import { formatUsDate } from "@/utils/helpers";
import { useEffect, useRef, useState } from "react";

import { useSearchParams } from "react-router-dom";

import { toast } from "react-hot-toast";

import {
  FileText,
  Shield,
  HelpCircle,
  Info,
  Save,
  ExternalLink,
  Edit3,
  ChevronRight,
  Building2,
  Loader2,
  AlertTriangle,
} from "lucide-react";

import { Card, Button } from "@/shared/components/ui";

import { useUpdateRuleMutation } from "@/redux/api/rulesApi";

import { useGetCompanySupportQuery, useSaveCompanySupportMutation } from "@/redux/api/supportApi";

import { apiErrorMessage } from "@/features/bookings/utils/helpers";

import {
  defaultOrgSettings,
  hasSavedOrgSupport,
  mapApiCompanySupportToOrg,
  mapOrgSettingsToApiBody,
  orgSettingsError,
  type OrgSettings,
} from "@/features/cms/utils/supportHelpers";

import { OrgSettingsForm, ContentEditor, FaqPanel } from "@/features/cms";

interface ContentState {
  [key: string]: string;
}

const CMS = ({ role }: { role?: string | null }) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [isSaving, setIsSaving] = useState(false);

  const [showSuccess, setShowSuccess] = useState(false);

  const [updateRule] = useUpdateRuleMutation();

  const [saveCompanySupport] = useSaveCompanySupportMutation();

  const {
    data: supportResponse,
    isLoading: supportLoading,
    isUninitialized: supportUninitialized,
    isError: supportError,
    error: supportLoadError,
    refetch: refetchSupport,
  } = useGetCompanySupportQuery();

  const supportRecord = supportResponse?.data;

  /** Only block UI on first fetch — not on background refetch after save. */
  const supportBootLoading = supportUninitialized || (supportLoading && !supportResponse);

  const pages = [
    {
      id: "org",
      label: "Organization & Support",
      icon: Building2,
      lastUpdate: "2026-04-20",
      type: "form",
    },

    {
      id: "terms",
      label: "Terms & Conditions",
      icon: FileText,
      lastUpdate: "2026-04-10",
      type: "text",
    },

    {
      id: "privacy",
      label: "Privacy Policy",
      icon: Shield,
      lastUpdate: "2026-04-12",
      type: "text",
    },

    { id: "faq", label: "Help & FAQ", icon: HelpCircle, lastUpdate: "2026-04-15", type: "faq" },

    { id: "about", label: "About Us", icon: Info, lastUpdate: "2026-03-20", type: "text" },
  ];

  const validTabIds = pages.map((p) => p.id);

  const tabFromUrl = searchParams.get("tab");

  const activePage = validTabIds.includes(tabFromUrl || "") ? (tabFromUrl as string) : "org";

  const handleTabChange = (tabId: string) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const [content, setContent] = useState<ContentState>({
    terms: "",
    privacy: "",
    faq: "",
    about: "",
  });
  const [orgSettings, setOrgSettings] = useState<OrgSettings>(defaultOrgSettings());
  const hasHydratedOrgFromApi = useRef(false);
  const applySupportToOrgForm = (record: NonNullable<typeof supportRecord>) => {
    setOrgSettings((prev) => ({
      ...mapApiCompanySupportToOrg(record),
      timezone: prev.timezone,
      status: prev.status,
    }));
  };
  useEffect(() => {
    if (supportBootLoading || !supportRecord?._id) return;
    if (hasHydratedOrgFromApi.current) return;
    applySupportToOrgForm(supportRecord);
    hasHydratedOrgFromApi.current = true;
  }, [supportBootLoading, supportRecord]);

  const handleResetOrg = () => {
    if (supportRecord?._id) {
      applySupportToOrgForm(supportRecord);
    } else {
      setOrgSettings(defaultOrgSettings());
    }
  };

  /** False when the form is incomplete (its error toast already shown). */
  const saveOrgSupport = async () => {
    const body = mapOrgSettingsToApiBody(orgSettings);

    const invalid = orgSettingsError(body);
    if (invalid) {
      toast.error(invalid);

      return false;
    }

    const result = await saveCompanySupport(body).unwrap();
    if (result?.data) {
      applySupportToOrgForm(result.data);
      hasHydratedOrgFromApi.current = true;
    }
    return true;
  };

  const handleSave = async () => {
    if (activePage === "org") {
      try {
        setIsSaving(true);

        // One toast per click: no "saved" after the "required" error.
        if (!(await saveOrgSupport())) return;

        toast.success("Organization & support settings saved.");

        setShowSuccess(true);

        setTimeout(() => setShowSuccess(false), 3000);
      } catch (err) {
        toast.error(apiErrorMessage(err, "Failed to save organization settings"));
      } finally {
        setIsSaving(false);
      }

      return;
    }

    if (["terms", "privacy", "about"].includes(activePage)) {
      try {
        setIsSaving(true);

        await updateRule({
          type: activePage,

          content: content[activePage] || "",
        }).unwrap();

        toast.success(`${activePage.toUpperCase()} saved successfully!`);

        setShowSuccess(true);

        setTimeout(() => setShowSuccess(false), 3000);
      } catch (err: unknown) {
        toast.error(apiErrorMessage(err, "Failed to save rule content"));
      } finally {
        setIsSaving(false);
      }
    }
  };

  const activePageData = pages.find((p) => p.id === activePage);

  return (
    <div className="flex flex-col gap-6 duration-500">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="type-page-title">CMS &amp; Content</h1>
          <p className="mt-1 font-semibold tracking-wide text-ink-3">
            Manage organization details, legal pages, and help content
          </p>
        </div>

        <div className="flex gap-3">
          <Button
            variant="primary"
            icon={isSaving ? undefined : Save}
            onClick={handleSave}
            disabled={isSaving || (activePage === "org" && supportBootLoading)}
          >
            {isSaving ? "Saving..." : "Save All Changes"}
          </Button>
        </div>
      </div>

      <div className="grid items-start grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="space-y-2 lg:col-span-3">
          {pages.map((page) => {
            const isActive = activePage === page.id;
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => handleTabChange(page.id)}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-colors text-left group ${
                  isActive
                    ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20"
                    : "border-line-2 bg-white hover:border-primary/20 hover:bg-bg/50"
                }`}
              >
                <div className="flex items-center min-w-0 gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? "bg-primary text-white shadow-xs"
                        : "bg-bg text-ink-3 group-hover:text-primary group-hover:bg-primary/10"
                    }`}
                  >
                    <page.icon size={17} />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold truncate transition-colors ${
                        isActive ? "text-primary" : "text-ink group-hover:text-primary"
                      }`}
                    >
                      {page.label}
                    </p>
                    <p className="text-xs font-normal text-ink-4 mt-0.5">
                      Updated {formatUsDate(page.lastUpdate)}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  size={15}
                  className={`shrink-0 transition-colors ${isActive ? "text-primary" : "text-ink-4 group-hover:text-ink-3"}`}
                />
              </button>
            );
          })}
        </aside>

        <div className="space-y-6 lg:col-span-9">
          <Card className="p-0 overflow-hidden shadow-sm border-line-2">
            <div className="flex items-center justify-between p-6 border-b border-line-2 bg-bg/30">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white border rounded-lg shadow-sm border-line-2">
                  <Edit3 size={18} className="text-primary" />
                </div>
                <h3 className="text-lg font-semibold text-ink">Editor: {activePageData?.label}</h3>
              </div>
              {/* <Badge variant="accent" dot>Global Live Settings</Badge> */}
            </div>

            <div className="p-8">
              {activePageData?.type === "text" ? (
                <ContentEditor
                  activePage={activePage}
                  content={content}
                  setContent={setContent}
                />
              ) : activePageData?.type === "faq" ? (
                <FaqPanel />
              ) : supportBootLoading ? (
                <div className="flex flex-col items-center gap-2 py-16 text-ink-4">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />

                  <p className="text-sm">Loading organization settings…</p>
                </div>
              ) : supportError ? (
                <div className="flex flex-col items-center gap-3 py-16 text-center">
                  <AlertTriangle className="text-urgent opacity-60" size={32} />

                  <p className="text-sm text-ink-3">
                    {apiErrorMessage(supportLoadError, "Failed to load organization settings")}
                  </p>

                  <button
                    type="button"
                    onClick={() => refetchSupport()}
                    className="px-4 py-2 text-sm font-medium text-white rounded-xl bg-primary"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  {!hasSavedOrgSupport(supportRecord) && (
                    <p className="mb-4 text-sm text-ink-3">
                      No organization or support details are saved yet. The grey text in
                      each field is only an example.
                    </p>
                  )}
                  <OrgSettingsForm
                    orgSettings={orgSettings}
                    setOrgSettings={setOrgSettings}
                    disabled={isSaving}
                  />
                </>
              )}
              <div className="flex items-center justify-between p-4 mt-8 border rounded-lg bg-bg border-line-2">
                <div className="flex gap-4">
                  <button
                    type="button"
                    className="flex items-center gap-1.5 text-xs font-medium text-ink-4 hover:text-primary transition-colors"
                  >
                    <ExternalLink size={14} /> View Public View
                  </button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CMS;
