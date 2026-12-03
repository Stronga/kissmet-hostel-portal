import { MaintenanceNotice } from "./components/MaintenanceNotice";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./design-system/tokens.css";
import "./design-system/components.css";
import "./styles/index.css";
import "./styles/dashboard.css";
import "./styles/modules.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MaintenanceNotice><App /></MaintenanceNotice>
  </StrictMode>
);
