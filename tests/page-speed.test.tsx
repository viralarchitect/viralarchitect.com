// @vitest-environment-options {"url":"https://www.viralarchitect.com/"}
import { expect, test, vi } from "vitest";
import { filterVital } from "@/components/PageSpeed";
import { SITE_URL } from "@/lib/seo";

vi.mock("@vercel/speed-insights/next", () => ({ SpeedInsights: () => null }));

test("only reports the canonical portfolio URL, with no link parameters or fragments", () => {
  const event = { type: "vital" as const, url: SITE_URL + "/?token=example#private", route: "/" };
  expect(filterVital(event)).toEqual({ ...event, url: SITE_URL + "/" });
  for (const url of ["https://preview.vercel.app/", SITE_URL + "/private", "invalid"]) {
    expect(filterVital({ ...event, url })).toBeNull();
  }
  expect(filterVital({ ...event, route: "/private" })).toBeNull();
  history.pushState(null, "", "/unlisted");
  expect(filterVital(event)).toBeNull();
});
