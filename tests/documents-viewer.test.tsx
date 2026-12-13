import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/features/admin/api", () => ({
  fetchAdminSellerDocument: vi.fn(),
}));

import { fetchAdminSellerDocument } from "@/features/admin/api";
import { DocumentViewer } from "@/features/admin/components/documents-viewer";
import type { AdminSellerDocument } from "@/features/admin/types";

const mockedFetch = vi.mocked(fetchAdminSellerDocument);

const document: AdminSellerDocument = {
  id: "doc1",
  sellerProfileId: "sp1",
  type: "NID_FRONT",
  createdAt: new Date("2026-12-11T10:00:00.000Z").toISOString(),
};

function renderViewer(documents: AdminSellerDocument[] = [document]) {
  return render(<DocumentViewer sellerId="sp1" documents={documents} />);
}

describe("DocumentViewer", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:mock") as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL;
  });

  it("shows the empty state when there are no documents", () => {
    renderViewer([]);
    expect(screen.getByText("noDocuments")).toBeInTheDocument();
  });

  it("uses an authenticated same-origin link for PDFs instead of a blob iframe", async () => {
    let resolve!: (value: { blob: Blob; contentType: string }) => void;
    mockedFetch.mockReturnValueOnce(
      new Promise((settle) => {
        resolve = settle;
      }),
    );
    renderViewer();

    await userEvent.click(screen.getByRole("button", { name: "viewDocument" }));
    expect(screen.getByText("loadingDocument")).toBeInTheDocument();

    resolve({ blob: new Blob(["pdf"], { type: "application/pdf" }), contentType: "application/pdf" });

    const link = await screen.findByRole("link", { name: "openDocument" });
    expect(link).toHaveAttribute(
      "href",
      "/api/v1/admin/sellers/sp1/documents/doc1",
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByText("openDocumentHint")).toBeInTheDocument();
    expect(globalThis.document.querySelector("iframe")).not.toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith("sp1", "doc1");
  });

  it("renders an image preview for image documents", async () => {
    mockedFetch.mockResolvedValueOnce({
      blob: new Blob(["image"], { type: "image/png" }),
      contentType: "image/png",
    });
    renderViewer();

    await userEvent.click(screen.getByRole("button", { name: "viewDocument" }));

    expect(await screen.findByAltText("NID_FRONT")).toBeInTheDocument();
  });

  it("shows an error and allows retrying the failed preview", async () => {
    mockedFetch
      .mockRejectedValueOnce(new Error("DOCUMENT_500"))
      .mockResolvedValueOnce({
        blob: new Blob(["pdf"], { type: "application/pdf" }),
        contentType: "application/pdf",
      });
    renderViewer();

    await userEvent.click(screen.getByRole("button", { name: "viewDocument" }));
    expect(await screen.findByText("documentError")).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "viewDocument" });
    expect(retry).toBeEnabled();

    await userEvent.click(retry);
    expect(await screen.findByRole("link", { name: "openDocument" })).toBeInTheDocument();
    expect(screen.queryByText("documentError")).not.toBeInTheDocument();
  });
});
