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
it("opens the authenticated dashboard from the root", async () => {
  vi.spyOn(api, "get").mockResolvedValue({data:{id:5,name:"Drama club"}});
  visit("/");
  expect(await screen.findByRole("heading", {name:"Dashboard"})).toBeTruthy();
});
it("provides a route home from unknown pages", () => {
  visit("/missing");
  expect(screen.getByText("Return to dashboard").getAttribute("href")).toBe("/");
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

it("redirects an unauthenticated dashboard visit to sign in", async () => {
  vi.spyOn(api, "get").mockRejectedValue({ response: { status: 401 } });
  visit("/dashboard");
  expect(await screen.findByRole("heading", {name:"Sign in"})).toBeTruthy();
});

it("submits a login, restores the profile from the server and signs out", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({});
  vi.spyOn(api, "get").mockResolvedValue({data:{id:5,name:"Drama club",email:"club@example.com"}});
  visit("/login");
  fireEvent.change(screen.getByLabelText("Email"), {target:{value:"club@example.com"}});
  fireEvent.change(screen.getByLabelText("Password"), {target:{value:"test input"}});
  fireEvent.click(screen.getByRole("button",{name:"Sign in"}));
  expect(await screen.findByRole("heading", {name:"Drama club"})).toBeTruthy();
  expect(post.mock.calls[0][0]).toBe("/auth/login");
  fireEvent.click(screen.getByRole("button",{name:"Sign out"}));
  expect(await screen.findByRole("heading",{name:"Sign in"})).toBeTruthy();
  expect(post).toHaveBeenCalledWith("/auth/logout");
});
