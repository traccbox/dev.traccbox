import React from "react";
import { useLocation } from "react-router-dom";
import PayoutDashboard, { PAYOUT_TABS } from "./PayoutDashboard";

/** The URL decides which tab shows, so sidebar links and tabs stay in step. */
const PayoutFeature: React.FC = () => {
  const path = useLocation().pathname.replace(/\/+$/, "");
  // Older links that are still accepted.
  const aliases: Record<string, string> = {
    "/dashboard/payout/payslip": "/dashboard/payout/payslips",
    "/dashboard/payout/clockin": "/dashboard/payout/clock-in-portal",
  };
  const current = aliases[path] || path;
  const tab = PAYOUT_TABS.find((t) => t.path === current)?.id || "board";

  return <PayoutDashboard activeTab={tab} />;
};

export default PayoutFeature;
