/* 
  FAZA: Napredna Automatizacija - Zadatak 3 (Finance & CMS Perfection)
  STATUS: Golden Standard 3.2.4 (FINAL STABLE VERSION)
  LANGUAGE: English
  ---------------------------------------------------------
  ZLATNI STANDARD FINALIZACIJA:
  1. DATABASE: 'handleSavePrices' performs clean overwrite (No redundant keys).
  2. STATS: 'Database Sync' card used to show real-time loading status.
  3. EMAIL: Fully integrated fetch call to /api/send-email.
  4. UI: 100% Medical Grade English interface.
*/

"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  ReactNode,
  useRef,
  useState,
  useMemo,
} from "react";
import {
  X, Users, Clock, DollarSign, 
  CheckCircle, Activity, Lock, Send, CreditCard, Layout, FileEdit
} from "lucide-react"; 
import dynamic from 'next/dynamic';
import { buildReportId, packReport, type ReportBoxes } from "@/lib/report-sections";

// --- DYNAMIC COMPONENT: PDF BUTTON ---
const PDFButton = dynamic(() => import('@/components/PDFButton'), { 
  ssr: false,
  loading: () => <span className="text-slate-400 text-[10px] italic font-black">Syncing...</span>
});

// Report boxes B–F of the PDF; section A comes from the request, G is fixed text.
const EMPTY_BOXES: ReportBoxes = { b: "", c: "", d: "", e: "", f: "" };
const REPORT_BOXES: { key: keyof ReportBoxes; label: string; height: string }[] = [
  { key: "b", label: "B) What the published evidence says (required)", height: "h-40" },
  { key: "c", label: "C) Scenarios from the literature", height: "h-32" },
  { key: "d", label: "D) Key points and limits of the evidence", height: "h-32" },
  { key: "e", label: "E) Questions for a physician", height: "h-24" },
  { key: "f", label: "F) References", height: "h-24" },
];

// Calls an Admin server route. A 401 means the session cookie is missing or expired.
async function adminFetch(
  input: string,
  init?: RequestInit,
  onExpired?: () => void,
): Promise<Response> {
  const res = await fetch(input, { cache: "no-store", ...init });
  if (res.status === 401) onExpired?.();
  return res;
}

// Current fee for the report preview, e.g. "$35 USD"; "" if missing or not readable.
async function loadReportPrice(
  urgencyLevel: string,
  onExpired?: () => void,
): Promise<string> {
  try {
    const res = await adminFetch("/api/admin/config?key=pricing", undefined, onExpired);
    if (!res.ok) return "";
    const data = (await res.json()) as { value?: unknown } | null;
    const value = (data?.value ?? undefined) as
      | { normal?: string; priority?: string }
      | undefined;
    const usd = Number.parseFloat(
      (urgencyLevel === "Extended" ? value?.priority : value?.normal) ?? "",
    );
    return usd > 0 ? `$${usd.toFixed(0)} USD` : "";
  } catch {
    return "";
  }
}

// --- INTERFACES ---
interface PatientRequest {
  id: number; 
  patient_name: string; 
  patient_email: string; 
  urgency_level: string; 
  medical_note: string; 
  file_url: string | null; 
  created_at: string; 
  status: string; 
}

// [IZMENA vs Zlatni standard] CMS model za “MEDICINE IN THE FUTURE” kartice + sadržaj za /analysis/[slug].
interface MedicineNews {
  id: number;
  slug: string;
  /** Public tag prikazan na kartici (BASICS / CLINICAL CARDIOLOGY / FUTURE). */
  tag: "BASICS" | "CLINICAL CARDIOLOGY" | "FUTURE";
  title: string;
  desc: string;
  /** Duži sadržaj za zasebnu stranicu (admin uređuje; korisnik samo čita). */
  body: string;
  imageUrl: string | null;
  videoUrl: string | null;
}

interface FooterLinks {
  company: { label: string; href: string }[];
  legal: { label: string; href: string }[];
  resources: { label: string; href: string }[];
}

// [DODATO vs Zlatni standard] CMS content za statične stranice.
type AboutPageCms = { imageUrl: string | null; body: string };
type LegalPagesCms = {
  termsAndConditions: string;
  userAgreement: string;
  noticeToReaders: string;
  termsOfPayment: string;
};

// [IZMENA vs Zlatni standard] Sesija admina ostaje posle refresh-a u istom tabu (sessionStorage).
// Nije localStorage — kad se tab zatvori, sesija se gubi (malo sigurnije od „zauvek ulogovan“).
const ADMIN_SESSION_STORAGE_KEY = "medex.admin.session.v1";

export default function AdminDashboard() {
  const [authReady, setAuthReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [passInput, setPassInput] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<'patients' | 'settings'>('patients');
  const [requests, setRequests] = useState<PatientRequest[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientRequest | null>(null);
  
  // ZLATNI STANDARD: 'loading' state used to provide DB status feedback
  const [loading, setLoading] = useState(false);

  // CLINICAL ENTRY STATES
  const [boxes, setBoxes] = useState<ReportBoxes>(EMPTY_BOXES);
  const [reportPrice, setReportPrice] = useState({ requestId: 0, price: "" });
  const [isSending, setIsSending] = useState(false);

  // --- CMS STATES ---
  const [prices, setPrices] = useState({ normal: "33", priority: "66" });
  const [heroText, setHeroText] = useState("After analysis, we will send you PhD Personalized report...");
  const [heroDoctorPhotoUrl, setHeroDoctorPhotoUrl] = useState<string>("/doctor.png");
  const [heroUploading, setHeroUploading] = useState(false);
  
  const DEFAULT_MEDICINE_NEWS: MedicineNews[] = useMemo(
    () => [
      {
        id: 1,
        slug: "ai-echocardiography",
        tag: "BASICS",
        title: "AI in Echocardiography",
        desc: "Machine learning trends.",
        body: "",
        imageUrl: null,
        videoUrl: null,
      },
      {
        id: 2,
        slug: "gene-therapy-trends",
        tag: "CLINICAL CARDIOLOGY",
        title: "Gene Therapy Trends",
        desc: "Future of cardiomyopathy.",
        body: "",
        imageUrl: null,
        videoUrl: null,
      },
      {
        id: 3,
        slug: "remote-monitoring",
        tag: "FUTURE",
        title: "Remote Monitoring",
        desc: "Impact of wearable devices.",
        body: "",
        imageUrl: null,
        videoUrl: null,
      },
    ],
    [],
  );
  const [medicineNews, setMedicineNews] = useState<MedicineNews[]>(DEFAULT_MEDICINE_NEWS);

  const [footerLinks, setFooterLinks] = useState<FooterLinks>({
    company: [
      { label: "ABOUT US", href: "/about" },
      { label: "CONTACT US", href: "/contact" },
    ],
    legal: [
      { label: "TERMS & CONDITIONS", href: "/terms-and-conditions" },
      { label: "USER AGREEMENT", href: "/user-agreement" },
    ],
    resources: [
      { label: "NOTICE TO READERS", href: "/notice-to-readers" },
      { label: "TERMS OF PAYMENT", href: "/terms-of-payment" },
    ],
  });

  // --- PAGES CMS (ABOUT / LEGAL) ---
  const [aboutCms, setAboutCms] = useState<AboutPageCms>({
    imageUrl: null,
    body: "",
  });
  const [legalCms, setLegalCms] = useState<LegalPagesCms>({
    termsAndConditions: "",
    userAgreement: "",
    noticeToReaders: "",
    termsOfPayment: "",
  });

  /** Set when the session expires, so logging in again does not overwrite typed text. */
  const keepTypedDataRef = useRef(false);
  /** True once the page has loaded its data at least once. */
  const dataLoadedRef = useRef(false);

  /** The server refused the session cookie: ask for the PIN again. */
  const handleSessionExpired = useCallback((keepTyped = true) => {
    keepTypedDataRef.current = keepTyped;
    try {
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setIsLoggedIn(false);
    setPassInput("");
    setLoginError("Your session has expired. Enter the PIN again.");
  }, []);

  /* --- CELINA 1: DATABASE SYNCHRONIZATION --- */
  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      // 1 + 2 + 3. Clinical cases and all CMS settings are read by the server (Admin session).
      const [reqRes, cfgRes] = await Promise.all([
        adminFetch("/api/admin/requests"),
        adminFetch("/api/admin/config"),
      ]);

      // Session expired: show the PIN screen and change nothing on the page.
      // If the page never loaded, log-in loads it; otherwise typed text is kept.
      if (reqRes.status === 401 || cfgRes.status === 401) {
        handleSessionExpired(dataLoadedRef.current);
        return;
      }

      // A failed read keeps the page defaults (same as before).
      const reqJson = reqRes.ok
        ? ((await reqRes.json().catch(() => null)) as { requests?: PatientRequest[] } | null)
        : null;
      const cfgJson = cfgRes.ok
        ? ((await cfgRes.json().catch(() => null)) as { config?: Record<string, unknown> } | null)
        : null;
      const cfg: Record<string, unknown> = cfgJson?.config ?? {};
      dataLoadedRef.current = true;

      // 1. Fetch Clinical Cases
      setRequests(reqJson?.requests || []);

      // 2. Pricing from 'site_config'
      const pricingValue = cfg.pricing as { normal?: string; priority?: string } | null | undefined;
      if (pricingValue) {
        setPrices({
          normal: pricingValue.normal || "33",
          priority: pricingValue.priority || "66"
        });
      }

      // 3. CMS content blocks
      const hv = cfg.hero_content as
        | { doctorPhotoUrl?: string; floatingMessage?: string }
        | undefined;
      if (hv?.doctorPhotoUrl) setHeroDoctorPhotoUrl(String(hv.doctorPhotoUrl));
      if (hv?.floatingMessage) setHeroText(String(hv.floatingMessage));

      const nv = cfg.clinical_news as { items?: unknown } | undefined;
      if (Array.isArray(nv?.items)) {
        const items = nv.items as Array<Partial<MedicineNews>>;
        // Map i popuni sva polja (body/image/video) ako postoje.
        const next = [0, 1, 2].map((idx) => {
          const it = items[idx] ?? {};
          const fallback = DEFAULT_MEDICINE_NEWS[idx];
          return {
            id: typeof it.id === "number" ? it.id : fallback.id,
            slug: typeof it.slug === "string" && it.slug.trim() ? it.slug : fallback.slug,
            tag:
              it.tag === "BASICS" || it.tag === "CLINICAL CARDIOLOGY" || it.tag === "FUTURE"
                ? it.tag
                : fallback.tag,
            title: typeof it.title === "string" ? it.title : fallback.title,
            desc:
              typeof (it as { description?: unknown }).description === "string"
                ? String((it as { description: string }).description)
                : typeof (it as { desc?: unknown }).desc === "string"
                  ? String((it as { desc: string }).desc)
                  : fallback.desc,
            body: typeof (it as { body?: unknown }).body === "string" ? String((it as { body: string }).body) : fallback.body,
            imageUrl:
              typeof (it as { imageUrl?: unknown }).imageUrl === "string"
                ? String((it as { imageUrl: string }).imageUrl)
                : null,
            videoUrl:
              typeof (it as { videoUrl?: unknown }).videoUrl === "string"
                ? String((it as { videoUrl: string }).videoUrl)
                : null,
          } as MedicineNews;
        });
        setMedicineNews(next);
      }

      const fv = cfg.footer_links as Partial<FooterLinks> | undefined;
      if (fv?.company && fv?.legal && fv?.resources) {
        setFooterLinks({
          company: fv.company,
          legal: fv.legal,
          resources: fv.resources,
        } as FooterLinks);
      }

      const av = cfg.about_page as Partial<AboutPageCms> | undefined;
      if (av) {
        setAboutCms({
          imageUrl: typeof av.imageUrl === "string" ? av.imageUrl : null,
          body: typeof av.body === "string" ? av.body : "",
        });
      }

      const lv = cfg.legal_pages as Partial<LegalPagesCms> | undefined;
      if (lv) {
        setLegalCms({
          termsAndConditions: typeof lv.termsAndConditions === "string" ? lv.termsAndConditions : "",
          userAgreement: typeof lv.userAgreement === "string" ? lv.userAgreement : "",
          noticeToReaders: typeof lv.noticeToReaders === "string" ? lv.noticeToReaders : "",
          termsOfPayment: typeof lv.termsOfPayment === "string" ? lv.termsOfPayment : "",
        });
      }
    } catch (err) {
      console.error("Clinical Sync Error:", err);
    } finally {
      setLoading(false);
    }
  }, [DEFAULT_MEDICINE_NEWS, handleSessionExpired]);

  // [IZMENA vs Zlatni standard] Ranije je posle refresh-a uvek bio logout (useState(false)).
  // useLayoutEffect čita sessionStorage pre prvog crtanja da smanjimo treperenje ekrana.
  useLayoutEffect(() => {
    let flagged = false;
    try {
      flagged = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY) === "1";
    } catch {
      /* privatni režim / blokiran storage */
    }
    if (!flagged) {
      setAuthReady(true);
      return;
    }
    // The tab flag alone is not enough: the server must still accept the session cookie.
    let cancelled = false;
    void fetch("/api/admin/verify-pin", { cache: "no-store" })
      .then((res) => {
        if (!cancelled && res.ok) setIsLoggedIn(true);
      })
      .catch(() => {
        /* no connection: the PIN screen is shown */
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    if (keepTypedDataRef.current) {
      keepTypedDataRef.current = false;
      return;
    }
    loadAllData();
  }, [isLoggedIn, loadAllData]);

  const persistAdminSession = () => {
    try {
      sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  const clearAdminSession = () => {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  // [IZMENA vs Zlatni standard] PIN se proverava na serveru (/api/admin/verify-pin), ne u React kodu.
  const tryAdminLogin = async () => {
    setLoginError(null);
    setLoginPending(true);
    try {
      const res = await fetch("/api/admin/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: passInput }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (res.status === 503 && data.error === "pin_not_configured") {
        setLoginError(
          "Admin access is not configured on this server (missing PIN).",
        );
        return;
      }

      if (res.status === 503 && data.error === "session_not_configured") {
        setLoginError(
          "Admin access is not configured on this server (missing ADMIN_SESSION_SECRET).",
        );
        return;
      }

      if (res.ok && data.ok) {
        persistAdminSession();
        setIsLoggedIn(true);
        return;
      }

      setLoginError("Invalid PIN. Please try again.");
    } catch {
      setLoginError("Could not reach the server. Check your connection.");
    } finally {
      setLoginPending(false);
    }
  };

  const handleAdminLogout = () => {
    void fetch("/api/admin/verify-pin", { method: "DELETE" }).catch(() => {});
    keepTypedDataRef.current = false;
    clearAdminSession();
    setIsLoggedIn(false);
    setPassInput("");
  };

  /** Saves one site_config row through the server. A 401 shows the PIN screen; typed text is kept. */
  const saveConfig = async (key: string, value: unknown) => {
    const res = await adminFetch(
      "/api/admin/config",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value }),
      },
      handleSessionExpired,
    );
    if (res.status === 401) {
      throw new Error("Your session has expired. Nothing was saved. Enter the PIN again; your text is kept.");
    }
    if (!res.ok) {
      const errJson = (await res.json().catch(() => null)) as { error?: unknown } | null;
      throw new Error(
        typeof errJson?.error === "string" ? errJson.error : `Save failed (${res.status})`,
      );
    }
  };

  /* --- CELINA 2: CMS ACTIONS (CLEAN SYNC) --- */
  const handleSavePrices = async () => {
    setIsSending(true);
    try {
      // ZLATNI STANDARD: Overwriting with clean keys to prevent residual data in JSON
      const cleanPricing = {
        normal: prices.normal,
        priority: prices.priority
      };

      await saveConfig("pricing", cleanPricing);
      alert("Success: Database cleaned and prices updated for live website.");
    } catch (err) {
      alert("Error: " + (err instanceof Error ? err.message : "Sync failed"));
    } finally {
      setIsSending(false);
    }
  };

  // [IZMENA vs Zlatni standard] CMS Editor sada zaista upisuje u site_config, umesto alert().
  const handleSaveHeroContent = async () => {
    setIsSending(true);
    try {
      const cleanHero = {
        doctorPhotoUrl: heroDoctorPhotoUrl,
        floatingMessage: heroText,
      };
      await saveConfig("hero_content", cleanHero);
      alert("Success: Hero content updated.");
    } catch (err) {
      alert("Error: " + (err instanceof Error ? err.message : "Sync failed"));
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveClinicalNews = async () => {
    setIsSending(true);
    try {
      // [IZMENA vs prethodni CMS] Admin sada uređuje i “duži sadržaj + media” koji se prikazuje na /analysis/[slug].
      const items = medicineNews.slice(0, 3).map((n) => ({
        id: n.id,
        slug: n.slug,
        tag: n.tag,
        title: n.title,
        description: n.desc,
        body: n.body,
        imageUrl: n.imageUrl,
        videoUrl: n.videoUrl,
      }));
      await saveConfig("clinical_news", { items });
      alert("Success: Clinical news cards updated.");
    } catch (err) {
      alert("Error: " + (err instanceof Error ? err.message : "Sync failed"));
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveFooterLinks = async () => {
    setIsSending(true);
    try {
      await saveConfig("footer_links", footerLinks);
      alert("Success: Footer links updated.");
    } catch (err) {
      alert("Error: " + (err instanceof Error ? err.message : "Sync failed"));
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveAboutPage = async () => {
    setIsSending(true);
    try {
      await saveConfig("about_page", aboutCms);
      alert("Success: About page updated.");
    } catch (err) {
      alert("Error: " + (err instanceof Error ? err.message : "Sync failed"));
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveLegalPages = async () => {
    setIsSending(true);
    try {
      await saveConfig("legal_pages", legalCms);
      alert("Success: Legal pages updated.");
    } catch (err) {
      alert("Error: " + (err instanceof Error ? err.message : "Sync failed"));
    } finally {
      setIsSending(false);
    }
  };

  async function uploadCmsFile(file: File, prefix: string): Promise<string> {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("prefix", prefix);
    const res = await fetch("/api/cms/upload", { method: "POST", body: fd });
    if (res.status === 401) {
      handleSessionExpired();
      throw new Error("Your session has expired. Enter the PIN again, then repeat the upload.");
    }
    const data: unknown = await res.json();
    const payload = data as { url?: string; error?: string; details?: string };
    if (!res.ok || !payload.url) {
      throw new Error(payload.details || payload.error || `Upload failed (${res.status})`);
    }
    return payload.url;
  }

  // Price shown in the PDF preview: read fresh from the saved pricing when a case is opened.
  useEffect(() => {
    if (!selectedPatient) return;
    const { id, urgency_level } = selectedPatient;
    let cancelled = false;
    void loadReportPrice(urgency_level).then((price) => {
      if (!cancelled && price) {
        setReportPrice({ requestId: id, price });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedPatient]);

  // The five boxes are stored in the three existing report columns.
  const { analysis, recommendation, references } = selectedPatient
    ? packReport(
        {
          id: buildReportId(selectedPatient.created_at, selectedPatient.id),
          level: selectedPatient.urgency_level === "Extended" ? "EXTENDED" : "BASIC",
          price: reportPrice.requestId === selectedPatient.id ? reportPrice.price : "",
        },
        boxes,
      )
    : { analysis: "", recommendation: "", references: "" };

  /* --- CELINA 3: MEDICAL WORKFLOW & EMAIL --- */
  const handleSendReport = async () => {
    if (!selectedPatient) return;
    setIsSending(true);
    try {
      // The price is read again here so a report is never sent without it.
      let expired = false;
      const price = await loadReportPrice(selectedPatient.urgency_level, () => {
        expired = true;
        handleSessionExpired();
      });
      if (!price) {
        alert(
          expired
            ? "Your session has expired. Report NOT sent. Enter the PIN again; your text is kept."
            : "Price could not be loaded. Report NOT sent. Please try again.",
        );
        return; // `finally` resets isSending
      }
      const packed = packReport(
        {
          id: buildReportId(selectedPatient.created_at, selectedPatient.id),
          level: selectedPatient.urgency_level === "Extended" ? "EXTENDED" : "BASIC",
          price,
        },
        boxes,
      );

      // [IZMENA 2026] Server čuva ekspertni tekst, generiše preview PDF, šalje DRUGI mejl pacijentu
      // (link ka /success + plaćanje). Prvi mejl ostaje samo potvrda prijema — bez plaćanja.
      const emailRes = await fetch("/api/finalize-expert-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: selectedPatient.id,
          analysis: packed.analysis,
          recommendation: packed.recommendation,
          references: packed.references,
        }),
      });

      if (emailRes.status === 401) {
        handleSessionExpired();
        alert("Your session has expired. Report NOT sent. Enter the PIN again; your text is kept.");
        return; // `finally` resets isSending
      }

      if (!emailRes.ok) {
        const errJson: unknown = await emailRes.json().catch(() => null);
        let detail = `HTTP ${emailRes.status}`;
        if (errJson && typeof errJson === "object") {
          const o = errJson as {
            details?: unknown;
            error?: unknown;
          };
          if (typeof o.details === "string" && o.details.trim()) {
            detail = o.details;
          } else if (typeof o.error === "string") {
            detail = o.error;
          }
        }
        throw new Error(`Finalize report failed: ${detail}`);
      }

      alert("Clinical report finalized and email notification sent!");
      setSelectedPatient(null);
      loadAllData();
    } catch (err) {
      alert("Critical Error: " + (err instanceof Error ? err.message : "System Error"));
    } finally {
      setIsSending(false);
    }
  };

  // --- STATISTICS CALCULATIONS ---
  const stats = useMemo(() => {
    const total = requests.length;
    const paidCount = requests.filter(r => r.status === 'paid').length;
    const currentPrice = Number(prices.priority) || 66;

    return {
      total,
      unprocessed: requests.filter(r => r.status === 'pending' || !r.status).length,
      paid: paidCount,
      revenue: paidCount * currentPrice
    };
  }, [requests, prices]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#2E5481] flex items-center justify-center p-6 font-sans">
        <p className="text-white/90 text-sm font-bold uppercase tracking-widest">Loading…</p>
      </div>
    );
  }

  if (!isLoggedIn) {
    const helpEmail = process.env.NEXT_PUBLIC_ADMIN_HELP_EMAIL?.trim();
    return (
      <div className="min-h-screen bg-[#2E5481] flex items-center justify-center p-6 font-sans">
        <div className="bg-white p-10 rounded-[40px] shadow-2xl w-full max-w-md text-center border-t-8 border-[#E31E24]">
          <Lock className="text-[#2E5481] mx-auto mb-6" size={40} />
          <h2 className="text-2xl font-black uppercase italic tracking-tighter text-[#2E5481]">Admin Access</h2>
          <input
            type="password"
            placeholder="PIN..."
            className="w-full p-5 bg-slate-50 border-2 border-slate-100 rounded-2xl mb-2 text-center font-bold outline-none focus:border-[#2E5481]"
            value={passInput}
            onChange={(e) => {
              setPassInput(e.target.value);
              if (loginError) setLoginError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !loginPending) void tryAdminLogin();
            }}
            autoComplete="current-password"
          />
          {loginError ? (
            <p className="mb-3 text-sm font-semibold text-red-600" role="alert">
              {loginError}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void tryAdminLogin()}
            disabled={loginPending}
            className="w-full bg-[#E31E24] text-white py-5 rounded-2xl font-black uppercase shadow-xl hover:bg-red-700 transition-all disabled:opacity-60 disabled:pointer-events-none"
          >
            {loginPending ? "Checking…" : "Authorize"}
          </button>
          <button
            type="button"
            onClick={() => setShowForgotPassword(true)}
            className="mt-4 text-sm font-bold text-[#2E5481] underline underline-offset-2 hover:text-[#1e3a5f]"
          >
            Forgot password?
          </button>
        </div>

        {showForgotPassword ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-password-title"
          >
            <div className="max-w-md rounded-2xl bg-white p-8 shadow-2xl text-left">
              <h3
                id="forgot-password-title"
                className="text-lg font-black uppercase text-[#2E5481]"
              >
                Recover admin access
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Your PIN is verified on the server and is not visible in the
                website code. It cannot be reset from this browser. If you lost
                it, contact whoever hosts or maintains this MedEx site.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                Operators: set a strong value for{" "}
                <code className="rounded bg-slate-100 px-1">
                  MEDEX_ADMIN_DASHBOARD_PIN
                </code>{" "}
                in <code className="rounded bg-slate-100 px-1">.env.local</code>{" "}
                (or your host&apos;s secret env vars), then restart the app.
                Never use <code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_*</code>{" "}
                for a PIN — that would expose it to visitors.
              </p>
              {helpEmail ? (
                <p className="mt-3 text-sm">
                  <span className="font-semibold text-slate-700">Support: </span>
                  <a
                    href={`mailto:${helpEmail}`}
                    className="font-bold text-[#2E5481] underline"
                  >
                    {helpEmail}
                  </a>
                </p>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  Optional: set{" "}
                  <code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_ADMIN_HELP_EMAIL</code>{" "}
                  in <code className="rounded bg-slate-100 px-1">.env.local</code> to show a
                  mailto link here.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowForgotPassword(false)}
                className="mt-6 w-full rounded-xl bg-[#2E5481] py-3 text-sm font-black uppercase text-white hover:bg-[#1e3a5f]"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans text-slate-900 text-left">
      <nav className="bg-[#2E5481] border-b-4 border-[#E31E24] p-6 text-white shadow-xl mb-8 flex justify-between items-center leading-none">
        <h1 className="text-2xl font-black uppercase tracking-tighter italic">MedEx Admin <span className="text-red-400">Control</span></h1>
        <div className="flex gap-4">
          <button onClick={() => setActiveTab('patients')} className={`px-6 py-2 rounded-xl font-bold text-xs uppercase transition-all ${activeTab === 'patients' ? 'bg-white text-[#2E5481]' : 'bg-white/10'}`}>Patients</button>
          <button onClick={() => setActiveTab('settings')} className={`px-6 py-2 rounded-xl font-bold text-xs uppercase transition-all ${activeTab === 'settings' ? 'bg-white text-[#2E5481]' : 'bg-white/10'}`}>CMS Editor</button>
          <button
            type="button"
            onClick={handleAdminLogout}
            className="p-2 bg-red-600/20 hover:bg-red-600 rounded-lg transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <Lock size={18} />
          </button>
        </div>
      </nav>

      {activeTab === 'patients' && (
        <div className="max-w-7xl mx-auto px-6 space-y-8 animate-in fade-in duration-500">
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 text-left">
            <StatCard title="Total" value={stats.total} icon={<Users size={20}/>}/>
            <StatCard title="Database Sync" value={loading ? "Syncing..." : "Active"} icon={<CheckCircle size={20}/>}/>
            <StatCard title="Pending" value={stats.unprocessed} icon={<Clock size={20}/>}/>
            <StatCard title="Reports" value={stats.total} icon={<Activity size={20}/>}/>
            <StatCard title="Paid Requests" value={stats.paid} icon={<DollarSign size={20}/>}/>
            <StatCard title="Total Revenue" value={`$${stats.revenue}`} icon={<CreditCard className="text-emerald-500" size={20}/>}/>
          </div>

          <div className="bg-white rounded-[40px] shadow-2xl border border-slate-100 overflow-hidden text-left">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 uppercase text-[10px] font-black text-slate-400 italic border-b">
                <tr><th className="p-8">Patient Identity</th><th className="p-8 text-center">Status</th><th className="p-8 text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 transition-all group">
                    <td className="p-8 text-left">
                      <div className="font-black text-[#2E5481] uppercase text-lg group-hover:text-[#E31E24] transition-colors">{r.patient_name}</div>
                      <div className="text-xs text-slate-400 font-bold">{r.patient_email}</div>
                    </td>
                    <td className="p-8 text-center">
                      <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase border ${
                        r.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
                        r.status === 'completed' ? 'bg-amber-50 text-amber-600 border-amber-100' : 
                        'bg-blue-50 text-blue-600 border-blue-100'
                      }`}>
                        {r.status === 'paid' ? 'PAID' : r.status === 'completed' ? 'AWAITING PAYMENT' : 'NEW REQUEST'}
                      </span>
                    </td>
                    <td className="p-8 text-right">
                      <button onClick={() => { setSelectedPatient(r); setBoxes(EMPTY_BOXES); }} className="px-8 py-3 bg-[#2E5481] text-white text-[11px] rounded-2xl font-black uppercase shadow-lg hover:scale-105 transition-all">Analyze Case</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- CMS EDITOR VIEW --- */}
      {activeTab === 'settings' && (
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-8 pb-12 animate-in slide-in-from-bottom-4 duration-500 text-left">
            <div className="bg-white p-8 rounded-[40px] shadow-xl border border-slate-100">
                <h3 className="text-lg font-black text-[#2E5481] uppercase italic mb-6 flex items-center gap-2"><DollarSign /> Price Settings</h3>
                <div className="space-y-4 font-bold text-[10px] uppercase text-slate-400">
                    <div><label className="block mb-1">Basic Review ($)</label><input type="text" value={prices.normal} className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold outline-none focus:border-[#2E5481]" onChange={e=>setPrices({...prices, normal: e.target.value})} /></div>
                    <div><label className="block mb-1">Extended Review ($)</label><input type="text" value={prices.priority} className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold outline-none focus:border-[#2E5481]" onChange={e=>setPrices({...prices, priority: e.target.value})} /></div>
                    <button onClick={handleSavePrices} className="w-full bg-[#E31E24] text-white p-5 rounded-2xl font-black uppercase shadow-lg">Save Website Prices</button>
                </div>
            </div>

            <div className="bg-white p-8 rounded-[40px] shadow-xl border border-slate-100">
                <h3 className="text-lg font-black text-[#2E5481] uppercase italic mb-6 flex items-center gap-2"><Layout /> Hero Content</h3>
                <div className="space-y-4 font-bold text-[10px] uppercase text-slate-400">
                    <div className="space-y-2">
                      <label className="block mb-1">Doctor Photo</label>
                      <input
                        type="file"
                        accept="image/*"
                        className="w-full p-3 bg-slate-50 border rounded-2xl text-[10px]"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setHeroUploading(true);
                          try {
                            const url = await uploadCmsFile(f, "hero-doctor");
                            setHeroDoctorPhotoUrl(url);
                          } catch (err) {
                            alert("Upload error: " + (err instanceof Error ? err.message : "Unknown"));
                          } finally {
                            setHeroUploading(false);
                          }
                        }}
                      />
                      <div className="text-[10px] text-slate-500 normal-case font-bold">
                        Current: <span className="font-mono break-all">{heroDoctorPhotoUrl}</span>
                      </div>
                      {/* [DODATO vs Zlatni standard] Vizuelni preview hero slike + brzo uklanjanje. */}
                      {/* eslint-disable-next-line @next/next/no-img-element -- remote/public URL */}
                      <img
                        src={heroDoctorPhotoUrl}
                        alt="Doctor photo preview"
                        className="w-full h-40 object-cover rounded-2xl border border-slate-100 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setHeroDoctorPhotoUrl("/doctor.png")}
                        className="w-full bg-white border border-slate-200 text-slate-700 p-4 rounded-2xl font-black uppercase text-[10px] hover:bg-slate-50"
                      >
                        Remove photo (use default)
                      </button>
                    </div>
                    <div><label className="block mb-1">Floating Message</label><textarea value={heroText} onChange={e=>setHeroText(e.target.value)} className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold h-24 outline-none focus:border-[#2E5481]" /></div>
                    <button
                      onClick={handleSaveHeroContent}
                      disabled={isSending || heroUploading}
                      className="w-full bg-[#2E5481] text-white p-5 rounded-2xl font-black uppercase shadow-md disabled:opacity-60"
                    >
                      {heroUploading ? "Uploading..." : "Update Hero Section"}
                    </button>
                </div>
            </div>

            <div className="bg-white p-8 rounded-[40px] shadow-xl border border-slate-100 lg:col-span-2 text-left">
                <h3 className="text-lg font-black text-[#2E5481] uppercase italic mb-6 flex items-center gap-2"><Activity /> Clinical News Control</h3>
                <p className="text-xs text-slate-500 font-bold mb-6">
                  Edit the public “Medicine in the future” cards and the full content shown on
                  <span className="font-mono"> /analysis/[slug]</span>. Patients can view only; only admins can edit.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                    {medicineNews.map((news, idx) => (
                      <div key={news.id} className="p-6 bg-slate-50 rounded-[30px] border-2 border-slate-100 space-y-4">
                         <div className="border-l-4 border-red-500 pl-3 space-y-1">
                           <p className="text-[10px] font-black text-red-500 uppercase">{news.tag}</p>
                           <p className="text-[10px] font-bold text-slate-400">
                             Slug: <span className="font-mono">{news.slug}</span>
                           </p>
                         </div>
                         <input
                           className="w-full p-3 text-sm font-bold rounded-xl border-2 border-slate-100 outline-none focus:border-[#2E5481]"
                           value={news.title}
                           onChange={e=>{ const n = [...medicineNews]; n[idx] = { ...n[idx], title: e.target.value }; setMedicineNews(n); }}
                         />
                         <textarea
                           className="w-full p-3 text-xs h-20 border-2 border-slate-100 rounded-xl outline-none focus:border-[#2E5481]"
                           value={news.desc}
                           onChange={e=>{ const n = [...medicineNews]; n[idx] = { ...n[idx], desc: e.target.value }; setMedicineNews(n); }}
                         />
                         <textarea
                           className="w-full p-3 text-xs h-36 border-2 border-slate-100 rounded-xl outline-none focus:border-[#2E5481]"
                           placeholder="Full page content (use paragraphs separated by blank lines)…"
                           value={news.body}
                           onChange={e=>{ const n = [...medicineNews]; n[idx] = { ...n[idx], body: e.target.value }; setMedicineNews(n); }}
                         />
                         <div className="space-y-2">
                           <label className="text-[10px] font-black uppercase text-slate-400">
                             Image (optional)
                           </label>
                           <input
                             type="file"
                             accept="image/*"
                             className="w-full p-3 bg-white border rounded-2xl text-[10px]"
                             onChange={async (e) => {
                               const f = e.target.files?.[0];
                               if (!f) return;
                               try {
                                 const url = await uploadCmsFile(f, `clinical-${news.slug}-img`);
                                 const n = [...medicineNews];
                                 n[idx] = { ...n[idx], imageUrl: url };
                                 setMedicineNews(n);
                               } catch (err) {
                                 alert("Upload error: " + (err instanceof Error ? err.message : "Unknown"));
                               }
                             }}
                           />
                           {news.imageUrl && (
                            <div className="space-y-2">
                              <div className="text-[10px] text-slate-500 normal-case font-bold break-all">
                                Current: {news.imageUrl}
                              </div>
                              {/* [DODATO vs Zlatni standard] Vizuelni preview uploadovane slike. */}
                              {/* eslint-disable-next-line @next/next/no-img-element -- remote/public URL */}
                              <img
                                src={news.imageUrl}
                                alt="Clinical news image preview"
                                className="w-full h-28 object-cover rounded-2xl border border-slate-100 bg-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const n = [...medicineNews];
                                  n[idx] = { ...n[idx], imageUrl: null };
                                  setMedicineNews(n);
                                }}
                                className="w-full bg-white border border-slate-200 text-slate-700 p-3 rounded-2xl font-black uppercase text-[10px] hover:bg-slate-50"
                              >
                                Remove image
                              </button>
                            </div>
                           )}
                         </div>
                         <div className="space-y-2">
                           <label className="text-[10px] font-black uppercase text-slate-400">
                             Video (optional)
                           </label>
                           <input
                             type="file"
                             accept="video/*"
                             className="w-full p-3 bg-white border rounded-2xl text-[10px]"
                             onChange={async (e) => {
                               const f = e.target.files?.[0];
                               if (!f) return;
                               try {
                                 const url = await uploadCmsFile(f, `clinical-${news.slug}-vid`);
                                 const n = [...medicineNews];
                                 n[idx] = { ...n[idx], videoUrl: url };
                                 setMedicineNews(n);
                               } catch (err) {
                                 alert("Upload error: " + (err instanceof Error ? err.message : "Unknown"));
                               }
                             }}
                           />
                           {news.videoUrl && (
                            <div className="space-y-2">
                              <div className="text-[10px] text-slate-500 normal-case font-bold break-all">
                                Current: {news.videoUrl}
                              </div>
                              {/* [DODATO vs Zlatni standard] Vizuelni preview uploadovanog videa. */}
                              <video
                                src={news.videoUrl}
                                controls
                                className="w-full rounded-2xl border border-slate-100 bg-black"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const n = [...medicineNews];
                                  n[idx] = { ...n[idx], videoUrl: null };
                                  setMedicineNews(n);
                                }}
                                className="w-full bg-white border border-slate-200 text-slate-700 p-3 rounded-2xl font-black uppercase text-[10px] hover:bg-slate-50"
                              >
                                Remove video
                              </button>
                            </div>
                           )}
                         </div>
                      </div>
                    ))}
                </div>
                <button onClick={handleSaveClinicalNews} disabled={isSending} className="w-full bg-[#2E5481] text-white p-5 rounded-3xl font-black uppercase mt-8 shadow-lg disabled:opacity-60">Save Clinical News</button>
            </div>

            <div className="bg-white p-8 rounded-[40px] shadow-xl border border-slate-100 lg:col-span-2 text-left">
                <h3 className="text-lg font-black text-[#2E5481] uppercase italic mb-6 flex items-center gap-2"><FileEdit /> Footer Column Editor</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {(Object.keys(footerLinks) as Array<keyof FooterLinks>).map((col) => (
                      <div key={col} className="space-y-4">
                        <label className="text-[10px] font-black text-red-500 uppercase ml-1 italic tracking-widest">{col} Column</label>
                        {footerLinks[col].map((l, i) => (
                          <div key={i} className="grid grid-cols-1 gap-2">
                            <input
                              value={l.label}
                              className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-xs font-bold uppercase outline-none focus:border-[#2E5481]"
                              onChange={(e) => {
                                const next = { ...footerLinks };
                                next[col][i] = { ...next[col][i], label: e.target.value };
                                setFooterLinks(next);
                              }}
                            />
                            <input
                              value={l.href}
                              className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-[11px] font-bold outline-none focus:border-[#2E5481]"
                              onChange={(e) => {
                                const next = { ...footerLinks };
                                next[col][i] = { ...next[col][i], href: e.target.value };
                                setFooterLinks(next);
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    ))}
                </div>
                <button onClick={handleSaveFooterLinks} disabled={isSending} className="w-full bg-[#2E5481] text-white p-5 rounded-3xl font-black uppercase mt-8 shadow-lg disabled:opacity-60">Save Footer Links</button>
            </div>

            {/* --- [DODATO vs Zlatni standard] PAGES EDITOR (ABOUT / LEGAL) --- */}
            <div className="bg-white p-8 rounded-[40px] shadow-xl border border-slate-100 lg:col-span-2 text-left">
              <h3 className="text-lg font-black text-[#2E5481] uppercase italic mb-6 flex items-center gap-2">
                <FileEdit /> Pages Editor
              </h3>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-red-500 italic">
                    About us
                  </p>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-slate-400">
                      About image (optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      className="w-full p-3 bg-slate-50 border rounded-2xl text-[10px]"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const url = await uploadCmsFile(f, "about-image");
                          setAboutCms((p) => ({ ...p, imageUrl: url }));
                        } catch (err) {
                          alert("Upload error: " + (err instanceof Error ? err.message : "Unknown"));
                        }
                      }}
                    />
                    {aboutCms.imageUrl && (
                      <div className="space-y-2">
                        <div className="text-[10px] text-slate-500 normal-case font-bold break-all">
                          Current: {aboutCms.imageUrl}
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element -- CMS public URL */}
                        <img
                          src={aboutCms.imageUrl}
                          alt="About image preview"
                          className="w-full h-28 object-cover rounded-2xl border border-slate-100 bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setAboutCms((p) => ({ ...p, imageUrl: null }))}
                          className="w-full bg-white border border-slate-200 text-slate-700 p-3 rounded-2xl font-black uppercase text-[10px] hover:bg-slate-50"
                        >
                          Remove image
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-slate-400">
                      About text
                    </label>
                    <textarea
                      value={aboutCms.body}
                      onChange={(e) => setAboutCms((p) => ({ ...p, body: e.target.value }))}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold h-48 outline-none focus:border-[#2E5481]"
                      placeholder="Write the About page content…"
                    />
                  </div>
                  <button
                    onClick={handleSaveAboutPage}
                    disabled={isSending}
                    className="w-full bg-[#2E5481] text-white p-5 rounded-2xl font-black uppercase shadow-md disabled:opacity-60"
                  >
                    Save About page
                  </button>
                </div>

                <div className="space-y-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-red-500 italic">
                    Legal pages
                  </p>
                  <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase text-slate-400">
                      Terms &amp; conditions
                    </label>
                    <textarea
                      value={legalCms.termsAndConditions}
                      onChange={(e) => setLegalCms((p) => ({ ...p, termsAndConditions: e.target.value }))}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold h-28 outline-none focus:border-[#2E5481]"
                      placeholder="Text for Terms & Conditions…"
                    />

                    <label className="text-[10px] font-black uppercase text-slate-400">
                      User agreement
                    </label>
                    <textarea
                      value={legalCms.userAgreement}
                      onChange={(e) => setLegalCms((p) => ({ ...p, userAgreement: e.target.value }))}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold h-28 outline-none focus:border-[#2E5481]"
                      placeholder="Text for User Agreement…"
                    />

                    <label className="text-[10px] font-black uppercase text-slate-400">
                      Notice to readers
                    </label>
                    <textarea
                      value={legalCms.noticeToReaders}
                      onChange={(e) => setLegalCms((p) => ({ ...p, noticeToReaders: e.target.value }))}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold h-24 outline-none focus:border-[#2E5481]"
                      placeholder="Text for Notice to Readers…"
                    />

                    <label className="text-[10px] font-black uppercase text-slate-400">
                      Terms of payment
                    </label>
                    <textarea
                      value={legalCms.termsOfPayment}
                      onChange={(e) => setLegalCms((p) => ({ ...p, termsOfPayment: e.target.value }))}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold h-24 outline-none focus:border-[#2E5481]"
                      placeholder="Text for Terms of Payment…"
                    />
                  </div>
                  <button
                    onClick={handleSaveLegalPages}
                    disabled={isSending}
                    className="w-full bg-[#2E5481] text-white p-5 rounded-2xl font-black uppercase shadow-md disabled:opacity-60"
                  >
                    Save legal pages
                  </button>
                </div>
              </div>
            </div>
        </div>
      )}

      {/* ANALYZE MODAL */}
      {selectedPatient && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-xl flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[50px] shadow-2xl w-full max-w-6xl overflow-hidden flex flex-col max-h-[95vh] border-4 border-[#2E5481] animate-in zoom-in-95 duration-300">
            <div className="p-8 bg-[#2E5481] text-white flex justify-between items-center leading-none">
              <h2 className="text-2xl font-black uppercase italic tracking-tighter">Scientists/Experts Analysis: {selectedPatient.patient_name}</h2>
              <button onClick={() => setSelectedPatient(null)} className="bg-white/10 p-3 rounded-full hover:bg-red-500 transition-all leading-none"><X size={24}/></button>
            </div>

            <div className="p-10 grid grid-cols-1 gap-10 overflow-y-auto text-left">
              <div className="space-y-8">
                <div className="p-8 bg-slate-50 rounded-[35px] border-2 border-dashed border-slate-200 text-left">
                  <p className="text-[11px] font-black text-[#E31E24] uppercase mb-4 italic tracking-widest leading-none">PhD Anamnesis Record:</p>
                  <div className="text-sm font-medium leading-relaxed text-slate-600 max-h-64 overflow-y-auto bg-white p-6 rounded-2xl border border-slate-100 shadow-inner">
                    {selectedPatient.medical_note || "Data missing."}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {REPORT_BOXES.map(({ key, label, height }) => (
                  <textarea
                    key={key}
                    aria-label={label}
                    placeholder={`${label}...`}
                    value={boxes[key]}
                    onChange={(e) => setBoxes((prev) => ({ ...prev, [key]: e.target.value }))}
                    className={`w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-[24px] ${height} outline-none focus:border-[#2E5481] font-medium text-sm shadow-inner`}
                  />
                ))}
              </div>
            </div>

            <div className="p-8 bg-slate-50 border-t-4 border-[#2E5481] flex justify-between items-center leading-none">
              <button onClick={() => setSelectedPatient(null)} className="text-slate-400 font-black uppercase text-xs hover:text-slate-600 transition-colors">Discard</button>
              <div className="flex gap-4">
                <PDFButton patient={selectedPatient} analysis={analysis} recommendation={recommendation} references={references} mode="review" />
                <button 
                  onClick={handleSendReport}
                  disabled={isSending || !analysis}
                  className="flex items-center gap-2 bg-[#E31E24] text-white px-10 py-4 rounded-3xl font-black uppercase text-xs shadow-xl hover:bg-red-700 transition-all disabled:opacity-50"
                >
                  <Send size={16}/> {isSending ? 'Sending...' : 'Notify & Send Report'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ title, value, icon }: { title: string, value: string | number, icon: ReactNode }) {
  return (
    <div className="bg-white p-6 rounded-[30px] border border-slate-100 shadow-lg flex items-center justify-between hover:scale-105 transition-all text-left">
      <div>
        <p className="text-[9px] text-slate-400 font-black uppercase italic mb-1 tracking-widest leading-none">{title}</p>
        <p className="text-xl font-black text-[#2E5481] leading-none">{value}</p>
      </div>
      <div className="p-3 bg-slate-50 rounded-2xl text-[#2E5481] shadow-inner">{icon}</div>
    </div>
  );
}








