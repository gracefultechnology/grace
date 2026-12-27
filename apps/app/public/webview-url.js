if (typeof globalThis.URL.parse !== "function") {
  Object.defineProperty(globalThis.URL, "parse", {
    configurable: true,
    writable: true,
    value(input, base) {
      try {
        return new globalThis.URL(input, base);
      } catch {
        return null;
      }
    },
  });
}
