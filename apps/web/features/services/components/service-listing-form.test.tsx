// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ServiceListingForm } from "./service-listing-form";

const DESCRIPTION = "I review Soroban contracts for correctness and safety.";

function fillValid() {
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "  Soroban   contract review " },
  });
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "development" } });
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: `  ${DESCRIPTION}  ` },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ServiceListingForm", () => {
  it("labels every control", () => {
    render(<ServiceListingForm mode="create" onSubmit={vi.fn()} />);
    expect(screen.getByLabelText("Title").tagName).toBe("INPUT");
    expect(screen.getByLabelText("Category").tagName).toBe("SELECT");
    expect(screen.getByLabelText("Description").tagName).toBe("TEXTAREA");
    expect(screen.getByRole("option", { name: "Development" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save Draft" })).toBeTruthy();
  });

  it("shows all errors on an empty submit, focuses the first invalid field and does not submit", async () => {
    const onSubmit = vi.fn();
    render(<ServiceListingForm mode="create" onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));

    expect(await screen.findByText("Title must be 5 to 80 characters.")).toBeTruthy();
    expect(screen.getByText("Choose a category.")).toBeTruthy();
    expect(screen.getByText("Description must be 20 to 2,000 characters.")).toBeTruthy();
    expect(screen.getByLabelText("Title").getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Title")));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows a field error on blur and clears it while typing", async () => {
    render(<ServiceListingForm mode="create" onSubmit={vi.fn()} />);
    const title = screen.getByLabelText("Title");
    fireEvent.change(title, { target: { value: "abc" } });
    fireEvent.blur(title);
    expect(await screen.findByText("Title must be 5 to 80 characters.")).toBeTruthy();
    expect(screen.queryByText("Choose a category.")).toBeNull();

    fireEvent.change(title, { target: { value: "abcdef" } });
    expect(screen.queryByText("Title must be 5 to 80 characters.")).toBeNull();
  });

  it("passes sanitized values on a valid submit", async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(<ServiceListingForm mode="create" onSubmit={onSubmit} />);
    fillValid();
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        title: "Soroban contract review",
        category: "development",
        description: DESCRIPTION,
      }),
    );
  });

  it("shows a submit error and keeps the typed values", () => {
    const { rerender } = render(<ServiceListingForm mode="create" onSubmit={vi.fn()} />);
    fillValid();
    rerender(
      <ServiceListingForm
        mode="create"
        onSubmit={vi.fn()}
        submitError="Couldn't save your service. Try again."
      />,
    );

    expect(screen.getByRole("alert").textContent).toContain(
      "Couldn't save your service. Try again.",
    );
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe(
      "  Soroban   contract review ",
    );
    expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("development");
  });

  it("disables the form and marks the submit button busy while submitting", () => {
    const onSubmit = vi.fn();
    render(<ServiceListingForm mode="create" onSubmit={onSubmit} isSubmitting />);
    const submit = screen.getByRole("button", { name: "Save Draft" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(submit.getAttribute("aria-busy")).toBe("true");
    expect((screen.getByLabelText("Title") as HTMLInputElement).disabled).toBe(true);
    fireEvent.submit(submit.form!);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("prefills values in edit mode", () => {
    const onCancel = vi.fn();
    render(
      <ServiceListingForm
        mode="edit"
        onSubmit={vi.fn()}
        onCancel={onCancel}
        initialValues={{ title: "Brand design", category: "design", description: DESCRIPTION }}
      />,
    );
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Brand design");
    expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("design");
    expect((screen.getByLabelText("Description") as HTMLTextAreaElement).value).toBe(DESCRIPTION);
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
  });
});
