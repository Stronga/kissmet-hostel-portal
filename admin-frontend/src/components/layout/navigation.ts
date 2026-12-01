import { BarChart3, Undo2, BedDouble, Bell, BookOpenCheck, Building2, ClipboardList, CreditCard, FileText, Inbox, LayoutDashboard, MessageSquare, ReceiptText, School, Settings, ShieldCheck, Users, Wifi, Wrench } from "lucide-react";
import type { ComponentType } from "react";
import type { RoleCode } from "../../types/api";

export interface NavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  roles?: RoleCode[];
}

export const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", to: "/dashboard", icon: LayoutDashboard }]
  },
  {
    label: "Admissions & Residents",
    items: [
      { label: "Residents", to: "/residents", icon: Users },
      { label: "Applications", to: "/applications", icon: ClipboardList },
      { label: "Enquiries", to: "/enquiries", icon: Inbox, roles: ["super_admin", "manager", "reception"] },
      { label: "Bookings", to: "/bookings", icon: BookOpenCheck }
    ]
  },
  {
    label: "Accommodation",
    items: [
      { label: "Rooms & Beds", to: "/rooms", icon: BedDouble },
      { label: "Allocations", to: "/allocations", icon: Building2 }
    ]
  },
  {
    label: "Finance & Billing",
    items: [
      { label: "Payments", to: "/payments", icon: CreditCard, roles: ["super_admin", "manager", "accounts"] },
      { label: "Receipts", to: "/receipts", icon: ReceiptText, roles: ["super_admin", "manager", "accounts"] },
      { label: "Refunds", to: "/refunds", icon: Undo2, roles: ["super_admin", "manager", "accounts"] },
      { label: "Reports", to: "/reports", icon: BarChart3 }
    ]
  },
  {
    label: "Operations",
    items: [
      { label: "Maintenance", to: "/maintenance", icon: Wrench },
      { label: "Internet Access", to: "/internet-access", icon: Wifi, roles: ["super_admin", "manager"] }
    ]
  },
  {
    label: "Communications",
    items: [
      { label: "Announcements", to: "/announcements", icon: Bell, roles: ["super_admin", "manager", "reception"] },
      { label: "Messaging", to: "/messages", icon: MessageSquare, roles: ["super_admin", "manager", "reception", "accounts", "maintenance"] }
    ]
  },
  {
    label: "Administration",
    items: [
      { label: "Staff", to: "/staff", icon: ShieldCheck, roles: ["super_admin", "manager"] },
      { label: "Setup", to: "/setup", icon: School, roles: ["super_admin", "manager"] },
      { label: "Audit Logs", to: "/audit-logs", icon: FileText, roles: ["super_admin", "manager"] },
      { label: "Settings", to: "/settings", icon: Settings, roles: ["super_admin", "manager"] }
    ]
  }
];
