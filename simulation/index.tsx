import { createRoot } from "react-dom/client";
import App from "../app/terminal";
import { simulate } from "./runtime";
import "../app/style.css";
createRoot(document.getElementById("root")!).render(
  <App simulate={simulate} />,
);
