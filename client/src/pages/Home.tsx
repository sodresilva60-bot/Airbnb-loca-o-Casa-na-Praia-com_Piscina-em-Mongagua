import { useMemo, useState, useRef, useEffect, forwardRef, useImperativeHandle } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Home as HomeIcon,
  MapPin,
  Menu,
  Minus,
  Plus,
  Share,
  Sparkles,
  Users,
  Wifi,
  X,
  Shield,
  Leaf,
  Coffee,
  Tv,
  WashingMachine,
  ParkingCircle,
  AlertCircle,
  AlertTriangle,
  Lock,
  Calendar,
  X as XIcon,
} from "lucide-react";

const photos = [
  { src: "/images/571364132.webp", alt: "Piscina privativa na área externa" },
  { src: "/images/571364095.webp", alt: "Sala integrada com cozinha" },
  { src: "/images/571364102.webp", alt: "Sala de estar iluminada" },
  { src: "/images/571363965.webp", alt: "Piscina da casa" },
  { src: "/images/571363988.webp", alt: "Área de churrasqueira" },
  { src: "/images/571364144.webp", alt: "Sala com televisão" },
  { src: "/images/571364034.webp", alt: "Banheiro social" },
  { src: "/images/banheiro_75.webp", alt: "Banheiro" },
  { src: "/images/571364008.webp", alt: "Corredor externo" },
  { src: "/images/571364018.webp", alt: "Quarto com beliche" },
  { src: "/images/571363793.webp", alt: "Quarto" },
  { src: "/images/571364063.webp", alt: "Piscina iluminada" },
  { src: "/images/571363978.webp", alt: "Área coberta" },
  { src: "/images/571364119.webp", alt: "Churrasqueira" },
];

const galleryOrder = [
  photos[0],  // principal - piscina externa
  photos[1],  // cozinha/sala
  photos[3],  // piscina
  photos[4],  // churrasqueira
  photos[10], // quarto
];

const highlights = [
  { icon: Sparkles, title: "Espaço inteiro só para você", desc: "Você terá a casa inteira só para você e seus acompanhantes." },
  { icon: MapPin, title: "Ótima localização", desc: "Em uma rua tranquila e perto de tudo que você precisa." },
  { icon: HomeIcon, title: "Área externa completa", desc: "Piscina, churrasqueira e espaço para relaxar ao ar livre." },
  { icon: Wifi, title: "Comodidades essenciais", desc: "Wi-Fi rápido, cozinha equipada e lavanderia disponível." },
];

const amenities = [
  { icon: Wifi, label: "Wi-Fi" },
  { icon: HomeIcon, label: "Cozinha completa" },
  { icon: Sparkles, label: "Piscina privativa" },
  { icon: BedDouble, label: "Roupa de cama" },
  { icon: Bath, label: "Água quente" },
  { icon: Users, label: "Espaço para trabalho" },
  { icon: Tv, label: "TV" },
  { icon: Coffee, label: "Cafeteira" },
  { icon: WashingMachine, label: "Máquina de lavar" },
  { icon: ParkingCircle, label: "Estacionamento" },
  { icon: Leaf, label: "Ar-condicionado" },
  { icon: Shield, label: "Kit primeiros socorros" },
];

const safetyItems = [
  { icon: AlertCircle, label: "Detector de fumaça" },
  { icon: AlertTriangle, label: "Detector de monóxido" },
  { icon: Lock, label: "Fechadura na porta do quarto" },
  { icon: Shield, label: "Kit de primeiros socorros" },
  { icon: Check, label: "Extintor de incêndio" },
];

const nightsBetween = (start: string, end: string) => {
  if (!start || !end) return 1;
  const days = Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86400000);
  return Math.max(1, Number.isFinite(days) ? days : 1);
};

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const formatDate = (dateStr: string) => dateStr ? new Date(dateStr + "T00:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }) : "Adicionar data";
const formatDateShort = (dateStr: string) => dateStr ? new Date(dateStr + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "";

const todayISO = () => new Date().toISOString().split("T")[0];

interface DatePickerRef {
  open: () => void;
  close: () => void;
}

const DatePicker = forwardRef<DatePickerRef, {
  label: string;
  value: string;
  onChange: (date: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  otherValue?: string;
  isStart: boolean;
}>(({
  label,
  value,
  onChange,
  min,
  max,
  placeholder = "",
  otherValue,
  isStart,
}, ref) => {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => {
    const base = value ? new Date(value + "T00:00:00") : (min ? new Date(min + "T00:00:00") : new Date());
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    top: '0',
    left: '0',
    opacity: 0,
    pointerEvents: 'none',
  });
  const [isMobile, setIsMobile] = useState(false);
  const internalRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    open: handleOpen,
    close: handleClose,
  }));

  useEffect(() => {
    const container = document.createElement("div");
    container.id = `calendar-portal-${label.toLowerCase()}`;
    document.body.appendChild(container);
    setPortalContainer(container);
    return () => {
      document.body.removeChild(container);
    };
  }, [label]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 480);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const clickedOnTrigger = internalRef.current && internalRef.current.contains(target);
      const clickedOnDropdown = portalContainer && portalContainer.contains(target);
      if (!clickedOnTrigger && !clickedOnDropdown) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [portalContainer]);

  const positionDropdown = () => {
    if (!internalRef.current) return;
    const rect = internalRef.current.getBoundingClientRect();
    const dropdownWidth = 580;
    const dropdownHeight = 420; // approximate height of the calendar
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    if (isMobile) {
      // Mobile: bottom sheet - full width, anchored to bottom
      setDropdownStyle({
        top: 'auto',
        bottom: '0',
        left: '0',
        right: '0',
        width: '100vw',
        maxWidth: '100vw',
        minWidth: 'auto',
        maxHeight: '85vh',
        borderRadius: '16px 16px 0 0',
        opacity: 1,
        pointerEvents: 'auto',
        overflow: 'hidden',
      });
      return;
    }

    // Desktop/tablet: centered dropdown
    // Horizontal: center on trigger but keep within viewport margins
    let left = rect.left + rect.width / 2 - dropdownWidth / 2;
    left = Math.max(16, Math.min(left, viewportWidth - dropdownWidth - 16));

    // Vertical: prefer below trigger, but if not enough space, show above
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    let top: number;
    if (spaceBelow >= dropdownHeight + 8) {
      top = rect.bottom + 4; // below trigger
    } else if (spaceAbove >= dropdownHeight + 8) {
      top = rect.top - dropdownHeight - 4; // above trigger
    } else {
      top = rect.bottom + 4; // default to below even if tight
    }

    setDropdownStyle({
      top: `${top}px`,
      left: `${left}px`,
      width: `${dropdownWidth}px`,
      minWidth: '580px',
      opacity: 1,
      pointerEvents: 'auto',
      maxHeight: 'none',
      borderRadius: '12px',
      bottom: 'auto',
      right: 'auto',
    });
  };

  const handleOpen = () => {
    setOpen(true);
    // Use setTimeout to ensure state update and DOM render before positioning
    setTimeout(positionDropdown, 0);
  };

  const handleClose = () => {
    setOpen(false);
    setDropdownStyle({
      position: 'fixed',
      top: '0',
      left: '0',
      opacity: 0,
      pointerEvents: 'none',
    });
  };

  const currentDate = new Date();
  const minDate = min ? new Date(min + "T00:00:00") : new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
  const maxDate = max ? new Date(max + "T00:00:00") : null;

  const daysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();

  const prevMonth = () => setViewMonth(d => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const nextMonth = () => setViewMonth(d => new Date(d.getFullYear(), d.getMonth() + 1, 1));

  const selectDay = (day: number, monthOffset: number = 0) => {
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + monthOffset, 1);
    const selected = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), day);
    if (selected < minDate || (maxDate && selected > maxDate)) return;
    const iso = selected.toISOString().split("T")[0];
    onChange(iso);
    setOpen(false);
  };

  const isSelected = (day: number, monthOffset: number = 0) => {
    if (!value) return false;
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + monthOffset, 1);
    const selected = new Date(value + "T00:00:00");
    return selected.getDate() === day &&
      selected.getMonth() === targetMonth.getMonth() &&
      selected.getFullYear() === targetMonth.getFullYear();
  };

  const isInRange = (day: number, monthOffset: number = 0) => {
    if (!value || !otherValue) return false;
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + monthOffset, 1);
    const current = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), day);
    const start = new Date(value + "T00:00:00");
    const end = new Date(otherValue + "T00:00:00");
    const rangeStart = isStart ? start : end;
    const rangeEnd = isStart ? end : start;
    return current > rangeStart && current < rangeEnd;
  };

  const isRangeStart = (day: number, monthOffset: number = 0) => {
    if (!value) return false;
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + monthOffset, 1);
    const selected = new Date(value + "T00:00:00");
    return selected.getDate() === day &&
      selected.getMonth() === targetMonth.getMonth() &&
      selected.getFullYear() === targetMonth.getFullYear();
  };

  const isRangeEnd = (day: number, monthOffset: number = 0) => {
    if (!otherValue) return false;
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + monthOffset, 1);
    const selected = new Date(otherValue + "T00:00:00");
    return selected.getDate() === day &&
      selected.getMonth() === targetMonth.getMonth() &&
      selected.getFullYear() === targetMonth.getFullYear();
  };

  const isDisabled = (day: number, monthOffset: number = 0) => {
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + monthOffset, 1);
    const current = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), day);
    if (current < minDate) return true;
    if (maxDate && current > maxDate) return true;
    return false;
  };

  const isToday = (day: number, monthOffset: number = 0) => {
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + monthOffset, 1);
    const current = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), day);
    const today = new Date();
    today.setHours(0,0,0,0);
    return current.getTime() === today.getTime();
  };

  const monthName = (offset: number) => {
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + offset, 1);
    return targetMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  };

  const renderMonth = (offset: number) => {
    const targetMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + offset, 1);
    const firstDay = firstDayOfMonth(targetMonth);
    const totalDays = daysInMonth(targetMonth);
    const prevMonthDays = daysInMonth(new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 0));
    const days: React.ReactNode[] = [];

    // Weekday headers
    const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

    // Previous month trailing days
    for (let i = firstDay - 1; i >= 0; i--) {
      const day = prevMonthDays - i;
      const date = new Date(targetMonth.getFullYear(), targetMonth.getMonth() - 1, day);
      days.push(
        <button
          key={`prev-${offset}-${day}`}
          className="calendar-day disabled"
          disabled
          aria-label={date.toLocaleDateString("pt-BR")}
        >
          {day}
        </button>
      );
    }

    // Current month days
    for (let day = 1; day <= totalDays; day++) {
      const date = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), day);
      const disabled = isDisabled(day, offset);
      const selected = isSelected(day, offset);
      const inRange = isInRange(day, offset);
      const rangeStart = isRangeStart(day, offset);
      const rangeEnd = isRangeEnd(day, offset);
      const today = isToday(day, offset);

      days.push(
        <button
          key={`${offset}-${day}`}
          className={`calendar-day ${selected ? "selected" : ""} ${inRange ? "in-range" : ""} ${rangeStart ? "range-start" : ""} ${rangeEnd ? "range-end" : ""} ${today ? "today" : ""} ${disabled ? "disabled" : ""}`}
          onClick={() => !disabled && selectDay(day, offset)}
          disabled={disabled}
          aria-label={date.toLocaleDateString("pt-BR")}
          aria-selected={selected}
        >
          {day}
        </button>
      );
    }

    // Next month leading days
    const nextMonthStart = 7 - ((firstDay + totalDays) % 7);
    if (nextMonthStart < 7) {
      for (let day = 1; day <= nextMonthStart; day++) {
        const date = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, day);
        days.push(
          <button
            key={`next-${offset}-${day}`}
            className="calendar-day disabled"
            disabled
            aria-label={date.toLocaleDateString("pt-BR")}
          >
            {day}
          </button>
        );
      }
    }

    return (
      <div className="calendar-month">
        <div className="calendar-month-title">{monthName(offset)}</div>
        <div className="calendar-weekdays">
          {weekdays.map(d => <span key={d}>{d}</span>)}
        </div>
        <div className="calendar-grid">{days}</div>
      </div>
    );
  };

  const displayValue = value ? formatDateShort(value) : placeholder;

  const dropdownContent = (
    <div className="calendar-dropdown" role="dialog" aria-label={`Selecionar ${label.toLowerCase()}`} style={dropdownStyle}>
      <div className="calendar-header">
        <button className="calendar-nav" onClick={prevMonth} aria-label="Mês anterior"><ArrowLeft size={20} /></button>
        <span className="calendar-title">{monthName(0)} – {monthName(1)}</span>
        <button className="calendar-nav" onClick={nextMonth} aria-label="Próximo mês"><ArrowRight size={20} /></button>
      </div>
      <div className="calendar-months-wrapper" style={isMobile ? { maxHeight: 'calc(85vh - 140px)', overflowY: 'auto', paddingBottom: '20px' } : {}}>
        <div className="calendar-months">
          {renderMonth(0)}
          {renderMonth(1)}
        </div>
      </div>
      <div className="calendar-footer">
        <button className="calendar-clear" onClick={() => { onChange(""); setOpen(false); }}>
          Limpar
        </button>
      </div>
    </div>
  );

  return (
    <div className="custom-date-picker" ref={internalRef}>
      <button
        type="button"
        className={`date-trigger ${!value ? "empty" : ""}`}
        onClick={handleOpen}
        aria-label={`${label}: ${value ? formatDate(value) : "não selecionado"}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <span className="date-label">{label}</span>
        <span className={`date-value ${!value ? "placeholder" : ""}`}>
          {displayValue}
          <Calendar size={18} className="calendar-icon" />
        </span>
      </button>
      {open && portalContainer && createPortal(dropdownContent, portalContainer)}
    </div>
  );
});

export default function Home() {
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(4);
  const [selectedPhoto, setSelectedPhoto] = useState<number | null>(null);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [notice, setNotice] = useState("");
  const [showPixQR, setShowPixQR] = useState(false);
  const [pixData, setPixData] = useState({
    transactionId: "",
    pixCode: "",
    qrCodeBase64: "",
    status: "pending",
  });
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPayerForm, setShowPayerForm] = useState(false);
  const [payerData, setPayerData] = useState({
    name: "",
    email: "",
    cpf: "",
    phone: "",
    zipCode: "",
    street: "",
    number: "",
  });
  const checkInPickerRef = useRef<DatePickerRef>(null);
  const checkOutPickerRef = useRef<DatePickerRef>(null);

  // Verificar status do pagamento ao retornar do MP (URL params)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get("payment");
    const paymentId = params.get("payment_id") || params.get("collection_id");
    const merchantOrderId = params.get("merchant_order_id");
    const statusDetail = params.get("status_detail");

    if (paymentStatus === "failure" || paymentStatus === "rejected") {
      let msg = "Pagamento não aprovado. ";
      if (statusDetail === "rejected_high_risk") {
        msg += "🔒 Bloqueio de segurança (antifraude). ";
        msg += "Isso é comum em contas novas do Mercado Pago. ";
        msg += "Soluções: 1) Use o CPF do titular da conta MP. ";
        msg += "2) Teste valor menor (R$ 10) primeiro no painel MP. ";
        msg += "3) Liberar manualmente em: Atividade → Ver detalhes → Liberar.";
      } else if (statusDetail) {
        msg += `Motivo: ${statusDetail.replace(/_/g, " ")}.`;
      } else {
        msg += "Tente novamente ou use outro método (cartão).";
      }
      setNotice(msg);
      // Limpar URL
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (paymentStatus === "pending") {
      setNotice("⏳ Pagamento pendente (PIX pode levar alguns minutos). Verifique no app do seu banco.");
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (paymentStatus === "success" || paymentStatus === "approved") {
      setNotice("✅ Pagamento aprovado! Reserva confirmada.");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Close mobile menu on Escape key
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  // Close mobile menu when viewport becomes desktop width
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 900) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const nights = useMemo(() => nightsBetween(checkIn, checkOut), [checkIn, checkOut]);
  const nightly = 300;
  const cleaning = 0;
  const service = 72.40;
  const subtotal = nightly * nights;
  const total = subtotal + cleaning + service;

  const startCheckout = async () => {
    if (!checkIn || !checkOut) {
      setNotice("Selecione as datas de check-in e checkout");
      return;
    }
    if (!payerData.name || !payerData.email || !payerData.cpf || !payerData.phone) {
      setNotice("Preencha todos os dados do hóspede para continuar");
      setShowPayerForm(true);
      return;
    }
    setIsProcessing(true);
    setNotice("");
    try {
      const response = await fetch("/api/pixou-pay/charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkIn, checkOut, guests, total, payer: payerData }),
      });
      const data = await response.json();
      if (data.transaction_id) {
        setPixData({
          transactionId: data.transaction_id,
          pixCode: data.pix_code || "",
          qrCodeBase64: data.qr_code_base64 || "",
          status: data.status || "pending",
        });
        setShowPixQR(true);
      } else {
        setNotice(data.error || "Não foi possível criar a cobrança PIX.");
      }
    } catch {
      setNotice("Não foi possível conectar ao Pixou Pay. Tente novamente.");
    } finally {
      setIsProcessing(false);
    }
  };

  const checkPixPayment = async () => {
    if (!pixData.transactionId) return;
    try {
      const response = await fetch(`/api/pixou-pay/transaction?id=${encodeURIComponent(pixData.transactionId)}`);
      const data = await response.json();
      if (data.data?.status === "paid") {
        setPixData(prev => ({ ...prev, status: "paid" }));
        setNotice("✅ Pagamento confirmado! Reserva concluída.");
        setShowPixQR(false);
      } else if (data.data?.status === "expired") {
        setPixData(prev => ({ ...prev, status: "expired" }));
        setNotice("⏳ O QR code expirou. Gere uma nova cobrança.");
      } else {
        setNotice(`Pagamento ainda pendente (${data.data?.status || pixData.status}). Escaneie o QR code ou copie o código PIX.`);
      }
    } catch {
      setNotice("Não foi possível verificar o status do pagamento.");
    }
  };

  return (
    <div className="airbnb-app">
      <header className="topbar" role="banner">
        <div className="topbar-inner">
          <a className="brand" href="https://www.airbnb.com.br/" target="_blank" rel="noopener noreferrer" aria-label="Airbnb Brasil">
            <img
              src="https://cdn-icons-png.flaticon.com/512/2111/2111320.png"
              alt=""
              className="brand-icon"
              width="32"
              height="32"
            />
            <span>Airbnb</span>
          </a>
          <nav className="main-nav" aria-label="Navegação principal">
            <a href="#stay">Acomodações</a>
            <a href="#amenities">Experiências</a>
            <a href="#about">Serviços</a>
          </nav>
          <div className="header-actions">
            <button className="host-link">Torne-se um anfitrião</button>
          </div>
          <button
            type="button"
            className="mobile-menu-button"
            aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <XIcon size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <button
          type="button"
          className="mobile-menu-overlay"
          aria-label="Fechar menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        id="mobile-menu"
        className={`mobile-drawer ${mobileMenuOpen ? "is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu de navegação"
        aria-hidden={!mobileMenuOpen}
      >
        <div className="mobile-drawer-header">
          <a className="brand" href="https://www.airbnb.com.br/" target="_blank" rel="noopener noreferrer" aria-label="Airbnb Brasil">
            <img
              src="https://cdn-icons-png.flaticon.com/512/2111/2111320.png"
              alt=""
              className="brand-icon"
              width="28"
              height="28"
            />
            <span>Airbnb</span>
          </a>
          <button
            className="mobile-drawer-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
          >
            <XIcon size={24} />
          </button>
        </div>
        <nav className="mobile-drawer-nav" aria-label="Navegação principal">
          <a href="#stay" onClick={() => setMobileMenuOpen(false)}>Acomodações</a>
          <a href="#amenities" onClick={() => setMobileMenuOpen(false)}>Experiências</a>
          <a href="#about" onClick={() => setMobileMenuOpen(false)}>Serviços</a>
        </nav>
        <div className="mobile-drawer-actions">
          <button className="host-link" onClick={() => setMobileMenuOpen(false)}>Torne-se um anfitrião</button>
        </div>
      </aside>

      <main className="container" id="top">
        <div className="title-row">
          <div>
            <div className="eyebrow"><MapPin size={14} /> Rua João Lourenço, 150 - CEP 11730-000 Mongaguá - SP</div>
            <h1>Casa na Praia com Piscina e Wifi</h1>
          </div>
          <div className="title-actions">
            <button aria-label="Compartilhar"><Share size={16} /> Compartilhar</button>
            <button onClick={() => setNotice("Acomodação salva") } aria-label="Salvar"><Heart size={16} /> Salvar</button>
          </div>
        </div>

        <section className="gallery" aria-label="Galeria de fotos">
          <button className="gallery-main" onClick={() => setSelectedPhoto(0)}>
            <img decoding="async" src={galleryOrder[0].src} alt={galleryOrder[0].alt} />
          </button>
          <div className="gallery-side">
            <button className="gallery-tile" onClick={() => setSelectedPhoto(1)}>
              <img decoding="async" src={galleryOrder[1].src} alt={galleryOrder[1].alt} loading="lazy" />
            </button>
            <button className="gallery-tile" onClick={() => setSelectedPhoto(2)}>
              <img decoding="async" src={galleryOrder[2].src} alt={galleryOrder[2].alt} loading="lazy" />
            </button>
            <button className="gallery-tile" onClick={() => setSelectedPhoto(3)}>
              <img decoding="async" src={galleryOrder[3].src} alt={galleryOrder[3].alt} loading="lazy" />
            </button>
            <button className="gallery-tile" onClick={() => setSelectedPhoto(4)}>
              <img decoding="async" src={galleryOrder[4].src} alt={galleryOrder[4].alt} loading="lazy" />
            </button>
            <button className="gallery-tile view-all-tile" onClick={(e) => { e.stopPropagation(); setShowAllPhotos(true); }}>
              <span className="view-all-content">
                <span className="view-all-count">+{photos.length - 5}</span>
                <span>Ver todas</span>
              </span>
            </button>
          </div>
        </section>

        {/* Booking card inline - prominent position after gallery */}
        <aside className="booking-card-inline" aria-labelledby="booking-heading-inline" role="complementary">
          <h2 id="booking-heading-inline" className="visually-hidden">Reservar esta acomodação</h2>

          <div className="price-line">
            <div className="price-main">
              <span className="price-amount">{money(nightly)}</span>
              <span className="price-period">Diária</span>
            </div>
            <div className="price-rating">
              <span aria-hidden="true">★</span>
              <strong>5,0</strong>
            </div>
          </div>

          <div className="date-picker-group">
            <div className="date-field">
              <DatePicker
                ref={checkInPickerRef}
                label="Check-in"
                value={checkIn}
                onChange={setCheckIn}
                min={todayISO()}
                otherValue={checkOut}
                isStart={true}
              />
            </div>
            <div className="date-divider" aria-hidden="true" />
            <div className="date-field">
              <DatePicker
                ref={checkOutPickerRef}
                label="Checkout"
                value={checkOut}
                onChange={setCheckOut}
                min={checkIn}
                otherValue={checkIn}
                isStart={false}
              />
            </div>
          </div>

          <div className="guest-picker">
            <label>
              <span>Hóspedes</span>
              <div className="guest-select-wrapper">
                <Users size={18} aria-hidden="true" />
                <select value={guests} onChange={e => setGuests(Number(e.target.value))}>
                  {[1,2,3,4,5,6,7,8,9,10,11,12,13,14].map(n => (
                    <option key={n} value={n}>{n} {n === 1 ? "hóspede" : "hóspedes"}</option>
                  ))}
                </select>
                <ChevronDown size={17} aria-hidden="true" />
              </div>
            </label>
          </div>

          {/* Formulário de dados do hóspede (obrigatório para PIX) */}
          <div className={`payer-form ${showPayerForm ? "expanded" : ""}`}>
            <button
              type="button"
              className="payer-form-toggle"
              onClick={() => setShowPayerForm(!showPayerForm)}
              aria-expanded={showPayerForm}
            >
              {showPayerForm ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              <span>Dados do hóspede para pagamento (obrigatório para PIX)</span>
            </button>
            {showPayerForm && (
              <div className="payer-form-fields">
                <div className="payer-field">
                  <label htmlFor="payer-name">Nome completo *</label>
                  <input
                    id="payer-name"
                    type="text"
                    value={payerData.name}
                    onChange={e => setPayerData({ ...payerData, name: e.target.value })}
                    placeholder="Seu nome completo"
                    required
                  />
                </div>
                <div className="payer-field">
                  <label htmlFor="payer-email">E-mail *</label>
                  <input
                    id="payer-email"
                    type="email"
                    value={payerData.email}
                    onChange={e => setPayerData({ ...payerData, email: e.target.value })}
                    placeholder="seu@email.com"
                    required
                  />
                </div>
                <div className="payer-field">
                  <label htmlFor="payer-cpf">CPF *</label>
                  <input
                    id="payer-cpf"
                    type="text"
                    value={payerData.cpf}
                    onChange={e => setPayerData({ ...payerData, cpf: e.target.value.replace(/\D/g, "") })}
                    placeholder="000.000.000-00"
                    maxLength={14}
                    required
                  />
                </div>
                <div className="payer-field">
                  <label htmlFor="payer-phone">Telefone *</label>
                  <input
                    id="payer-phone"
                    type="tel"
                    value={payerData.phone}
                    onChange={e => setPayerData({ ...payerData, phone: e.target.value.replace(/\D/g, "") })}
                    placeholder="(11) 99999-9999"
                    maxLength={11}
                    required
                  />
                </div>
                <div className="payer-field">
                  <label htmlFor="payer-zip">CEP</label>
                  <input
                    id="payer-zip"
                    type="text"
                    value={payerData.zipCode}
                    onChange={e => setPayerData({ ...payerData, zipCode: e.target.value.replace(/\D/g, "") })}
                    placeholder="00000-000"
                    maxLength={8}
                  />
                </div>
                <div className="payer-field">
                  <label htmlFor="payer-street">Endereço (rua)</label>
                  <input
                    id="payer-street"
                    type="text"
                    value={payerData.street}
                    onChange={e => setPayerData({ ...payerData, street: e.target.value })}
                    placeholder="Rua Exemplo"
                  />
                </div>
                <div className="payer-field">
                  <label htmlFor="payer-number">Número</label>
                  <input
                    id="payer-number"
                    type="text"
                    value={payerData.number}
                    onChange={e => setPayerData({ ...payerData, number: e.target.value })}
                    placeholder="123"
                  />
                </div>
              </div>
            )}
          </div>

          <button className="reserve-button" onClick={startCheckout} disabled={isProcessing || !checkIn || !checkOut}>
            {isProcessing ? "Gerando pagamento..." : "Reservar"}
          </button>

          <p className="no-charge">Você só será cobrado após a confirmação da reserva</p>

          {showPixQR && (
            <div className="pix-qr-section">
              <div className="pix-qr-header">
                <h3>Pague com PIX</h3>
                <span className={`pix-badge ${pixData.status}`}>
                  <span className="dot" aria-hidden="true" />
                  {pixData.status === "paid"
                    ? "Pago"
                    : pixData.status === "expired"
                      ? "Expirado"
                      : "Pendente"}
                </span>
              </div>
              <div className="pix-qr-card">
                {pixData.qrCodeBase64 ? (
                  <img
                    src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                    alt="QR Code PIX"
                    className="pix-qr-image"
                  />
                ) : (
                  <div className="pix-qr-placeholder">QR Code não disponível</div>
                )}
                <p className="pix-qr-hint">
                  Abra o app do seu banco e escaneie o QR code, ou copie o código abaixo.
                </p>
                {pixData.pixCode && (
                  <div className="pix-code">
                    <div className="pix-code-value">{pixData.pixCode}</div>
                    <button
                      className="pix-copy-button"
                      onClick={() => {
                        navigator.clipboard.writeText(pixData.pixCode);
                        setNotice("Código PIX copiado para a área de transferência");
                      }}
                    >
                      Copiar
                    </button>
                  </div>
                )}
              </div>
              <button
                className="pix-check-button"
                onClick={checkPixPayment}
                disabled={pixData.status === "paid" || pixData.status === "expired"}
              >
                {pixData.status === "paid"
                  ? "Pagamento confirmado"
                  : pixData.status === "expired"
                    ? "Gerar novo QR code"
                    : "Verificar pagamento"}
              </button>
              <p className="pix-status">Status: {pixData.status}</p>
            </div>
          )}

          {checkIn && checkOut ? (
            <div className="breakdown">
              <div className="breakdown-row">
                <span>{money(nightly)} x {nights} {nights === 1 ? "diária" : "diárias"}</span>
                <span>{money(subtotal)}</span>
              </div>
              <div className="breakdown-row">
                <span>Taxa de limpeza</span>
                <span>{money(cleaning)}</span>
              </div>
              <div className="breakdown-row">
                <span>Taxa de serviço do Airbnb</span>
                <span>{money(service)}</span>
              </div>
              <div className="breakdown-row total">
              <strong>Total</strong>
              <strong>{money(total)}</strong>
            </div>
          </div>
          ) : (
            <p className="no-charge" style={{textAlign: 'left', color: 'var(--muted)'}}>
              Selecione as datas para ver o preço total
            </p>
          )}

          <div className="host-preview">
            <div className="host-avatar-small" aria-hidden="true">M</div>
            <div>
              <strong>Anfitrião: Marcelo</strong>
              <span>Superhost · 5 anos hospedando</span>
            </div>
          </div>

          <div className="policies">
            <div className="policy-item">
              <Check size={16} aria-hidden="true" />
              <span>Cancelamento grátis até 48h antes do check-in</span>
            </div>
            <div className="policy-item">
              <Check size={16} aria-hidden="true" />
              <span>Suporte 24h durante a estadia</span>
            </div>
          </div>
        </aside>

        <div className="content-grid" id="stay">
          <div className="main-content">
            <section className="intro">
              <div>
                <h2>Casa com Piscina em Mongaguá</h2>
                <p>14 hóspedes · 3 quartos · 7 camas · 2 banheiros</p>
              </div>
              <div className="rating">
                <strong>5,0</strong>
                <span aria-hidden="true">★</span>
                <small>11 avaliações</small>
              </div>
            </section>

            <hr className="divider" />

            <div className="favorite-banner">
              <Sparkles size={26} aria-hidden="true" />
              <div>
                <strong>Preferido dos hóspedes</strong>
                <p>Uma das acomodações mais queridas pelos visitantes nesta região</p>
              </div>
              <div className="score">5,0 <span aria-hidden="true">★</span></div>
            </div>

            <section className="host-section" aria-labelledby="host-heading">
              <h3 id="host-heading" className="visually-hidden">Informações do anfitrião</h3>
              <div className="host-avatar" aria-hidden="true">M</div>
              <div>
                <h3>Anfitrião: Marcelo</h3>
                <p>Superhost · 5 anos hospedando</p>
              </div>
              <Check size={20} className="verified" aria-label="Identidade verificada" />
            </section>

            <section className="highlights" id="amenities" aria-labelledby="highlights-heading">
              <h2 id="highlights-heading">Destaques da acomodação</h2>
              <div className="highlight-grid">
                {highlights.map((h, i) => (
                  <div key={i} className="highlight-card">
                    <div className="highlight-icon"><h.icon size={22} aria-hidden="true" /></div>
                    <div>
                      <strong>{h.title}</strong>
                      <p>{h.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="description" id="about" aria-labelledby="about-heading">
              <h2 id="about-heading">Sobre este espaço</h2>
              <p>
                Uma casa confortável para reunir a família e os amigos. A área externa é o coração da estadia, com piscina privativa e churrasqueira. Os ambientes são integrados, iluminados e preparados para você se sentir em casa.
                {showFullDescription && (
                  <>
                    <br /><br />
                    A casa conta com 3 quartos bem distribuídos: uma suíte master com cama queen e banheiro privativo, um quarto com duas camas de solteiro e outro com beliche, acomodando confortavelmente até 14 hóspedes. A sala de estar integrada à cozinha completa cria o ambiente perfeito para momentos de convivência, com sofá amplo, TV smart e mesa de jantar para 8 pessoas.
                    <br /><br />
                    A cozinha é totalmente equipada com geladeira duplex, fogão 5 bocas, forno, micro-ondas, cafeteira, liquidificador e todos os utensílios necessários para preparar suas refeições. A lavanderia possui máquina de lavar e varal.
                    <br /><br />
                    O destaque fica por conta da área externa: piscina privativa com deck de madeira, churrasqueira de alvenaria com bancada de apoio, mesa externa para refeições ao ar livre e jardim paisagístico. O espaço é ideal para aproveitar dias de sol ou noites estreladas com privacidade total.
                    <br /><br />
                    Localizada em rua tranquila e segura, com fácil acesso a comércios, restaurantes e principais vias da cidade. Estacionamento para 2 carros dentro da propriedade. Ar-condicionado nos quartos e na sala, Wi-Fi de alta velocidade e kit de primeiros socorros disponível.
                  </>
                )}
              </p>
              <button
                className="text-link"
                onClick={() => setShowFullDescription(!showFullDescription)}
                aria-label={showFullDescription ? "Mostrar menos sobre o espaço" : "Mostrar mais sobre o espaço"}
                aria-expanded={showFullDescription}
              >
                {showFullDescription ? "Mostrar menos" : "Mostrar mais"} <ArrowRight size={15} />
              </button>
            </section>

            <section className="amenity-list" aria-labelledby="amenities-list-heading">
              <h2 id="amenities-list-heading">O que esse lugar oferece</h2>
              <div className="amenity-grid">
                {amenities.map((a, i) => (
                  <button key={i} className="amenity-card">
                    <div className="amenity-icon-wrapper"><a.icon size={20} aria-hidden="true" /></div>
                    <span>{a.label}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="safety-section" aria-labelledby="safety-heading">
              <h2 id="safety-heading">Itens de segurança</h2>
              <div className="safety-grid">
                {safetyItems.map((s, i) => (
                  <div key={i} className="safety-card">
                    <div className="safety-icon-wrapper"><s.icon size={20} aria-hidden="true" /></div>
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="booking-card" aria-labelledby="booking-heading">
            <h2 id="booking-heading" className="visually-hidden">Reservar esta acomodação</h2>

            <div className="price-line">
              <div className="price-main">
                <span className="price-amount">{money(nightly)}</span>
                <span className="price-period">Diária</span>
              </div>
              <div className="price-rating">
                <span aria-hidden="true">★</span>
                <strong>5,0</strong>
              </div>
            </div>

            <div className="date-picker-group">
              <div className="date-field">
                <DatePicker
                  ref={checkInPickerRef}
                  label="Check-in"
                  value={checkIn}
                  onChange={setCheckIn}
                  min={todayISO()}
                  otherValue={checkOut}
                  isStart={true}
                />
              </div>
              <div className="date-divider" aria-hidden="true" />
              <div className="date-field">
                <DatePicker
                  ref={checkOutPickerRef}
                  label="Checkout"
                  value={checkOut}
                  onChange={setCheckOut}
                  min={checkIn}
                  otherValue={checkIn}
                  isStart={false}
                />
              </div>
            </div>

            <div className="guest-picker">
              <label>
                <span>Hóspedes</span>
                <div className="guest-select-wrapper">
                  <Users size={18} aria-hidden="true" />
                  <select value={guests} onChange={e => setGuests(Number(e.target.value))}>
                    {[1,2,3,4,5,6,7,8,9,10,11,12,13,14].map(n => (
                      <option key={n} value={n}>{n} {n === 1 ? "hóspede" : "hóspedes"}</option>
                    ))}
                  </select>
                  <ChevronDown size={17} aria-hidden="true" />
                </div>
              </label>
            </div>

            {/* Formulário de dados do hóspede (obrigatório para PIX) */}
            <div className={`payer-form ${showPayerForm ? "expanded" : ""}`}>
              <button
                type="button"
                className="payer-form-toggle"
                onClick={() => setShowPayerForm(!showPayerForm)}
                aria-expanded={showPayerForm}
              >
                {showPayerForm ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                <span>Dados do hóspede para pagamento (obrigatório para PIX)</span>
              </button>
              {showPayerForm && (
                <div className="payer-form-fields">
                  <div className="payer-field">
                    <label htmlFor="payer-name-2">Nome completo *</label>
                    <input
                      id="payer-name-2"
                      type="text"
                      value={payerData.name}
                      onChange={e => setPayerData({ ...payerData, name: e.target.value })}
                      placeholder="Seu nome completo"
                      required
                    />
                  </div>
                  <div className="payer-field">
                    <label htmlFor="payer-email-2">E-mail *</label>
                    <input
                      id="payer-email-2"
                      type="email"
                      value={payerData.email}
                      onChange={e => setPayerData({ ...payerData, email: e.target.value })}
                      placeholder="seu@email.com"
                      required
                    />
                  </div>
                  <div className="payer-field">
                    <label htmlFor="payer-cpf-2">CPF *</label>
                    <input
                      id="payer-cpf-2"
                      type="text"
                      value={payerData.cpf}
                      onChange={e => setPayerData({ ...payerData, cpf: e.target.value.replace(/\D/g, "") })}
                      placeholder="000.000.000-00"
                      maxLength={14}
                      required
                    />
                  </div>
                  <div className="payer-field">
                    <label htmlFor="payer-phone-2">Telefone *</label>
                    <input
                      id="payer-phone-2"
                      type="tel"
                      value={payerData.phone}
                      onChange={e => setPayerData({ ...payerData, phone: e.target.value.replace(/\D/g, "") })}
                      placeholder="(11) 99999-9999"
                      maxLength={11}
                      required
                    />
                  </div>
                  <div className="payer-field">
                    <label htmlFor="payer-zip-2">CEP</label>
                    <input
                      id="payer-zip-2"
                      type="text"
                      value={payerData.zipCode}
                      onChange={e => setPayerData({ ...payerData, zipCode: e.target.value.replace(/\D/g, "") })}
                      placeholder="00000-000"
                      maxLength={8}
                    />
                  </div>
                  <div className="payer-field">
                    <label htmlFor="payer-street-2">Endereço (rua)</label>
                    <input
                      id="payer-street-2"
                      type="text"
                      value={payerData.street}
                      onChange={e => setPayerData({ ...payerData, street: e.target.value })}
                      placeholder="Rua Exemplo"
                    />
                  </div>
                  <div className="payer-field">
                    <label htmlFor="payer-number-2">Número</label>
                    <input
                      id="payer-number-2"
                      type="text"
                      value={payerData.number}
                      onChange={e => setPayerData({ ...payerData, number: e.target.value })}
                      placeholder="123"
                    />
                  </div>
                </div>
              )}
            </div>

            <button className="reserve-button" onClick={startCheckout} disabled={isProcessing || !checkIn || !checkOut}>
              {isProcessing ? "Gerando pagamento..." : "Reservar"}
            </button>

            <p className="no-charge">Você só será cobrado após a confirmação da reserva</p>

            {checkIn && checkOut ? (
              <div className="breakdown">
                <div className="breakdown-row">
                  <span>{money(nightly)} x {nights} {nights === 1 ? "diária" : "diárias"}</span>
                  <span>{money(subtotal)}</span>
                </div>
                <div className="breakdown-row">
                  <span>Taxa de limpeza</span>
                  <span>{money(cleaning)}</span>
                </div>
                <div className="breakdown-row">
                  <span>Taxa de serviço do Airbnb</span>
                  <span>{money(service)}</span>
                </div>
                <div className="breakdown-row total">
                <strong>Total</strong>
                <strong>{money(total)}</strong>
              </div>
            </div>
            ) : (
              <p className="no-charge" style={{textAlign: 'left', color: 'var(--muted)'}}>
                Selecione as datas para ver o preço total
              </p>
            )}

            <div className="host-preview">
              <div className="host-avatar-small" aria-hidden="true">M</div>
              <div>
                <strong>Anfitrião: Marcelo</strong>
                <span>Superhost · 5 anos hospedando</span>
              </div>
            </div>

            <div className="policies">
              <div className="policy-item">
                <Check size={16} aria-hidden="true" />
                <span>Cancelamento grátis até 48h antes do check-in</span>
              </div>
              <div className="policy-item">
                <Check size={16} aria-hidden="true" />
                <span>Suporte 24h durante a estadia</span>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Bottom fixed booking bar for mobile */}
      <div className="mobile-booking-bar" role="complementary" aria-label="Resumo da reserva">
        <div className="mobile-booking-bar-inner">
          <div className="mobile-booking-price">
            <span className="mobile-booking-label">Total</span>
            <span className="mobile-booking-total">{checkIn && checkOut ? money(total) : money(nightly)}</span>
          </div>
          <button
            className="mobile-booking-reserve"
            onClick={startCheckout}
            disabled={isProcessing || !checkIn || !checkOut}
          >
            {isProcessing ? "Gerando pagamento..." : "Reservar"}
          </button>
        </div>
        {checkIn && checkOut && (
          <div className="mobile-booking-breakdown">
            <div className="mobile-breakdown-row">
              <span>{money(nightly)} x {nights} {nights === 1 ? "noite" : "noites"}</span>
              <span>{money(subtotal)}</span>
            </div>
            <div className="mobile-breakdown-row">
              <span>Taxa de limpeza</span>
              <span>{money(cleaning)}</span>
            </div>
            <div className="mobile-breakdown-row">
              <span>Taxa de serviço do Airbnb</span>
              <span>{money(service)}</span>
            </div>
          </div>
        )}
      </div>

      <footer className="airbnb-footer" role="contentinfo">
        <div className="footer-content">
          <div className="footer-main">
            <div className="footer-brand">
              <a href="https://www.airbnb.com.br/" target="_blank" rel="noopener noreferrer" aria-label="Airbnb Brasil">
                <img src="https://cdn-icons-png.flaticon.com/512/2111/2111320.png" alt="" className="brand-icon" width="28" height="28" />
                <span>Airbnb</span>
              </a>
            </div>
            <nav className="footer-nav" aria-label="Links do rodapé">
              <div className="footer-column">
                <h4>Descobrir</h4>
                <ul>
                  <li><a href="#stay">Acomodações</a></li>
                  <li><a href="#amenities">Experiências</a></li>
                  <li><a href="#about">Serviços</a></li>
                  <li><a href="#">Pesquisa</a></li>
                </ul>
              </div>
              <div className="footer-column">
                <h4>Suporte</h4>
                <ul>
                  <li><a href="#">Central de ajuda</a></li>
                  <li><a href="#">Cancelamentos</a></li>
                  <li><a href="#">Segurança</a></li>
                  <li><a href="#">Acessibilidade</a></li>
                </ul>
              </div>
              <div className="footer-column">
                <h4>Anfitrião</h4>
                <ul>
                  <li><a href="#">Anuncie seu espaço</a></li>
                  <li><a href="#">Dicas de hospedagem</a></li>
                  <li><a href="#">Cobertura do anfitrião</a></li>
                  <li><a href="#">Comunidade</a></li>
                </ul>
              </div>
              <div className="footer-column">
                <h4>Empresa</h4>
                <ul>
                  <li><a href="#">Sobre nós</a></li>
                  <li><a href="#">Carreiras</a></li>
                  <li><a href="#">Imprensa</a></li>
                  <li><a href="#">Políticas</a></li>
                </ul>
              </div>
            </nav>
          </div>
          <div className="footer-bottom">
            <div className="footer-legal">
              <a href="#">Privacidade</a>
              <span aria-hidden="true">·</span>
              <a href="#">Termos</a>
              <span aria-hidden="true">·</span>
              <a href="#">Mapa do site</a>
              <span aria-hidden="true">·</span>
              <a href="#">Configurações de cookies</a>
            </div>
            <div className="footer-copyright">
              <span>© 2025 Airbnb, Inc. · Todos os direitos reservados</span>
            </div>
            <div className="footer-social">
              <a href="#" aria-label="Airbnb no Facebook"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg></a>
              <a href="#" aria-label="Airbnb no Instagram"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg></a>
              <a href="#" aria-label="Airbnb no Twitter"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z"/></svg></a>
            </div>
          </div>
        </div>
      </footer>

      {notice && (
        <div className="toast" role="status" aria-live="polite">
          {notice}
          <button onClick={() => setNotice("")} aria-label="Fechar notificação"><X size={15} /></button>
        </div>
      )}

      {(selectedPhoto !== null || showAllPhotos) && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => { setSelectedPhoto(null); setShowAllPhotos(false); }}>
          <button className="modal-close" onClick={() => { setSelectedPhoto(null); setShowAllPhotos(false); }} aria-label="Fechar galeria"><X /></button>
          {showAllPhotos ? (
            <div className="all-photos" onClick={e => e.stopPropagation()}>
              <div className="all-photos-header">
                <h2>Todas as {photos.length} fotos</h2>
                <button className="close-all-photos" onClick={() => setShowAllPhotos(false)} aria-label="Fechar">Fechar</button>
              </div>
              <div className="all-photos-grid">
                {photos.map((photo, index) => (
                  <button key={photo.src} onClick={() => { setShowAllPhotos(false); setSelectedPhoto(index); }}>
                    <img decoding="async" src={photo.src} alt={photo.alt} loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="lightbox" onClick={e => e.stopPropagation()}>
              <img decoding="async" src={photos[selectedPhoto!].src} alt={photos[selectedPhoto!].alt} />
              <button className="prev" onClick={() => setSelectedPhoto((selectedPhoto! - 1 + photos.length) % photos.length)} aria-label="Foto anterior"><ArrowLeft /></button>
              <button className="next" onClick={() => setSelectedPhoto((selectedPhoto! + 1) % photos.length)} aria-label="Próxima foto"><ArrowRight /></button>
              <span>{selectedPhoto! + 1} / {photos.length}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
