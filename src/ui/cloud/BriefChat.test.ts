import { flushSync, mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BriefTurn } from "../../api/prompt-assist";
import { setLang } from "../../i18n";
import BriefChat from "./BriefChat.svelte";
import { forgetPromptTemplates } from "./prompt-template-cache";

const briefChat = vi.hoisted(() => vi.fn());
vi.mock("../../api/prompt-assist", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/prompt-assist")>()),
  briefChat,
}));
const fetchPromptTemplates = vi.hoisted(() => vi.fn());
vi.mock("../../api/prompt-templates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/prompt-templates")>()),
  fetchPromptTemplates,
}));

const LOOK = {
  slug: "coffee-pour",
  title: "Coffee pour",
  eyebrow: "",
  description: "",
  categories: ["Marketing"],
  video: "https://example.test/coffee.mp4",
  aspectRatio: "9:16" as const,
  fields: [],
  prompt: [],
  defaultPrompt: "Slow pours and steam.",
};

const ASKING: BriefTurn = {
  reply: "An ad for your iced coffee. A few quick questions.",
  questions: [
    {
      id: "audience",
      question: "Who is it for?",
      options: ["Students", "Office workers"],
      multi: false,
    },
  ],
  references: ["coffee-pour"],
  uploads: "Add a photo of the iced coffee.",
  limitations: ["Motify cannot film real people."],
  aspect: "16:9",
  seconds: 15,
  ready: false,
  recap: [],
  title: null,
  brief: null,
};

const READY: BriefTurn = {
  ...ASKING,
  reply: "Here is the plan.",
  questions: [],
  references: [],
  uploads: null,
  limitations: [],
  ready: true,
  recap: ["Iced coffee for students"],
  title: "Iced coffee promo",
  brief: "A promo for Kopi iced coffee.\nLength: 15 seconds.",
};

const settle = async () => {
  for (let index = 0; index < 4; index += 1) {
    await Promise.resolve();
    await tick();
  }
  flushSync();
};

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((item) =>
    item.textContent?.includes(name),
  );
  if (!found) throw new Error(`No button "${name}"`);
  return found;
}

describe("BriefChat", () => {
  let component: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    setLang("en");
    forgetPromptTemplates();
    fetchPromptTemplates.mockResolvedValue([LOOK]);
    briefChat.mockReset();
  });

  afterEach(() => {
    if (component) void unmount(component);
    component = undefined;
    document.body.innerHTML = "";
  });

  it("asks with options, then shows the plan and its price before anything is made", async () => {
    briefChat.mockResolvedValueOnce(ASKING).mockResolvedValueOnce(READY);
    const onConfirm = vi.fn();
    component = mount(BriefChat, {
      target: document.body,
      props: {
        prompt: "ad for my iced coffee",
        notes: "Business name: Kopi Corner",
        initialAspect: "9:16",
        maxSeconds: 30,
        onConfirm,
      },
    });
    await settle();

    const first = briefChat.mock.calls[0]![0];
    expect(first.messages).toEqual([
      { role: "user", text: "ad for my iced coffee" },
    ]);
    expect(first.notes).toBe("Business name: Kopi Corner");
    expect(first.maxSeconds).toBe(30);

    expect(document.body.textContent).toContain("Who is it for?");
    expect(document.body.textContent).toContain("Where will you post it?");
    expect(document.body.textContent).toContain("Add a voice over?");
    expect(document.body.textContent).toContain(
      "Motify cannot film real people.",
    );
    expect(document.body.textContent).toContain(
      "Add a photo of the iced coffee.",
    );
    // The welcome answers' shape wins over the planner's guess.
    expect(button("TikTok or Reels").getAttribute("aria-pressed")).toBe("true");

    button("Students").click();
    button("No, music and text").click();
    document
      .querySelector<HTMLButtonElement>('[aria-label="Coffee pour"]')!
      .click();
    flushSync();
    document.querySelector<HTMLFormElement>(".bc-compose")!.requestSubmit();
    await settle();

    const second = briefChat.mock.calls[1]![0];
    expect(second.messages.at(-1).text).toBe(
      "Who is it for? Students\nShape: 9:16\nVoice over: no\nLook: Coffee pour",
    );
    expect(document.body.textContent).toContain("Iced coffee promo");
    expect(document.body.textContent).toContain("Iced coffee for students");
    expect(document.body.textContent).toContain("Continue");

    button("Continue").click();
    expect(onConfirm).toHaveBeenCalledOnce();
    const result = onConfirm.mock.calls[0]![0];
    expect(result).toMatchObject({
      aspect: "9:16",
      voiceover: false,
      seconds: 15,
      title: "Iced coffee promo",
    });
    expect(result.brief).toContain("A promo for Kopi iced coffee.");
    expect(result.brief).toContain("LOOK: take only the visual style");
    expect(result.brief).toContain("Slow pours and steam.");
  });

  it("offers a retry when the planner cannot answer, and goes back on Back", async () => {
    briefChat
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(ASKING);
    const onCancel = vi.fn();
    component = mount(BriefChat, {
      target: document.body,
      props: { prompt: "ad", onCancel },
    });
    await settle();
    expect(document.body.textContent).toContain("could not answer");
    button("Try again").click();
    await settle();
    expect(document.body.textContent).toContain("Who is it for?");
    button("Back").click();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("keeps voice over off and points to the plans when the plan has none", async () => {
    briefChat.mockResolvedValueOnce(ASKING);
    const onUpgrade = vi.fn();
    component = mount(BriefChat, {
      target: document.body,
      props: { prompt: "ad", voiceLocked: true, onUpgrade },
    });
    await settle();
    expect(briefChat.mock.calls[0]![0].voiceOver).toBe(false);
    button("Voice over comes with paid plans").click();
    expect(onUpgrade).toHaveBeenCalledOnce();
  });
});
