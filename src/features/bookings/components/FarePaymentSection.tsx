import { DollarSign, Loader2 } from "lucide-react";
import { Badge, Button, Card } from "@/shared/components/ui";
import type { ICalculatedBookingPrice } from "@/redux/api/bookingApi";
import { money } from "@/utils/helpers";
import { toMoney } from "../utils/helpers";

/**
 * Step 8 of the manual booking form. Shown to admins, and to dispatchers only
 * when the admin grants the "/bookings/fare-payment" route. Without it the
 * form skips this step and the server prices the trip when it is created.
 */

const MILEAGE_SOURCE_LABELS: Record<string, string> = {
  straight_line: "straight line",
  calculated_route: "calculated route",
  actual_gps: "actual GPS",
};

const formatMiles = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? `${Number(n.toFixed(2))} mi` : "—";
};

const formatPriceMethodLabel = (method?: string) =>
  String(method || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase()) || "Pricing";

export interface FarePaymentSectionProps {
  calculatedPrice: ICalculatedBookingPrice | null;
  canCalculatePrice: boolean;
  isCalculatingPrice: boolean;
  priceBlockers: string[];
  onShowPrice: () => void;
  selectedCountyLabel: string;
  passengerCopay: number;
  payerCharge: number;
  totalPrice: number;
  companionFee: number;
  companionCount: number;
  /** Number of recurring service dates (0 for a one-off booking). */
  recurringCount: number;
  priceAgreed: boolean;
  onPriceAgreedChange: (agreed: boolean) => void;
}

export const FarePaymentSection = ({
  calculatedPrice,
  canCalculatePrice,
  isCalculatingPrice,
  priceBlockers,
  onShowPrice,
  selectedCountyLabel,
  passengerCopay,
  payerCharge,
  totalPrice,
  companionFee,
  companionCount,
  recurringCount,
  priceAgreed,
  onPriceAgreedChange,
}: FarePaymentSectionProps) => {
  const quoteLegs = calculatedPrice?.legs ?? [];

  return (
    <Card className="p-6 border-line-2 bg-bg/20 shadow-none">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-1 h-3.5 bg-primary rounded-full" />
        <DollarSign size={16} className="text-primary/80" />
        <h3 className="text-xs font-medium text-ink">8. Fare & Payment</h3>
      </div>
      {!calculatedPrice ? (
        <div className="py-6 flex flex-col items-center gap-3 text-center">
          <p className="text-xs text-ink-4 max-w-sm">
            Calculate fare from pickup, dropoff, county contract, and mobility before dispatch.
          </p>
          <Button
            type="button"
            variant="primary"
            disabled={!canCalculatePrice || isCalculatingPrice}
            onClick={onShowPrice}
            icon={isCalculatingPrice ? Loader2 : DollarSign}
            className="min-w-[160px]"
          >
            {isCalculatingPrice ? "Calculating..." : "Show Price"}
          </Button>
          {!canCalculatePrice && (
            <p className="text-xs font-medium text-ink-3">
              Still needed: {priceBlockers.join(", ")}.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-ink-3">
              {[selectedCountyLabel, formatPriceMethodLabel(calculatedPrice.priceMethod)]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <Badge variant="bg" className="text-xs capitalize border border-line-2">
              {calculatedPrice.zone} zone
            </Badge>
          </div>

          {/* The three fare lines: copay, funding source charge, total */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-line-2">
              <p className="text-xs font-semibold text-ink-3 uppercase tracking-wide">
                Passenger Copay
              </p>
              <p className="text-xs text-ink-4 mt-0.5">Paid by the rider</p>
              <p className="text-2xl font-semibold text-ink mt-2">{money(passengerCopay)}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-primary/20 ring-1 ring-primary/10">
              <p className="text-xs font-semibold text-primary uppercase tracking-wide">
                Funding Source Charge
              </p>
              <p className="text-xs text-ink-4 mt-0.5">Paid by {selectedCountyLabel}</p>
              <p className="text-2xl font-semibold text-primary mt-2">{money(payerCharge)}</p>
            </div>
          </div>

          <div className="bg-white px-4 py-3 rounded-2xl border border-ink/15 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink uppercase tracking-wide">Total</p>
              <p className="text-xs text-ink-4 mt-0.5">
                Funding source charge {money(payerCharge)} + passenger copay{" "}
                {money(passengerCopay)}
              </p>
            </div>
            <p className="text-2xl font-semibold text-ink">{money(totalPrice)}</p>
          </div>

          <div className="rounded-2xl border border-line-2 bg-white px-4 py-3 text-xs space-y-2">
            <div className="flex justify-between gap-3">
              <span className="text-ink-4">Billing miles</span>
              <span className="font-medium text-ink">
                {formatMiles(calculatedPrice.billingMileage ?? calculatedPrice.milesPrice)}
                {calculatedPrice.billingMileageSource
                  ? ` · ${
                      MILEAGE_SOURCE_LABELS[calculatedPrice.billingMileageSource] ||
                      formatPriceMethodLabel(calculatedPrice.billingMileageSource)
                    }`
                  : ""}
              </span>
            </div>
            {quoteLegs.length > 1 &&
              quoteLegs.map((leg, idx) => (
                <div key={`${leg.leg}-${idx}`} className="flex justify-between gap-3">
                  <span className="text-ink-4 capitalize">
                    {leg.leg || `Leg ${idx + 1}`} · {leg.zone} · {formatMiles(leg.billingMileage)}
                  </span>
                  <span className="font-medium text-ink">
                    {money(toMoney(leg.fundingSourceCharge))} +{" "}
                    {money(toMoney(leg.passengerCoPay))} copay
                  </span>
                </div>
              ))}
            {companionFee > 0 && (
              <div className="flex justify-between gap-3">
                <span className="text-ink-4">
                  Companion fee ({companionCount}) · in funding source charge
                </span>
                <span className="font-medium text-ink">{money(companionFee)}</span>
              </div>
            )}
          </div>

          {recurringCount > 0 && (
            <div className="bg-primary/5 border border-primary/20 p-4 rounded-2xl space-y-1">
              <p className="text-xs font-medium text-primary">
                Recurring totals ({recurringCount} days)
              </p>
              <div className="flex justify-between text-sm">
                <span className="text-ink-3">Passenger Copay</span>
                <span className="font-semibold text-ink">
                  {money(passengerCopay * recurringCount)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-3">Funding Source Charge</span>
                <span className="font-semibold text-primary">
                  {money(payerCharge * recurringCount)}
                </span>
              </div>
              <div className="flex justify-between text-sm border-t border-primary/10 pt-1">
                <span className="font-medium text-ink">Total</span>
                <span className="font-semibold text-ink">
                  {money(totalPrice * recurringCount)}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isCalculatingPrice}
              onClick={onShowPrice}
            >
              Recalculate
            </Button>
            <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-[200px]">
              <input
                type="checkbox"
                checked={priceAgreed}
                onChange={(e) => onPriceAgreedChange(e.target.checked)}
                className="rounded border-line-2 text-primary focus:ring-primary/20"
              />
              <span className="text-xs font-semibold text-ink-3">
                I agree with this quoted price
              </span>
            </label>
          </div>
        </div>
      )}
    </Card>
  );
};
