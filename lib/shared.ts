import type { Firm, Command } from "./contracts";
import type { View } from "./engine";
export type Snapshot = {
  firm: Firm;
  view?: View;
  rooms?: { id: string; title: string; created: number; closed?: number }[];
  base: string;
  login?: boolean;
  setup?: boolean;
  email?: string;
  redirect?: string;
};
export type Send = (
  cmd:
    | Command
    | {
        type:
          | "create"
          | "brand"
          | "pay"
          | "reset"
          | "switch"
          | "open"
          | "logout"
          | "login"
          | "list"
          | "reload";
        [key: string]: unknown;
      },
  file?: File,
) => Promise<boolean>;
export const blank: Firm = {
  id: "",
  name: "VELA",
  accent: "#155447",
  logo: "V",
  domain: null,
};
