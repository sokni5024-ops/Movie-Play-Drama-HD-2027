import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import {
  getHolidayCategoryLabel,
  getHolidaysForDate,
  getHolidaysForMonth,
  getNextUpcomingHoliday,
  type HolidayCategory,
  type HolidayEntry,
} from '../lib/cambodiaHolidays';
import { HolidayArtwork } from './HolidayArtwork';

const KHMER_WEEKDAYS = [
  'ថ្ងៃអាទិត្យ',
  'ថ្ងៃចន្ទ',
  'ថ្ងៃអង្គារ',
  'ថ្ងៃពុធ',
  'ថ្ងៃព្រហស្បតិ៍',
  'ថ្ងៃសុក្រ',
  'ថ្ងៃសៅរ៍',
];

const SHORT_WEEKDAYS = ['អា', 'ច', 'អ', 'ព', 'ព្រ', 'សុ', 'ស'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const CLOCK_FMT_KEY = 'mpd_clock_24h_v1';

function readIs24Hour(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CLOCK_FMT_KEY) === 'true';
  } catch {
    return false;
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLiveTime(date: Date, is24Hour: boolean): { main: string; meridiem: string } {
  const rawHour = date.getHours();
  const min = pad2(date.getMinutes());
  const sec = pad2(date.getSeconds());
  if (is24Hour) {
    return { main: `${pad2(rawHour)}:${min}:${sec}`, meridiem: '' };
  }
  const meridiem = rawHour >= 12 ? 'PM' : 'AM';
  const h12 = rawHour % 12 || 12;
  return { main: `${pad2(h12)}:${min}:${sec}`, meridiem };
}

function getCategoryDotColor(category: HolidayCategory): string {
  if (category === 'official') return 'bg-[#FF2E4D]';
  if (category === 'buddhist') return 'bg-amber-400';
  return 'bg-sky-400';
}

function getCategoryBadgeClass(category: HolidayCategory): string {
  if (category === 'official') {
    return 'bg-[#FF2E4D]/12 text-[#FF2E4D]';
  }
  if (category === 'buddhist') {
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  }
  return 'bg-sky-500/15 text-sky-700 dark:text-sky-300';
}

interface CalendarCell {
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  isWeekend: boolean;
  holidays: HolidayEntry[];
  key: string;
}

function buildMonthGrid(
  viewYear: number,
  viewMonth: number,
  today: Date,
  selectedDate: { year: number; month: number; day: number }
): CalendarCell[] {
  const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  const todayY = today.getFullYear();
  const todayM = today.getMonth();
  const todayD = today.getDate();

  const cells: CalendarCell[] = [];

  for (let i = firstDayWeekday - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i;
    const col = cells.length % 7;
    cells.push({
      day: d,
      inCurrentMonth: false,
      isToday: false,
      isSelected: false,
      isWeekend: col === 0 || col === 6,
      holidays: [],
      key: `prev-${d}`,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const col = cells.length % 7;
    cells.push({
      day: d,
      inCurrentMonth: true,
      isToday: viewYear === todayY && viewMonth === todayM && d === todayD,
      isSelected:
        viewYear === selectedDate.year &&
        viewMonth === selectedDate.month &&
        d === selectedDate.day,
      isWeekend: col === 0 || col === 6,
      holidays: getHolidaysForDate(viewYear, viewMonth, d),
      key: `cur-${viewYear}-${viewMonth}-${d}`,
    });
  }

  const remaining = (7 - (cells.length % 7)) % 7;
  for (let d = 1; d <= remaining; d++) {
    const col = cells.length % 7;
    cells.push({
      day: d,
      inCurrentMonth: false,
      isToday: false,
      isSelected: false,
      isWeekend: col === 0 || col === 6,
      holidays: [],
      key: `next-${d}`,
    });
  }

  return cells;
}

export const LiveClockCalendar: React.FC = () => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [is24Hour, setIs24Hour] = useState<boolean>(() => readIs24Hour());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState<{ year: number; month: number; day: number }>(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!calendarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [calendarOpen]);

  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();

  const timeParts = formatLiveTime(now, is24Hour);
  const compactDateLabel = `${SHORT_MONTHS[todayM]} ${pad2(todayD)}, ${todayY}`;
  const khmerWeekday = KHMER_WEEKDAYS[now.getDay()];

  const todayHolidays = useMemo(
    () => getHolidaysForDate(todayY, todayM, todayD),
    [todayY, todayM, todayD]
  );

  const upcomingHoliday = useMemo(
    () => getNextUpcomingHoliday(now),
    [todayY, todayM, todayD]
  );

  const monthHolidays = useMemo(
    () => getHolidaysForMonth(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const selectedHolidays = useMemo(
    () => getHolidaysForDate(selectedDate.year, selectedDate.month, selectedDate.day),
    [selectedDate.year, selectedDate.month, selectedDate.day]
  );

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, now, selectedDate),
    [viewYear, viewMonth, todayY, todayM, todayD, selectedDate]
  );

  const toggleClockFormat = () => {
    setIs24Hour((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CLOCK_FMT_KEY, String(next));
      } catch {
        // Ignore storage write failure
      }
      return next;
    });
  };

  const openCalendarAtDate = (y: number, m: number, d: number) => {
    setViewYear(y);
    setViewMonth(m);
    setSelectedDate({ year: y, month: m, day: d });
    setCalendarOpen(true);
  };

  const toggleCalendarToday = () => {
    if (calendarOpen) {
      setCalendarOpen(false);
    } else {
      openCalendarAtDate(todayY, todayM, todayD);
    }
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    setViewYear(todayY);
    setViewMonth(todayM);
    setSelectedDate({ year: todayY, month: todayM, day: todayD });
  };

  const spotlightHoliday = todayHolidays[0] || upcomingHoliday?.holiday || null;
  const isTodayHoliday = todayHolidays.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#141821] overflow-hidden shadow-sm">
        {/* Top Live Clock & Date Row */}
        <div className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={toggleClockFormat}
            title="ចុចប្តូរទម្រង់ម៉ោង 12h / 24h"
            className="inline-flex items-center gap-2 min-w-0 text-left group focus:outline-none"
          >
            <span className="w-7 h-7 rounded-lg bg-[#FF2E4D]/12 text-[#FF2E4D] flex items-center justify-center shrink-0 group-hover:bg-[#FF2E4D]/20 transition-colors">
              <Clock className="w-4 h-4" />
            </span>
            <span className="flex items-baseline gap-1 font-mono tabular-nums">
              <span className="text-sm sm:text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
                {timeParts.main}
              </span>
              {timeParts.meridiem && (
                <span className="text-[10px] font-bold text-[#FF2E4D]">
                  {timeParts.meridiem}
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleCalendarToday}
            aria-expanded={calendarOpen}
            title="បើកប្រតិទិន និងមើលថ្ងៃបុណ្យ"
            className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              calendarOpen
                ? 'border-[#FF2E4D]/50 bg-[#FF2E4D]/10 text-[#FF2E4D]'
                : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] text-slate-700 dark:text-slate-200 hover:border-[#FF2E4D]/45'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 text-[#FF2E4D] shrink-0" />
            <span className="hidden xs:inline sm:inline text-slate-500 dark:text-slate-400 font-medium">
              {khmerWeekday} ·
            </span>
            <span className="font-mono tabular-nums">{compactDateLabel}</span>
          </button>
        </div>

        {/* Today's Holiday / Next Upcoming Holiday Strip with Illustration */}
        {spotlightHoliday && (
          <button
            type="button"
            onClick={() => {
              if (isTodayHoliday) {
                openCalendarAtDate(todayY, todayM, todayD);
              } else if (upcomingHoliday) {
                openCalendarAtDate(
                  upcomingHoliday.date.getFullYear(),
                  upcomingHoliday.date.getMonth(),
                  upcomingHoliday.date.getDate()
                );
              }
            }}
            className={`w-full px-3 sm:px-4 py-2 border-t flex items-center gap-2.5 text-left transition-colors ${
              isTodayHoliday
                ? 'border-[#FF2E4D]/20 bg-gradient-to-r from-[#FF2E4D]/8 via-amber-500/6 to-transparent hover:from-[#FF2E4D]/12'
                : 'border-slate-200/70 dark:border-white/[0.06] bg-slate-50/70 dark:bg-[#0E1118] hover:bg-slate-100/80 dark:hover:bg-white/[0.04]'
            }`}
          >
            <HolidayArtwork art={spotlightHoliday.art} className="w-9 h-9 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    isTodayHoliday
                      ? 'bg-[#FF2E4D] text-white'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {isTodayHoliday
                    ? 'ថ្ងៃនេះ'
                    : `នៅសល់ ${upcomingHoliday?.daysUntil} ថ្ងៃ`}
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {spotlightHoliday.nameKm}
                  {spotlightHoliday.dayBadge ? ` (${spotlightHoliday.dayBadge})` : ''}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {spotlightHoliday.shortDescKm}
              </p>
            </div>
            {!isTodayHoliday && upcomingHoliday && (
              <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0 hidden sm:inline">
                {pad2(upcomingHoliday.date.getDate())} {SHORT_MONTHS[upcomingHoliday.date.getMonth()]}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Interactive Monthly Calendar & Holiday Guide Popover */}
      {calendarOpen && (
        <div
          role="dialog"
          aria-label="Calendar and holidays"
          className="absolute right-0 mt-2 z-40 w-[316px] sm:w-[356px] max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#141821] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        >
          {/* Live Clock Banner */}
          <div className="px-4 py-3 bg-gradient-to-r from-[#FF2E4D]/10 via-transparent to-transparent border-b border-slate-200/80 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
            <div>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {timeParts.main}
                </span>
                {timeParts.meridiem && (
                  <span className="text-xs font-bold text-[#FF2E4D]">
                    {timeParts.meridiem}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {khmerWeekday} · {pad2(todayD)} {MONTH_NAMES[todayM]} {todayY}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleClockFormat}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0D12] text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 hover:border-[#FF2E4D]/50 transition-colors"
              >
                {is24Hour ? '24H' : '12H'}
              </button>
              <button
                type="button"
                onClick={() => setCalendarOpen(false)}
                aria-label="Close calendar"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto flex-1">
            {/* Month Navigation */}
            <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="w-8 h-8 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-[#FF2E4D]/50 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="text-center min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </div>
              </div>

              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="w-8 h-8 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-[#FF2E4D]/50 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Headers */}
            <div className="px-3.5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400 dark:text-slate-500 pb-1">
              {SHORT_WEEKDAYS.map((wd, idx) => (
                <div key={wd} className={idx === 0 ? 'text-[#FF2E4D]/80' : ''}>
                  {wd}
                </div>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className="px-3.5 pb-2.5 grid grid-cols-7 gap-1 text-center">
              {cells.map((cell) => {
                const topHoliday = cell.holidays[0];
                return (
                  <button
                    key={cell.key}
                    type="button"
                    disabled={!cell.inCurrentMonth}
                    onClick={() => {
                      if (cell.inCurrentMonth) {
                        setSelectedDate({ year: viewYear, month: viewMonth, day: cell.day });
                      }
                    }}
                    title={topHoliday ? `${topHoliday.nameKm} — ${topHoliday.shortDescKm}` : undefined}
                    className={`relative h-9 rounded-lg flex flex-col items-center justify-center text-xs font-mono tabular-nums transition-colors ${
                      cell.isToday
                        ? 'bg-[#FF2E4D] text-white font-bold shadow-sm'
                        : cell.isSelected
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-bold'
                        : cell.inCurrentMonth
                        ? topHoliday
                          ? 'bg-[#FF2E4D]/8 text-slate-900 dark:text-white font-bold hover:bg-[#FF2E4D]/18'
                          : cell.isWeekend
                          ? 'text-[#FF2E4D]/85 dark:text-[#FF6B81] font-medium hover:bg-slate-100 dark:hover:bg-white/5'
                          : 'text-slate-800 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-white/5'
                        : 'text-slate-300 dark:text-slate-600 cursor-default'
                    }`}
                  >
                    <span>{cell.day}</span>
                    {topHoliday && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                          cell.isToday ? 'bg-white' : getCategoryDotColor(topHoliday.category)
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Jump to Today */}
            {(viewYear !== todayY || viewMonth !== todayM) && (
              <div className="px-3.5 pb-2.5">
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="w-full py-1.5 rounded-xl bg-[#FF2E4D]/12 hover:bg-[#FF2E4D]/20 text-[#FF2E4D] text-xs font-bold transition-colors"
                >
                  ថ្ងៃនេះ ({pad2(todayD)} {SHORT_MONTHS[todayM]} {todayY})
                </button>
              </div>
            )}

            {/* Selected Day Holiday Detail Card */}
            {selectedHolidays.length > 0 && (
              <div className="mx-3.5 mb-2.5 space-y-2">
                {selectedHolidays.map((h) => (
                  <div
                    key={`sel-${h.id}`}
                    className="rounded-xl border border-[#FF2E4D]/25 bg-[#FF2E4D]/6 p-2.5 flex items-center gap-2.5"
                  >
                    <HolidayArtwork art={h.art} className="w-11 h-11 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${getCategoryBadgeClass(h.category)}`}>
                          {getHolidayCategoryLabel(h.category)}
                        </span>
                        {h.dayBadge && (
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {h.dayBadge}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 leading-snug">
                        {h.nameKm}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
                        {h.shortDescKm}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* All Holidays in This Month */}
            <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-200/80 dark:border-white/[0.08] space-y-2">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 pt-1">
                ថ្ងៃបុណ្យក្នុងខែ {MONTH_NAMES[viewMonth]} ({monthHolidays.length})
              </div>
              {monthHolidays.length === 0 ? (
                <div className="text-[11px] text-slate-400 dark:text-slate-500 py-1">
                  គ្មានថ្ងៃបុណ្យពិសេសក្នុងខែនេះទេ។
                </div>
              ) : (
                <div className="space-y-1.5">
                  {monthHolidays.map((h) => {
                    const active =
                      selectedDate.year === viewYear &&
                      selectedDate.month === viewMonth &&
                      selectedDate.day === h.day;
                    return (
                      <button
                        key={`list-${h.id}`}
                        type="button"
                        onClick={() =>
                          setSelectedDate({ year: viewYear, month: viewMonth, day: h.day })
                        }
                        className={`w-full rounded-xl p-2 flex items-center gap-2.5 text-left border transition-colors ${
                          active
                            ? 'border-[#FF2E4D]/45 bg-[#FF2E4D]/8'
                            : 'border-slate-200/70 dark:border-white/[0.06] bg-slate-50/70 dark:bg-[#0B0D12] hover:border-[#FF2E4D]/35'
                        }`}
                      >
                        <HolidayArtwork art={h.art} className="w-9 h-9 rounded-lg" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-mono font-bold text-[#FF2E4D] shrink-0">
                              {pad2(h.day)} {SHORT_MONTHS[h.month - 1]}
                            </span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {h.nameKm}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {h.shortDescKm}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
