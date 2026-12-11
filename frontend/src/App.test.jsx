import { afterEach, expect, it, vi } from "vitest";
import { cleanup, configure, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { api } from "./lib/api";

// Allow route chunks to load on slower machines before an async query gives up.
configure({ asyncUtilTimeout: 3000 });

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

const sampleOrg = {
  id: 5,
  name: "Drama club",
  email: "club@example.com",
  phone: "+91 98765 43210",
  description: "Campus theater group",
};

const sampleDashboard = {
  stats: {
    total_events: 2,
    active_events: 0,
    upcoming_count: 1,
    past_count: 1,
    total_registrations: 0,
  },
  upcoming_events: [
    {
      id: 11,
      organization_id: 5,
      name: "Spring Showcase",
      category: "Cultural",
      event_date: "2026-12-20",
      start_time: "18:00:00",
      end_time: "20:00:00",
      event_type: "offline",
      venue: "Main Hall",
      online_event_url: null,
      status: "draft",
      organizer_name: "Drama club",
      contact_email: "club@example.com",
      contact_phone: "+91 98765 43210",
      description: "Live performance",
      has_banner: false,
      has_logo: false,
    },
  ],
  past_events: [
    {
      id: 10,
      organization_id: 5,
      name: "Autumn Auditions",
      category: "Meetup",
      event_date: "2026-11-01",
      start_time: "10:00:00",
      end_time: "12:00:00",
      event_type: "online",
      venue: null,
      online_event_url: "https://meet.example.com/room",
      status: "draft",
      organizer_name: "Drama club",
      contact_email: "club@example.com",
      contact_phone: "+91 98765 43210",
      description: "Intro session",
      has_banner: false,
      has_logo: false,
    },
  ],
  recent_registrations: [],
};

it("opens the authenticated dashboard from the root with real event totals", async () => {
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/dashboard") return { data: sampleDashboard };
    return { data: {} };
  });
  visit("/");
  expect(await screen.findByText("Spring Showcase")).toBeTruthy();
  expect(screen.getByText("Autumn Auditions")).toBeTruthy();
  expect(screen.getByText("Total events")).toBeTruthy();
  expect(screen.getByText("Active events")).toBeTruthy();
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
  await vi.waitFor(() =>
    expect(screen.getAllByText("Connected")).toHaveLength(2),
  );
});

it("redirects an unauthenticated dashboard visit to sign in", async () => {
  vi.spyOn(api, "get").mockRejectedValue({ response: { status: 401 } });
  visit("/dashboard");
  expect(await screen.findByText("Account access")).toBeTruthy();
});

it("submits a login, restores the profile from the server and signs out", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({});
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/dashboard") return { data: sampleDashboard };
    return { data: {} };
  });
  visit("/login");
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "club@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "test input" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByText("Spring Showcase")).toBeTruthy();
  expect(post.mock.calls[0][0]).toBe("/auth/login");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByText("Account access")).toBeTruthy();
  expect(post).toHaveBeenCalledWith("/auth/logout");
});

it("validates and saves an event as draft", async () => {
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path.startsWith("/events")) return { data: sampleDashboard.upcoming_events };
    return { data: {} };
  });
  const post = vi.spyOn(api, "post").mockResolvedValue({
    data: { id: 22, name: "Winter Workshop" },
  });

  visit("/events/new");
  expect(await screen.findByText("Basic Information")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Event name"), {
    target: { value: "Winter Workshop" },
  });
  fireEvent.change(screen.getByLabelText("Category"), {
    target: { value: "Workshop" },
  });
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Hands-on stage lighting" },
  });
  fireEvent.change(screen.getByLabelText("Event date"), {
    target: { value: "2026-12-28" },
  });
  fireEvent.change(screen.getByLabelText("Start time"), {
    target: { value: "15:00" },
  });
  fireEvent.change(screen.getByLabelText("End time"), {
    target: { value: "14:00" },
  });
  fireEvent.change(screen.getByLabelText("Venue"), {
    target: { value: "Studio 2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
  expect(
    await screen.findByText("End time must be after start time."),
  ).toBeTruthy();
  expect(post).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("End time"), {
    target: { value: "17:00" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
  expect(await screen.findByText("Event saved as draft.")).toBeTruthy();
  expect(post.mock.calls[0][0]).toBe("/events");
});

it("lists events, opens details, edits and deletes with confirmation", async () => {
  const existing = sampleDashboard.upcoming_events[0];
  let currentEvents = [existing];
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11") return { data: existing };
    if (path.includes("status=published")) return { data: [] };
    if (path.startsWith("/events")) return { data: currentEvents };
    return { data: {} };
  });
  const put = vi.spyOn(api, "put").mockResolvedValue({
    data: { ...existing, name: "Updated Showcase" },
  });
  const del = vi.spyOn(api, "delete").mockImplementation(async () => {
    currentEvents = [];
    return {};
  });

  visit("/events");
  expect(await screen.findByText("Spring Showcase")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Filter by status"), {
    target: { value: "published" },
  });
  expect(await screen.findByText("No matching events")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(await screen.findByText("Spring Showcase")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.className).toContain("fixed inset-0");
  fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
  expect(await screen.findByText("Event deleted.")).toBeTruthy();
  expect(del).toHaveBeenCalledWith("/events/11");

  visit("/events/11/edit");
  expect(await screen.findByDisplayValue("Spring Showcase")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Event name"), {
    target: { value: "Updated Showcase" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Live performance")).toBeTruthy();
  expect(put.mock.calls[0][0]).toBe("/events/11");
});

const sampleLanding = {
  event: sampleDashboard.upcoming_events[0],
  saved: false,
  template: "classic",
  heading: "Spring Showcase",
  subheading: "Cultural · 2026-12-20",
  description: "Live performance",
  highlights: ["Cultural experience"],
  banner: null,
  theme_settings: {
    primary_color: "#0F766E",
    background_color: "#F8FAFC",
    text_color: "#0F172A",
    font_family: "sans",
    surface_style: "clean",
  },
  sections: [
    {
      id: "about-default",
      type: "about",
      title: "About the Event",
      content: "Live performance",
      data: { image: null },
    },
    {
      id: "contact-default",
      type: "contact",
      title: "Contact Information",
      content: "",
      data: {
        organizer_name: "Drama club",
        contact_email: "club@example.com",
        contact_phone: "+91 98765 43210",
        additional_info: "",
      },
    },
  ],
};

it("edits landing content, adds and reorders sections, customizes appearance, and saves", async () => {
  sessionStorage.clear();
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/landing-page") return { data: sampleLanding };
    return { data: {} };
  });
  const put = vi.spyOn(api, "put").mockImplementation(async (_, payload) => ({
    data: { ...sampleLanding, ...payload, saved: true },
  }));

  visit("/events/11/landing-page");
  expect(await screen.findByDisplayValue("Spring Showcase")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Main page heading"), {
    target: { value: "Grand Spring Showcase" },
  });
  expect(screen.getByText("Unsaved changes")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /^2\. Sections/ }));
  fireEvent.click(screen.getByRole("button", { name: /\+ FAQs/ }));
  fireEvent.change(screen.getByLabelText("Question"), {
    target: { value: "Is parking available?" },
  });
  fireEvent.change(screen.getByLabelText("Answer"), {
    target: { value: "Yes, free parking at Gate 1." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Section" }));
  expect(await screen.findByText("Landing page changes saved.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Move FAQs up" }));

  fireEvent.click(screen.getByRole("button", { name: /^3\. Colors & Font/ }));
  fireEvent.change(screen.getByLabelText("Font family"), {
    target: { value: "serif" },
  });

  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(await screen.findByText("Landing page changes saved.")).toBeTruthy();
  const savedPayload = put.mock.lastCall[1];
  expect(savedPayload.heading).toBe("Grand Spring Showcase");
  expect(savedPayload.theme_settings.font_family).toBe("serif");
  expect(savedPayload.sections[1].type).toBe("faq");
});

it("guides the organizer to save a form when the draft has none", async () => {
  sessionStorage.clear();
  const previewLanding = {
    ...sampleLanding,
    saved: true,
    sections: [
      ...sampleLanding.sections,
      {
        id: "faq-1",
        type: "faq",
        title: "FAQs",
        content: "",
        data: {
          items: [
            { id: "q1", question: "Is entry free?", answer: "Yes, entry is free." },
            { id: "q2", question: "Where to check in?", answer: "At the main gate." },
          ],
        },
      },
    ],
  };
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/landing-page") {
      return { data: previewLanding };
    }
    return { data: {} };
  });

  visit("/events/11/preview");
  expect(await screen.findByText("Owner Draft Preview")).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "Spring Showcase" }),
  ).toBeTruthy();
  expect(screen.queryByRole("navigation", { name: "Event sections" })).toBeNull();
  expect(screen.getByText("Save your registration form to preview it here.")).toBeTruthy();

  // FAQ accordion expands second item on click
  const q2Btn = screen.getByRole("button", { name: /Where to check in\?/ });
  expect(q2Btn.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(q2Btn);
  expect(q2Btn.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("At the main gate.")).toBeTruthy();
});

const defaultFormResponse = {
  event: sampleDashboard.upcoming_events[0],
  saved: false,
  fields: [
    { id: "full_name", label: "Full Name", type: "short_text", required: true, options: [] },
    { id: "email", label: "Email", type: "email", required: true, options: [] },
    { id: "phone", label: "Phone", type: "phone", required: true, options: [] },
  ],
};

it("builds registration fields with custom options, validates preview, and saves", async () => {
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/registration-form") return { data: defaultFormResponse };
    return { data: {} };
  });
  const put = vi.spyOn(api, "put").mockImplementation(async (_, payload) => ({
    data: { ...defaultFormResponse, saved: true, fields: payload.fields },
  }));

  visit("/events/11/registration-form");
  expect(await screen.findByText("Form Fields")).toBeTruthy();
  expect(screen.getByLabelText(/Full Name/, { selector: "input" })).toBeTruthy();

  // Add a new checkbox field with custom option
  fireEvent.click(screen.getByRole("button", { name: "Add Field" }));
  fireEvent.change(screen.getByLabelText("Field label"), {
    target: { value: "Tracks" },
  });
  fireEvent.change(screen.getByLabelText("Field type"), {
    target: { value: "checkbox" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add option" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Option 3" }), {
    target: { value: "Cloud" },
  });

  // Validate preview rejects empty required and bad email/phone
  fireEvent.change(screen.getByLabelText(/Email/, { selector: "input" }), {
    target: { value: "not-an-email" },
  });
  fireEvent.change(screen.getByLabelText(/Phone/, { selector: "input" }), {
    target: { value: "123" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Validate Preview" }));
  expect(await screen.findByText("Full Name is required.")).toBeTruthy();
  expect(
    screen.getByText("Enter a valid email address for Email."),
  ).toBeTruthy();
  expect(
    screen.getByText("Enter a phone number with 7 to 15 digits."),
  ).toBeTruthy();

  // Save configuration
  fireEvent.click(screen.getByRole("button", { name: "Save Form" }));
  expect(await screen.findByText("Registration form saved.")).toBeTruthy();
  const savedFields = put.mock.calls[0][1].fields;
  expect(savedFields).toHaveLength(4);
  expect(savedFields[3].type).toBe("checkbox");
  expect(savedFields[3].options).toEqual(["Option 1", "Option 2", "Cloud"]);
});

it("integrates saved registration form into LandingPageRenderer preview", async () => {
  sessionStorage.clear();
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/landing-page") {
      return { data: { ...sampleLanding, saved: true } };
    }
    if (path === "/events/11/registration-form") {
      return { data: { ...defaultFormResponse, saved: true } };
    }
    return { data: {} };
  });

  visit("/events/11/preview");
  expect(
    await screen.findByRole("button", { name: "Validate Registration Preview" }),
  ).toBeTruthy();
  expect(screen.getByLabelText(/Full Name/)).toBeTruthy();
  expect(screen.getByText(/Previewing it will not reserve a seat/)).toBeTruthy();
  const post = vi.spyOn(api, "post");
  for (const [name, value] of [[/Full Name/, "Asha Demo"], [/Email/, "asha@example.com"], [/Phone/, "2025550135"]]) {
    fireEvent.change(screen.getByLabelText(name, {selector: "input"}), {target: {value}});
  }
  fireEvent.click(screen.getByRole("button", {name: "Validate Registration Preview"}));
  expect(await screen.findByText(/This preview did not create a registration/)).toBeTruthy();
  expect(post).not.toHaveBeenCalled();
  expect(screen.queryByText("Save your registration form to preview it here.")).toBeNull();
});

it("manages ticket categories, saves capacity settings, and handles publishing controls", async () => {
  const settingsPayload = {
    max_registrations: 150,
    registration_start_at: "2026-12-12T09:00:00",
    registration_end_at: "2026-12-19T18:00:00",
    registration_closed: false,
  };
  let categories = [
    {
      id: 1,
      event_id: 11,
      name: "General Admission",
      capacity: 100,
      is_free: true,
      registered_count: 0,
      remaining: 100,
      available: true,
    },
  ];
  let eventState = {
    ...sampleDashboard.upcoming_events[0],
    slug: "tech-summit-2026",
    status: "draft",
    registration_closed: false,
  };

  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/tickets") {
      return {
        data: {
          event: eventState,
          settings: settingsPayload,
          categories,
          availability: {
            max_registrations: settingsPayload.max_registrations,
            total_registrations: 0,
            event_remaining: 150,
            accepting_registrations: eventState.status === "published",
            state: eventState.status === "published" ? "open" : "unpublished",
            message: "Free registration is open.",
          },
        },
      };
    }
    if (path === "/events/11/publish-status") {
      return {
        data: {
          event: eventState,
          can_publish: true,
          public_path: "/event/tech-summit-2026",
          readiness: [
            { key: "event_details", label: "Event details", ready: true, message: "Complete", link: "/events/11/edit" },
            { key: "landing_page", label: "Landing page", ready: true, message: "Saved", link: "/events/11/landing-page" },
            { key: "registration_form", label: "Registration form", ready: true, message: "3 fields", link: "/events/11/registration-form" },
            { key: "tickets", label: "Tickets & capacity", ready: true, message: "Configured", link: "/events/11/tickets" },
          ],
          availability: {
            state: eventState.registration_closed ? "manually_closed" : "open",
            message: eventState.registration_closed
              ? "Registrations have been closed by the organizer."
              : "Free registration is open.",
            accepting_registrations: eventState.status === "published" && !eventState.registration_closed,
          },
        },
      };
    }
    return { data: {} };
  });

  const post = vi.spyOn(api, "post").mockImplementation(async (path, body) => {
    if (path === "/events/11/tickets") {
      const created = {
        id: 2,
        event_id: 11,
        name: body.name,
        capacity: body.capacity,
        is_free: true,
        registered_count: 0,
        remaining: body.capacity,
        available: true,
      };
      categories = [...categories, created];
      return { data: created };
    }
    if (path === "/events/11/publish") {
      eventState = { ...eventState, status: "published" };
      return {
        data: {
          event: eventState,
          can_publish: true,
          public_path: "/event/tech-summit-2026",
          readiness: [],
          availability: { state: "open", message: "Free registration is open.", accepting_registrations: true },
        },
      };
    }
    if (path === "/events/11/registration-close") {
      eventState = { ...eventState, registration_closed: true };
      return {
        data: {
          event: eventState,
          can_publish: true,
          public_path: "/event/tech-summit-2026",
          readiness: [],
          availability: { state: "manually_closed", message: "Registrations have been closed by the organizer.", accepting_registrations: false },
        },
      };
    }
    return { data: {} };
  });
  vi.spyOn(api, "put").mockResolvedValue({
    data: {
      event: eventState,
      settings: settingsPayload,
      categories,
      availability: { total_registrations: 0, event_remaining: 150 },
    },
  });

  visit("/events/11/tickets");
  expect(await screen.findByText("Tickets and Capacity")).toBeTruthy();
  expect(screen.getByText("General Admission")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Add Category" }));
  fireEvent.change(screen.getByLabelText("Category name"), { target: { value: "Student Pass" } });
  fireEvent.change(screen.getByLabelText("Maximum quantity"), { target: { value: "40" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Category" }));
  expect(await screen.findByText("Student Pass")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(await screen.findByText("Registration settings saved.")).toBeTruthy();

  visit("/events/11/publish");
  expect(await screen.findByText("Setup Readiness Checklist")).toBeTruthy();
  fireEvent.click(screen.getAllByRole("button", { name: "Publish Event" })[0]);
  expect(await screen.findByText("Event is now published and accessible publicly.")).toBeTruthy();
  expect(screen.getAllByRole("link", { name: "Open Public Page" }).length).toBeGreaterThanOrEqual(1);

  fireEvent.click(screen.getByRole("button", { name: "Close Registrations" }));
  expect(
    await screen.findByText("Registrations closed while keeping your public page visible."),
  ).toBeTruthy();
  expect(post).toHaveBeenCalledWith("/events/11/registration-close");
});

it("renders unauthenticated public event page with ticket categories and closed states", async () => {
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/public/events/tech-summit-2026") {
      return {
        data: {
          event: { ...sampleDashboard.upcoming_events[0], slug: "tech-summit-2026", status: "published" },
          landing: {
            template: sampleLanding.template,
            heading: sampleLanding.heading,
            subheading: sampleLanding.subheading,
            description: sampleLanding.description,
            highlights: sampleLanding.highlights,
            banner: null,
            theme_settings: sampleLanding.theme_settings,
            sections: sampleLanding.sections,
          },
          registration_fields: defaultFormResponse.fields,
          categories: [
            { id: 1, event_id: 11, name: "Student Pass", capacity: 30, is_free: true, registered_count: 0, remaining: 30, available: true },
            { id: 2, event_id: 11, name: "VIP Pass", capacity: 10, is_free: true, registered_count: 10, remaining: 0, available: false },
          ],
          availability: {
            event_remaining: 100,
            state: "open",
            message: "Free registration is open.",
            accepting_registrations: true,
          },
        },
      };
    }
    if (path === "/public/events/unpublished-draft") {
      const err = new Error("Not found");
      err.response = { status: 404 };
      throw err;
    }
    return { data: {} };
  });

  visit("/event/tech-summit-2026");
  expect(await screen.findByText("Select a Free Ticket Category")).toBeTruthy();
  expect(screen.getByText("30 remaining")).toBeTruthy();
  expect(screen.getByText("Full")).toBeTruthy();
  expect(screen.getByRole("button", { name: /VIP Pass/ }).disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Complete Free Registration" })).toBeTruthy();

  visit("/event/unpublished-draft");
  expect(await screen.findByText("Event unavailable")).toBeTruthy();
});

it("submits public registration and displays confirmation page with downloadable PDF ticket", async () => {
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/public/events/tech-summit-2026") {
      return {
        data: {
          event: { ...sampleDashboard.upcoming_events[0], slug: "tech-summit-2026", status: "published" },
          landing: {
            template: sampleLanding.template,
            heading: sampleLanding.heading,
            subheading: sampleLanding.subheading,
            description: sampleLanding.description,
            highlights: sampleLanding.highlights,
            banner: null,
            theme_settings: sampleLanding.theme_settings,
            sections: sampleLanding.sections,
          },
          registration_fields: defaultFormResponse.fields,
          categories: [
            { id: 1, event_id: 11, name: "Student Pass", capacity: 30, is_free: true, registered_count: 0, remaining: 30, available: true },
          ],
          availability: {
            event_remaining: 100,
            state: "open",
            message: "Free registration is open.",
            accepting_registrations: true,
          },
        },
      };
    }
    if (path === "/public/registrations/tok_abc_123") {
      return {
        data: {
          registration_id: "EF-2026-AA11BB22",
          receipt_token: "tok_abc_123",
          ticket_category_id: 1,
          ticket_category_name: "Student Pass",
          is_free: true,
          participant_name: "Asha Verma",
          email_status: "sent",
          ticket_download_url: "/api/public/registrations/tok_abc_123/ticket.pdf",
          public_event_path: "/event/tech-summit-2026",
          event: { ...sampleDashboard.upcoming_events[0], slug: "tech-summit-2026" },
        },
      };
    }
    return { data: {} };
  });

  const post = vi.spyOn(api, "post").mockResolvedValue({
    data: {
      registration_id: "EF-2026-AA11BB22",
      receipt_token: "tok_abc_123",
      ticket_category_id: 1,
      ticket_category_name: "Student Pass",
      is_free: true,
      participant_name: "Asha Verma",
      email_status: "sent",
      ticket_download_url: "/api/public/registrations/tok_abc_123/ticket.pdf",
      public_event_path: "/event/tech-summit-2026",
      event: { ...sampleDashboard.upcoming_events[0], slug: "tech-summit-2026" },
    },
  });

  visit("/event/tech-summit-2026");
  expect(await screen.findByText("Select a Free Ticket Category")).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Full Name/, { selector: "input" }), {
    target: { value: "Asha Verma" },
  });
  fireEvent.change(screen.getByLabelText(/Email/, { selector: "input" }), {
    target: { value: "asha@example.com" },
  });
  fireEvent.change(screen.getByLabelText(/Phone/, { selector: "input" }), {
    target: { value: "9876543210" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Complete Free Registration" }));

  expect(await screen.findByText("Registration Successful")).toBeTruthy();
  expect(screen.getByText("EF-2026-AA11BB22")).toBeTruthy();
  expect(screen.getByText("Confirmation email sent")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Download Ticket (PDF)" }).getAttribute("href"),
  ).toBe("/api/public/registrations/tok_abc_123/ticket.pdf");
  expect(post.mock.calls[0][0]).toBe("/public/events/tech-summit-2026/register");
  expect(post.mock.calls[0][1].ticket_category_id).toBe(1);
});

it("displays real registration counts and recent registrations on dashboard", async () => {
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/dashboard") {
      return {
        data: {
          ...sampleDashboard,
          stats: { ...sampleDashboard.stats, total_registrations: 4 },
          upcoming_events: [{ ...sampleDashboard.upcoming_events[0], registrations_count: 4 }],
          recent_registrations: [
            {
              id: 7,
              registration_id: "EF-2026-99887766",
              event_id: 11,
              event_name: "Spring Showcase",
              ticket_category_name: "General Admission",
              participant_name: "Asha Verma",
              participant_email: "asha@example.com",
            },
          ],
        },
      };
    }
    return { data: {} };
  });

  visit("/dashboard");
  expect(await screen.findByText("EF-2026-99887766")).toBeTruthy();
  expect(screen.getByText("Asha Verma")).toBeTruthy();
  expect(screen.getByText(/4 registered/)).toBeTruthy();
});

it("renders event management statistics, chart, participant search/details, CSV export, and cancel action", async () => {
  let eventStatus = "published";
  const statsPayload = () => ({
    event: { ...sampleDashboard.upcoming_events[0], slug: "spring-showcase", status: eventStatus, registrations_count: 2 },
    total_registrations: 2,
    max_registrations: 100,
    event_remaining: 98,
    categories: [
      { id: 1, event_id: 11, name: "General Admission", capacity: 60, is_free: true, registered_count: 2, remaining: 58, available: true },
    ],
    availability: { state: "open", message: "Free registration is open.", accepting_registrations: true },
    registrations_over_time: [
      { date: "2026-12-08", count: 1 },
      { date: "2026-12-09", count: 0 },
      { date: "2026-12-10", count: 1 },
    ],
    recent_registrations: [
      {
        id: 21,
        registration_id: "EF-2026-11223344",
        ticket_category_id: 1,
        ticket_category_name: "General Admission",
        participant_name: "Asha Verma",
        participant_email: "asha@example.com",
        participant_phone: "9876543210",
        email_status: "sent",
        created_at: "2026-12-10T10:15:00",
      },
    ],
    public_path: "/event/spring-showcase",
  });

  vi.spyOn(api, "get").mockImplementation(async (path, config) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/statistics") return { data: statsPayload() };
    if (path === "/events/11/participants") {
      const searchVal = (config?.params?.search || "").toLowerCase();
      const all = statsPayload().recent_registrations;
      const filtered = searchVal
        ? all.filter((p) => p.participant_name.toLowerCase().includes(searchVal))
        : all;
      return {
        data: {
          total_count: all.length,
          filtered_count: filtered.length,
          participants: filtered,
        },
      };
    }
    if (path === "/events/11/participants/21") {
      return {
        data: {
          ...statsPayload().recent_registrations[0],
          submitted_fields: [
            { id: "full_name", label: "Full Name", type: "short_text", value: "Asha Verma" },
            { id: "tracks", label: "Tracks", type: "checkbox", value: ["AI", "Cloud"] },
          ],
          raw_answers: { full_name: "Asha Verma", tracks: ["AI", "Cloud"] },
        },
      };
    }
    return { data: {} };
  });

  const post = vi.spyOn(api, "post").mockImplementation(async (path) => {
    if (path === "/events/11/cancel") {
      eventStatus = "cancelled";
      return { data: { event: { ...sampleDashboard.upcoming_events[0], status: "cancelled" } } };
    }
    return { data: {} };
  });

  visit("/events/11/manage");
  const chart = await screen.findByRole("img", { name: "Registrations over time chart" });
  const ticks = [...chart.querySelectorAll('text[text-anchor="end"]')].map(tick => tick.textContent);
  expect(ticks.length).toBeGreaterThan(1);
  expect(new Set(ticks).size).toBe(ticks.length);
  expect(screen.getByText("98")).toBeTruthy();
  expect(screen.getByText("EF-2026-11223344")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Search participants"), {
    target: { value: "asha" },
  });
  const csvLink = screen.getAllByRole("link", { name: "Export CSV" })[0];
  expect(csvLink.getAttribute("href")).toContain("/api/events/11/participants/export?search=asha");

  const viewDetailsBtn = await screen.findByRole("button", { name: "View Details" });
  fireEvent.click(viewDetailsBtn);
  expect(await screen.findByText("Submitted Registration Form Answers")).toBeTruthy();
  expect(screen.getByText("AI")).toBeTruthy();
  expect(screen.getByText("Cloud")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close details" }));

  fireEvent.click(screen.getByRole("button", { name: "Cancel Event" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("Cancel event?");
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancel" }));
  expect(
    await screen.findByText(
      "Event cancelled. Existing participant records were preserved and new registrations are disabled.",
    ),
  ).toBeTruthy();
  expect(post).toHaveBeenCalledWith("/events/11/cancel");
});

it("selects Minimal landing page template and reorders sections with drag-and-drop", async () => {
  sessionStorage.clear();
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/landing-page") return { data: sampleLanding };
    return { data: {} };
  });
  const put = vi.spyOn(api, "put").mockImplementation(async (_, payload) => ({
    data: { ...sampleLanding, ...payload, saved: true },
  }));

  const { container } = visit("/events/11/landing-page");
  expect(await screen.findByDisplayValue("Spring Showcase")).toBeTruthy();

  const tplSelect = container.querySelector("#lp-template");
  if (tplSelect) {
    fireEvent.change(tplSelect, { target: { value: "minimal" } });
  } else {
    fireEvent.click(screen.getByRole("button", { name: /Minimal/ }));
  }

  fireEvent.click(screen.getByRole("button", { name: /^2\. Sections/ }));
  const grid = container.querySelector("#lp-register").parentElement;
  expect(grid.classList.contains("grid-cols-1")).toBe(true);
  expect(grid.querySelector('[class*="md:col-span-2"]')).toBeNull();
  const draggables = container.querySelectorAll('[draggable="true"]');
  expect(draggables.length).toBeGreaterThanOrEqual(2);
  fireEvent.dragStart(draggables[0], {
    dataTransfer: { effectAllowed: "move", setData: () => {} },
  });
  fireEvent.dragOver(draggables[1], { preventDefault: () => {} });
  fireEvent.drop(draggables[1]);

  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(await screen.findByText("Landing page changes saved.")).toBeTruthy();
  const payload = put.mock.lastCall[1];
  expect(payload.template).toBe("minimal");
  expect(payload.sections[0].type).toBe("contact");
  expect(payload.sections[1].type).toBe("about");
});

it("configures file upload field and custom validation rules in RegistrationFormBuilder", async () => {
  sessionStorage.clear();
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path === "/events/11/registration-form") return { data: defaultFormResponse };
    return { data: {} };
  });
  const put = vi.spyOn(api, "put").mockImplementation(async (_, payload) => ({
    data: { ...defaultFormResponse, saved: true, fields: payload.fields },
  }));

  visit("/events/11/registration-form");
  expect(await screen.findByText("Form Fields")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Min length (optional)"), {
    target: { value: "5" },
  });

  fireEvent.click(screen.getByRole("button", { name: "Add Field" }));
  fireEvent.change(screen.getByLabelText("Field label"), {
    target: { value: "ID Proof" },
  });
  fireEvent.change(screen.getByLabelText("Field type"), {
    target: { value: "file" },
  });

  fireEvent.change(screen.getByLabelText(/Full Name/, { selector: "input" }), {
    target: { value: "Al" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Validate Preview" }));
  expect(
    await screen.findByText("Full Name must be at least 5 characters."),
  ).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Save Form" }));
  expect(await screen.findByText("Registration form saved.")).toBeTruthy();
  const savedFields = put.mock.lastCall[1].fields;
  expect(savedFields[0].min_length).toBe(5);
  expect(savedFields.some((f) => f.type === "file" && f.label === "ID Proof")).toBe(true);
});

it("renders admin login, dashboard, organization deactivation, and event takedown", async () => {
  let orgActive = true;
  let eventMod = false;
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/admin/me") {
      return { data: { id: 1, name: "Platform Admin", email: "admin@example.com" } };
    }
    if (path === "/admin/dashboard") {
      return {
        data: {
          total_organizations: 2,
          active_organizations: 1,
          inactive_organizations: 1,
          total_events: 4,
          published_events: 2,
          draft_events: 1,
          closed_events: 1,
          cancelled_events: 0,
          taken_down_events: 0,
          total_registrations: 12,
          recent_organizations: [
            {
              id: 5,
              name: "Drama club",
              email: "club@example.com",
              phone: "+91 98765 43210",
              has_logo: false,
              is_active: orgActive,
              events_count: 2,
              published_events_count: 1,
              registrations_count: 4,
            },
          ],
          recent_events: [
            {
              id: 11,
              name: "Spring Showcase",
              slug: "spring-showcase",
              organization_id: 5,
              organization_name: "Drama club",
              organization_active: true,
              category: "Cultural",
              event_date: "2026-12-20",
              status: eventMod ? "taken_down" : "published",
              moderated_by_admin: eventMod,
              public_available: !eventMod,
              public_path: "/event/spring-showcase",
              registrations_count: 4,
            },
          ],
        },
      };
    }
    if (path.startsWith("/admin/organizations/5")) {
      return {
        data: {
          id: 5,
          name: "Drama club",
          email: "club@example.com",
          phone: "+91 98765 43210",
          description: "Campus theater group",
          has_logo: false,
          is_active: orgActive,
          events_count: 2,
          published_events_count: 1,
          registrations_count: 4,
          events: [
            {
              id: 11,
              name: "Spring Showcase",
              slug: "spring-showcase",
              category: "Cultural",
              event_date: "2026-12-20",
              status: "published",
              moderated_by_admin: false,
              registrations_count: 4,
            },
          ],
        },
      };
    }
    if (path.startsWith("/admin/organizations")) {
      return {
        data: [
          {
            id: 5,
            name: "Drama club",
            email: "club@example.com",
            phone: "+91 98765 43210",
            has_logo: false,
            is_active: orgActive,
            events_count: 2,
            published_events_count: 1,
            registrations_count: 4,
          },
        ],
      };
    }
    if (path.startsWith("/admin/events/11")) {
      return {
        data: {
          id: 11,
          name: "Spring Showcase",
          slug: "spring-showcase",
          organization_id: 5,
          organization_name: "Drama club",
          organization_active: true,
          category: "Cultural",
          event_date: "2026-12-20",
          start_time: "18:00",
          end_time: "20:00",
          event_type: "offline",
          venue: "Main Hall",
          description: "Live performance",
          organizer_name: "Drama club",
          contact_email: "club@example.com",
          contact_phone: "+91 98765 43210",
          max_registrations: 100,
          registration_closed: false,
          status: eventMod ? "taken_down" : "published",
          moderated_by_admin: eventMod,
          public_available: !eventMod,
          public_path: "/event/spring-showcase",
          registrations_count: 4,
          categories: [{ id: 1, name: "General", capacity: 100, registered_count: 4 }],
        },
      };
    }
    if (path.startsWith("/admin/events")) {
      return {
        data: [
          {
            id: 11,
            name: "Spring Showcase",
            slug: "spring-showcase",
            organization_id: 5,
            organization_name: "Drama club",
            organization_active: true,
            category: "Cultural",
            event_date: "2026-12-20",
            status: eventMod ? "taken_down" : "published",
            moderated_by_admin: eventMod,
            public_available: !eventMod,
            public_path: "/event/spring-showcase",
            registrations_count: 4,
          },
        ],
      };
    }
    return { data: {} };
  });
  const post = vi.spyOn(api, "post").mockImplementation(async (path) => {
    if (path === "/admin/login") {
      return { data: { id: 1, name: "Platform Admin", email: "admin@example.com" } };
    }
    if (path === "/admin/organizations/5/deactivate") {
      orgActive = false;
      return {
        data: {
          id: 5,
          name: "Drama club",
          email: "club@example.com",
          phone: "+91 98765 43210",
          has_logo: false,
          is_active: false,
          events_count: 2,
          published_events_count: 1,
          registrations_count: 4,
        },
      };
    }
    if (path === "/admin/events/11/takedown") {
      eventMod = true;
      return {
        data: {
          id: 11,
          name: "Spring Showcase",
          slug: "spring-showcase",
          organization_id: 5,
          organization_name: "Drama club",
          organization_active: true,
          category: "Cultural",
          event_date: "2026-12-20",
          status: "taken_down",
          moderated_by_admin: true,
          public_available: false,
          public_path: "/event/spring-showcase",
          registrations_count: 4,
        },
      };
    }
    return { data: {} };
  });

  visit("/admin/login");
  fireEvent.change(screen.getByLabelText(/Administrator email/i), {
    target: { value: "admin@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "AdminPass123!" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in to Admin" }));
  expect(await screen.findByText("Platform Administration")).toBeTruthy();
  expect(screen.getByRole("img", { name: "Organization status breakdown" })).toBeTruthy();
  expect(screen.getByRole("img", { name: "Event status breakdown" })).toBeTruthy();
  expect(screen.getByText("Recent Organizations")).toBeTruthy();
  expect(screen.getByText("Recent Events")).toBeTruthy();
  expect(screen.getByText("12")).toBeTruthy();

  fireEvent.click(screen.getByRole("link", { name: "Manage Organizations" }));
  expect(await screen.findByText("Organization Management")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "View Details" }));
  expect(await screen.findByText("Campus theater group")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close organization details" }));

  fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm deactivate" }));
  expect(await screen.findByText("Deactivated")).toBeTruthy();
  expect(post).toHaveBeenCalledWith("/admin/organizations/5/deactivate");

  fireEvent.click(screen.getByRole("link", { name: "Events" }));
  expect(await screen.findByText("Platform Event Moderation")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "View Details" }));
  expect(await screen.findByText("Event Moderation Review")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close event details" }));

  fireEvent.click(screen.getByRole("button", { name: "Take Down" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm take down" }));
  expect((await screen.findByRole("status")).textContent).toContain("Taken down");
  expect(post).toHaveBeenCalledWith("/admin/events/11/takedown");
});

it("shows status-aware More menu actions in My Events and hides publish controls on taken-down events", async () => {
  const pubEvent = {
    ...sampleDashboard.upcoming_events[0],
    id: 21,
    name: "Open Summit",
    slug: "open-summit",
    status: "published",
    moderated_by_admin: false,
  };
  const modEvent = {
    ...sampleDashboard.upcoming_events[0],
    id: 22,
    name: "Flagged Event",
    slug: "flagged-event",
    status: "taken_down",
    moderated_by_admin: true,
  };
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (path === "/auth/me") return { data: sampleOrg };
    if (path.startsWith("/events")) return { data: [pubEvent, modEvent] };
    return { data: {} };
  });

  visit("/events");
  expect(await screen.findByText("Open Summit")).toBeTruthy();

  const moreButtons = screen.getAllByRole("button", { name: /More/ });
  fireEvent.click(moreButtons[0]);
  expect(screen.getByRole("menuitem", { name: "Open Public Event" })).toBeTruthy();
  expect(screen.getByRole("menuitem", { name: "Publishing Controls" })).toBeTruthy();
  fireEvent.click(moreButtons[0]);

  fireEvent.click(moreButtons[1]);
  expect(screen.getByText("Taken down by admin — cannot publish")).toBeTruthy();
  expect(screen.queryByRole("menuitem", { name: "Open Public Event" })).toBeNull();
});
