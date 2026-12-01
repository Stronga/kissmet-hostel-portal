import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { EnquiryPage } from "./EnquiryPage";

describe("EnquiryPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("posts a public enquiry and shows the reference without sending a message", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true, data: { received: true, reference: "KSM-ENQ-0004" } }), { status: 201, headers: { "Content-Type": "application/json" } }));
    render(<MemoryRouter><EnquiryPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Accommodation enquiry" })).toBeInTheDocument();
    expect(screen.getByText(/do not send a text or email/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name"), "Ama Mensah");
    await userEvent.type(screen.getByLabelText("Email"), "ama@example.test");
    await userEvent.type(screen.getByLabelText("Message"), "Looking for a short stay next term.");
    await userEvent.click(screen.getByRole("button", { name: "Send enquiry" }));
    expect(await screen.findByText(/KSM-ENQ-0004/)).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0];
    expect(String(init?.body)).toContain("ama@example.test");
    expect(String(init?.body)).not.toContain("sms");
  });
});
