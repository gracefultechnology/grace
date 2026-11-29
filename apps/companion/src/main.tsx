// spec/companion/index.md, "Story: Keep companion navigation, naming and semantic tokens consistent"
import { Capacitor } from "@capacitor/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, createCompanionRuntime, createDemoCompanionStarts } from "./App.tsx";
import "./main.css";

const container = document.getElementById("root");
if (container) {
  const runtime = createCompanionRuntime({
    native: Capacitor.isNativePlatform(),
    starts: createDemoCompanionStarts(),
  });
  createRoot(container).render(
    <StrictMode>
      <App runtime={runtime} />
    </StrictMode>,
  );
}
