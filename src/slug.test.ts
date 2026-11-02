import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { slugifyName } from "./slug.js";

describe("slugifyName", () => {
  test("strips accents to their base letter instead of dropping them", () => {
    assert.equal(slugifyName("Zoë", "Character"), "zoe");
    assert.equal(slugifyName("Éowyn the Bold", "Character"), "eowyn_the_bold");
  });

  test("throws when nothing usable is left", () => {
    assert.throws(() => slugifyName("李!", "Campaign"), /Campaign name "李!" doesn't produce a usable slug/);
  });
});
