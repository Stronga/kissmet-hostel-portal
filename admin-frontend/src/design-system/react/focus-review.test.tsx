import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { Modal } from "./Modal";
describe("Cycle 2A review: topmost dialog keyboard ownership", () => {
  it("leaves Escape to an open native child preview", async () => {
    const close = vi.fn();
    render(
      <Modal open title="Parent application" onClose={close}>
        <dialog open>
          <button>Preview action</button>
        </dialog>
      </Modal>,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Preview action" }),
    );
    await userEvent.keyboard("{Escape}");
    expect(close).not.toHaveBeenCalled();
  });
  it("excludes closed previews from the parent Tab cycle and restores focus", async () => {
    const close = vi.fn();
    render(
      <Modal
        open
        title="Parent application"
        onClose={close}
        footer={<button>Last action</button>}
      >
        <dialog>
          <button>Hidden preview action</button>
        </dialog>
      </Modal>,
    );
    const first = screen.getByRole("button", { name: "Close" });
    first.focus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByRole("button", { name: "Last action" })).toHaveFocus();
    await userEvent.keyboard("{Tab}");
    expect(first).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(close).toHaveBeenCalledOnce();
  });
});
