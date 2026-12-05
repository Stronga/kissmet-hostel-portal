import { render, screen, waitFor } from "@testing-library/react";
import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../auth/AuthContext";
import { BookingsPage } from "./BookingsPage";

const manager = { id: 1, userType: "staff", displayName: "Manager", email: "m@test", role: "manager", staffId: 1, residentId: null, sessionId: 1 };
const maintenance = { ...manager, role: "maintenance" };
const institution = { id: 1, code: "ug", name: "University of Ghana", status: "active" };
const session = { id: 1, code: "2026", name: "2026/2027", status: "active" };
const resident = { id: 7, user_id: 20, institution_id: 1, resident_code: "KSM-RES-0007", student_id: "UG-100", first_name: "Ama", last_name: "Mensah", gender: "female", status: "applicant" };
const approvedApp = { id: 11, resident_id: 7, academic_session_id: 1, application_number: "KSM-APP-0011", status: "approved" };
const submittedApp = { ...approvedApp, id: 12, application_number: "KSM-APP-0012", status: "submitted" };
const room = { id: 2, room_code: "A1", room_name: "Aster", capacity: 2, gender_policy: "female", status: "available" };
const rate = { id: 5, room_id: 2, academic_session_id: 1, rate_code: "A1-2026", amount_minor: 250000, currency: "GHS", status: "active" };
const leasePeriod = { id: 3, kind: "short_term", code: "ST", name: "Short-Term Jan–Mar 2027", starts_on: "2027-01-01", ends_on: "2027-03-31", status: "active", academic_session_id: null, notes: null };
const booking = { id: 21, resident_id: 7, academic_session_id: 1, application_id: 11, booking_number: "KSM-BKG-0021", status: "pending", total_amount_minor: 250000, currency: "GHS", priced_room_id: 2, priced_room_rate_id: 5, created_at: "2026-08-28T03:37:35.599Z", payment_attention_required: 0, partial_payment_authorized: 0, payment_requirement_type: "full" };
const flexibleBooking = { id: 22, resident_id: 7, academic_session_id: null, application_id: 11, booking_number: "KSM-BKG-0022", status: "pending", total_amount_minor: 350000, currency: "GHS", priced_room_id: 2, priced_room_rate_id: null, lease_period_id: 3, lease_kind: "short_term", starts_on: "2027-01-01", ends_on: "2027-03-31", maintenance_fee_minor: 15000, created_at: "2026-08-28T03:37:35.599Z", payment_attention_required: 0, partial_payment_authorized: 0, payment_requirement_type: "full" };
const partialBooking = { ...flexibleBooking, id: 23, booking_number: "KSM-BKG-0023", partial_payment_authorized: 1, payment_requirement_type: "fixed", payment_fixed_amount_minor: 150000 };
const eligibleSummary = { bookingId: 21, bookingTotalMinor: 250000, verifiedPaidMinor: 250000, balanceMinor: 0, requiredConfirmationAmountMinor: 250000, remainingToConfirmationMinor: 0, confirmationRequirementMet: true, bookingStatus: "pending", paymentAttentionRequired: false };
const insufficientSummary = { ...eligibleSummary, verifiedPaidMinor: 50000, balanceMinor: 200000, remainingToConfirmationMinor: 200000, confirmationRequirementMet: false };

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

function list(data: unknown) {
  return json({ ok: true, data, pagination: { limit: 25, offset: 0 } });
}

function renderBookings(options: { role?: "manager" | "maintenance"; residentGender?: string | null; bookings?: unknown[]; applications?: unknown[]; paymentSummary?: unknown; patchFails?: boolean; createFails?: boolean } = {}) {
  localStorage.setItem("kissmet_admin_token", "token");
  const rows = options.bookings ?? [booking];
  const apps = options.applications ?? [approvedApp, submittedApp];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/auth/me")) return json({ user: options.role === "maintenance" ? maintenance : manager });
    if (url.includes("/admin/bookings?")) return list(rows);
    if (url.endsWith("/admin/bookings/21")) return json({ ok: true, data: rows[0] ?? booking });
    if (url.endsWith("/admin/bookings/21/payment-summary")) return json({ ok: true, data: options.paymentSummary ?? eligibleSummary });
    if (url.endsWith("/admin/bookings/21/status") && init?.method === "PATCH") return options.patchFails ? json({ error: { message: "Payment confirmation requirement not satisfied" } }, 400) : json({ ok: true, data: { ...booking, status: "confirmed" } });
    if (url.endsWith("/admin/bookings") && init?.method === "POST") return options.createFails ? json({ error: { message: "Duplicate active booking" } }, 409) : json({ ok: true, data: { ...booking, id: 22, booking_number: "KSM-BKG-0022" } }, 201);
    if (url.includes("/admin/applications?")) return list(apps);
    if (url.endsWith("/admin/applications/11")) return json({ ok: true, data: approvedApp });
    if (url.endsWith("/admin/residents/7")) return json({ ok: true, data: "residentGender" in options ? { ...resident, gender: options.residentGender } : resident });
    if (url.includes("/admin/institutions")) return list([institution]);
    if (url.includes("/admin/academic-sessions")) return list([session]);
    if (url.includes("/admin/rooms")) return list([room]);
    if (url.includes("/admin/room-rates")) return list([rate]);
    if (url.includes("/admin/lease-periods")) return list([leasePeriod]);
    if (url.endsWith("/admin/bookings/21/agreement")) return json({
      ok: true,
      data: {
        booking: rows[0] ?? booking,
        agreement: { pricing_path: "legacy_room_rate", lease_kind: null, academic_session_id: 1, agreed_accommodation_amount_minor: 250000, maintenance_fee_minor: null },
        financial: { agreed_accommodation_amount_minor: 250000, maintenance_fee_minor: null, total_obligation_minor: 250000, verified_paid_minor: 250000, balance_minor: 0, currency: "GHS" },
        request: { application_id: 11, requested_lease_kind: "academic_calendar", requested_lease_period_id: null, requested_academic_session_id: 1, application_number: "KSM-APP-0011" }
      }
    });
    if (url.endsWith("/admin/bookings/22")) return json({ ok: true, data: flexibleBooking });
    if (url.endsWith("/admin/bookings/22/payment-summary")) return json({ ok: true, data: { ...eligibleSummary, bookingId: 22, bookingTotalMinor: 350000, verifiedPaidMinor: 0, balanceMinor: 350000, confirmationRequirementMet: false } });
    if (url.endsWith("/admin/bookings/22/agreement")) return json({
      ok: true,
      data: {
        booking: flexibleBooking,
        agreement: { pricing_path: "lease_rate_card", lease_kind: "short_term", academic_session_id: null, agreed_accommodation_amount_minor: 350000, maintenance_fee_minor: 15000, lease_period_id: 3 },
        financial: { agreed_accommodation_amount_minor: 350000, maintenance_fee_minor: 15000, total_obligation_minor: 365000, verified_paid_minor: 0, balance_minor: 365000, currency: "GHS" },
        request: { application_id: 11, requested_lease_kind: "short_term", requested_lease_period_id: 3, requested_academic_session_id: null, application_number: "KSM-APP-0011" }
      }
    });
    if (url.endsWith("/admin/bookings/23")) return json({ ok: true, data: partialBooking });
    if (url.endsWith("/admin/bookings/23/payment-summary")) return json({ ok: true, data: { ...eligibleSummary, bookingId: 23, bookingTotalMinor: 350000, maintenanceFeeMinor: 15000, agreementObligationMinor: 365000, verifiedPaidMinor: 0, balanceMinor: 365000, confirmationRequirementMet: false, partialPaymentAuthorized: true, paymentRequirementType: "fixed", paymentFixedAmountMinor: 150000 } });
    if (url.endsWith("/admin/bookings/23/agreement")) return json({
      ok: true,
      data: {
        booking: partialBooking,
        agreement: { pricing_path: "lease_rate_card", lease_kind: "short_term", academic_session_id: null, agreed_accommodation_amount_minor: 350000, maintenance_fee_minor: 15000, lease_period_id: 3, partial_payment_authorized: 1, payment_requirement_type: "fixed", payment_fixed_amount_minor: 150000 },
        financial: { agreed_accommodation_amount_minor: 350000, maintenance_fee_minor: 15000, total_obligation_minor: 365000, verified_paid_minor: 0, balance_minor: 365000, currency: "GHS" },
        request: null
      }
    });
    if (url.endsWith("/admin/bookings/23/payment-policy") && init?.method === "PATCH") {
      return json({
        ok: true,
        data: {
          booking: { ...partialBooking, partial_payment_authorized: 0, payment_requirement_type: "full", payment_fixed_amount_minor: null },
          agreement: { partial_payment_authorized: 0, payment_requirement_type: "full", agreed_accommodation_amount_minor: 350000, maintenance_fee_minor: 15000 },
          financial: { agreed_accommodation_amount_minor: 350000, maintenance_fee_minor: 15000, total_obligation_minor: 365000, verified_paid_minor: 0, balance_minor: 365000, currency: "GHS" },
          request: null
        }
      });
    }
    if (url.includes("/admin/availability")) return json({ ok: true, data: [{ room_id: 2, room_code: "A1", room_name: "Aster", capacity: 2, gender_policy: "female", bed_id: 9, bed_code: "A1-A", label: "A", amount_minor: 250000, currency: "GHS" }] });
    if (url.endsWith("/admin/bookings/22/renew") && init?.method === "POST") {
      return json({
        ok: true,
        data: {
          booking: { ...flexibleBooking, id: 30, booking_number: "KSM-BKG-0030", prior_booking_id: 22, lease_period_id: 3, starts_on: "2027-04-01", ends_on: "2027-06-30", partial_payment_authorized: 0, payment_requirement_type: "full", application_id: null },
          agreement: { prior_booking_id: 22, partial_payment_authorized: 0, payment_requirement_type: "full", agreed_accommodation_amount_minor: 360000, maintenance_fee_minor: 0 },
          financial: { agreed_accommodation_amount_minor: 360000, maintenance_fee_minor: 0, total_obligation_minor: 360000, verified_paid_minor: 0, balance_minor: 360000, currency: "GHS" },
          request: null
        }
      }, 201);
    }
    if (url.endsWith("/admin/bookings/22/extend") && init?.method === "POST") {
      return json({
        ok: true,
        data: {
          booking: { ...flexibleBooking, ends_on: "2027-04-30", total_amount_minor: 400000 },
          agreement: { ends_on: "2027-04-30", agreed_accommodation_amount_minor: 400000, maintenance_fee_minor: 15000 },
          financial: { agreed_accommodation_amount_minor: 400000, maintenance_fee_minor: 15000, total_obligation_minor: 415000, verified_paid_minor: 0, balance_minor: 415000, currency: "GHS" },
          request: null
        }
      });
    }
    if (url.endsWith("/admin/bookings/30")) return json({ ok: true, data: { ...flexibleBooking, id: 30, booking_number: "KSM-BKG-0030", prior_booking_id: 22, application_id: null } });
    if (url.endsWith("/admin/bookings/30/payment-summary")) return json({ ok: true, data: { ...eligibleSummary, bookingId: 30, bookingTotalMinor: 360000, verifiedPaidMinor: 0, balanceMinor: 360000, confirmationRequirementMet: false } });
    if (url.endsWith("/admin/bookings/30/agreement")) return json({
      ok: true,
      data: {
        booking: { ...flexibleBooking, id: 30, booking_number: "KSM-BKG-0030", prior_booking_id: 22, application_id: null },
        agreement: { prior_booking_id: 22, partial_payment_authorized: 0, agreed_accommodation_amount_minor: 360000, maintenance_fee_minor: 0 },
        financial: { agreed_accommodation_amount_minor: 360000, maintenance_fee_minor: 0, total_obligation_minor: 360000, verified_paid_minor: 0, balance_minor: 360000, currency: "GHS" },
        request: null
      }
    });
    return new Response(null, { status: 404 });
  });
  render(<MemoryRouter><AuthProvider><BookingsPage /></AuthProvider></MemoryRouter>);
}

async function openDetail() {
  await userEvent.click(await screen.findByRole("button", { name: "View" }));
  return screen.findByText("Booking Details");
}

describe("BookingsPage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders bookings with formatted dates and captured currency amount", async () => {
    renderBookings();
    expect(await screen.findByRole("heading", { name: "Bookings" })).toBeInTheDocument();
    expect(await screen.findByText("KSM-BKG-0021")).toBeInTheDocument();
    expect(screen.getByText("GHS 2,500.00")).toBeInTheDocument();
    expect(screen.getByText("28 Aug 2026, 3:37 AM")).toBeInTheDocument();
    expect(screen.queryByText("2026-08-28T03:37:35.599Z")).not.toBeInTheDocument();
  });

  it("opens booking detail with payment summary and pricing basis", async () => {
    renderBookings();
    await openDetail();
    expect(screen.getByText(/A1 - Aster/)).toBeInTheDocument();
    expect(screen.getByText("A1-2026")).toBeInTheDocument();
    expect(screen.getByText("Agreement / financial basis")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab",{name:"Payments"}));
    expect(screen.getByText("Eligible to confirm")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab",{name:"Allocation"}));
    expect(screen.getByText("Booking confirmation required")).toBeInTheDocument();
  });

  it("creates a booking from an approved application without generating booking number in frontend", async () => {
    renderBookings();
    await userEvent.click(await screen.findByRole("button", { name: /create booking/i }));
    expect(screen.queryByText("KSM-APP-0012")).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Approved application"), "11");
    await waitFor(() => expect(screen.getAllByText(/GHS 2,500.00/).length).toBeGreaterThan(1));
    await userEvent.selectOptions(screen.getByLabelText("Eligible room with active rate"), "2");
    await userEvent.click(screen.getAllByRole("button", { name: "Create Booking" }).at(-1)!);
    await waitFor(() => {
      const post = vi.mocked(globalThis.fetch).mock.calls.find(([url, init]) => String(url).endsWith("/admin/bookings") && init?.method === "POST");
      expect(post).toBeTruthy();
      expect(String(post?.[1]?.body)).not.toContain("booking_number");
      expect(String(post?.[1]?.body)).not.toContain("KSM-BKG");
    });
  });

  it("does not present confirm when payment threshold is insufficient", async () => {
    renderBookings({ paymentSummary: insufficientSummary });
    await openDetail();
    await userEvent.click(screen.getByRole("tab",{name:"Payments"}));
    expect(screen.getByText("No")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
  });

  it("confirms an eligible pending booking without creating an allocation", async () => {
    renderBookings();
    await openDetail();
    await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
    expect(screen.getByText("Payment requirements must be satisfied. Confirming the booking does not allocate a bed automatically.")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Confirm" }).at(-1)!);
    await waitFor(() => expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).endsWith("/admin/bookings/21/status"))).toBe(true));
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes("/admin/allocations"))).toBe(false);
  });

  it("shows confirmation failure", async () => {
    renderBookings({ patchFails: true });
    await openDetail();
    await userEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
    await userEvent.click(screen.getAllByRole("button", { name: "Confirm" }).at(-1)!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Payment confirmation requirement not satisfied");
  });

  it("shows payment attention", async () => {
    renderBookings({ bookings: [{ ...booking, payment_attention_required: 1, payment_attention_reason: "Refund reduced verified payments below confirmation threshold" }], paymentSummary: { ...eligibleSummary, paymentAttentionRequired: true } });
    await openDetail();
    expect(screen.getByText(/Payment attention required: Refund reduced/)).toBeInTheDocument();
  });

  it("hides write actions for maintenance role", async () => {
    renderBookings({ role: "maintenance" });
    await screen.findByText("KSM-BKG-0021");
    expect(screen.queryByRole("button", { name: /create booking/i })).not.toBeInTheDocument();
    await openDetail();
    expect(screen.getByText(/cannot change booking status/i)).toBeInTheDocument();
  });

  it("hides invalid transitions for completed bookings", async () => {
    renderBookings({ bookings: [{ ...booking, status: "completed" }] });
    await openDetail();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
  });

  it("shows API and creation errors", async () => {
    renderBookings({ createFails: true });
    await userEvent.click(await screen.findByRole("button", { name: /create booking/i }));
    await userEvent.selectOptions(screen.getByLabelText("Approved application"), "11");
    await userEvent.selectOptions(await screen.findByLabelText("Eligible room with active rate"), "2");
    await userEvent.click(screen.getAllByRole("button", { name: "Create Booking" }).at(-1)!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Duplicate active booking");
  });

  it("shows no eligible approved applications", async () => {
    renderBookings({ applications: [submittedApp] });
    await userEvent.click(await screen.findByRole("button", { name: /create booking/i }));
    expect(within(screen.getByLabelText("Approved application")).queryByText("KSM-APP-0011")).not.toBeInTheDocument();
    expect(screen.getByText("No approved applications are currently eligible for booking creation.")).toBeInTheDocument();
  });


  it("shows short-term agreement badge, dates, maintenance, verified paid and balance", async () => {
    renderBookings({ bookings: [flexibleBooking] });
    expect(await screen.findByText("Short-Term")).toBeInTheDocument();
    expect(screen.getByText("Not applicable")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    expect((await screen.findAllByText("SHORT-TERM")).length).toBeGreaterThan(0);
    expect(screen.getByText("Short-Term Jan–Mar 2027")).toBeInTheDocument();
    expect(screen.getByText("2027-01-01 → 2027-03-31")).toBeInTheDocument();
    expect(screen.getByText("Lease rate card (snapshot)")).toBeInTheDocument();
    expect(screen.getAllByText("GHS 3,500.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("GHS 150.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("GHS 3,650.00").length).toBeGreaterThan(0);
    expect(screen.getByText("Full Payment")).toBeInTheDocument();
    expect(screen.queryByText("Security Deposit")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Payment Policy" })).toBeInTheDocument();
  });

  it("shows partial payment authorized arrangement and allows manager policy control", async () => {
    renderBookings({ bookings: [partialBooking] });
    await userEvent.click(await screen.findByRole("button", { name: "View" }));
    expect(await screen.findByText("Partial Payment Authorized")).toBeInTheDocument();
    expect(screen.getByText(/Approved minimum initial amount: GHS 1,500.00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Payment Policy" }));
    expect(await screen.findByText("Agreement Payment Policy")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Full Payment"));
    await userEvent.type(screen.getByLabelText("Management reason"), "Resident can now pay remaining in full");
    await userEvent.click(screen.getByRole("button", { name: "Save Payment Policy" }));
    await waitFor(() => {
      const patch = vi.mocked(globalThis.fetch).mock.calls.find(([url, init]) => String(url).endsWith("/payment-policy") && init?.method === "PATCH");
      expect(patch).toBeTruthy();
      expect(String(patch?.[1]?.body)).toContain('"partialPaymentAuthorized":false');
    });
  });


  it("shows renew and extend for manager and posts renew with full-payment default context", async () => {
    renderBookings({ bookings: [flexibleBooking] });
    await userEvent.click(await screen.findByRole("button", { name: "View" }));
    expect(await screen.findByRole("button", { name: "Renew Agreement" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Extend Agreement" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Renew Agreement" }));
    expect(await screen.findByText(/Creates a new agreement linked to this prior booking/i)).toBeInTheDocument();
    expect(screen.getByText(/Full payment is the default/i)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Renewal lease period"), "3");
    await userEvent.selectOptions(screen.getByLabelText("Renewal room"), "2");
    await userEvent.type(screen.getByLabelText("Renewal reason"), "Returning short-term resident");
    await userEvent.click(screen.getByRole("button", { name: "Create Renewal" }));
    await waitFor(() => {
      const post = vi.mocked(globalThis.fetch).mock.calls.find(([url, init]) => String(url).endsWith("/renew") && init?.method === "POST");
      expect(post).toBeTruthy();
      expect(String(post?.[1]?.body)).toContain('"leasePeriodId":3');
      expect(String(post?.[1]?.body)).toContain('"roomId":2');
    });
  });

  it("hides single-gender rooms from renewal when the resident gender is not recorded", async () => {
    renderBookings({ bookings: [flexibleBooking], residentGender: "not_specified" });
    await userEvent.click(await screen.findByRole("button", { name: "View" }));
    await userEvent.click(await screen.findByRole("button", { name: "Renew Agreement" }));
    const select = await screen.findByLabelText("Renewal room");
    expect(select.querySelector('option[value="2"]')).toBeNull();
    expect(screen.getByText(/only mixed rooms are offered/i)).toBeInTheDocument();
  });

  it("extends agreement with reason and new end date", async () => {
    renderBookings({ bookings: [flexibleBooking] });
    await userEvent.click(await screen.findByRole("button", { name: "View" }));
    await userEvent.click(await screen.findByRole("button", { name: "Extend Agreement" }));
    expect(await screen.findByText(/Extends this agreement/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Extension new end date"), "2027-04-30");
    await userEvent.type(screen.getByLabelText("Extension reason"), "Approved one-month extension");
    await userEvent.click(screen.getByRole("button", { name: "Save Extension" }));
    await waitFor(() => {
      const post = vi.mocked(globalThis.fetch).mock.calls.find(([url, init]) => String(url).endsWith("/extend") && init?.method === "POST");
      expect(post).toBeTruthy();
      expect(String(post?.[1]?.body)).toContain("2027-04-30");
      expect(String(post?.[1]?.body)).toContain("Approved one-month extension");
    });
  });

  it("hides renew/extend lifecycle controls for maintenance role", async () => {
    renderBookings({ role: "maintenance", bookings: [flexibleBooking] });
    await userEvent.click(await screen.findByRole("button", { name: "View" }));
    expect(screen.getByRole("tab",{name:"Agreement"})).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Renew Agreement" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Extend Agreement" })).not.toBeInTheDocument();
  });

  it("hides payment policy control for maintenance role", async () => {
    renderBookings({ role: "maintenance", bookings: [flexibleBooking] });
    await userEvent.click(await screen.findByRole("button", { name: "View" }));
    expect(await screen.findByText("Full Payment")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Payment Policy" })).not.toBeInTheDocument();
  });

});
