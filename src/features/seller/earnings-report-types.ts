export interface SellerEarningsReportRow {
  shopOrderId: string;
  shopOrderNumber: string;
  orderNumber: string;
  paymentMethod: string;
  deliveredAt: string | null;
  grossProductSales: string;
  deliveryCollected: string;
  platformFee: string;
  courierCharge: string;
  codFee: string;
  netAfterCourier: string;
  walletNet: string;
  freeDelivery: boolean;
  matched: boolean;
  courierSource: "MATCHED" | "REPORTED" | "ESTIMATE";
}

export interface SellerEarningsReport {
  from: string;
  to: string;
  rows: SellerEarningsReportRow[];
  returnLosses: SellerReturnLossRow[];
  summary: {
    returnLossTotal: string;
    returnLossCount: number;
    grossProductSales: string;
    deliveryCollected: string;
    platformFee: string;
    courierCharge: string;
    codFee: string;
    netAfterCourier: string;
    walletNet: string;
    orderCount: number;
  };
  series: { date: string; net: string }[];
  legend: { matched: string; estimated: string; codFeePercent: number };
}

export interface SellerReturnLossRow {
  shopOrderId: string;
  shopOrderNumber: string;
  orderNumber: string;
  paymentMethod: string;
  status: string;
  pickedUpAt: string | null;
  cancelledAt: string | null;
  courierCharge: string;
  matched: boolean;
  source: "MATCHED" | "REPORTED" | "ESTIMATE";
}
