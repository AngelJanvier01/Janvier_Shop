import { describe, expect, it } from "vitest";

import { isValidCustomerDocument } from "@/lib/customer-accounts/documents";
import { readBoundedFormData, RequestBodyTooLarge } from "@/lib/security/request-body";

describe("private uploads", () => {
  it("bounds multipart bytes even without a declared Content-Length", async () => {
    const form = new FormData();
    form.set(
      "proof",
      new File(["%PDF-fixture"], "fixture.pdf", { type: "application/pdf" })
    );
    const request = new Request("https://example.test", { body: form, method: "POST" });
    expect(request.headers.has("content-length")).toBe(false);
    await expect(readBoundedFormData(request, 8)).rejects.toBeInstanceOf(
      RequestBodyTooLarge
    );
  });

  it("accepts a matching MIME, extension and signature", async () => {
    expect(
      await isValidCustomerDocument(
        new File(["%PDF-fixture"], "test.pdf", { type: "application/pdf" })
      )
    ).toBe(true);
    expect(
      await isValidCustomerDocument(
        new File(["%PDF-fixture"], "test.png", { type: "application/pdf" })
      )
    ).toBe(false);
    expect(
      await isValidCustomerDocument(
        new File(["not a PDF"], "test.pdf", { type: "application/pdf" })
      )
    ).toBe(false);
  });
});
