import test from "node:test";
import assert from "node:assert/strict";
import { simulate } from "../simulation/runtime";
test("Le raccourci de simulation bascule directement vers le bon rôle", () => {
  let stored = "";
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (k: string, v: string) => {
        stored = v;
      },
    },
  });
  try {
    const begin = simulate({ type: "reset" });
    assert.equal(begin.view?.role, "owner");
    const next = simulate({
      type: "propose",
      method: "counsel",
      order: "parallel",
    }).view!;
    for (const value of ["buyer", "seller"]) {
      assert.equal(simulate({ type: "switch", value }).view?.role, value);
      simulate({ type: "approve", revision: next.revision });
    }
    assert.equal(
      simulate({ type: "switch", value: "verifier" }).view?.subjects.length,
      2,
    );
    for (const side of ["buyer", "seller"])
      simulate({
        type: "attest",
        side,
        reference: "REF-test",
        days: 1,
        channel: side === "buyer" ? "counsel" : "mandate",
        confirmed: true,
      });
    assert.equal(
      simulate({ type: "switch", value: "" }).view!.contacts.length,
      0,
    );
    simulate({ type: "publish", level: 3 });
    assert.equal(
      simulate({ type: "switch", value: "buyer" }).view?.contacts.length,
      1,
    );
  } finally {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});
