import { configure } from "@testing-library/dom";

// The workspace mounts React Flow; its first paint can outlast the 1s default
// on a busy machine. A slow render is not a wrong one.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no CSS.escape, and the app uses it to look a card up by id. Without
// this the uncaught TypeError fails the whole run (exit 1) even though every test passes.
if (typeof globalThis.CSS === "undefined" || typeof globalThis.CSS.escape !== "function") {
  Object.defineProperty(globalThis, "CSS", {
    configurable: true,
    value: {
      ...(globalThis.CSS ?? {}),
      escape: (value: string) => String(value).replace(/[^a-zA-Z0-9_ -￿-]/g, (c) => `\\${c}`),
    },
  });
}

// jsdom has no PointerEvent, so fireEvent.pointerDown falls back to a bare Event that carries no
// clientX, button or pointerId. A MouseEvent that adds the pointer fields is all the whiteboard needs.
// (Only where there is a DOM at all: some suites run in plain node.)
if (typeof globalThis.MouseEvent !== "undefined" && typeof globalThis.PointerEvent === "undefined") {
  class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? "mouse";
      this.isPrimary = init.isPrimary ?? true;
    }
  }
  Object.defineProperty(globalThis, "PointerEvent", { configurable: true, value: PointerEventPolyfill });
}

// Node 24's undici Request rejects jsdom's AbortSignal ("Expected signal to be an instance of AbortSignal").
// React Router's createMemoryRouter passes jsdom's AbortController.signal to `new Request(...)`, which throws
// before the router can mount. Bridge that mismatch in test environments without altering Request semantics.
if (typeof globalThis.Request === "function" && typeof globalThis.AbortController === "function") {
  try {
    new globalThis.Request("http://localhost", { signal: new globalThis.AbortController().signal });
  } catch {
    const NativeRequest = globalThis.Request;
    globalThis.Request = class JsdomCompatibleRequest extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        if (init && "signal" in init && init.signal !== undefined) {
          const { signal, ...rest } = init;
          super(input, rest);
          Object.defineProperty(this, "signal", { configurable: true, value: signal });
        } else {
          super(input, init);
        }
      }
    } as typeof Request;
  }
}
