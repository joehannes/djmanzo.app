import { describe, expect, it } from "vitest";
import { MOST_CONTACTS, fillIn, readContacts } from "../worker/outreach";

describe("the crew's letter, before anything is sent", () => {
  it("reads an address book however it was pasted", () => {
    const got = readContacts(
      [
        "ana@example.com",
        "Ben Okoro <ben@example.com>",
        "Carla Diaz, carla@example.com",
        "dan@example.com, Dan Smith",
        '"Eve" <eve@example.com>, Fay <fay@example.com>',
        "   ",
        "not an address at all",
      ].join("\n"),
    );
    expect(got).toEqual([
      { email: "ana@example.com", name: "" },
      { email: "ben@example.com", name: "Ben Okoro" },
      { email: "carla@example.com", name: "Carla Diaz" },
      { email: "dan@example.com", name: "Dan Smith" },
      { email: "eve@example.com", name: "Eve" },
      { email: "fay@example.com", name: "Fay" },
    ]);
  });

  it("writes to a person once, however many times they are in the list", () => {
    const got = readContacts("sam@example.com\nSam <SAM@example.com>\nsam@example.com, Sam Lee");
    expect(got).toHaveLength(1);
    // The name is kept from whichever line carried one.
    expect(got[0].email).toBe("sam@example.com");
    expect(got[0].name).toBeTruthy();
  });

  it("will not take a list longer than it says it will", () => {
    const many = Array.from({ length: MOST_CONTACTS + 40 }, (_, i) => `p${i}@example.com`).join("\n");
    expect(readContacts(many)).toHaveLength(MOST_CONTACTS);
  });

  it("addresses each person by name, and by their address when none was pasted", () => {
    const body = "Hi {name}, here is a thing.\n{vouchers}\nSee you.";
    expect(fillIn(body, { email: "ben@example.com", name: "Ben" }, ["LINE-1"])).toBe("Hi Ben, here is a thing.\nLINE-1\nSee you.");
    expect(fillIn(body, { email: "ana@example.com", name: "" }, ["LINE-1"])).toContain("Hi ana,");
  });

  it("never swallows the gift: a letter that forgets to ask for it still carries it", () => {
    const out = fillIn("Hi {name}, no placeholder here.", { email: "a@b.c", name: "Al" }, ["LINE-1", "LINE-2"]);
    expect(out).toContain("LINE-1");
    expect(out).toContain("LINE-2");
  });

  it("prints every voucher a person was given, not only the first", () => {
    const out = fillIn("{vouchers}", { email: "a@b.c", name: "Al" }, ["ONE", "TWO", "THREE"]);
    expect(out.split("\n")).toEqual(["ONE", "TWO", "THREE"]);
  });
});
