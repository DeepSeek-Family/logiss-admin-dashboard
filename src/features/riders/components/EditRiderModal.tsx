import React, { useMemo, useState } from "react";
import { X, User, Check, Shield } from "lucide-react";
import { Button, UsDateInput } from "@/shared/components/ui";
import { useGetCountyNamesQuery } from "@/redux/api/coverageApi";
import { useUpdateRiderMutation } from "@/redux/api/ridersApi";

interface EditRiderModalProps {
  rider: any;
  onClose: () => void;
  /** Called after the backend saved the change. */
  onSave: () => void;
}

const ymdOf = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

const todayYmd = () => new Date().toISOString().slice(0, 10);

/**
 * QA-01/02 (Rev4): this screen used to keep changes in the browser only and
 * show "saved". It now saves to PATCH /user-management/:id; the Funding Source
 * is chosen from the list, and the backend runs the approved-list check.
 * Email is the rider's sign-in and is not edited here.
 */
export const EditRiderModal: React.FC<EditRiderModalProps> = ({ rider, onClose, onSave }) => {
  const initial = useMemo(
    () => ({
      firstName: rider?.firstName || "",
      middleName: rider?.middleName || "",
      lastName: rider?.lastName || "",
      phone: rider?.contact || rider?.phone || "",
      dateOfBirth: ymdOf(rider?.dateOfBirth),
      county: rider?.countyId || "",
      authorizationId: rider?.authorizationId || rider?.authId || "",
    }),
    [rider],
  );
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [updateRider, { isLoading }] = useUpdateRiderMutation();
  const { data: countyNamesResponse } = useGetCountyNamesQuery();
  const countyOptions = useMemo(() => {
    const list = (countyNamesResponse?.data || []).filter((c) =>
      /^[a-f\d]{24}$/i.test(String(c._id)),
    );
    // Keep the rider's current Funding Source selectable even if inactive.
    return list.filter((c) => c.isActive !== false || String(c._id) === initial.county);
  }, [countyNamesResponse, initial.county]);

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (error) setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError("First and last name are required.");
      return;
    }
    if (!form.dateOfBirth) {
      setError("Date of birth is required.");
      return;
    }
    // Send only what changed.
    const body: Record<string, string> = {};
    if (form.firstName.trim() !== initial.firstName) body.firstName = form.firstName.trim();
    if (form.middleName.trim() !== initial.middleName) body.middleName = form.middleName.trim();
    if (form.lastName.trim() !== initial.lastName) body.lastName = form.lastName.trim();
    if (form.phone.trim() !== initial.phone) body.contact = form.phone.trim();
    if (form.dateOfBirth !== initial.dateOfBirth) body.dateOfBirth = form.dateOfBirth;
    if (form.county !== initial.county) body.county = form.county;
    if (form.authorizationId.trim() !== initial.authorizationId)
      body.authorizationID = form.authorizationId.trim();
    if (!Object.keys(body).length) {
      onClose();
      return;
    }
    try {
      await updateRider({ id: rider.id || rider._id, ...body }).unwrap();
      onSave();
    } catch (err: any) {
      setError(err?.data?.message || err?.message || "Could not save the rider profile.");
    }
  };

  const inputClass =
    "w-full px-3.5 py-2 text-sm bg-bg/50 border border-line-2 rounded-xl text-ink outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors";
  const labelClass = "block text-xs font-semibold text-ink-3 mb-1.5";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        className="bg-white rounded-2xl border border-line-2 shadow-lg w-full max-w-xl overflow-hidden   duration-200 my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line-2 bg-white sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <User size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-ink">Edit Rider Profile</h3>
              <p className="text-xs text-ink-4">Update information for {rider?.name || "rider"}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-4 hover:bg-bg hover:text-ink transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* General Information */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
              <User size={13} className="text-primary" /> Personal Information
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass} htmlFor="edit-rider-first">First Name *</label>
                <input
                  id="edit-rider-first"
                  type="text"
                  required
                  value={form.firstName}
                  onChange={(e) => handleChange("firstName", e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="edit-rider-last">Last Name *</label>
                <input
                  id="edit-rider-last"
                  type="text"
                  required
                  value={form.lastName}
                  onChange={(e) => handleChange("lastName", e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="edit-rider-middle">Middle Name</label>
                <input
                  id="edit-rider-middle"
                  type="text"
                  value={form.middleName}
                  onChange={(e) => handleChange("middleName", e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="edit-rider-dob">Date of Birth *</label>
                <UsDateInput
                  id="edit-rider-dob"
                  max={todayYmd()}
                  className={inputClass}
                  value={form.dateOfBirth}
                  onChange={(v) => handleChange("dateOfBirth", v)}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="edit-rider-phone">Phone Number *</label>
                <input
                  id="edit-rider-phone"
                  type="text"
                  required
                  value={form.phone}
                  onChange={(e) => handleChange("phone", e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="edit-rider-email">Email Address</label>
                <input
                  id="edit-rider-email"
                  type="email"
                  value={rider?.email || ""}
                  disabled
                  className={`${inputClass} opacity-70 cursor-not-allowed`}
                />
                <p className="text-xs text-ink-4 mt-1">Sign-in email; not changed here.</p>
              </div>
            </div>
          </div>

          {/* Program & Authorization */}
          <div className="space-y-4 pt-4 border-t border-line-2">
            <h4 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-1.5">
              <Shield size={13} className="text-primary" /> Program & Authorization
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass} htmlFor="edit-rider-county">Funding Source / Payer</label>
                <select
                  id="edit-rider-county"
                  value={form.county}
                  onChange={(e) => handleChange("county", e.target.value)}
                  className={`${inputClass} cursor-pointer`}
                >
                  <option value="">None (private pay)</option>
                  {countyOptions.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name || "Unnamed funding source"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="edit-rider-auth">Authorization ID</label>
                <input
                  id="edit-rider-auth"
                  type="text"
                  placeholder="e.g. AUTH-CHEST-9912"
                  value={form.authorizationId}
                  onChange={(e) => handleChange("authorizationId", e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <p className="text-xs text-ink-4">
              Changing the Funding Source, Authorization ID, last name or date of birth checks the
              approved passenger list and links the matching record. Trip and payment history stay.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-urgent/30 bg-urgent/5 px-3.5 py-2.5 text-sm text-urgent">
              {error}
            </div>
          )}

          {/* Modal Footer */}
          <div className="pt-4 border-t border-line-2 flex items-center justify-end gap-3 sticky bottom-0 bg-white">
            <Button type="button" variant="outline" onClick={onClose} className="h-10 text-sm">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              icon={Check}
              className="h-10 text-sm px-5"
              disabled={isLoading}
            >
              {isLoading ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
