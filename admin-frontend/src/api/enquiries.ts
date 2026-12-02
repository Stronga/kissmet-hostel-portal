import { apiRequest } from "./client";
import type { DataEnvelope, ListEnvelope, Pagination } from "../types/api";

export interface Enquiry {
  id: number;
  enquiry_number: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  preferred_term: string | null;
  message: string;
  status: string;
  response_note?: string | null;
  resolution_note?: string | null;
  created_at?: string;
  updated_at?: string;
  reviewed_at?: string | null;
  responded_at?: string | null;
  resolved_at?: string | null;
}

export async function listEnquiries(params: { limit?: number; offset?: number; search?: string; status?: string } = {}): Promise<{ enquiries: Enquiry[]; pagination: Pagination; counts?: Record<string, number> }> {
  const query = new URLSearchParams({ limit: String(params.limit ?? 25), offset: String(params.offset ?? 0) });
  if (params.search) query.set("search", params.search);
  if (params.status && params.status !== "all") query.set("status", params.status);
  const response = await apiRequest<ListEnvelope<Enquiry>>(`/admin/enquiries?${query.toString()}`);
  return { enquiries: response.data, pagination: response.pagination, counts: response.counts };
}

export async function getEnquiry(id: number) {
  return (await apiRequest<DataEnvelope<Enquiry>>(`/admin/enquiries/${id}`)).data;
}

export async function updateEnquiryStatus(id: number, status: string, note?: string) {
  return (await apiRequest<DataEnvelope<Enquiry>>(`/admin/enquiries/${id}/status`, {
    method: "POST",
    body: JSON.stringify({ status, note: note || undefined })
  })).data;
}
