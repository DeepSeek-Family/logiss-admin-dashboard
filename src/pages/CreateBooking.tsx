import React from "react";
import { BookingForm } from "@/features/bookings";

export default function CreateBooking({ role }: { role?: string | null }) {
  return <BookingForm role={role} />;
}
