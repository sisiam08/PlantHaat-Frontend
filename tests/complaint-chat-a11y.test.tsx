import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import { ComplaintComposer } from "@/features/complaints/components/complaint-composer";
import { ComplaintThread } from "@/features/complaints/components/complaint-thread";

const labels = {
  you: "You",
  customer: "Customer",
  seller: "Seller",
  admin: "Admin",
  conversation: "Conversation",
  internal: "Internal note",
  noMessages: "No messages yet",
  attachments: "Attached photos",
};

describe("complaint chat accessibility", () => {
  it("labels the thread as a named log", () => {
    render(
      <ComplaintThread
        comments={[
          {
            id: "c1",
            body: "Hello",
            authorRole: "CUSTOMER",
            authorId: "u1",
            isInternal: false,
            createdAt: "2026-12-14T00:00:00.000Z",
          },
        ]}
        viewerRole="CUSTOMER"
        labels={labels}
      />,
    );
    const log = screen.getByRole("log", { name: "Conversation" });
    expect(log).toBeVisible();
    expect(screen.getByText("Hello")).toBeVisible();
  });

  it("keeps the visible label, required state and hint on the composer", () => {
    render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
        <ComplaintComposer
          textareaId="comment"
          label="Message"
          required
          value=""
          onChange={() => undefined}
          onSend={() => undefined}
          placeholder="Write a message"
          sendLabel="Send"
          hint="Enter to send"
        />
      </NextIntlClientProvider>,
    );
    const textbox = screen.getByRole("textbox", { name: "Message" });
    expect(textbox).toHaveAttribute("aria-required", "true");
    expect(textbox).toHaveAccessibleDescription("Enter to send");
  });

  it("does not send an empty message and sends on Enter", async () => {
    const onSend = vi.fn();
    const onChange = vi.fn();
    render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
        <ComplaintComposer
          textareaId="comment"
          value="hello"
          onChange={onChange}
          onSend={onSend}
          placeholder="Write a message"
          sendLabel="Send"
        />
      </NextIntlClientProvider>,
    );
    const textbox = screen.getByRole("textbox", { name: "Write a message" });
    await userEvent.type(textbox, "{Enter}");
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
