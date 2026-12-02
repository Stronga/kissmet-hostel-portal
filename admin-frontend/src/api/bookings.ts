import { apiRequest } from "./client";
import type { AvailabilityBed, Booking, BookingAgreementResponse, BookingPaymentSummary, BookingStatus, DataEnvelope, ListEnvelope, RateCard, Room, RoomRate } from "../types/api";

export async function listBookings(params: { limit: number; offset: number; search?: string; status?: string; queue?: string; academicSessionId?: string; leasePeriodId?: string }) {
  const query = new URLSearchParams({ limit: String(params.limit), offset: String(params.offset) });
  if (params.search) query.set("search", params.search);
  if (params.status && params.status !== "all") query.set("status", params.status);
  if (params.queue) query.set("queue", params.queue);
  if (params.academicSessionId && params.academicSessionId !== "all") query.set("academicSessionId", params.academicSessionId);
  if (params.leasePeriodId) query.set("leasePeriodId", params.leasePeriodId);
  const response = await apiRequest<ListEnvelope<Booking> & { counts?: Record<string, number> }>(`/admin/bookings?${query.toString()}`);
  return { bookings: response.data, pagination: response.pagination, counts: response.counts };
}

export async function getBooking(id: number) {
  const response = await apiRequest<DataEnvelope<Booking>>(`/admin/bookings/${id}`);
  return response.data;
}

export async function createBooking(input: { applicationId: number; roomId: number }) {
  const response = await apiRequest<DataEnvelope<Booking>>("/admin/bookings", {
    method: "POST",
    body: JSON.stringify(input)
  });
  return response.data;
}

export async function updateBookingStatus(id: number, status: BookingStatus) {
  const response = await apiRequest<DataEnvelope<Booking>>(`/admin/bookings/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
  return response.data;
}

export async function bookingPaymentSummary(id: number) {
  const response = await apiRequest<DataEnvelope<BookingPaymentSummary>>(`/admin/bookings/${id}/payment-summary`);
  return response.data;
}

export async function listAvailability(academicSessionId: number, residentId?: number) {
  const query = new URLSearchParams({ academicSessionId: String(academicSessionId) });
  if (residentId) query.set("residentId", String(residentId));
  const response = await apiRequest<DataEnvelope<AvailabilityBed[]>>(`/admin/availability?${query.toString()}`);
  return response.data;
}

export async function listRooms() {
  const response = await apiRequest<ListEnvelope<Room>>("/admin/rooms?limit=100&offset=0");
  return response.data;
}

export async function listRoomRates() {
  const response = await apiRequest<ListEnvelope<RoomRate>>("/admin/room-rates?limit=100&offset=0");
  return response.data;
}


export async function createBookingFromRateCard(input: {
  applicationId: number;
  roomId?: number | null;
  roomTypeId?: number | null;
  leasePeriodId: number;
  occupancyCapacity?: number;
  maintenanceFeeMinor?: number;
  agreedAmountMinor?: number;
  overrideReason?: string | null;
  startsOn?: string;
  endsOn?: string;
}) {
  const response = await apiRequest<DataEnvelope<BookingAgreementResponse>>("/admin/bookings/from-rate-card", {
    method: "POST",
    body: JSON.stringify(input)
  });
  return response.data;
}

export async function getBookingAgreement(id: number) {
  const response = await apiRequest<DataEnvelope<BookingAgreementResponse>>(`/admin/bookings/${id}/agreement`);
  return response.data;
}

export async function resolveActiveRateCard(leasePeriodId: number, occupancyCapacity: number) {
  const query = new URLSearchParams({
    leasePeriodId: String(leasePeriodId),
    occupancyCapacity: String(occupancyCapacity)
  });
  const response = await apiRequest<DataEnvelope<RateCard>>(`/admin/rate-cards/resolve?${query.toString()}`);
  return response.data;
}

export async function setBookingPaymentPolicy(id: number, input: {
  partialPaymentAuthorized: boolean;
  paymentRequirementType?: string | null;
  paymentFixedAmountMinor?: number | null;
  paymentPercentageBasisPoints?: number | null;
  reason: string;
}) {
  const response = await apiRequest<DataEnvelope<BookingAgreementResponse>>(`/admin/bookings/${id}/payment-policy`, {
    method: "PATCH",
    body: JSON.stringify(input)
  });
  return response.data;
}

export async function renewBooking(id: number, input: {
  roomId: number;
  leasePeriodId: number;
  occupancyCapacity?: number;
  maintenanceFeeMinor?: number;
  agreedAmountMinor?: number;
  overrideReason?: string;
  startsOn?: string;
  endsOn?: string;
  reason?: string;
}) {
  const response = await apiRequest<DataEnvelope<BookingAgreementResponse>>(`/admin/bookings/${id}/renew`, {
    method: "POST",
    body: JSON.stringify(input)
  });
  return response.data;
}

export async function extendBooking(id: number, input: {
  endsOn: string;
  totalAmountMinor?: number;
  maintenanceFeeMinor?: number | null;
  reason: string;
  extendAllocation?: boolean;
}) {
  const response = await apiRequest<DataEnvelope<BookingAgreementResponse>>(`/admin/bookings/${id}/extend`, {
    method: "POST",
    body: JSON.stringify(input)
  });
  return response.data;
}
