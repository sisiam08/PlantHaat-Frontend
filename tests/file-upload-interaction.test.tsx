import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FileUpload } from "@/components/forms/file-upload";
import en from "@/messages/en.json";

function renderUpload(props: Partial<React.ComponentProps<typeof FileUpload>> = {}) {
  const onFiles = vi.fn();
  const onRemove = vi.fn();
  const onReplace = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <FileUpload
        label="Logo"
        buttonLabel="Upload logo"
        accept="image/jpeg,image/png,image/webp"
        onFiles={onFiles}
        onRemove={onRemove}
        onReplace={onReplace}
        {...props}
      />
    </NextIntlClientProvider>,
  );
  return { onFiles, onRemove, onReplace };
}

function selectFile(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  fireEvent.change(input);
}

function fileInput(): HTMLInputElement {
  return document.querySelector('input[type="file"]') as HTMLInputElement;
}

describe("FileUpload dashboard interaction", () => {
  let clickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    clickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
  });

  afterEach(() => {
    clickSpy.mockRestore();
  });

  it("opens the hidden file input from the visible upload button", () => {
    renderUpload();
    fireEvent.click(screen.getByRole("button", { name: /upload logo/i }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it("passes a selected image file to the caller", () => {
    const { onFiles } = renderUpload();
    const file = new File(["logo-bytes"], "logo.png", { type: "image/png" });
    selectFile(fileInput(), file);
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(onFiles.mock.calls[0][0][0]).toBe(file);
  });

  it("rejects a disallowed file type without calling the caller", () => {
    const { onFiles } = renderUpload();
    const file = new File(["gif-bytes"], "logo.gif", { type: "image/gif" });
    selectFile(fileInput(), file);
    expect(onFiles).not.toHaveBeenCalled();
    expect(screen.getByText("This file type is not allowed.")).toBeInTheDocument();
  });

  it("supports replacing and removing an existing image", () => {
    const { onRemove, onReplace } = renderUpload({
      value: { name: "logo", url: "https://cdn.test/logo.png", type: "image/png" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect(onReplace).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
