// W1: pe iPhone (iOS 16.4+), între „Add” în selector și evenimentul change trec 1–2 minute fără niciun loader.
// openFilePicker arată ecranul de pregătire (onPreparing) și îl ascunde la change, cancel sau după timeout.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openFilePicker } from "@/lib/picker";

class FakeInput extends EventTarget {
  type = "";
  accept = "";
  multiple = false;
  files: File[] | null = null;
  style: Record<string, string> = {};
  click = vi.fn();
  remove = vi.fn();
  setAttribute = vi.fn();
}

function env(visible = true) {
  const inputs: FakeInput[] = [];
  const doc = Object.assign(new EventTarget(), {
    visibilityState: visible ? "visible" : "hidden",
    createElement: () => {
      const i = new FakeInput();
      inputs.push(i);
      return i;
    },
    body: { appendChild: vi.fn() },
  });
  const win = new EventTarget();
  return { inputs, doc, win };
}

const png = () => new File([new Uint8Array([1])], "a.jpg", { type: "image/jpeg" });

function open(ios: boolean, e = env()) {
  const onFiles = vi.fn();
  const onPreparing = vi.fn();
  const dispose = openFilePicker({
    accept: "image/*,video/*",
    multiple: true,
    ios,
    onFiles,
    onPreparing,
    timeoutMs: 1000,
    doc: e.doc as unknown as Document,
    win: e.win as unknown as Window,
  });
  return { ...e, onFiles, onPreparing, dispose, input: e.inputs[0] };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("openFilePicker", () => {
  it("creates an input in the page and opens it synchronously (Safari keeps the gesture)", () => {
    const t = open(false);
    expect(t.doc.body.appendChild).toHaveBeenCalledWith(t.input);
    expect(t.input.type).toBe("file");
    expect(t.input.multiple).toBe(true);
    expect(t.input.accept).toBe("image/*,video/*");
    expect(t.input.click).toHaveBeenCalledTimes(1);
  });

  it("iOS: shows the preparing state right on click, hides it when change arrives with the files", () => {
    const t = open(true);
    expect(t.onPreparing).toHaveBeenLastCalledWith(true);
    t.input.files = [png()];
    t.input.dispatchEvent(new Event("change"));
    expect(t.onPreparing).toHaveBeenLastCalledWith(false);
    expect(t.onFiles).toHaveBeenCalledWith([expect.any(File)]);
    expect(t.input.remove).toHaveBeenCalled();
  });

  it("other phones: preparing only when the page gets focus back without a change event yet", () => {
    const t = open(false);
    expect(t.onPreparing).not.toHaveBeenCalledWith(true);
    t.win.dispatchEvent(new Event("focus"));
    expect(t.onPreparing).toHaveBeenLastCalledWith(true);
  });

  it("cancel event hides the preparing state and does not call onFiles", () => {
    const t = open(true);
    t.input.dispatchEvent(new Event("cancel"));
    expect(t.onPreparing).toHaveBeenLastCalledWith(false);
    expect(t.onFiles).not.toHaveBeenCalled();
  });

  it("after the timeout the preparing state goes away, but a late change still delivers the files", () => {
    const t = open(true);
    vi.advanceTimersByTime(1000);
    expect(t.onPreparing).toHaveBeenLastCalledWith(false);
    t.input.files = [png()];
    t.input.dispatchEvent(new Event("change"));
    expect(t.onFiles).toHaveBeenCalledTimes(1);
  });

  it("focus re-arms the timeout (time spent choosing in the picker does not count)", () => {
    const t = open(true);
    vi.advanceTimersByTime(900);
    t.win.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(900);
    expect(t.onPreparing).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(100);
    expect(t.onPreparing).toHaveBeenLastCalledWith(false);
  });

  it("empty change = cancel; dispose stops everything", () => {
    const t = open(true);
    t.input.files = [];
    t.input.dispatchEvent(new Event("change"));
    expect(t.onFiles).not.toHaveBeenCalled();
    expect(t.onPreparing).toHaveBeenLastCalledWith(false);

    const u = open(false);
    u.dispose();
    u.win.dispatchEvent(new Event("focus"));
    expect(u.onPreparing).not.toHaveBeenCalledWith(true);
    expect(u.input.remove).toHaveBeenCalled();
  });
});
