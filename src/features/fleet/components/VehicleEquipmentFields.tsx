export type EquipmentKey = "wheelchairs" | "rampOrLift" | "securement";

const FIELD =
  "w-full h-12 px-4 rounded-xl bg-bg border-2 border-transparent focus:bg-white focus:border-primary/20 text-sm text-ink outline-none transition-colors";

/** Wheelchair places, ramp / lift and securement: used when matching riders to vehicles. */
export const VehicleEquipmentFields = ({
  values,
  onChange,
}: {
  values: Record<EquipmentKey, string>;
  onChange: (key: EquipmentKey, value: string) => void;
}) => (
  <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
    <label className="block text-xs text-ink-4">
      <span className="mb-2.5 ml-1 block">Wheelchair places</span>
      <input
        className={FIELD}
        type="number"
        min={0}
        max={20}
        step={1}
        placeholder="0"
        value={values.wheelchairs}
        onChange={(e) => onChange("wheelchairs", e.target.value)}
      />
    </label>
    <label className="block text-xs text-ink-4">
      <span className="mb-2.5 ml-1 block">Ramp or lift</span>
      <select
        className={FIELD}
        value={values.rampOrLift}
        onChange={(e) => onChange("rampOrLift", e.target.value)}
      >
        <option value="">Not recorded</option>
        <option value="none">None</option>
        <option value="ramp">Ramp</option>
        <option value="lift">Lift</option>
      </select>
    </label>
    <label className="block text-xs text-ink-4">
      <span className="mb-2.5 ml-1 block">Wheelchair securement</span>
      <select
        className={FIELD}
        value={values.securement}
        onChange={(e) => onChange("securement", e.target.value)}
      >
        <option value="">Not recorded</option>
        <option value="yes">Fitted</option>
        <option value="no">Not fitted</option>
      </select>
    </label>
  </div>
);
