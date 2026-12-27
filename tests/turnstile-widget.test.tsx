import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TurnstileWidget } from "@/components/TurnstileWidget";

afterEach(() => {
  cleanup();
  delete window.turnstile;
  document
    .querySelectorAll('script[src*="challenges.cloudflare.com"]')
    .forEach((el) => el.remove());
});

test("retries a failed script download and ignores callbacks from a removed widget", () => {
  const update = vi.fn();
  const { rerender, unmount } = render(
    <TurnstileWidget siteKey="test" onChange={update} key="first" />,
  );
  const script = () =>
    document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com"]')!;
  const first = script();
  fireEvent.error(first);
  expect(update).toHaveBeenLastCalledWith(null);
  rerender(<TurnstileWidget siteKey="test" onChange={update} key="retry" />);
  expect(first.isConnected).toBe(false);
  expect(script()).not.toBe(first);

  const remove = vi.fn();
  let callback!: (value: string) => void;
  window.turnstile = {
    render(_, params) {
      callback = params.callback;
      expect(params.size).toBe("compact");
      return "widget";
    },
    remove,
  };
  fireEvent.load(script());
  callback("valid");
  expect(update).toHaveBeenLastCalledWith("valid");
  unmount();
  expect(remove).toHaveBeenCalledWith("widget");
  callback("stale");
  expect(update).toHaveBeenLastCalledWith("valid");
});
