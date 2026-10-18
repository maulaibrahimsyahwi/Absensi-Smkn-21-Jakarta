import React from "react";
import { Loader2 } from "lucide-react";
import HolidayCalendarView from "../HolidayCalendarView";
import type { HolidayEvent } from "../types";

interface TabDaftarKalenderProps {
  isLoading: boolean;
  events: HolidayEvent[];
  selectedYear: string;
  selectedMonth: number;
  onSelectYear: (year: string) => void;
  onSelectMonth: (month: number) => void;
  onAddNewHoliday: (prefilledDate?: string) => void;
  onEditEvent: (item: HolidayEvent) => void;
  onDeleteEvent: (item: HolidayEvent) => void;
  onPreviewSurat: (item: HolidayEvent) => void;
}

export default function TabDaftarKalender({
  isLoading,
  events,
  selectedYear,
  selectedMonth,
  onSelectYear,
  onSelectMonth,
  onAddNewHoliday,
  onEditEvent,
  onDeleteEvent,
  onPreviewSurat,
}: TabDaftarKalenderProps): React.JSX.Element {
  return (
    <div className="relative">
      {isLoading && (
        <div className="absolute inset-0 z-20 bg-white/70 flex items-start justify-center pt-24 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 px-3 py-2 bg-white rounded-md border border-slate-200 text-sm text-slate-700 shadow-xs">
            <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
            <span>Memperbarui kalender…</span>
          </div>
        </div>
      )}

      <HolidayCalendarView
        events={events}
        selectedYear={selectedYear}
        onSelectYear={onSelectYear}
        selectedMonth={selectedMonth}
        onSelectMonth={onSelectMonth}
        isAdmin={true}
        onAddNewHoliday={onAddNewHoliday}
        onEditEvent={onEditEvent}
        onDeleteEvent={onDeleteEvent}
        onPreviewSurat={onPreviewSurat}
      />
    </div>
  );
}

