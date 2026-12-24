import { useState } from "react";
import { Accessibility, Check } from "lucide-react";
import { Button, Card, GoogleAddressInput } from "@/shared/components/ui";
import { useUpdateVehicleMutation, type Vehicle } from "@/redux/api/vehiclesMangeApi";
import { apiErrorMessage, toGeoJsonPosition } from "@/features/bookings/utils/helpers";
import { actionToast } from "@/shared/feedback/actionToast";
import { geocodeAddress } from "@/utils/geofenceEngine";
import { equipmentPayload } from "../utils/vehicleHelpers";
import { VehicleEquipmentFields } from "./VehicleEquipmentFields";

const toForm = (v: Vehicle) => ({
  wheelchairs: v.wheelchairCapacity == null ? "" : String(v.wheelchairCapacity),
  rampOrLift: v.rampOrLift ?? "",
  securement: v.hasSecurement == null ? "" : v.hasSecurement ? "yes" : "no",
});

/** What the vehicle can carry and where it starts its day; editable on any vehicle. */
export const VehicleEquipmentCard = ({ vehicle }: { vehicle: Vehicle }) => {
  const [form, setForm] = useState(() => toForm(vehicle));
  const [depot, setDepot] = useState(vehicle.depotAddress ?? "");
  const [depotCoords, setDepotCoords] = useState<[number, number] | null>(null);
  const [updateVehicle, { isLoading }] = useUpdateVehicleMutation();

  const save = async () => {
    const key = `vehicle-equipment:${vehicle._id}`;
    const address = depot.trim();
    try {
      const data: Partial<Vehicle> = equipmentPayload(form);
      if (address && address !== (vehicle.depotAddress ?? "")) {
        const point = depotCoords ?? (await geocodeAddress(address));
        if (!point) {
          actionToast({ key, ok: false, title: "Pick the depot address from the suggestions" });
          return;
        }
        data.depotAddress = address;
        data.depotLocation = toGeoJsonPosition(point);
      }
      await updateVehicle({ id: vehicle._id, data }).unwrap();
      actionToast({ key, ok: true, title: "Vehicle equipment and depot saved" });
    } catch (err) {
      actionToast({ key, ok: false, title: apiErrorMessage(err, "Failed to save the vehicle") });
    }
  };

  return (
    <Card className="relative z-10 !overflow-visible p-6">
      <h4 className="type-th mb-4 flex items-center gap-2">
        <Accessibility size={14} className="text-primary" /> Equipment & depot
      </h4>
      <VehicleEquipmentFields
        values={form}
        onChange={(key, value) => setForm((f) => ({ ...f, [key]: value }))}
      />
      <div className="mt-5">
        <p className="mb-2.5 ml-1 text-xs text-ink-4">
          Depot address (used for pull-out and pull-in times)
        </p>
        <GoogleAddressInput
          value={depot}
          onChange={(text) => {
            setDepot(text);
            setDepotCoords(null);
          }}
          onSelectCoords={setDepotCoords}
          placeholder="Where this vehicle starts its day"
          className="w-full h-12 px-4 rounded-xl bg-bg border-2 border-transparent focus:bg-white focus:border-primary/20 text-sm text-ink outline-none transition-colors"
        />
      </div>
      <Button
        variant="primary"
        icon={Check}
        className="mt-4 h-10 w-full"
        disabled={isLoading}
        onClick={() => void save()}
      >
        {isLoading ? "Saving…" : "Save"}
      </Button>
    </Card>
  );
};
