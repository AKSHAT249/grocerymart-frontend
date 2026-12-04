"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { getDateRange, TIMEZONE } from "@/utils/dateFilters";

const presets = [
  { label: "Today", value: "today" },
  { label: "Yesterday", value: "yesterday" },
  { label: "Last 7 Days", value: "last_7_days" },
  { label: "Last Month", value: "last_month" },
];

const panelPresets = [...presets, { label: "Custom Range", value: "custom" }];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function formatRange(range) {
  const start = dayjs.tz(range.startDate, TIMEZONE);
  const end = dayjs.tz(range.endDate, TIMEZONE);

  if (range.startDate === range.endDate) {
    return start.format("MMM D, YYYY");
  }

  if (start.year() === end.year()) {
    return `${start.format("MMM D")} – ${end.format("MMM D, YYYY")}`;
  }

  return `${start.format("MMM D, YYYY")} – ${end.format("MMM D, YYYY")}`;
}

function monthCells(month) {
  const start = month.startOf("month");
  const total = start.daysInMonth();
  const cells = Array.from({ length: start.day() }, () => null);

  for (let day = 1; day <= total; day += 1) {
    cells.push(start.date(day));
  }

  return cells;
}

export default function DateRangeFilter({ onApply }) {
  const rootRef = useRef(null);
  const initialRange = getDateRange("today");
  const todayKey = dayjs().tz(TIMEZONE).format("YYYY-MM-DD");

  const [selectedPreset, setSelectedPreset] = useState("today");
  const [dateRange, setDateRange] = useState(initialRange);
  const [draftRange, setDraftRange] = useState(initialRange);
  const [panelPreset, setPanelPreset] = useState("today");
  const [showPicker, setShowPicker] = useState(false);
  const [awaitingEnd, setAwaitingEnd] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => dayjs.tz(initialRange.startDate, TIMEZONE).startOf("month"));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const openPicker = () => {
    setDraftRange(dateRange);
    setPanelPreset(selectedPreset);
    setAwaitingEnd(false);
    setError("");
    setViewMonth(dayjs.tz(dateRange.endDate, TIMEZONE).startOf("month"));
    setShowPicker(true);
  };

  const handlePreset = (preset) => {
    if (preset === "custom") {
      setPanelPreset("custom");
      setDraftRange(dateRange);
      setAwaitingEnd(false);
      setError("");
      setViewMonth(dayjs.tz(dateRange.startDate, TIMEZONE).startOf("month"));
      setShowPicker(true);
      return;
    }

    const range = getDateRange(preset);
    setSelectedPreset(preset);
    setDateRange(range);
    setDraftRange(range);
    setPanelPreset(preset);
    setShowPicker(false);
    setError("");
  };

  const handlePanelPreset = (preset) => {
    setError("");
    setAwaitingEnd(false);

    if (preset === "custom") {
      setPanelPreset("custom");
      return;
    }

    const range = getDateRange(preset);
    setPanelPreset(preset);
    setDraftRange(range);
    setViewMonth(dayjs.tz(range.endDate, TIMEZONE).startOf("month"));
  };

  const handleDay = (day) => {
    const value = day.format("YYYY-MM-DD");
    if (value > todayKey) return;

    setError("");
    setPanelPreset("custom");

    if (!awaitingEnd || !draftRange.startDate) {
      setDraftRange({ startDate: value, endDate: value });
      setAwaitingEnd(true);
      return;
    }

    const startDate = value < draftRange.startDate ? value : draftRange.startDate;
    const endDate = value < draftRange.startDate ? draftRange.startDate : value;
    setDraftRange({ startDate, endDate });
    setAwaitingEnd(false);
  };

  const handleCustomApply = () => {
    if (!draftRange.startDate || !draftRange.endDate) {
      setError("Choose a start and end date");
      return;
    }

    if (draftRange.startDate > draftRange.endDate) {
      setError("Start date cannot be after end date");
      return;
    }

    setDateRange(draftRange);
    setSelectedPreset(panelPreset);
    setShowPicker(false);
    setError("");
  };

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      setLoading(true);

      try {
        await onApply(dateRange);
      } catch (fetchError) {
        console.error("Dashboard fetch failed:", fetchError);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchData();

    return () => {
      active = false;
    };
  }, [dateRange, onApply]);

  useEffect(() => {
    if (!showPicker) return undefined;

    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setShowPicker(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setShowPicker(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showPicker]);

  const cells = useMemo(() => monthCells(viewMonth), [viewMonth]);
  const currentMonth = dayjs.tz(todayKey, TIMEZONE).startOf("month");
  const canGoForward = viewMonth.isBefore(currentMonth, "month");

  return (
    <div ref={rootRef} className="relative w-full lg:w-auto">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => {
            const active = selectedPreset === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => handlePreset(preset.value)}
                className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-violet-600 text-white shadow-sm"
                    : "border border-gray-200 bg-white text-gray-600 hover:bg-violet-50"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => (showPicker ? setShowPicker(false) : openPicker())}
          className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-sm font-medium text-gray-800 shadow-sm sm:w-auto ${
            showPicker || selectedPreset === "custom" ? "border-violet-500 text-violet-700" : "border-gray-200"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Calendar size={16} className="shrink-0 text-violet-600" />
            <span className="truncate">{formatRange(dateRange)}</span>
          </span>
          <ChevronDown size={16} className={`shrink-0 text-gray-400 transition ${showPicker ? "rotate-180" : ""}`} />
        </button>
      </div>

      {showPicker && (
        <div className="z-30 mt-2 max-h-[min(34rem,calc(100vh-7rem))] w-full overflow-y-auto rounded-2xl border border-gray-200 bg-white p-3 shadow-xl sm:p-4 lg:absolute lg:right-0 lg:top-full lg:w-[36rem] lg:max-w-[calc(100vw-18rem)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
            <div className="grid grid-cols-2 gap-1 sm:flex sm:w-36 sm:shrink-0 sm:flex-col">
              {panelPresets.map((preset) => {
                const active = panelPreset === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => handlePanelPreset(preset.value)}
                    className={`rounded-lg px-3 py-2 text-left text-sm ${
                      active ? "bg-violet-50 font-medium text-violet-700" : "text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setViewMonth((month) => month.subtract(1, "month"))}
                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
                >
                  <ChevronLeft size={16} />
                </button>
                <p className="text-sm font-semibold">{viewMonth.format("MMM YYYY")}</p>
                <button
                  type="button"
                  aria-label="Next month"
                  disabled={!canGoForward}
                  onClick={() => canGoForward && setViewMonth((month) => month.add(1, "month"))}
                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="grid grid-cols-7 text-center text-[11px] font-medium text-gray-400 sm:text-xs">
                {WEEKDAYS.map((day) => (
                  <span key={day} className="py-1">
                    {day}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {cells.map((day, index) => {
                  if (!day) return <span key={`empty-${index}`} />;

                  const key = day.format("YYYY-MM-DD");
                  const disabled = key > todayKey;
                  const isStart = key === draftRange.startDate;
                  const isEnd = key === draftRange.endDate;
                  const hasSpan = Boolean(
                    draftRange.startDate &&
                      draftRange.endDate &&
                      draftRange.startDate !== draftRange.endDate,
                  );
                  const inMiddle = hasSpan && key > draftRange.startDate && key < draftRange.endDate;
                  const endpoint = isStart || isEnd;

                  return (
                    <div key={key} className="relative flex h-9 items-center justify-center sm:h-10">
                      {inMiddle && <span className="pointer-events-none absolute inset-y-1 left-0 right-0 bg-violet-100" />}
                      {hasSpan && isStart && (
                        <span className="pointer-events-none absolute inset-y-1 left-1/2 right-0 bg-violet-100" />
                      )}
                      {hasSpan && isEnd && (
                        <span className="pointer-events-none absolute inset-y-1 left-0 right-1/2 bg-violet-100" />
                      )}
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleDay(day)}
                        className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs sm:text-sm ${
                          endpoint
                            ? "bg-violet-600 font-semibold text-white"
                            : disabled
                              ? "cursor-not-allowed text-gray-300"
                              : "text-gray-700 hover:bg-violet-50"
                        }`}
                      >
                        {day.date()}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}

          <div className="sticky bottom-0 mt-4 flex justify-end gap-2 bg-white pt-3">
            <button
              type="button"
              onClick={() => setShowPicker(false)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCustomApply}
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700"
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {loading && <span className="mt-2 block text-right text-xs text-gray-400">Updating dashboard...</span>}
    </div>
  );
}
