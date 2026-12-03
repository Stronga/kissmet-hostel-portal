import { MaintenanceNotice } from "./components/MaintenanceNotice";
import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles/index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <MaintenanceNotice><App /></MaintenanceNotice>
  </React.StrictMode>
);
