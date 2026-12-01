import { redirect } from "next/navigation";

export default async function SellerEditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/seller/products?product=${encodeURIComponent(id)}`);
}
