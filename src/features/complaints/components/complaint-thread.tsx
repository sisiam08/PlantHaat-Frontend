"use client";

import { useEffect, useRef } from "react";

import { attachmentThumbnailUrl } from "@/lib/images/thumbnail";
import { formatLatinDateTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import type { ComplaintCommentView } from "../api";

export interface ComplaintThreadLabels {
  you: string;
  customer: string;
  seller: string;
  admin: string;
  conversation: string;
  internal: string;
  noMessages: string;
  attachments: string;
}

/**
 * Chat-style complaint conversation. The viewer's own messages sit on the
 * right; everyone else on the left. It scrolls only its own container and
 * pins to the newest message when the thread first loads or grows.
 */
export function ComplaintThread({
  comments,
  viewerRole,
  labels,
  onAttachment,
}: {
  comments: ComplaintCommentView[];
  viewerRole: "CUSTOMER" | "SELLER" | "ADMIN";
  labels: ComplaintThreadLabels;
  onAttachment?: (url: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [comments.length]);

  const roleLabel = (role: string, isInternal: boolean) => {
    if (isInternal) return labels.internal;
    if (role === "CUSTOMER") return labels.customer;
    if (role === "SELLER") return labels.seller;
    if (role === "ADMIN") return labels.admin;
    return role;
  };

  return (
    <div
      ref={scroller}
      data-complaint-thread
      className="grid max-h-[60dvh] gap-3 overflow-y-auto overscroll-contain rounded-2xl border border-border/60 bg-secondary/20 p-3"
      role="log"
      aria-label={labels.conversation}
    >
      {comments.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{labels.noMessages}</p>
      ) : (
        comments.map((item) => {
          const own = item.authorRole === viewerRole;
          const internal = Boolean(item.isInternal);
          return (
            <div
              key={item.id}
              className={cn("flex w-full", own ? "justify-end" : "justify-start")}
            >
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm sm:max-w-[70%]",
                  internal
                    ? "border border-dashed border-warning/60 bg-warning/10 text-foreground"
                    : own
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm bg-card text-foreground",
                )}
              >
                <div
                  className={cn(
                    "mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]",
                    own && !internal ? "text-primary-foreground/75" : "text-muted-foreground",
                  )}
                >
                  <span className="font-medium">
                    {own ? labels.you : roleLabel(item.authorRole, internal)}
                  </span>
                  <span>{formatLatinDateTime(item.createdAt)}</span>
                </div>
                <p className="whitespace-pre-wrap break-words">{item.body}</p>
                {item.attachments?.length ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.attachments.map((photo) =>
                      onAttachment ? (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => onAttachment(photo.url)}
                          className="overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          aria-label={labels.attachments}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={attachmentThumbnailUrl(photo.url, 160) ?? photo.url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-20 w-20 object-cover"
                          />
                        </button>
                      ) : (
                        <a
                          key={photo.id}
                          href={photo.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={labels.attachments}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={attachmentThumbnailUrl(photo.url, 160) ?? photo.url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-20 w-20 rounded-lg object-cover"
                          />
                        </a>
                      ),
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

/** Small centred chip for a system/status event in the conversation stream. */
export function ComplaintSystemEvent({ label, time }: { label: string; time: string }) {
  return (
    <div className="flex justify-center">
      <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
        {label} · {formatLatinDateTime(time)}
      </span>
    </div>
  );
}
