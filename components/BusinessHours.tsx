import React, { useMemo } from "react";
import { Clock } from "lucide-react";
import { getYajalonNow } from "../lib/yajalonTime";

type StructuredHorario = {
  abierto: boolean;
  desde: string;
  hasta: string;
};

interface BusinessHoursProps {
  compact?: boolean;
  hours?: string;
  horarios?: Record<string, StructuredHorario>;
}

type DailySlot = { open: number; close: number };
type Schedule = Record<number, DailySlot[]>;

const WEEKDAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const DAY_DISPLAY = ["Dom", "Lun", "Mar", "Mi\u00E9", "Jue", "Vie", "S\u00E1b"];
const DAY_KEY_MAP: Record<string, number> = {
  dom: 0,
  domingo: 0,
  lun: 1,
  lunes: 1,
  mar: 2,
  martes: 2,
  mie: 3,
  miercoles: 3,
  jue: 4,
  jueves: 4,
  vie: 5,
  viernes: 5,
  sab: 6,
  sabado: 6,
};

const normalizeToken = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const parseTimeToMinutes = (time: string): number | null => {
  const match = time.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
};

const formatTime = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

const resolveDayIndex = (input: string): number => {
  const normalized = normalizeToken(input).replace(/\.$/, "");
  if (!normalized) return -1;
  return DAY_KEY_MAP[normalized] ?? -1;
};

const addSlot = (schedule: Schedule, dayIndex: number, start: string, end: string) => {
  const open = parseTimeToMinutes(start);
  const close = parseTimeToMinutes(end);
  if (open == null || close == null || open === close) return;
  if (!schedule[dayIndex]) schedule[dayIndex] = [];
  schedule[dayIndex].push({ open, close });
};

const expandDayToken = (token: string, start: string, end: string, schedule: Schedule) => {
  const normalized = normalizeToken(token);
  if (!normalized) return;
  if (normalized.includes("-")) {
    const [fromRaw, toRaw] = normalized.split("-").map((segment) => segment.trim());
    const fromIndex = resolveDayIndex(fromRaw);
    const toIndex = resolveDayIndex(toRaw);
    if (fromIndex === -1 || toIndex === -1 || fromIndex > toIndex) return;
    for (let idx = fromIndex; idx <= toIndex; idx++) {
      addSlot(schedule, idx, start, end);
    }
    return;
  }
  const dayIndex = resolveDayIndex(normalized);
  if (dayIndex !== -1) {
    addSlot(schedule, dayIndex, start, end);
  }
};

export type BusinessStatus = {
  isOpen: boolean;
  opensAt?: string;
  closesAt?: string;
  todayLabel: string;
};

const buildSchedule = (hours?: string, horarios?: Record<string, StructuredHorario>): { schedule: Schedule; hasData: boolean } => {
  const schedule: Schedule = {};

  if (horarios) {
    Object.keys(horarios).forEach((dayKey) => {
      const idx = resolveDayIndex(dayKey);
      const info = horarios[dayKey];
      if (idx !== -1 && info?.abierto) {
        addSlot(schedule, idx, info.desde, info.hasta);
      }
    });
  }

  if (!Object.keys(schedule).length && hours) {
    const segments = hours
      .split(";")
      .map((segment) => segment.trim())
      .filter(Boolean);

    segments.forEach((segment) => {
      const match = segment.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (!match) return;
      const [startRaw, endRaw] = [match[1], match[2]];
      const dayPart = segment.slice(0, match.index).trim();
      dayPart
        .split(",")
        .map((token) => token.trim())
        .filter(Boolean)
        .forEach((token) => expandDayToken(token, startRaw, endRaw, schedule));
    });
  }

  return { schedule, hasData: Object.keys(schedule).length > 0 };
};

export function getBusinessStatus(hours: string, now = getYajalonNow()): BusinessStatus {
  const { schedule } = buildSchedule(hours);
  return describeScheduleStatus(schedule, now);
}

export function getBusinessStatusForSchedule(
  hours?: string,
  horarios?: Record<string, StructuredHorario>,
  now = getYajalonNow(),
): BusinessStatus {
  const { schedule } = buildSchedule(hours, horarios);
  return describeScheduleStatus(schedule, now);
}

const formatNextOpen = (dayIndex: number, minutes: number) => `${DAY_DISPLAY[dayIndex]} ${formatTime(minutes)}`;

function describeScheduleStatus(schedule: Schedule, now: Date): BusinessStatus {
  const today = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const todaysSlots = (schedule[today] || []).sort((a, b) => a.open - b.open);
  for (const slot of todaysSlots) {
    if (currentMinutes >= slot.open && currentMinutes < slot.close) {
      const closeAt = formatTime(slot.close);
      return {
        isOpen: true,
        closesAt: closeAt,
        todayLabel: DAY_DISPLAY[today],
      };
    }
  }

  for (let offset = 0; offset < 7; offset++) {
    const dayIndex = (today + offset) % 7;
    const slots = (schedule[dayIndex] || []).sort((a, b) => a.open - b.open);
    for (const slot of slots) {
      const isToday = offset === 0;
      if (isToday && currentMinutes >= slot.close) continue;
      if (isToday && currentMinutes < slot.open) {
        const nextOpen = formatNextOpen(dayIndex, slot.open);
        return {
          isOpen: false,
          opensAt: nextOpen,
          todayLabel: DAY_DISPLAY[today],
        };
      }
      if (!isToday) {
        const nextOpen = formatNextOpen(dayIndex, slot.open);
        return {
          isOpen: false,
          opensAt: nextOpen,
          todayLabel: DAY_DISPLAY[today],
        };
      }
    }
  }

  return { isOpen: false, todayLabel: DAY_DISPLAY[today] };
}

const formatSummary = (schedule: Schedule) => {
  if (!Object.keys(schedule).length) return "\u2014";
  const entries: string[] = [];

  // Reordenar para empezar desde Lunes (1) hasta Domingo (0)
  const dayOrder = [1, 2, 3, 4, 5, 6, 0]; // Lun, Mar, Mié, Jue, Vie, Sáb, Dom
  
  let currentRange: { start: number; end: number; time: string } | null = null;
  
  for (let i = 0; i < 7; i++) {
    const day = dayOrder[i];
    const slot = schedule[day]?.[0];
    const timeRange = slot ? `${formatTime(slot.open)}-${formatTime(slot.close)}` : null;

    if (!timeRange) {
      if (currentRange) {
        const label =
          currentRange.start === currentRange.end
            ? `${DAY_DISPLAY[currentRange.start]} ${currentRange.time}`
            : `${DAY_DISPLAY[currentRange.start]}-${DAY_DISPLAY[currentRange.end]} ${currentRange.time}`;
        entries.push(label);
        currentRange = null;
      }
      continue;
    }

    if (currentRange && currentRange.time === timeRange) {
      // Verificar si es consecutivo en el orden de la semana
      const prevIndex = dayOrder.indexOf(currentRange.end);
      const currIndex = dayOrder.indexOf(day);
      if (currIndex === prevIndex + 1) {
        currentRange.end = day;
      } else {
        // No es consecutivo, cerrar el rango actual
        const label =
          currentRange.start === currentRange.end
            ? `${DAY_DISPLAY[currentRange.start]} ${currentRange.time}`
            : `${DAY_DISPLAY[currentRange.start]}-${DAY_DISPLAY[currentRange.end]} ${currentRange.time}`;
        entries.push(label);
        currentRange = { start: day, end: day, time: timeRange };
      }
    } else {
      if (currentRange) {
        const label =
          currentRange.start === currentRange.end
            ? `${DAY_DISPLAY[currentRange.start]} ${currentRange.time}`
            : `${DAY_DISPLAY[currentRange.start]}-${DAY_DISPLAY[currentRange.end]} ${currentRange.time}`;
        entries.push(label);
      }
      currentRange = { start: day, end: day, time: timeRange };
    }
  }

  if (currentRange) {
    const label =
      currentRange.start === currentRange.end
        ? `${DAY_DISPLAY[currentRange.start]} ${currentRange.time}`
        : `${DAY_DISPLAY[currentRange.start]}-${DAY_DISPLAY[currentRange.end]} ${currentRange.time}`;
    entries.push(label);
  }

  return entries.join("; ");
};

function formatDayHours(slots: DailySlot[] = []) {
  return [...slots].sort((a, b) => a.open - b.open)
    .map(({ open, close }) => `${formatTime(open)}–${formatTime(close)}`).join(", ") || "Cerrado";
}

export default function BusinessHours({ compact = false, hours, horarios }: BusinessHoursProps) {
  const { schedule, hasData } = useMemo(() => buildSchedule(hours, horarios), [hours, horarios]);
  const summary = useMemo(() => formatSummary(schedule), [schedule]);
  const status = useMemo(() => describeScheduleStatus(schedule, getYajalonNow()), [schedule]);

  if (compact) {
    const today = getYajalonNow().getDay();
    return (
      <div className="flex items-start gap-3">
        <Clock size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-[#0f6b60]" />
        <div className="min-w-0 flex-1">
          <p><span className="font-semibold">{hasData ? "Hoy: " : ""}</span>{hasData ? formatDayHours(schedule[today]) : "Horario sin publicar"}</p>
          {hasData && (
            <details className="group">
              <summary className="dir-focusable flex min-h-11 w-fit cursor-pointer list-none items-center rounded text-sm font-semibold text-[#0f6b60] hover:underline [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Ver semana</span>
                <span className="hidden group-open:inline">Ocultar semana</span>
              </summary>
              <dl className="divide-y divide-slate-200 border-t border-slate-200">
                {WEEKDAY_ORDER.map((day) => (
                  <div key={day} className="flex flex-wrap justify-between gap-x-2 py-2">
                    <dt className={day === today ? "font-semibold" : undefined}>{WEEKDAY_NAMES[day]}</dt>
                    <dd className="tabular-nums">{formatDayHours(schedule[day])}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </div>
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="flex items-start gap-2">
        <svg className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <div>
          <p className="font-semibold text-gray-900">Horario</p>
          <p className="text-sm text-gray-600">{"\u2014"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2">
      <svg className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <div>
        <p className="font-semibold text-gray-900">Horario</p>
        <p className="text-sm text-gray-600">
          {summary}
          {(status.closesAt || status.opensAt) && (
            <span className="inline-flex items-center gap-1 ml-2">
              <span className="inline-block">·</span>
              <span className={`inline-flex items-center gap-1 ${
                status.isOpen
                  ? 'text-green-600' 
                  : 'text-gray-500'
              }`}>
                <span className={`inline-block w-2 h-2 rounded-full ${
                status.isOpen
                    ? 'bg-green-500' 
                    : 'bg-gray-400'
                }`}></span>
                <span className="font-medium">
                  {status.isOpen ? `Abierto · cierra a las ${status.closesAt}` : 'Cerrado'}
                </span>
              </span>
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
