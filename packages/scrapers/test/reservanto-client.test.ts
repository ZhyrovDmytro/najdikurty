import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fetchReservantoAvailability } from "../src/providers/reservanto/client.js";

describe("fetchReservantoAvailability", () => {
  it("posts the Reservanto calendar form for the requested week", async () => {
    const calendarHtml = readFileSync(new URL("./fixtures/reservanto-padel-neride.html", import.meta.url), "utf8");
    let postedPayload: URLSearchParams | undefined;

    const result = await fetchReservantoAvailability({
      clubSlug: "padel-neride",
      date: "2026-08-04",
      fetchImpl: async (input, init) => {
        const url = String(input);

        if (url.includes("/form/")) {
          return new Response(formHtml(), {
            headers: {
              "set-cookie": "__Host-Booknow_SessionId=test-session; path=/; secure; HttpOnly"
            }
          });
        }

        postedPayload = new URLSearchParams(String(init?.body));
        return new Response(calendarHtml, { headers: { "content-type": "text/html" } });
      }
    });

    expect(postedPayload?.get("BookingServiceViewModel.BookingServiceId")).toBe("99005");
    expect(postedPayload?.get("BookingTimeViewModel.LastMondayDay")).toBe("3");
    expect(postedPayload?.get("BookingTimeViewModel.LastMondayMonth")).toBe("8");
    expect(postedPayload?.get("BookingTimeViewModel.LastMondayYear")).toBe("2026");
    expect(result.courts).toHaveLength(3);
  });

  it("uses the service from the Padelmanie booking link and reads all six grouped courts", async () => {
    const formUrl = "https://booking.reservanto.cz/Modal/?id=24706&seg=1029&sId=113217&sIds=113217";
    const availability = [{
      StartTime: "2027-01-02T07:00:00+01:00",
      EndTime: "2027-01-02T07:30:00+01:00",
      CanBeBooked: true,
      IsFree: true
    }];
    const sources = Array.from({ length: 6 }, (_, index) => ({
      id: index + 1,
      name: `Kurt ${index + 1}`,
      availability
    }));

    const result = await fetchReservantoAvailability({
      clubSlug: "padelmanie",
      formUrl,
      date: "2027-01-02",
      fetchImpl: async (input, init) => {
        if (String(input) === formUrl) return new Response(formHtml());

        const payload = new URLSearchParams(String(init?.body));
        expect(payload.get("BookingServiceViewModel.BookingServiceId")).toBe("113217");
        expect(payload.get("BookingTimeViewModel.LastMondayDay")).toBe("28");
        expect(payload.get("BookingTimeViewModel.LastMondayMonth")).toBe("12");
        expect(payload.get("BookingTimeViewModel.LastMondayYear")).toBe("2026");
        return new Response(`days: ${JSON.stringify([{ locations: [{ groups: [{ sources }] }] }])}`);
      }
    });

    expect(result.courts.map(({ court }) => court)).toEqual(sources.map(({ name }) => name));
    expect(result.courts[5]?.freeSlots).toEqual([{ start: "07:00", end: "07:30" }]);
  });
});

function formHtml(): string {
  return `
    <form id="BookingModel">
      <input name="BookingServiceViewModel.MerchantId" value="22277" />
      <input name="BookingServiceViewModel.BookingServiceId" value="99006" />
      <input name="BookingTimeViewModel.LastMondayDay" value="0" />
      <input name="BookingTimeViewModel.LastMondayMonth" value="0" />
      <input name="BookingTimeViewModel.LastMondayYear" value="0" />
    </form>
  `;
}
