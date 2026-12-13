import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";

type PendingItem = {
  id: number;
  texto: string;
  confirmado: boolean;
  requiere_revision: boolean;
  completado: boolean;
  user_id: string;
  fecha_objetivo?: string | null;
};

type TaskFilter = "pending" | "completed";
type AppPage = "today" | "registry" | "device" | "device-config" | "ocr";

type UmbralConfig = {
  hora_senal: string;
  luminosidad_pct: number;
  transicion_min: number;
};

type RegistryItem = {
  id: number;
  texto: string;
  completado: boolean;
  user_id: string;
  fecha_objetivo: string | null;
};

type OcrPhoto = {
  name: string;
  path: string;
  signedUrl?: string;
};

type OcrResult = {
  ok?: boolean;
  guardado?: boolean;
  cantidad?: number;
  mensaje?: string;
  fecha_objetivo?: string;
  pendientes?: unknown[];
};

const assetPath = "/assets";
const dayInitials = ["D", "L", "M", "M", "J", "V", "S"];

function CheckCircle({ checked, title }: { checked: boolean; title: string }) {
  return (
    <span className={`check-circle${checked ? " is-checked" : ""}`}>
      <img src={`${assetPath}/fc6a2fd5b02261de.svg`} alt="" width="17" height="17" />
      {checked && (
        <svg
          aria-hidden="true"
          className="check-mark"
          width="11"
          height="9"
          viewBox="0 0 11 9"
          fill="none"
        >
          <path
            d="M1.5 4.5 4.25 7 9.5 1.5"
            stroke="white"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      <span className="sr-only">
        {checked ? `Marcar ${title} como pendiente` : `Completar ${title}`}
      </span>
    </span>
  );
}

function TodayTask({
  item,
  priority,
  updating,
  onToggle,
}: {
  item: PendingItem;
  priority: boolean;
  updating: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="today-task"
      aria-pressed={item.completado}
      aria-busy={updating}
      disabled={updating}
      onClick={onToggle}
    >
      <CheckCircle checked={item.completado} title={item.texto} />
      <span className="pending-copy">
        <span className="pending-title">{item.texto}</span>
        <span className="pending-subtitle">{priority ? "Prioridad principal" : "Para hoy"}</span>
      </span>
    </button>
  );
}

function WeekStrip({
  selectedDate,
  onSelectDate,
}: {
  selectedDate: string;
  onSelectDate: (date: string) => void;
}) {
  const chileToday = useMemo(() => getChileToday(), []);
  const [visibleWeekStart, setVisibleWeekStart] = useState(() => getMondayForDate(chileToday));
  const visibleWeekStartRef = useRef(visibleWeekStart);
  const [weekDirection, setWeekDirection] = useState<-1 | 0 | 1>(0);
  const swipeStartX = useRef<number | null>(null);
  const suppressDateClick = useRef(false);
  const todayIso = formatIsoDate(
    chileToday.getUTCFullYear(),
    chileToday.getUTCMonth(),
    chileToday.getUTCDate(),
  );
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(visibleWeekStart);
    date.setUTCDate(visibleWeekStart.getUTCDate() + index);
    return {
      date,
      initial: dayInitials[date.getUTCDay()],
      number: date.getUTCDate(),
      isoDate: formatIsoDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    };
  });
  const weekEnd = days[6].date;
  const weekLabel = (() => {
    const startMonth = new Intl.DateTimeFormat("es-CL", {
      month: "short",
      timeZone: "UTC",
    }).format(visibleWeekStart);
    const endMonth = new Intl.DateTimeFormat("es-CL", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(weekEnd);

    return visibleWeekStart.getUTCMonth() === weekEnd.getUTCMonth() &&
      visibleWeekStart.getUTCFullYear() === weekEnd.getUTCFullYear()
      ? `${visibleWeekStart.getUTCDate()}–${weekEnd.getUTCDate()} ${endMonth}`
      : `${visibleWeekStart.getUTCDate()} ${startMonth} – ${weekEnd.getUTCDate()} ${endMonth}`;
  })();

  const changeWeek = (offset: number) => {
    setWeekDirection(offset < 0 ? -1 : 1);
    const selected = new Date(`${selectedDate}T00:00:00Z`);
    const selectedWeekday = (selected.getUTCDay() + 6) % 7;
    const currentWeekStart = visibleWeekStartRef.current;
    const nextWeekStart = new Date(currentWeekStart);
    nextWeekStart.setUTCDate(currentWeekStart.getUTCDate() + offset * 7);
    const nextSelected = new Date(nextWeekStart);
    nextSelected.setUTCDate(nextWeekStart.getUTCDate() + selectedWeekday);

    visibleWeekStartRef.current = nextWeekStart;
    setVisibleWeekStart(nextWeekStart);
    onSelectDate(
      formatIsoDate(
        nextSelected.getUTCFullYear(),
        nextSelected.getUTCMonth(),
        nextSelected.getUTCDate(),
      ),
    );
  };

  const finishSwipe = (clientX: number) => {
    if (swipeStartX.current === null) return;
    const distance = clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (Math.abs(distance) < 42) return;

    suppressDateClick.current = true;
    changeWeek(distance < 0 ? 1 : -1);
    window.setTimeout(() => {
      suppressDateClick.current = false;
    }, 0);
  };

  return (
    <section className="today-calendar" aria-label="Calendario semanal">
      <div className="today-calendar-header">
        <p className="calendar-month-label">{weekLabel.toUpperCase()}</p>
        <div className="calendar-controls">
          <button
            type="button"
            className="calendar-arrow"
            aria-label="Semana anterior"
            onClick={() => changeWeek(-1)}
          >
            <ChevronIcon direction="left" />
          </button>
          <button
            type="button"
            className="calendar-arrow"
            aria-label="Semana siguiente"
            onClick={() => changeWeek(1)}
          >
            <ChevronIcon direction="right" />
          </button>
        </div>
      </div>
      <div
        className={`week-strip${weekDirection === 1 ? " is-next" : ""}${weekDirection === -1 ? " is-previous" : ""}`}
        key={formatIsoDate(
          visibleWeekStart.getUTCFullYear(),
          visibleWeekStart.getUTCMonth(),
          visibleWeekStart.getUTCDate(),
        )}
        onPointerDown={(event) => {
          swipeStartX.current = event.clientX;
        }}
        onPointerUp={(event) => finishSwipe(event.clientX)}
        onPointerCancel={() => {
          swipeStartX.current = null;
        }}
      >
        {days.map((day) => (
          <button
            type="button"
            className={`week-day${day.isoDate === todayIso ? " is-today" : ""}${selectedDate === day.isoDate ? " is-selected" : ""}`}
            aria-current={day.isoDate === todayIso ? "date" : undefined}
            aria-pressed={selectedDate === day.isoDate}
            onClick={() => {
              if (!suppressDateClick.current) onSelectDate(day.isoDate);
            }}
            key={day.isoDate}
          >
            <span className="week-initial">{day.initial}</span>
            <span className="week-number">{day.number}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function NavigationIcon({ name }: { name: "today" | "registry" | "device" }) {
  if (name === "today") {
    return (
      <svg
        className="navigation-icon"
        aria-hidden="true"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
      >
        <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="2" />
        <path d="M7 9h10M7 13h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (name === "registry") {
    return (
      <svg
        className="navigation-icon"
        aria-hidden="true"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
      >
        <rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="2" />
        <path
          d="M8 3v4M16 3v4M3 9h18"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      className="navigation-icon"
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M4 7.5V16l8 5 8-5V7.5M12 12v9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      className="calendar-chevron-icon"
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d={direction === "left" ? "m14.5 6-6 6 6 6" : "m9.5 6 6 6-6 6"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BottomNavigation({
  activePage,
  onNavigate,
}: {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
}) {
  const tabs = [
    {
      label: "Hoy",
      icon: "today" as const,
      selected: activePage === "today",
      page: "today" as const,
    },
    {
      label: "Registro",
      icon: "registry" as const,
      selected: activePage === "registry",
      page: "registry" as const,
    },
    {
      label: "Dispositivo",
      icon: "device" as const,
      selected: activePage === "device" || activePage === "device-config" || activePage === "ocr",
      page: "device" as const,
    },
  ];

  return (
    <nav className="bottom-navigation" aria-label="Navegación principal">
      <div className="navigation-tabs">
        {tabs.map((tab) => (
          <button
            type="button"
            className={`navigation-tab${tab.selected ? " is-selected" : ""}`}
            aria-current={tab.selected ? "page" : undefined}
            onClick={() => {
              if (tab.page) onNavigate(tab.page);
            }}
            key={tab.label}
          >
            <NavigationIcon name={tab.icon} />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setErrorMessage("No se pudo iniciar sesión. Revisa el correo y la contraseña.");
    }

    setSubmitting(false);
  };

  return (
    <div className="auth-shell">
      <main className="auth-content">
        <header className="page-heading">
          <p className="step-label">UMBRAL NOCTURNO</p>
          <h1>Acceso</h1>
          <p className="page-description">Inicia sesión para revisar tus pendientes.</p>
        </header>

        <form className="auth-card" onSubmit={handleSubmit}>
          <label className="auth-field">
            <span>Correo electrónico</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>
          <label className="auth-field">
            <span>Contraseña</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {errorMessage && (
            <p className="auth-error" role="alert">
              {errorMessage}
            </p>
          )}
          <button className="auth-submit" type="submit" disabled={submitting}>
            {submitting ? "Iniciando sesión..." : "Iniciar sesión"}
          </button>
        </form>
      </main>
    </div>
  );
}

function AddPendingModal({
  saving,
  errorMessage,
  onCancel,
  onSave,
}: {
  saving: boolean;
  errorMessage: string;
  onCancel: () => void;
  onSave: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onSave(text);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onCancel}>
      <section
        className="add-pending-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-pending-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-heading">
          <p className="step-label">NUEVO PENDIENTE</p>
          <h2 id="add-pending-title">Agregar pendiente</h2>
          <p>Escribe la tarea que quieres recordar.</p>
        </header>

        <form className="add-pending-form" onSubmit={handleSubmit}>
          <label className="add-pending-field">
            <span>Pendiente</span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Ej. Enviar propuesta"
              maxLength={500}
              autoFocus
              required
            />
          </label>

          {errorMessage && (
            <p className="data-message is-error" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="modal-button is-secondary"
              onClick={onCancel}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="modal-button is-primary"
              disabled={saving || text.trim().length === 0}
            >
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function TodayScreen({
  session,
  onNavigate,
}: {
  session: Session;
  onNavigate: (page: AppPage) => void;
}) {
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<TaskFilter>("pending");
  const [updatingItems, setUpdatingItems] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [updateError, setUpdateError] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [savingPending, setSavingPending] = useState(false);
  const [addError, setAddError] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => {
    const chileToday = getChileToday();
    return formatIsoDate(
      chileToday.getUTCFullYear(),
      chileToday.getUTCMonth(),
      chileToday.getUTCDate(),
    );
  });

  useEffect(() => {
    let active = true;

    const loadPendingItems = async () => {
      setLoading(true);
      setLoadError("");
      setUpdateError("");
      setPendingItems([]);

      const { data, error } = await supabase
        .schema("public")
        .from("Pendientes")
        .select("id, texto, confirmado, requiere_revision, completado, user_id, fecha_objetivo")
        .eq("user_id", session.user.id)
        .eq("fecha_objetivo", selectedDate)
        .order("created_at", { ascending: true });

      if (!active) return;

      if (error) {
        setLoadError("No fue posible recuperar los pendientes.");
        setPendingItems([]);
      } else {
        setPendingItems((data ?? []) as PendingItem[]);
      }

      setLoading(false);
    };

    void loadPendingItems();

    return () => {
      active = false;
    };
  }, [selectedDate, session.user.id]);

  const reloadPendingItems = async () => {
    const { data, error } = await supabase
      .schema("public")
      .from("Pendientes")
      .select("id, texto, confirmado, requiere_revision, completado, user_id, fecha_objetivo")
      .eq("user_id", session.user.id)
      .eq("fecha_objetivo", selectedDate)
      .order("created_at", { ascending: true });

    if (error) {
      setLoadError("No fue posible recuperar el estado real de los pendientes.");
      return;
    }

    setPendingItems((data ?? []) as PendingItem[]);
  };

  const toggleCompleted = async (item: PendingItem) => {
    if (updatingItems.has(item.id)) return;

    setUpdateError("");
    setUpdatingItems((current) => new Set(current).add(item.id));
    setPendingItems((current) =>
      current.map((pendingItem) =>
        pendingItem.id === item.id ? { ...pendingItem, completado: !item.completado } : pendingItem,
      ),
    );

    const { data, error } = await supabase
      .schema("public")
      .from("Pendientes")
      .update({ completado: !item.completado })
      .eq("id", item.id)
      .eq("user_id", session.user.id)
      .select("id, completado");

    if (error || data?.length !== 1) {
      setUpdateError("No se pudo guardar el cambio. Recuperamos el estado actual.");
      await reloadPendingItems();
    } else {
      setPendingItems((current) =>
        current.map((pendingItem) =>
          pendingItem.id === item.id
            ? { ...pendingItem, completado: data[0].completado }
            : pendingItem,
        ),
      );
    }

    setUpdatingItems((current) => {
      const next = new Set(current);
      next.delete(item.id);
      return next;
    });
  };

  const visibleItems = pendingItems.filter((item) =>
    activeFilter === "completed" ? item.completado : !item.completado,
  );

  const addPendingItem = async (text: string) => {
    const normalizedText = text.trim();
    if (!normalizedText || savingPending) return;

    setSavingPending(true);
    setAddError("");

    const { data, error } = await supabase
      .schema("public")
      .from("Pendientes")
      .insert({
        texto: normalizedText,
        user_id: session.user.id,
        completado: false,
        confirmado: true,
        requiere_revision: false,
        fecha_objetivo: selectedDate,
      })
      .select("id, texto, confirmado, requiere_revision, completado, user_id, fecha_objetivo")
      .single();

    if (error || !data) {
      setAddError("No se pudo guardar el pendiente. Inténtalo nuevamente.");
      setSavingPending(false);
      return;
    }

    setPendingItems((current) => [...current, data as PendingItem]);
    setActiveFilter("pending");
    setSavingPending(false);
    setAddModalOpen(false);
  };

  return (
    <div className="app-shell">
      <main className="today-content">
        <header className="page-heading today-heading">
          <h1>Pendientes de hoy</h1>
          <p className="page-description">Organiza tus tareas de esta mañana.</p>
        </header>

        <WeekStrip selectedDate={selectedDate} onSelectDate={setSelectedDate} />

        <div className="task-filters" role="tablist" aria-label="Ver tareas">
          <button
            type="button"
            className={`task-filter${activeFilter === "pending" ? " is-active" : ""}`}
            role="tab"
            aria-selected={activeFilter === "pending"}
            onClick={() => setActiveFilter("pending")}
          >
            Por hacer
          </button>
          <button
            type="button"
            className={`task-filter${activeFilter === "completed" ? " is-active" : ""}`}
            role="tab"
            aria-selected={activeFilter === "completed"}
            onClick={() => setActiveFilter("completed")}
          >
            Completados
          </button>
        </div>

        <section className="today-list-panel" aria-labelledby="today-count">
          <p className="today-count" id="today-count">
            {String(visibleItems.length).padStart(2, "0")} · PARA HOY
          </p>

          {updateError && (
            <p className="data-message is-error" role="alert">
              {updateError}
            </p>
          )}

          {loading ? (
            <div className="today-loading" aria-live="polite">
              <span aria-hidden="true" />
              <p>Recuperando pendientes...</p>
            </div>
          ) : loadError ? (
            <p className="data-message is-error" role="alert">
              {loadError}
            </p>
          ) : visibleItems.length === 0 ? (
            <div className="today-empty">
              <p>No tienes pendientes para este día</p>
            </div>
          ) : (
            <div className="today-task-list">
              {visibleItems.map((item, index) => (
                <TodayTask
                  item={item}
                  priority={index === 0}
                  updating={updatingItems.has(item.id)}
                  onToggle={() => void toggleCompleted(item)}
                  key={item.id}
                />
              ))}
            </div>
          )}
        </section>

        <button
          type="button"
          className="add-task-action"
          onClick={() => {
            setAddError("");
            setAddModalOpen(true);
          }}
        >
          Agregar pendiente
        </button>
      </main>

      <BottomNavigation activePage="today" onNavigate={onNavigate} />

      {addModalOpen && (
        <AddPendingModal
          saving={savingPending}
          errorMessage={addError}
          onCancel={() => {
            if (!savingPending) setAddModalOpen(false);
          }}
          onSave={addPendingItem}
        />
      )}
    </div>
  );
}

function getChileToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]),
  );

  return new Date(Date.UTC(values.year, values.month - 1, values.day));
}

function formatIsoDate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getMondayForDate(date: Date) {
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return monday;
}

function RegistryScreen({
  session,
  onNavigate,
}: {
  session: Session;
  onNavigate: (page: AppPage) => void;
}) {
  const [chileToday, setChileToday] = useState(() => getChileToday());
  const [calendarState, setCalendarState] = useState(() => ({
    visibleMonth: new Date(Date.UTC(chileToday.getUTCFullYear(), chileToday.getUTCMonth(), 1)),
    selectedDate: formatIsoDate(
      chileToday.getUTCFullYear(),
      chileToday.getUTCMonth(),
      chileToday.getUTCDate(),
    ),
  }));
  const { visibleMonth, selectedDate } = calendarState;
  const [monthDirection, setMonthDirection] = useState<-1 | 0 | 1>(0);
  const monthSwipeStartX = useRef<number | null>(null);
  const suppressMonthDateClick = useRef(false);
  const [items, setItems] = useState<RegistryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;

    const loadRegistry = async () => {
      setLoading(true);
      setErrorMessage("");

      const { data, error } = await supabase
        .schema("public")
        .from("Pendientes")
        .select("id, texto, completado, user_id, fecha_objetivo")
        .eq("user_id", session.user.id)
        .order("fecha_objetivo", { ascending: false });

      if (!active) return;

      if (error) {
        setItems([]);
        setErrorMessage("No fue posible recuperar el registro.");
      } else {
        setItems((data ?? []) as RegistryItem[]);
      }

      setLoading(false);
    };

    void loadRegistry();

    return () => {
      active = false;
    };
  }, [session.user.id]);

  const datedItems = items.filter((item) => item.fecha_objetivo !== null);
  const undatedItems = items.filter((item) => item.fecha_objetivo === null);
  const datesWithItems = new Set(datedItems.map((item) => item.fecha_objetivo as string));
  const selectedItems = datedItems.filter((item) => item.fecha_objetivo === selectedDate);
  const firstWeekdayOffset = (visibleMonth.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(
    Date.UTC(visibleMonth.getUTCFullYear(), visibleMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const monthDays = Array.from({ length: daysInMonth }, (_, index) => {
    const date = new Date(
      Date.UTC(visibleMonth.getUTCFullYear(), visibleMonth.getUTCMonth(), index + 1),
    );
    return {
      date,
      isoDate: formatIsoDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    };
  });
  const monthLabel = new Intl.DateTimeFormat("es-CL", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(visibleMonth)
    .toUpperCase();
  const todayIso = formatIsoDate(
    chileToday.getUTCFullYear(),
    chileToday.getUTCMonth(),
    chileToday.getUTCDate(),
  );
  const isCurrentMonthVisible =
    visibleMonth.getUTCFullYear() === chileToday.getUTCFullYear() &&
    visibleMonth.getUTCMonth() === chileToday.getUTCMonth();

  const changeMonth = (offset: number) => {
    setMonthDirection(offset < 0 ? -1 : 1);
    setCalendarState((current) => {
      const nextMonth = new Date(
        Date.UTC(
          current.visibleMonth.getUTCFullYear(),
          current.visibleMonth.getUTCMonth() + offset,
          1,
        ),
      );
      const selectedDay = new Date(`${current.selectedDate}T00:00:00Z`).getUTCDate();
      const nextMonthDays = new Date(
        Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 0),
      ).getUTCDate();

      return {
        visibleMonth: nextMonth,
        selectedDate: formatIsoDate(
          nextMonth.getUTCFullYear(),
          nextMonth.getUTCMonth(),
          Math.min(selectedDay, nextMonthDays),
        ),
      };
    });
  };

  const returnToToday = () => {
    const currentChileDate = getChileToday();
    const currentMonthStart = new Date(
      Date.UTC(currentChileDate.getUTCFullYear(), currentChileDate.getUTCMonth(), 1),
    );
    setMonthDirection(
      currentMonthStart < visibleMonth ? -1 : currentMonthStart > visibleMonth ? 1 : 0,
    );
    setChileToday(currentChileDate);
    setCalendarState({
      visibleMonth: currentMonthStart,
      selectedDate: formatIsoDate(
        currentChileDate.getUTCFullYear(),
        currentChileDate.getUTCMonth(),
        currentChileDate.getUTCDate(),
      ),
    });
  };

  const finishMonthSwipe = (clientX: number) => {
    if (monthSwipeStartX.current === null) return;
    const distance = clientX - monthSwipeStartX.current;
    monthSwipeStartX.current = null;
    if (Math.abs(distance) < 42) return;

    suppressMonthDateClick.current = true;
    changeMonth(distance < 0 ? 1 : -1);
    window.setTimeout(() => {
      suppressMonthDateClick.current = false;
    }, 0);
  };

  return (
    <div className="app-shell">
      <main className="registry-content">
        <header className="page-heading">
          <p className="step-label">REGISTRO</p>
          <h1>Tus cierres</h1>
          <p className="page-description">Un registro sencillo del uso de tu dispositivo</p>
        </header>

        <section className="registry-calendar" aria-label="Calendario mensual">
          <div className="registry-calendar-header">
            <p className="calendar-month-label">{monthLabel}</p>
            <div className="calendar-controls">
              <button type="button" className="calendar-today-button" onClick={returnToToday}>
                Hoy
              </button>
              <button
                type="button"
                className="calendar-arrow"
                aria-label="Mes anterior"
                onClick={() => changeMonth(-1)}
              >
                <ChevronIcon direction="left" />
              </button>
              <button
                type="button"
                className="calendar-arrow"
                aria-label="Mes siguiente"
                onClick={() => changeMonth(1)}
              >
                <ChevronIcon direction="right" />
              </button>
            </div>
          </div>

          <div className="calendar-weekdays" aria-hidden="true">
            {["L", "M", "M", "J", "V", "S", "D"].map((day, index) => (
              <span key={`${day}-${index}`}>{day}</span>
            ))}
          </div>
          <div
            className={`calendar-days${monthDirection === 1 ? " is-next" : ""}${monthDirection === -1 ? " is-previous" : ""}`}
            key={`${visibleMonth.getUTCFullYear()}-${visibleMonth.getUTCMonth()}`}
            onPointerDown={(event) => {
              monthSwipeStartX.current = event.clientX;
            }}
            onPointerUp={(event) => finishMonthSwipe(event.clientX)}
            onPointerCancel={() => {
              monthSwipeStartX.current = null;
            }}
          >
            {Array.from({ length: firstWeekdayOffset }, (_, index) => (
              <span className="calendar-empty-day" key={`empty-${index}`} />
            ))}
            {monthDays.map((day) => {
              const hasItems = datesWithItems.has(day.isoDate);
              const isSelected = selectedDate === day.isoDate;
              const isToday = isCurrentMonthVisible && day.isoDate === todayIso;
              return (
                <button
                  type="button"
                  className={`calendar-day${hasItems ? " has-items" : ""}${isToday ? " is-today" : ""}${isSelected ? " is-selected" : ""}`}
                  aria-label={new Intl.DateTimeFormat("es-CL", {
                    dateStyle: "full",
                    timeZone: "UTC",
                  }).format(day.date)}
                  aria-pressed={isSelected}
                  aria-current={isToday ? "date" : undefined}
                  onClick={() => {
                    if (!suppressMonthDateClick.current) {
                      setCalendarState((current) => ({
                        ...current,
                        selectedDate: day.isoDate,
                      }));
                    }
                  }}
                  key={day.isoDate}
                >
                  {day.date.getUTCDate()}
                </button>
              );
            })}
          </div>
        </section>

        <section className="registry-records">
          <p className="registry-section-label">
            {String(selectedItems.length).padStart(2, "0")} · REGISTROS DEL DÍA
          </p>

          {loading ? (
            <div className="registry-state" aria-live="polite">
              Consultando registros...
            </div>
          ) : errorMessage ? (
            <p className="data-message is-error" role="alert">
              {errorMessage}
            </p>
          ) : selectedItems.length > 0 ? (
            <div className="registry-entry-list">
              {selectedItems.map((item) => (
                <div className="registry-entry" key={item.id}>
                  <span>{item.texto}</span>
                  <strong>{item.completado ? "Completado" : "Por hacer"}</strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="registry-state">No hay tareas registradas para este día.</div>
          )}
        </section>

        {!loading && !errorMessage && undatedItems.length > 0 && (
          <section className="registry-records">
            <p className="registry-section-label">
              {String(undatedItems.length).padStart(2, "0")} · SIN FECHA ASIGNADA
            </p>
            <div className="registry-entry-list">
              {undatedItems.map((item) => (
                <div className="registry-entry" key={item.id}>
                  <span>{item.texto}</span>
                  <strong>{item.completado ? "Completado" : "Por hacer"}</strong>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <BottomNavigation activePage="registry" onNavigate={onNavigate} />
    </div>
  );
}

function readUmbralConfig(value: unknown): UmbralConfig | null {
  if (!value || typeof value !== "object") return null;
  const config = value as Record<string, unknown>;
  const hora = config.hora_senal;
  const luminosidad = config.luminosidad_pct;
  const transicion = config.transicion_min;

  if (
    typeof hora !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora) ||
    typeof luminosidad !== "number" ||
    luminosidad < 0 ||
    luminosidad > 100 ||
    typeof transicion !== "number" ||
    transicion <= 0
  ) {
    return null;
  }

  return {
    hora_senal: hora,
    luminosidad_pct: luminosidad,
    transicion_min: transicion,
  };
}

function DeviceScreen({
  session,
  onNavigate,
  onSignedOut,
}: {
  session: Session;
  onNavigate: (page: AppPage) => void;
  onSignedOut: () => void;
}) {
  const [savedConfig, setSavedConfig] = useState<UmbralConfig | null>(() =>
    readUmbralConfig(session.user.user_metadata?.umbral_config),
  );
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    let active = true;

    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setSavedConfig(readUmbralConfig(data.user?.user_metadata?.umbral_config));
    });

    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    if (signingOut || !window.confirm("¿Quieres cerrar tu sesión?")) return;

    setSigningOut(true);
    setSignOutError("");
    const { error } = await supabase.auth.signOut();

    if (error) {
      setSignOutError("No fue posible cerrar la sesión. Inténtalo nuevamente.");
      setSigningOut(false);
      return;
    }

    onSignedOut();
  };

  return (
    <div className="app-shell">
      <main className="device-content">
        <header className="page-heading device-heading">
          <p className="step-label">DISPOSITIVO</p>
          <h1>
            Tu <em>umbral</em>
          </h1>
          <p className="page-description">Configura tu señal de cierre.</p>
        </header>

        <div className="device-status">
          <span aria-hidden="true" />
          <p>Sin vincular</p>
        </div>

        <section className="device-visual-card">
          <div className="device-image">
            <img
              src={`${assetPath}/device-umbral.png`}
              alt="Dispositivo Umbral Nocturno"
              width="222"
              height="135"
            />
          </div>
          <p>{savedConfig ? "Preferencias pendientes de sincronización" : "Conexión pendiente"}</p>
        </section>

        <section className="device-settings" aria-label="Ajustes del dispositivo">
          <div className="device-setting">
            <span>Hora de la señal</span>
            <strong>{savedConfig?.hora_senal ?? "No configurada"}</strong>
          </div>
          <div className="device-setting">
            <span>Luminosidad</span>
            <strong>{savedConfig ? `${savedConfig.luminosidad_pct}%` : "No configurada"}</strong>
          </div>
          <div className="device-setting">
            <span>Transición</span>
            <strong>{savedConfig ? `${savedConfig.transicion_min} min` : "No configurada"}</strong>
          </div>
        </section>

        <button
          type="button"
          className="device-edit-button"
          onClick={() => onNavigate("device-config")}
        >
          Editar luz y horario
        </button>
        <p className="device-unavailable-note">
          Estas preferencias se aplicarán cuando vincules tu dispositivo.
        </p>

        <section className="device-tools">
          <p>HERRAMIENTAS DE PRUEBA</p>
          <button type="button" className="device-tools-link" onClick={() => onNavigate("ocr")}>
            <span>Prueba OCR</span>
            <strong>Acceder ›</strong>
          </button>
        </section>

        <div className="device-session-actions">
          <button
            type="button"
            className="device-sign-out"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            {signingOut ? "Cerrando sesión..." : "Cerrar sesión"}
          </button>
          {signOutError && (
            <p className="data-message is-error" role="alert">
              {signOutError}
            </p>
          )}
        </div>
      </main>

      <BottomNavigation activePage="device" onNavigate={onNavigate} />
    </div>
  );
}

function DeviceConfigScreen({
  session,
  onNavigate,
}: {
  session: Session;
  onNavigate: (page: AppPage) => void;
}) {
  const sessionConfig = readUmbralConfig(session.user.user_metadata?.umbral_config);
  const [hour, setHour] = useState(sessionConfig?.hora_senal ?? "");
  const [brightness, setBrightness] = useState(sessionConfig?.luminosidad_pct ?? 0);
  const [brightnessConfigured, setBrightnessConfigured] = useState(sessionConfig !== null);
  const [transition, setTransition] = useState(
    sessionConfig ? String(sessionConfig.transicion_min) : "",
  );
  const [loadingPreferences, setLoadingPreferences] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let active = true;

    const loadPreferences = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;

      if (error) {
        setErrorMessage("No fue posible recuperar las preferencias.");
      } else {
        const config = readUmbralConfig(data.user?.user_metadata?.umbral_config);
        if (config) {
          setHour(config.hora_senal);
          setBrightness(config.luminosidad_pct);
          setBrightnessConfigured(true);
          setTransition(String(config.transicion_min));
        }
      }
      setLoadingPreferences(false);
    };

    void loadPreferences();

    return () => {
      active = false;
    };
  }, []);

  const transitionMinutes = Number(transition);
  const formIsValid =
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hour) &&
    brightnessConfigured &&
    Number.isInteger(transitionMinutes) &&
    transitionMinutes > 0;

  const savePreferences = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formIsValid || saving) return;

    setSaving(true);
    setErrorMessage("");
    setSuccessMessage("");

    const currentConfig: UmbralConfig = {
      hora_senal: hour,
      luminosidad_pct: brightness,
      transicion_min: transitionMinutes,
    };
    const { error } = await supabase.auth.updateUser({
      data: {
        umbral_config: currentConfig,
      },
    });

    if (error) {
      setErrorMessage("No fue posible guardar las preferencias.");
    } else {
      setSuccessMessage("Preferencias guardadas correctamente");
    }
    setSaving(false);
  };

  return (
    <div className="app-shell config-shell">
      <button type="button" className="config-back" onClick={() => onNavigate("device")}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path
            d="M8.75 3.5 5.25 7l3.5 3.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>Volver a Dispositivo</span>
      </button>

      <main className="config-content">
        <header className="page-heading">
          <p className="step-label">CONFIGURACIÓN</p>
          <h1>Luz y horario</h1>
          <p className="page-description">Ajustes para tu rutina nocturna.</p>
        </header>

        <form className="config-form" onSubmit={savePreferences}>
          <label className="config-field">
            <span>HORA DE LA SEÑAL</span>
            <input
              type="time"
              value={hour}
              onChange={(event) => {
                setHour(event.target.value);
                setSuccessMessage("");
              }}
              disabled={loadingPreferences}
              required
            />
          </label>

          <label className="config-field">
            <span>TRANSICIÓN</span>
            <span className="config-number-field">
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={transition}
                onChange={(event) => {
                  setTransition(event.target.value);
                  setSuccessMessage("");
                }}
                placeholder="Minutos"
                disabled={loadingPreferences}
                required
              />
              <strong>min</strong>
            </span>
          </label>

          <div className="config-brightness">
            <div>
              <span>Luminosidad</span>
              <strong>{brightnessConfigured ? `${brightness}%` : "Sin configurar"}</strong>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={brightness}
              aria-label="Luminosidad"
              onChange={(event) => {
                setBrightness(Number(event.target.value));
                setBrightnessConfigured(true);
                setSuccessMessage("");
              }}
              style={{
                background: `linear-gradient(90deg, rgba(75, 150, 255, 0.95) ${brightness}%, rgba(167, 181, 255, 0.22) ${brightness}%)`,
              }}
              disabled={loadingPreferences}
            />
          </div>

          <p className="config-sync-note">
            Estas preferencias se aplicarán cuando vincules tu dispositivo.
          </p>

          {errorMessage && (
            <p className="data-message is-error" role="alert">
              {errorMessage}
            </p>
          )}
          {successMessage && (
            <p className="config-success" role="status">
              {successMessage}
            </p>
          )}

          <button
            type="submit"
            className="config-save-button"
            disabled={!formIsValid || loadingPreferences || saving}
          >
            {saving ? "Guardando..." : "Guardar cambios"}
          </button>
        </form>
      </main>

      <BottomNavigation activePage="device-config" onNavigate={onNavigate} />
    </div>
  );
}

function formatRecognizedPending(item: unknown) {
  if (typeof item === "string") return item;
  if (item && typeof item === "object") {
    const record = item as Record<string, unknown>;
    if (typeof record.texto === "string") return record.texto;
    if (typeof record.text === "string") return record.text;
  }
  return JSON.stringify(item);
}

function formatOcrTargetDate(value?: string) {
  if (!value) return "—";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

function OcrTestScreen({
  session,
  onNavigate,
}: {
  session: Session;
  onNavigate: (page: AppPage) => void;
}) {
  const [photos, setPhotos] = useState<OcrPhoto[]>([]);
  const [selectedPath, setSelectedPath] = useState("");
  const [manualPath, setManualPath] = useState("");
  const [manualEntry, setManualEntry] = useState(false);
  const [listing, setListing] = useState(true);
  const [listError, setListError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [invokeError, setInvokeError] = useState("");
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [result, setResult] = useState<OcrResult | null>(null);
  const [resultPath, setResultPath] = useState("");
  const [savingResult, setSavingResult] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveHttpStatus, setSaveHttpStatus] = useState<number | null>(null);
  const [savedPath, setSavedPath] = useState("");

  useEffect(() => {
    let active = true;

    const loadPhotos = async () => {
      setListing(true);
      setListError("");

      const { data, error } = await supabase.storage.from("tarjetas_ocr").list(session.user.id, {
        limit: 100,
        sortBy: { column: "created_at", order: "desc" },
      });

      if (!active) return;

      if (error) {
        setListError(error.message);
        setManualEntry(true);
        setListing(false);
        return;
      }

      const availableFiles = (data ?? []).filter(
        (file) => file.name !== ".emptyFolderPlaceholder" && file.id,
      );
      const paths = availableFiles.map((file) => `${session.user.id}/${file.name}`);

      let signedUrls: Array<{ signedUrl?: string }> = [];
      if (paths.length > 0) {
        const { data: signedData } = await supabase.storage
          .from("tarjetas_ocr")
          .createSignedUrls(paths, 600);
        signedUrls = signedData ?? [];
      }

      if (!active) return;

      const nextPhotos = availableFiles.map((file, index) => ({
        name: file.name,
        path: paths[index],
        signedUrl: signedUrls[index]?.signedUrl,
      }));
      setPhotos(nextPhotos);
      setSelectedPath(nextPhotos[0]?.path ?? "");
      setManualEntry(nextPhotos.length === 0);
      setListing(false);
    };

    void loadPhotos();

    return () => {
      active = false;
    };
  }, [session.user.id]);

  const normalizedManualPath = () => {
    const value = manualPath.trim().replace(/^\/+/, "");
    if (!value) return "";
    return value.startsWith(`${session.user.id}/`) ? value : `${session.user.id}/${value}`;
  };

  const testRecognition = async () => {
    const rutaSeleccionada = manualEntry ? normalizedManualPath() : selectedPath;
    if (!rutaSeleccionada || processing) return;

    setProcessing(true);
    setInvokeError("");
    setHttpStatus(null);
    setResult(null);
    setResultPath("");
    setSaveError("");
    setSaveHttpStatus(null);
    setSavedPath("");

    try {
      const { data, error } = await supabase.functions.invoke("procesar-tarjeta-ocr", {
        body: {
          ruta: rutaSeleccionada,
          guardar: false,
        },
      });

      if (error) {
        const context = (error as { context?: Response }).context;
        setHttpStatus(context?.status ?? null);

        let message = error.message;
        if (context) {
          try {
            const payload = (await context.clone().json()) as {
              message?: string;
              error?: string;
            };
            message = payload.message ?? payload.error ?? message;
          } catch {
            // The SDK message is retained when the response is not JSON.
          }
        }

        setInvokeError(message);
      } else {
        setResult((data ?? {}) as OcrResult);
        setResultPath(rutaSeleccionada);
      }
    } catch (error) {
      setInvokeError(error instanceof Error ? error.message : "Error inesperado.");
    } finally {
      setProcessing(false);
    }
  };

  const saveRecognizedPending = async () => {
    if (!resultPath || savingResult || savedPath === resultPath) return;

    setSavingResult(true);
    setSaveError("");
    setSaveHttpStatus(null);

    try {
      const { data, error } = await supabase.functions.invoke("procesar-tarjeta-ocr", {
        body: {
          ruta: resultPath,
          guardar: true,
        },
      });

      if (error) {
        const context = (error as { context?: Response }).context;
        setSaveHttpStatus(context?.status ?? null);

        let message = error.message;
        if (context) {
          try {
            const payload = (await context.clone().json()) as {
              message?: string;
              error?: string;
            };
            message = payload.message ?? payload.error ?? message;
          } catch {
            // The SDK message is retained when the response is not JSON.
          }
        }

        setSaveError(message);
      } else {
        const saveResult = (data ?? {}) as OcrResult;
        if (saveResult.ok === true && saveResult.guardado === true) {
          setSavedPath(resultPath);
        } else {
          setSaveError(
            saveResult.mensaje ?? "La función no confirmó que los pendientes fueran guardados.",
          );
        }
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Error inesperado.");
    } finally {
      setSavingResult(false);
    }
  };

  const activePath = manualEntry ? normalizedManualPath() : selectedPath;

  return (
    <div className="app-shell">
      <main className="diagnostic-content">
        <header className="page-heading">
          <button type="button" className="diagnostic-back" onClick={() => onNavigate("device")}>
            Volver a Dispositivo
          </button>
          <h1>Prueba OCR</h1>
          <p className="page-description">Prueba la transcripción sin guardar pendientes.</p>
        </header>

        <section className="diagnostic-panel">
          <p className="diagnostic-label">FOTOGRAFÍAS DISPONIBLES</p>

          {listing ? (
            <p className="data-message" aria-live="polite">
              Consultando tarjetas...
            </p>
          ) : listError ? (
            <p className="data-message is-error" role="alert">
              No se pudieron listar los archivos: {listError}
            </p>
          ) : photos.length > 0 ? (
            <div className="ocr-photo-grid">
              {photos.map((photo) => (
                <button
                  type="button"
                  className={`ocr-photo${selectedPath === photo.path && !manualEntry ? " is-selected" : ""}`}
                  onClick={() => {
                    setManualEntry(false);
                    setSelectedPath(photo.path);
                  }}
                  key={photo.path}
                >
                  {photo.signedUrl && <img src={photo.signedUrl} alt="" loading="lazy" />}
                  <span>{photo.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="data-message">No hay fotografías visibles en tu carpeta.</p>
          )}

          {(listError || photos.length === 0 || manualEntry) && (
            <label className="diagnostic-field">
              <span>Ruta relativa en tarjetas_ocr</span>
              <input
                type="text"
                value={manualPath}
                onChange={(event) => setManualPath(event.target.value)}
                placeholder={`${session.user.id}/fotografia.jpg`}
                autoCapitalize="none"
                autoCorrect="off"
              />
            </label>
          )}

          {!listError && photos.length > 0 && (
            <button
              type="button"
              className="manual-path-toggle"
              onClick={() => setManualEntry((current) => !current)}
            >
              {manualEntry ? "Seleccionar una fotografía" : "Introducir ruta manual"}
            </button>
          )}

          {activePath && (
            <p className="selected-path">
              <strong>Ruta:</strong> {activePath}
            </p>
          )}

          <button
            type="button"
            className="diagnostic-primary-button"
            onClick={() => void testRecognition()}
            disabled={!activePath || processing}
          >
            {processing ? "Procesando..." : "Probar reconocimiento"}
          </button>
        </section>

        {(invokeError || result) && (
          <section className="diagnostic-panel" aria-live="polite">
            <p className="diagnostic-label">RESULTADO</p>

            {invokeError ? (
              <div className="ocr-error" role="alert">
                <p>{invokeError}</p>
                {httpStatus !== null && <p>Estado HTTP: {httpStatus}</p>}
              </div>
            ) : (
              result && (
                <>
                  <dl className="ocr-metadata">
                    <div>
                      <dt>ok</dt>
                      <dd>{String(result.ok)}</dd>
                    </div>
                    <div>
                      <dt>guardado</dt>
                      <dd>{String(result.guardado)}</dd>
                    </div>
                    <div>
                      <dt>cantidad</dt>
                      <dd>{String(result.cantidad)}</dd>
                    </div>
                    <div>
                      <dt>mensaje</dt>
                      <dd>{result.mensaje ?? "—"}</dd>
                    </div>
                  </dl>

                  <div className="ocr-assigned-date">
                    <p className="diagnostic-label">FECHA DE LOS PENDIENTES</p>
                    <strong>
                      {result.fecha_objetivo
                        ? formatOcrTargetDate(result.fecha_objetivo)
                        : "Fecha no disponible en la respuesta OCR"}
                    </strong>
                    <details>
                      <summary>Diagnóstico fecha_objetivo</summary>
                      <code>
                        {Object.prototype.hasOwnProperty.call(result, "fecha_objetivo")
                          ? `Valor bruto: ${JSON.stringify(result.fecha_objetivo)}`
                          : "Campo ausente en data"}
                      </code>
                    </details>
                  </div>

                  <div className="ocr-pending-results">
                    <p className="diagnostic-label">PENDIENTES RECONOCIDOS</p>
                    {(result.pendientes ?? []).length > 0 ? (
                      <ol>
                        {(result.pendientes ?? []).map((item, index) => (
                          <li key={`${index}-${formatRecognizedPending(item)}`}>
                            {formatRecognizedPending(item)}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="data-message">No se devolvieron pendientes.</p>
                    )}
                  </div>

                  <div className="ocr-save-actions">
                    <button
                      type="button"
                      className="diagnostic-primary-button"
                      onClick={() => void saveRecognizedPending()}
                      disabled={!resultPath || savingResult || savedPath === resultPath}
                    >
                      {savingResult ? "Guardando..." : "Guardar en Pendientes de hoy"}
                    </button>

                    {savedPath === resultPath && (
                      <p className="ocr-save-success" role="status">
                        Pendientes guardados correctamente
                      </p>
                    )}

                    {saveError && (
                      <div className="ocr-error" role="alert">
                        <p>{saveError}</p>
                        {saveHttpStatus !== null && <p>Estado HTTP: {saveHttpStatus}</p>}
                      </div>
                    )}

                    <button
                      type="button"
                      className="diagnostic-secondary-button"
                      onClick={() => onNavigate("today")}
                    >
                      Volver a Pendientes de hoy
                    </button>
                  </div>
                </>
              )
            )}
          </section>
        )}
      </main>

      <BottomNavigation activePage="ocr" onNavigate={onNavigate} />
    </div>
  );
}

function AuthenticatedApp({ session, onSignedOut }: { session: Session; onSignedOut: () => void }) {
  const [page, setPage] = useState<AppPage>("today");

  if (page === "registry") {
    return <RegistryScreen session={session} onNavigate={setPage} />;
  }

  if (page === "device-config") {
    return <DeviceConfigScreen session={session} onNavigate={setPage} />;
  }

  if (page === "device") {
    return <DeviceScreen session={session} onNavigate={setPage} onSignedOut={onSignedOut} />;
  }

  if (page === "ocr") {
    return <OcrTestScreen session={session} onNavigate={setPage} />;
  }

  return <TodayScreen session={session} onNavigate={setPage} />;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  useEffect(() => {
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoadingSession(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoadingSession(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (loadingSession) {
    return (
      <div className="auth-shell">
        <p className="data-message" aria-live="polite">
          Comprobando sesión...
        </p>
      </div>
    );
  }

  return session ? (
    <AuthenticatedApp session={session} onSignedOut={() => setSession(null)} />
  ) : (
    <LoginScreen />
  );
}
