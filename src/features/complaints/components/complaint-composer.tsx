"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Sticky complaint composer. Enter sends, Shift+Enter inserts a newline, and
 * an empty or in-flight message cannot be submitted twice.
 */
export function ComplaintComposer({
  value,
  onChange,
  onSend,
  pending = false,
  placeholder,
  sendLabel,
  sendingLabel,
  hint,
  leading,
  label,
  textareaId,
  required = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  pending?: boolean;
  placeholder: string;
  sendLabel: string;
  sendingLabel?: string;
  hint?: string;
  leading?: ReactNode;
  label?: ReactNode;
  textareaId?: string;
  required?: boolean;
}) {
  const canSend = value.trim().length > 0 && !pending;
  const hintId = textareaId ? `${textareaId}-hint` : undefined;

  return (
    <div className="sticky bottom-0 grid w-full min-w-0 gap-2 rounded-2xl border border-border/60 bg-background/95 px-3 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      {label ? <Label htmlFor={textareaId}>{label}</Label> : null}
      {leading ? <div className="min-w-0">{leading}</div> : null}
      <Textarea
        id={textareaId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (canSend) onSend();
          }
        }}
        rows={2}
        placeholder={placeholder}
        aria-label={label ? undefined : placeholder}
        aria-required={required || undefined}
        aria-describedby={hintId}
      />
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <span id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </span>
        <Button
          type="button"
          variant="cta"
          className="min-h-11"
          disabled={!canSend}
          onClick={onSend}
        >
          {pending ? (sendingLabel ?? sendLabel) : sendLabel}
        </Button>
      </div>
    </div>
  );
}
