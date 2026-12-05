"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { FaChevronDown } from "react-icons/fa";
import { IoIosSearch } from "react-icons/io";
import YellowCTA from "../../../(website)/components/YellowCTA";
import { logoutAction } from "../auth-actions";
import type { DonationRow } from "./actions";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatFrequency(freq: string) {
  if (!freq) return "—";
  const map: Record<string, string> = {
    one_off: "One-Off",
    monthly: "Monthly",
    "one-off": "One-Off",
    "one_time": "One-Off",
  };
  return map[freq.toLowerCase()] ?? freq;
}

function formatPaymentMethod(method: string | null) {
  if (!method) return "—";
  const map: Record<string, string> = {
    card: "Card",
    stripe: "Card",
    bank_transfer: "Bank Transfer",
    cash: "Cash",
    cheque: "Cheque",
    google_pay: "Google Pay",
    googlepay: "Google Pay",
    apple_pay: "Apple Pay",
    applepay: "Apple Pay",
  };
  const key = method.toLowerCase();
  return map[key] ?? "Other";
}

function formatAddress(d: DonationRow) {
  return [d.addressLine1, d.addressLine2, d.city, d.postcode]
    .filter(Boolean)
    .join(", ");
}

function formatPaymentId(paymentId: string | null) {
  if (!paymentId) return "—";
  return `#${paymentId} - Stripe`;
}

function formatSubscriptionId(subscriptionId: string | null) {
  if (!subscriptionId) return "—";
  const suffix = subscriptionId.slice(-4).toUpperCase();
  return `#${subscriptionId}-S${suffix} - Stripe`;
}

function parseLocalDate(dateStr: string, endOfDay = false): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
}

type DateFilterOption =
  | "All Dates"
  | "Today"
  | "Yesterday"
  | "Last Week"
  | "Last Month"
  | "Custom Range";

const DATE_FILTER_OPTIONS: DateFilterOption[] = [
  "All Dates",
  "Today",
  "Yesterday",
  "Last Week",
  "Last Month",
  "Custom Range",
];

const PAGE_SIZE = 50;

function getPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "...")[] = [1];
  if (current > 3) pages.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

export default function DonationsClient({ donations }: { donations: DonationRow[] }) {
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("All Projects");
  const [typeFilter, setTypeFilter] = useState("All Types");
  const [giftAidFilter, setGiftAidFilter] = useState("All Gift Aid");
  const [dateFilter, setDateFilter] = useState<DateFilterOption>("All Dates");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Derive unique filter options from real data
  const allProjects = useMemo(() => {
    const projects = Array.from(
      new Set(donations.map((d) => d.projectName).filter(Boolean))
    ) as string[];
    return ["All Projects", ...projects.sort()];
  }, [donations]);

  const allTypes = useMemo(() => {
    const types = Array.from(
      new Set(donations.map((d) => formatFrequency(d.frequency)).filter(Boolean))
    );
    return ["All Types", ...types.sort()];
  }, [donations]);

  const filtered = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    return donations.filter((d) => {
      const matchSearch =
        search === "" ||
        d.name.toLowerCase().includes(search.toLowerCase()) ||
        d.email.toLowerCase().includes(search.toLowerCase()) ||
        d.reference.toLowerCase().includes(search.toLowerCase()) ||
        (d.paymentId && d.paymentId.toLowerCase().includes(search.toLowerCase())) ||
        (d.subscriptionId && d.subscriptionId.toLowerCase().includes(search.toLowerCase()));
      const matchProject =
        projectFilter === "All Projects" || d.projectName === projectFilter;
      const matchType =
        typeFilter === "All Types" || formatFrequency(d.frequency) === typeFilter;
      const matchGiftAid =
        giftAidFilter === "All Gift Aid" ||
        (giftAidFilter === "Gift Aid Yes" && d.giftAid) ||
        (giftAidFilter === "Gift Aid No" && !d.giftAid);

      let matchDate = true;
      if (dateFilter !== "All Dates") {
        const created = new Date(d.createdAt);
        if (dateFilter === "Today") {
          matchDate = created >= startOfToday && created <= endOfToday;
        } else if (dateFilter === "Yesterday") {
          const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
          const endOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
          matchDate = created >= startOfYesterday && created <= endOfYesterday;
        } else if (dateFilter === "Last Week") {
          const startOfLastWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 0, 0, 0, 0);
          matchDate = created >= startOfLastWeek && created <= endOfToday;
        } else if (dateFilter === "Last Month") {
          const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate(), 0, 0, 0, 0);
          matchDate = created >= startOfLastMonth && created <= endOfToday;
        } else if (dateFilter === "Custom Range") {
          const afterStart = customStartDate
            ? created >= parseLocalDate(customStartDate, false)
            : true;
          const beforeEnd = customEndDate
            ? created <= parseLocalDate(customEndDate, true)
            : true;
          matchDate = afterStart && beforeEnd;
        }
      }

      return matchSearch && matchProject && matchType && matchGiftAid && matchDate;
    });
  }, [
    search,
    projectFilter,
    typeFilter,
    giftAidFilter,
    dateFilter,
    customStartDate,
    customEndDate,
    donations,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const endIdx = Math.min(startIdx + PAGE_SIZE, filtered.length);
  const paginated = useMemo(
    () => filtered.slice(startIdx, endIdx),
    [filtered, startIdx, endIdx]
  );

  const handleExportCSV = () => {
    const headers = [
      "Donation Reference",
      "Name",
      "Email",
      "Phone",
      "Project",
      "Project Item",
      "Amount (GBP)",
      "Frequency",
      "Intention",
      "Gift Aid",
      "Country",
      "Address",
      "Payment ID",
      "Subscription ID",
      "Payment Method",
      "Date Donated",
    ];
    const rows = filtered.map((d) => [
      d.reference,
      d.name,
      d.email,
      d.phone ?? "",
      d.projectName ?? "",
      d.projectItemTitle ?? "",
      `£${d.amount.toFixed(2)}`,
      formatFrequency(d.frequency),
      d.intention ?? "",
      d.giftAid ? "Yes" : "No",
      d.country,
      formatAddress(d),
      d.paymentId ? formatPaymentId(d.paymentId) : "",
      d.subscriptionId ? formatSubscriptionId(d.subscriptionId) : "",
      formatPaymentMethod(d.paymentMethod),
      formatDate(d.createdAt),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "donations.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const DESKTOP_COLS = [
    "Donor & Ref",
    "Project & Intention",
    "Amount & Status",
    "Address",
    "Payment Details",
    "Date",
  ];

  return (
    <div className="min-h-screen flex flex-col bg-brand-white text-brand-black font mx-auto w-full">
      {/* Top Nav */}
      <nav className="border-none relative z-1000 bg-purple">
        <div className="max-w-[96em] w-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-17.5">
          {/* Logo */}
          <Link
            href="/"
            className="flex items-start cursor-pointer no-underline relative w-25 h-21.25 lg:w-28.75 lg:h-18.75"
          >
            <Image
              src="/logo.svg"
              alt="Human Relief Mission"
              className="drop-shadow-[0_4px_6px_rgba(0,0,0,0.2)]"
              width={220}
              height={120}
              priority
            />
          </Link>
          <form action={logoutAction}>
            <YellowCTA text="Logout" />
          </form>
        </div>
      </nav>

      {/* Main content */}
      <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-24 lg:pt-28 pb-8 max-w-[96em] mx-auto w-full">
        {/* Page Header */}
        <div className="mb-6">
          <h1 className="text-3xl sm:text-5xl font-bold mb-2 text-brand-black">
            Donor Management
          </h1>
          <p className="text-sm text-brand-grey">
            View and manage all donor information and donations
          </p>
        </div>

        {/* Filters Card */}
        <div className="bg-white rounded border border-gray-200 p-4 mb-5">
          <div className="flex flex-wrap gap-3 items-center">
            {/* Search */}
            <div className="w-full sm:w-auto sm:flex-1 relative">
              <div className="flex items-center gap-2 border-gray-200 px-3 py-2 text-sm border rounded bg-white">
                <IoIosSearch className="w-4 h-4 text-brand-black/50 shrink-0" />
                <input
                  type="text"
                  placeholder="Search by name, email, or reference..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="focus:outline-none text-brand-black w-full"
                />
              </div>
            </div>

            {/* Project Filter */}
            <div className="relative">
              <select
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="appearance-none pl-3 pr-8 py-2 text-sm border border-gray-200 rounded bg-white focus:outline-none cursor-pointer text-brand-black"
              >
                {allProjects.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
                <FaChevronDown className="w-2 h-2 text-brand-black/50" />
              </div>
            </div>

            {/* Type Filter */}
            <div className="relative">
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="appearance-none pl-3 pr-8 py-2 text-sm border border-gray-200 rounded bg-white focus:outline-none cursor-pointer text-brand-black"
              >
                {allTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
                <FaChevronDown className="w-2 h-2 text-brand-black/50" />
              </div>
            </div>
          </div>

          {/* Second row filters */}
          <div className="flex flex-wrap items-center gap-3 mt-3">
            {/* Gift Aid Filter */}
            <div className="relative">
              <select
                value={giftAidFilter}
                onChange={(e) => {
                  setGiftAidFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="appearance-none pl-3 pr-8 py-2 text-sm border border-gray-200 rounded bg-white focus:outline-none cursor-pointer text-brand-black"
              >
                {["All Gift Aid", "Gift Aid Yes", "Gift Aid No"].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
                <FaChevronDown className="w-2 h-2 text-brand-black/50" />
              </div>
            </div>

            {/* Date Filter */}
            <div className="relative">
              <select
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value as DateFilterOption);
                  setCurrentPage(1);
                }}
                className="appearance-none pl-3 pr-8 py-2 text-sm border border-gray-200 rounded bg-white focus:outline-none cursor-pointer text-brand-black"
              >
                {DATE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none">
                <FaChevronDown className="w-2 h-2 text-brand-black/50" />
              </div>
            </div>

            {/* Custom Date Range Inputs */}
            {dateFilter === "Custom Range" && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-sm text-brand-grey">
                  <span>From</span>
                  <input
                    type="date"
                    value={customStartDate}
                    max={customEndDate || undefined}
                    onChange={(e) => {
                      setCustomStartDate(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-1.5 text-sm border border-gray-200 rounded bg-white text-brand-black focus:outline-none focus:border-purple"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-sm text-brand-grey">
                  <span>To</span>
                  <input
                    type="date"
                    value={customEndDate}
                    min={customStartDate || undefined}
                    onChange={(e) => {
                      setCustomEndDate(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-1.5 text-sm border border-gray-200 rounded bg-white text-brand-black focus:outline-none focus:border-purple"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Results bar */}
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm text-brand-grey">
            {filtered.length === 0
              ? "Showing 0 of 0 results"
              : `Showing ${startIdx + 1} to ${endIdx} of ${filtered.length} results`}
          </p>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-2 text-sm font-medium px-4 py-2 rounded bg-purple-dark hover:bg-purple transition-colors text-brand-white"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export CSV
          </button>
        </div>

        {/* Mobile: Cards */}
        <div className="lg:hidden space-y-4">
          {paginated.length === 0 ? (
            <p className="text-center py-12 text-sm text-gray-400">No donations found matching your filters.</p>
          ) : (
            paginated.map((donation) => (
              <div
                key={donation.id}
                className="border border-gray-200 bg-white rounded-sm shadow-sm p-4"
              >
                {/* Card header */}
                <div className="flex justify-between items-start gap-3 pb-3 mb-3 border-b border-gray-100">
                  <div className="min-w-0">
                    <div className="font-bold text-lg text-brand-black leading-tight mb-1 wrap-break-words">{donation.name}</div>
                    <div className="text-sm text-brand-grey break-all">
                      <Link href={`mailto:${donation.email}`} className="text-purple hover:underline">{donation.email}</Link>
                    </div>
                  </div>
                  <div className="text-md font-bold text-brand-white bg-purple px-2 py-1 rounded shrink-0 my-auto">{donation.reference}</div>
                </div>

                {/* Card rows */}
                {[
                  ["Phone", donation.phone ? <Link href={`tel:${donation.phone}`} className="text-purple hover:underline font-semibold">{donation.phone}</Link> : <span className="text-brand-black/40">—</span>],
                  ["Project", donation.projectName ? (
                    <span className="inline-block text-right">
                      {donation.projectItemTitle && <span className="block font-bold text-brand-black">{donation.projectItemTitle}</span>}
                      <span className="text-xs text-brand-black/75">{donation.projectName}</span>
                    </span>
                  ) : <span className="text-brand-black/40 text-xs">—</span>],
                  ["Amount", <span className="font-semibold">£{donation.amount.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>],
                  ["Frequency", formatFrequency(donation.frequency) === "Monthly" ? (
                    <span className="inline-block px-2.5 py-1 rounded text-xs font-semibold bg-purple-faint text-purple">Monthly</span>
                  ) : (
                    <span className="inline-block px-2.5 py-1 rounded text-xs font-medium bg-purple text-brand-white">{formatFrequency(donation.frequency)}</span>
                  )],
                  ["Intention", donation.intention ? <span className="font-semibold">{donation.intention}</span> : <span className="text-brand-black/40">—</span>],
                  ["Gift Aid", donation.giftAid ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-purple-faint text-purple">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                      Yes
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-gray-100 text-brand-grey">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                      No
                    </span>
                  )],
                  ["Country", donation.country || <span className="text-brand-black/40">—</span>],
                  ["Address", <span className="text-xs font-semibold">{formatAddress(donation) || <span className="text-brand-black/40 font-normal">—</span>}</span>],
                  ["Payment ID", <span className="text-xs font-mono font-semibold break-all">{formatPaymentId(donation.paymentId)}</span>],
                  ["Subscription ID", <span className="text-xs font-mono font-semibold text-purple break-all">{formatSubscriptionId(donation.subscriptionId)}</span>],
                  ["Payment Method", <span className="font-semibold">{formatPaymentMethod(donation.paymentMethod)}</span>],
                  ["Date Donated", <span className="text-xs text-brand-black/70">{formatDate(donation.createdAt)}</span>],
                ].map(([label, value]) => (
                  <div key={label as string} className="flex justify-between items-center gap-4 py-2 border-b border-gray-100 last:border-0">
                    <span className="font-bold text-brand-black text-sm shrink-0">{label}</span>
                    <span className="text-right min-w-0 wrap-break-words">{value}</span>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        {/* Desktop: Card Rows (No Horizontal Scroll) */}
        <div className="hidden lg:block">
          {/* Header Row */}
          <div className="grid grid-cols-[1.45fr_1.1fr_0.95fr_1.15fr_1.25fr_0.7fr] gap-4 px-5 py-3.5 mb-3 text-sm font-semibold text-brand-black bg-white rounded-md border border-gray-200 text-center">
            {DESKTOP_COLS.map((col) => (
              <div key={col}>{col}</div>
            ))}
          </div>

          {/* Rows as individual cards */}
          {paginated.length === 0 ? (
            <div className="bg-white rounded-md border border-gray-200 shadow-xs text-center py-12 text-base text-gray-400">
              No donations found matching your filters.
            </div>
          ) : (
            <div className="space-y-3">
              {paginated.map((donation) => (
                <div
                  key={donation.id}
                  className="grid grid-cols-[1.45fr_1.1fr_0.95fr_1.15fr_1.25fr_0.7fr] gap-4 items-center bg-white rounded-md border border-gray-200 px-5 py-5 shadow-xs hover:border-purple/30 hover:shadow-sm transition-all"
                >
                  {/* Donor & Ref */}
                  <div className="min-w-0 flex flex-col items-center justify-center text-center space-y-1.5">
                    <div className="px-3 py-1 bg-purple text-brand-white rounded-sm text-xl font-bold leading-tight">
                      {donation.reference}
                    </div>
                    <div className="text-base font-bold text-brand-black wrap-break-words">
                      {donation.name || "—"}
                    </div>
                    <div className="text-sm break-all">
                      <Link href={`mailto:${donation.email}`} className="text-purple font-medium hover:underline">
                        {donation.email}
                      </Link>
                    </div>
                    {donation.phone && (
                      <div className="text-sm">
                        <Link href={`tel:${donation.phone}`} className="text-brand-grey hover:text-purple hover:underline">
                          {donation.phone}
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Project & Intention */}
                  <div className="min-w-0 flex flex-col items-center justify-center text-center space-y-1.5">
                    {donation.projectName ? (
                      <>
                        {donation.projectItemTitle && (
                          <div className="text-base font-semibold text-brand-black leading-snug wrap-break-words">
                            {donation.projectItemTitle}
                          </div>
                        )}
                        <div className="text-sm text-brand-grey leading-snug wrap-break-words">
                          {donation.projectName}
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-brand-black/40">—</div>
                    )}
                    {donation.intention && (
                      <div className="pt-0.5">
                        <span className="inline-block px-2.5 py-0.5 rounded bg-gray-100 text-brand-black text-xs font-medium">
                          {donation.intention}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Amount, Frequency & Gift Aid */}
                  <div className="min-w-0 flex flex-col items-center justify-center text-center space-y-2">
                    <div className="font-bold text-lg text-brand-black leading-none">
                      £{donation.amount.toLocaleString("en-GB", { minimumFractionDigits: 2 })}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {formatFrequency(donation.frequency) === "Monthly" ? (
                        <span className="inline-block px-2.5 py-0.5 rounded text-xs font-semibold bg-purple-faint text-purple">
                          Monthly
                        </span>
                      ) : (
                        <span className="inline-block px-2.5 py-0.5 rounded text-xs font-medium bg-purple text-brand-white">
                          {formatFrequency(donation.frequency)}
                        </span>
                      )}
                      {donation.giftAid ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold bg-purple-faint text-purple">
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                          Gift Aid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-brand-grey">
                          No Gift Aid
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Address & Country */}
                  <div className="min-w-0 flex flex-col items-center justify-center text-center space-y-1">
                    <div className="text-sm font-medium text-brand-black leading-relaxed wrap-break-words">
                      {formatAddress(donation) || <span className="text-brand-black/40 font-normal">—</span>}
                    </div>
                    <div className="text-sm text-brand-grey font-medium">
                      {donation.country || <span className="text-brand-black/40 font-normal">—</span>}
                    </div>
                  </div>

                  {/* Payment Details */}
                  <div className="min-w-0 flex flex-col items-center justify-center text-center space-y-1">
                    <div className="text-sm font-semibold text-brand-black">
                      {formatPaymentMethod(donation.paymentMethod)}
                    </div>
                    <div className="text-xs font-mono text-brand-grey break-all leading-snug">
                      {formatPaymentId(donation.paymentId)}
                    </div>
                    {donation.subscriptionId && (
                      <div className="text-xs font-mono text-purple font-semibold break-all leading-snug">
                        {formatSubscriptionId(donation.subscriptionId)}
                      </div>
                    )}
                  </div>

                  {/* Date Donated */}
                  <div className="min-w-0 flex flex-col items-center justify-center text-center text-sm text-brand-grey font-medium">
                    {formatDate(donation.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 bg-white rounded-md border border-gray-200 px-5 py-3">
            <span className="text-sm text-brand-grey">
              Page <span className="font-semibold text-brand-black">{safePage}</span> of{" "}
              <span className="font-semibold text-brand-black">{totalPages}</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-3 py-1.5 text-sm font-medium rounded border border-gray-200 bg-white text-brand-black hover:border-purple/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                Previous
              </button>
              {getPageNumbers(safePage, totalPages).map((item, idx) =>
                item === "..." ? (
                  <span key={`ellipsis-${idx}`} className="px-2 text-sm text-brand-grey">
                    ...
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    className={`min-w-9 px-3 py-1.5 text-sm font-medium rounded border transition-colors cursor-pointer ${item === safePage
                        ? "bg-purple border-purple text-brand-white"
                        : "bg-white border-gray-200 text-brand-black hover:border-purple/40"
                      }`}
                  >
                    {item}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-3 py-1.5 text-sm font-medium rounded border border-gray-200 bg-white text-brand-black hover:border-purple/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {/* Footer summary */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-black/50">
          <span>
            Total donations shown:{" "}
            <span className="font-semibold text-purple">
              £{filtered.reduce((sum, d) => sum + d.amount, 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}
            </span>
          </span>
          <span className="text-right">Human Relief Mission | Donor Management &copy; {new Date().getFullYear()}</span>
        </div>
      </main>
    </div>
  );
}
