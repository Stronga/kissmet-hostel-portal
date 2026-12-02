import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";

const routes = [
  "Dashboard",
  "Residents",
  "Applications",
  "Enquiries",
  "Bookings",
  "Rooms & Beds",
  "Allocations",
  "Payments",
  "Receipts",
  "Refunds",
  "Reports",
  "Maintenance",
  "Internet Access",
  "Announcements",
  "Messaging",
  "Staff",
  "Setup",
  "Audit Logs",
  "Settings"
];

describe("admin sidebar", () => {
  it("keeps every authorized route inside the new groups", async () => {
    render(
      <MemoryRouter>
        <Sidebar role="manager" />
      </MemoryRouter>
    );
    for (const label of ["Overview", "Admissions & Residents", "Accommodation", "Finance & Billing", "Operations", "Communications", "Administration"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    for (const route of routes) {
      expect(screen.getByRole("link", { name: route })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("preserves role limits while regrouping", () => {
    render(
      <MemoryRouter>
        <Sidebar role="reception" onToggleCollapsed={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "Applications" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enquiries" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bookings" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Announcements" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reports" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Payments" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Internet Access" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Staff" })).not.toBeInTheDocument();
  });
});
