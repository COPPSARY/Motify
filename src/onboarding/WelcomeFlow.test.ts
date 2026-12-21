import { flushSync, mount, tick, unmount } from "svelte";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { setLang } from "../i18n";
import WelcomeFlow from "./WelcomeFlow.svelte";
import { welcomeProfile } from "./welcome";

const settle = async () => {
  await Promise.resolve();
  await tick();
  flushSync();
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
};

describe("WelcomeFlow", () => {
  let component: ReturnType<typeof mount> | undefined;
  const onDone = vi.fn();
  const onSkip = vi.fn();

  beforeAll(() => setLang("en"));
  afterEach(() => {
    if (component) unmount(component);
    component = undefined;
    document.body.replaceChildren();
    vi.clearAllMocks();
  });

  const open = async (name = "Prom Sereyreaksa") => {
    component = mount(WelcomeFlow, {
      target: document.body,
      props: { onDone, onSkip, name },
    });
    await settle();
  };
  const buttons = () => [
    ...document.querySelectorAll<HTMLButtonElement>("button"),
  ];
  const withText = (text: string) =>
    buttons().find((b) => b.textContent?.trim().startsWith(text))!;
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };
  const press = async (key: string) => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key }));
    await settle();
  };

  it("starts by asking how they heard about us, with nothing chosen", async () => {
    await open();
    expect(document.body.textContent).toContain("How did you hear about us?");
    expect(document.body.textContent).toContain("Genuinely curious");
    expect(withText("Continue").disabled).toBe(true);
    expect(
      document.querySelectorAll('[role="radio"][aria-checked="true"]').length,
    ).toBe(0);
    // Nothing to go back to on the first question.
    expect(withText("Back")).toBeUndefined();
  });

  it("walks the four questions and hands back the answers", async () => {
    await open();
    await click(withText("TikTok"));
    await click(withText("Continue"));
    expect(document.body.textContent).toContain("What best describes you?");
    await click(withText("Founder"));
    await click(withText("Continue"));
    expect(document.body.textContent).toContain("What should we make today?");
    // The last question greets them by first name.
    expect(document.body.textContent).toContain("It all comes together, Prom");
    await click(withText("Talking-head"));
    await click(withText("Continue"));
    // Last, how to start: nobody is pushed into writing a prompt.
    expect(document.body.textContent).toContain("How do you want to start?");
    expect(withText("Get started").disabled).toBe(true);
    await click(withText("Open an empty editor"));
    await click(withText("Get started"));
    expect(onDone).toHaveBeenCalledWith({
      source: "tiktok",
      role: "founder",
      videoType: "talking-head",
      start: "empty",
    });
  });

  it("moves on with Enter once a question is answered", async () => {
    await open();
    await press("Enter");
    expect(document.body.textContent).toContain("How did you hear about us?");
    await click(withText("Friend"));
    await press("Enter");
    expect(document.body.textContent).toContain("What best describes you?");
  });

  it("keeps an answer when they go back", async () => {
    await open("");
    await click(withText("Google"));
    await click(withText("Continue"));
    await click(withText("Back"));
    expect(
      document
        .querySelector('[role="radio"][aria-checked="true"]')
        ?.textContent?.trim(),
    ).toBe("Google");
  });

  it("lets them skip", async () => {
    await open();
    await click(withText("Skip"));
    expect(onSkip).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("welcomeProfile", () => {
  it("saves what they answered and leaves out what they did not", () => {
    expect(
      welcomeProfile({
        source: null,
        role: "creator",
        videoType: "vlog",
        start: "footage",
      }),
    ).toEqual({ role: "creator", videoType: "vlog" });
  });
});
