import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { api } from "./lib/api";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function visit(url) {
  return render(
      <MemoryRouter initialEntries={[url]}>
        <App />
      </MemoryRouter>,

  );
}
it("shows the overview without invented event data", () => {
  visit("/");
  expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
});
it("provides a route home from unknown pages", () => {
  visit("/missing");
  expect(screen.getByText("Return to overview").getAttribute("href")).toBe("/");
});
it("shows service errors and allows a real retry", async () => {
  const get = vi
    .spyOn(api, "get")
    .mockImplementation(async (path) => ({
      data: { status: path === "/health" ? "ok" : "unexpected" },
    }));
  visit("/status");
  expect(await screen.findByText("Unexpected service response.")).toBeTruthy();
  get.mockResolvedValue({ data: { status: "ready" } });
  fireEvent.click(screen.getByRole("button", { name: /again for MySQL/ }));
  expect((await screen.findAllByText("Connected")).length).toBeGreaterThan(0);
  await screen.findByRole("button", { name: /again for MySQL/ });
  await vi.waitFor(() =>
    expect(screen.getAllByText("Connected")).toHaveLength(2),
  );
});
