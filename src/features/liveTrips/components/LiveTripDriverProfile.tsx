import React from "react";
import { X, Phone, Mail, AlertTriangle, MessageSquare, Truck } from "lucide-react";
import { Avatar, Badge, Button } from "@/shared/components/ui";
import { orDash } from "../utils/liveTrips";
import { tripVehicleDisplay, tripVehicleLine } from "@/features/bookings/utils/helpers";

interface LiveTripDriverProfileProps {
  profile: any;
  onClose: () => void;
}

export const LiveTripDriverProfile: React.FC<LiveTripDriverProfileProps> = ({
  profile,
  onClose,
}) => {
  if (!profile) return null;

  return (
    <div className="fixed inset-0 z-[300] flex justify-end">
      <div
        className="absolute inset-0 bg-ink/20 backdrop-blur-sm   duration-300"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md bg-white h-full shadow-lg border-l border-line-2 flex flex-col   duration-300">
        <div className="px-6 py-5 border-b border-line-2 flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Driver Profile</h3>
          <button onClick={onClose} className="p-2 hover:bg-bg rounded-xl text-ink-4">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          <div className="flex flex-col items-center text-center">
            <Avatar
              initials={profile.initials}
              size="lg"
              className="ring-4 ring-bg shadow-md mb-4"
            />
            <h4 className="text-xl font-semibold text-ink leading-tight">{profile.name}</h4>
            <div className="flex items-center gap-2 mt-2">
              <span className="text-xs text-ink-4">{profile.id}</span>
              {profile.onDuty ? (
                <Badge variant="accent" dot>
                  On Duty
                </Badge>
              ) : (
                <Badge variant="neutral">Off Duty</Badge>
              )}
            </div>
          </div>

          <section className="space-y-3">
            <h5 className="type-th px-1">Current Vehicle</h5>
            <div className="p-4 bg-primary-tint/10 rounded-2xl border border-primary/10 flex items-center gap-4">
              <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-primary shadow-sm">
                <Truck size={18} />
              </div>
              {(() => {
                // QA 2026-12-22 (C): the driver's real vehicle, or say there is none.
                const v = tripVehicleDisplay(null, profile);
                return v.state === "assigned" ? (
                  <div>
                    <p className="text-sm font-medium text-ink">{tripVehicleLine(v, ["label", "type"])}</p>
                    {v.plate && <p className="text-xs text-primary">{v.plate}</p>}
                  </div>
                ) : (
                  <p className="text-sm text-ink-4">{v.label}</p>
                );
              })()}
            </div>
          </section>

          <section className="space-y-3">
            <h5 className="type-th px-1">Contact Details</h5>
            <div className="space-y-2">
              <div className="flex items-center gap-3 p-3 bg-bg rounded-xl border border-line-2">
                <Phone size={14} className="text-ink-4" />
                <span className="text-sm font-medium text-ink">
                  {orDash(profile.phone)}
                </span>
              </div>
              <div className="flex items-center gap-3 p-3 bg-bg rounded-xl border border-line-2">
                <Mail size={14} className="text-ink-4" />
                <span className="text-sm font-medium text-ink truncate">
                  {orDash(profile.email)}
                </span>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h5 className="type-th px-1">Emergency Contact</h5>
            <div className="flex items-center gap-3 p-3 bg-bg rounded-xl border border-line-2">
              <div className="w-8 h-8 bg-urgent-light text-urgent rounded-lg flex items-center justify-center shrink-0">
                <AlertTriangle size={14} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-ink truncate">
                    {orDash(profile.emergencyContact?.name)}
                  </p>
                  <span className="text-xs text-ink-4 uppercase">
                    {orDash(profile.emergencyContact?.relation)}
                  </span>
                </div>
                <p className="text-xs font-medium text-primary">
                  {orDash(profile.emergencyContact?.phone)}
                </p>
              </div>
            </div>
          </section>
        </div>
        <div className="p-6 border-t border-line-2 flex gap-3 bg-bg/30">
          <Button variant="primary" className="flex-1" icon={Phone}>
            Call Driver
          </Button>
          <Button variant="outline" className="flex-1" icon={MessageSquare}>
            Message
          </Button>
        </div>
      </div>
    </div>
  );
};
