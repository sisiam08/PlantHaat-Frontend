import { redirect } from "next/navigation";

export default function SellerNewProductPage() {
  redirect("/seller/products?product=new");
}
