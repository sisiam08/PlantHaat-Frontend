"use client";

import { FileText, Image as ImageIcon, Loader2, RotateCcw, Trash2, Upload } from "lucide-react";
import { forwardRef, useId, useRef, useState, type ComponentProps, type DragEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** The only raw file input element. Render it behind a caller-owned visual control. */
export const FileInput = forwardRef<HTMLInputElement, ComponentProps<"input">>(
  function FileInput(props, ref) {
    return <input ref={ref} type="file" {...props} />;
  },
);

export interface UploadFileView {
  name: string;
  size?: number | null;
  url?: string | null;
  type?: string | null;
  progress?: number | null;
}

export interface FileUploadProps {
  id?: string;
  label: string;
  buttonLabel?: string;
  accept?: string;
  maxSizeMb?: number;
  multiple?: boolean;
  disabled?: boolean;
  required?: boolean;
  help?: string;
  error?: string | null;
  success?: string | null;
  value?: UploadFileView | null;
  uploading?: boolean;
  onFiles: (files: File[]) => void;
  onRemove?: () => void;
  onReplace?: () => void;
  className?: string;
  /** Use a wide 3:1 preview for banners instead of the square thumbnail. */
  previewAspect?: "square" | "banner";
}

function matchesAccept(file: File, accept: string | undefined): boolean {
  if (!accept) return true;
  return accept.split(",").some((entry) => {
    const rule = entry.trim().toLowerCase();
    if (!rule) return false;
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
    if (rule.endsWith("/*")) return file.type.toLowerCase().startsWith(rule.slice(0, -1));
    return file.type.toLowerCase() === rule;
  });
}

function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * The only file input in the app. Callers own uploading/removal state; this
 * component owns the outlined button, drag-and-drop, type/size checks, file
 * metadata, progress and the success/error presentation.
 */
export function FileUpload({
  id,
  label,
  buttonLabel,
  accept,
  maxSizeMb = 10,
  multiple = false,
  disabled = false,
  required = false,
  help,
  error,
  success,
  value,
  uploading = false,
  onFiles,
  onRemove,
  onReplace,
  className,
  previewAspect = "square",
}: FileUploadProps) {
  const t = useTranslations("common.upload");
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const describedBy = `${inputId}-help`;

  const acceptFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const tooLarge = list.find((file) => file.size > maxSizeMb * 1024 * 1024);
    if (tooLarge) {
      setLocalError(t("tooLarge", { size: maxSizeMb }));
      return;
    }
    const wrongType = list.find((file) => !matchesAccept(file, accept));
    if (wrongType) {
      setLocalError(t("wrongType"));
      return;
    }
    setLocalError(null);
    onFiles(multiple ? list : [list[0]]);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    acceptFiles(event.dataTransfer.files);
  };

  const trigger = () => inputRef.current?.click();
  const shownError = error ?? localError;
  const isImage = Boolean(value?.url && (value.type?.startsWith("image/") || !value.type));
  const progress = value?.progress;

  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-center gap-1">
        <Label htmlFor={inputId}>
          {label}
          {required ? (
            <span aria-hidden className="ms-0.5 text-destructive">
              *
            </span>
          ) : null}
        </Label>
      </div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        className="sr-only"
        aria-describedby={describedBy}
        aria-invalid={shownError ? true : undefined}
        onChange={(event) => {
          if (event.target.files) acceptFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "grid gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-3 transition-colors",
          dragging && "border-primary bg-secondary/40",
          disabled && "opacity-60",
        )}
      >
        {value ? (
          <div className="flex flex-wrap items-start gap-3">
            <span
              className={cn(
                "grid shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted/30",
                previewAspect === "banner" ? "aspect-[3/1] w-full max-w-xs" : "size-14",
              )}
            >
              {isImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={value.url ?? ""} alt="" className="size-full object-contain" />
              ) : value.name.toLowerCase().endsWith(".pdf") ? (
                <FileText aria-hidden className="size-6 text-muted-foreground" />
              ) : (
                <ImageIcon aria-hidden className="size-6 text-muted-foreground" />
              )}
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-medium">{value.name}</p>
              <p className="text-xs text-muted-foreground">
                {value.size ? fileSize(value.size) : null}
                {uploading ? ` · ${t("uploading")}` : success ? ` · ${success}` : null}
              </p>
              {uploading && typeof progress === "number" ? (
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                  />
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 gap-1">
              {onReplace ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("replace")}
                  title={t("replace")}
                  disabled={disabled || uploading}
                  onClick={() => {
                    onReplace();
                    trigger();
                  }}
                >
                  <RotateCcw aria-hidden />
                </Button>
              ) : null}
              {onRemove ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("remove")}
                  title={t("remove")}
                  disabled={disabled || uploading}
                  onClick={onRemove}
                >
                  <Trash2 aria-hidden />
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-secondary text-secondary-foreground">
              {uploading ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : (
                <Upload aria-hidden className="size-4" />
              )}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={disabled || uploading}
              onClick={trigger}
              aria-describedby={describedBy}
            >
              <Upload aria-hidden />
              {uploading ? t("uploading") : (buttonLabel ?? t("choose"))}
            </Button>
            <span className="text-xs text-muted-foreground">{t("dragHint")}</span>
          </div>
        )}
      </div>
      <p id={describedBy} className="text-xs text-muted-foreground">
        {help ?? t("defaultHelp", { size: maxSizeMb })}
      </p>
      {shownError ? <p className="text-sm text-destructive">{shownError}</p> : null}
      {success && !uploading ? <p className="text-sm text-success">{success}</p> : null}
    </div>
  );
}
