import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

// The reset form once sent "password" while the server asked for "newPassword", so no reset link ever worked.
describe("reset password form", () => {
  it("sends the field names the server validates", () => {
    const page = read("src/app/(auth)/reset-password/page.tsx");
    const server = read("src/server/services/auth.ts");
    const schema = server.slice(server.indexOf("function resetPasswordWithToken"), server.indexOf(".refine", server.indexOf("function resetPasswordWithToken")));
    expect(schema).toContain("newPassword:");
    expect(page).toMatch(/<NewPasswordPair name="newPassword"/);
    expect(page).toContain('name="token"');
  });
});
