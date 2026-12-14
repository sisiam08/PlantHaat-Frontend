"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { useAuth } from "@/features/auth/auth-provider";
import { StarRating } from "@/features/catalog/components/product-card";
import { queryKeys } from "@/lib/api/query-keys";
import { formatLatinDateTime } from "@/lib/format/date";
import { reviewsApi, type ReviewView } from "../api";
import { RatingStars } from "./rating-stars";

export function ReviewsList({ slug }: { slug: string }) {
  const t = useTranslations("reviews");
  const { user } = useAuth();
  const queryKey = queryKeys.catalog.productReviews(slug);
  const query = useQuery({
    queryKey,
    queryFn: () => reviewsApi.forProduct(slug),
  });

  if (query.isLoading) {
    return <Skeleton className="h-24 w-full rounded-2xl" />;
  }

  const reviews = query.data?.data ?? [];

  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">{t("title")}</h2>
      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {reviews.map((review) => {
            const isMine = Boolean(user) && user?.id === review.customer.id;
            return (
              <Card key={review.id} className="rounded-2xl">
                <CardContent className="grid gap-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{review.customer.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatLatinDateTime(review.createdAt)}
                    </span>
                  </div>
                  <StarRating value={review.rating} />
                  {review.title ? <p className="font-medium">{review.title}</p> : null}
                  {review.comment ? (
                    <p className="text-muted-foreground">{review.comment}</p>
                  ) : null}
                  {review.sellerReply ? (
                    <p className="rounded-lg bg-muted/50 p-2 text-xs">
                      <span className="font-medium">{t("sellerReplied")}: </span>
                      {review.sellerReply}
                    </p>
                  ) : null}
                  {isMine && review.canEdit ? (
                    <div className="flex items-center gap-1 pt-1">
                      <ReviewEditDialog slug={slug} review={review} />
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ReviewEditDialog({ slug, review }: { slug: string; review: ReviewView }) {
  const t = useTranslations("reviews");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(review.rating);
  const [comment, setComment] = useState(review.comment ?? "");

  const update = useMutation({
    mutationFn: () =>
      reviewsApi.update(review.id, {
        rating,
        comment: comment.trim() || undefined,
      }),
    onSuccess: async () => {
      toast.success(t("updated"));
      setOpen(false);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.catalog.productReviews(slug),
      });
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Pencil aria-hidden />
          {t("edit")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("editTitle")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label>{t("rating")}</Label>
            <RatingStars
              value={rating}
              onChange={setRating}
              idPrefix={`edit-rating-${review.id}`}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`comment-${review.id}`}>{t("comment")}</Label>
            <Textarea
              id={`comment-${review.id}`}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={4}
            />
          </div>
          <Button variant="cta" disabled={update.isPending} onClick={() => update.mutate()}>
            {t("save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
