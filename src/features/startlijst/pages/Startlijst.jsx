import { planningNotice, walkNotices, VISUAL_COLUMNS, wrapNotice, dutchDate, dutchTimestamp } from '../presentation';
import { readPlanningBackup, writePlanningBackup } from '../planningBackup';
import { backupEntries } from '../backupEntries';
import { CLASSES, getClass, normalizeClass } from "@/rules/weh/classes";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import { useWedstrijden } from "@/features/inschrijven/pages/hooks/useWedstrijden";
import { supabase } from "@/lib/supabaseClient";
import { saveStartlijst, sortStartlijst, configForScope, startlijstScope, matchesStartlijstClass, formatStartnummer } from "../startlijstPersistence";
import { COMPONENTS, isPlanningBlock, blockTitle, blockClasses, blockDescription, blockMatchesClass, normalizeSchedule, calculateSchedule, validateSchedule, entryComponents, trailModeFor } from '../scheduling';
import PlanningBlockEditor from '../PlanningBlockEditor';
import Container from "@/ui/Container";
import { useWedstrijdContext } from "@/features/wedstrijden/context/WedstrijdContext";
import "./Startlijst.css";

// ======= Helpers =======
const LS_KEY = "wp_startlijst_cache_v1";

const formatBreakWindow = (start, end) => start && end ? `${start}–${end}` : start || end || '—';

// Function to add a new empty row
const addEmptyRow = (setRows, klasse) => {
  setRows((prev) => [
    ...prev,
    {
      id: `${Date.now()}`,
      type: "entry",
      ruiter: "",
      paard: "",
      startnummer: "",
      starttijd: "",
      klasse: klasse || "",
    },
  ]);
};

// Function to add a break
const addBreak = (setRows) => {
  setRows((prev) => [
    ...prev,
    {
      id: `break_${Date.now()}`,
      type: "break",
      components: COMPONENTS.map(c => c.key),
      classes: [],
      label: "Pauze",
      duration: 15,
    },
  ]);
};

const KLASSE_OPTIONS = CLASSES.map(c => c.code === 'we0' ? 'WE0' : c.naam);
const RUBRIEK_OPTIONS = ["Algemeen", "Senior", "Jeugd"];

const getRowsSignature = (rows) =>
  JSON.stringify(
    (rows || []).map((row) => ({
      id: row.id || "",
      type: row.type || "entry",
      klasse: row.klasse || "",
      rubriek: row.rubriek || "",
      startnummer: row.startnummer || "",
      ruiter: row.ruiter || "",
      paard: row.paard || "",
      label: row.label || "",
      duration: row.duration || 0,
      components: row.components, classes: row.classes, startMode: row.startMode, fixedStart: row.fixedStart,
    }))
  );

// Preserve unknown imported labels for correction; never assign a default class.
const normalizeKlasse = input => {
  const c = getClass(input);
  return c ? (c.code === 'we0' ? 'WE0' : c.naam) : String(input || '').trim();
};
const normalizeKlasseCode = input => normalizeClass(input) || String(input || '').trim().toLowerCase();

// Groepeer rows per klasse
const groupRowsByClass = (rows) => {
  const entries = rows.filter(r => r.type === 'entry');
  const breaks = rows.filter(r => isPlanningBlock(r));
  
  const classGroups = {};
  entries.forEach(entry => {
    const klasse = normalizeKlasse(entry.klasse || '');
    if (!classGroups[klasse]) classGroups[klasse] = [];
    classGroups[klasse].push(entry);
  });
  
  return { classGroups, breaks };
};

// Automatische startnummers toewijzen per klasse
const autoAssignStartnumbers = (rows) => {
  const classCounts = {};
  
  return rows.map(row => {
    if (isPlanningBlock(row)) return row;
    
    const klasse = normalizeKlasse(row.klasse || '');
    if (!klasse) return row;
    
    if (!classCounts[klasse]) classCounts[klasse] = 0;
    classCounts[klasse]++;
    
    const base = getStartnummerBase(klasse);
    const nummer = base + classCounts[klasse] - 1;
    
    return {
      ...row,
      startnummer: nummer.toString().padStart(3, '0')
    };
  });
};

// Startnummer mapping per klasse
const getStartnummerBase = (klasse) => {
  const normalizedKlasse = normalizeKlasse(klasse);
  switch (normalizedKlasse.toLowerCase()) {
    case 'we0': return 1;
    case 'we1': return 101;
    case 'we2': return 201;
    case 'we3': return 301;
    case 'we4': return 401;
    case 'junioren': return 501;
    case 'young riders': return 601;
    case 'we2+': return 701;
    default: return 1; // fallback
  }
};

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = {
    klasse: header.indexOf("klasse"),
    ruiter: header.indexOf("ruiter"),
    paard: header.indexOf("paard"),
    startnummer: header.indexOf("startnummer"),
    tijd: header.indexOf("tijd"),
  };
  return lines.slice(1).map((ln, i) => {
    const cols = ln.split(",").map((s) => s.trim());
    return {
      id: `row_${Date.now()}_${i}`,
      type: "entry",
      ruiter: idx.ruiter >= 0 ? cols[idx.ruiter] : cols[idx.klasse >= 0 ? 1 : 0] || "",
      paard: idx.paard >= 0 ? cols[idx.paard] : cols[idx.klasse >= 0 ? 2 : 1] || "",
      startnummer:
        idx.startnummer >= 0 ? cols[idx.startnummer] : cols[idx.klasse >= 0 ? 3 : 2] || "",
      starttijd: idx.tijd >= 0 ? cols[idx.tijd] : "",
      klasse: idx.klasse >= 0 ? cols[idx.klasse] : "",
    };
  });
}

function setQueryParam(name, value) {
  const url = new URL(window.location.href);
  if (value === undefined || value === null || value === "") {
    url.searchParams.delete(name);
  } else {
    url.searchParams.set(name, String(value));
  }
  history.replaceState(null, "", url.toString());
}
function getQueryParam(name) {
  const url = new URL(window.location.href);
  return url.searchParams.get(name) || "";
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function generateSimplePDF(title, rows, calculatedTimes = {}, wedstrijdInfo = {}) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  
  // Working Point huisstijl kleuren
  const BLUE = [16, 39, 84];        // #102754
  const LIGHT_HEAD = [240, 243, 249]; // #F0F3F9
  const BORDER = [223, 227, 235];     // #DFE3EB
  
  // Header met Working Point styling
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, pageWidth, 64, "F");
  
  // Titel in header met datum
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  const titelMetDatum = wedstrijdInfo.datum 
    ? `Working Point \u2022 Startlijst \u2022 ${dutchDate(wedstrijdInfo.datum)}`
    : "Working Point \u2022 Startlijst";
  doc.text(titelMetDatum, 40, 35);
  
  // Wedstrijd info in header
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  const wedstrijdNaam = wedstrijdInfo.naam || title;
  doc.text(wedstrijdNaam, 40, 52);
  
  // Reset text kleur
  doc.setTextColor(0, 0, 0);
  
  // Info box onder header
  const infoStartY = 74;
  const infoData = [];
  if (wedstrijdInfo.datum) {
    infoData.push(["Datum", dutchDate(wedstrijdInfo.datum)]);
  }
  if (wedstrijdInfo.klasse) {
    infoData.push(["Klasse", wedstrijdInfo.klasse]);
  }
  if (wedstrijdInfo.rubriek) {
    infoData.push(["Rubriek", wedstrijdInfo.rubriek]);
  }
  
  if (infoData.length > 0) {
    autoTable(doc, {
      startY: infoStartY,
      head: [],
      body: infoData,
      styles: { 
        fontSize: 10, 
        cellPadding: 5, 
        lineColor: BORDER, 
        lineWidth: 0.2 
      },
      theme: "grid",
      margin: { left: 40, right: 40 },
      tableWidth: 300,
      columnStyles: { 
        0: { cellWidth: 80, fontStyle: "bold" }, 
        1: { cellWidth: "auto" } 
      },
    });
  }
  
  let tableStartY = infoData.length > 0 ? doc.lastAutoTable.finalY + 16 : infoStartY + 16;

  const notices = walkNotices(rows, calculatedTimes);
  if (notices.length) {
    autoTable(doc, {startY:tableStartY,
      body:notices.map(n=>[n.text]), theme:'grid', margin:{left:40,right:40},
      styles:{fontSize:10,cellPadding:8,lineWidth:0.6,lineColor:BORDER},
      headStyles:{fillColor:BLUE,textColor:255}, bodyStyles:{fillColor:[237,245,245],fontStyle:'bold'}});
    tableStartY=doc.lastAutoTable.finalY+16;
  }
  const body = rows.filter(r=>r.type!=='walk').map(r => {
    const times=calculatedTimes[r.id] || {};
    if(isPlanningBlock(r)) return [{content:`${planningNotice(r,times)}`,colSpan:7,styles:{fontStyle:'bold',fillColor:[255,243,224]}}];
    return [formatStartnummer(r.startnummer), normalizeKlasse(r.klasse) || '',r.ruiter || '',r.paard || '',times.dressuur || '—',times.trail || '—',times.speed || '—'];
  });

  autoTable(doc, {
    head: [VISUAL_COLUMNS],
    body,
    startY: tableStartY,
    styles: { 
      fontSize: 9,
      lineColor: BORDER,
      lineWidth: 0.2
    },
    headStyles: { 
      fillColor: LIGHT_HEAD,
      textColor: 0,
      fontStyle: "bold",
      fontSize: 9
    },
    columnStyles: {
      0:{cellWidth:52},1:{cellWidth:48},2:{cellWidth:'auto'},3:{cellWidth:'auto'},
      4:{cellWidth:55},5:{cellWidth:55},6:{cellWidth:55}
    },
    margin: { left: 40, right: 40 },
  });

  return doc.output("blob");
}

export function exportRows(rows, times) {
  let number = 0;
  return rows.map(row => ({
    Startnummer: isPlanningBlock(row) ? '' : formatStartnummer(row.startnummer),
    Klasse: isPlanningBlock(row) ? blockClasses(row) : normalizeKlasse(row.klasse),
    Ruiter: isPlanningBlock(row) ? blockDescription(row) : row.ruiter || '',
    Paard: isPlanningBlock(row) ? `${row.duration} minuten` : row.paard || '',
    ...Object.fromEntries(COMPONENTS.map(c => [c.label, isPlanningBlock(row)
      ? formatBreakWindow(times[row.id]?.[c.key], times[row.id]?.[`${c.key}End`]) : times[row.id]?.[c.key] || ''])),
    Volgorde: isPlanningBlock(row) ? '' : ++number,
  }));
}
export function exportCSV(rows, times) {
  const data = exportRows(rows, times);
  const header = [...VISUAL_COLUMNS, 'Volgorde'];
  const quote = value => `"${String(value).replace(/"/g, '""')}"`;
  return [header, ...data.map(row => header.map(key => row[key]))].map(row => row.map(quote).join(',')).join('\n');
}

// Excel export met fallback - VERBETERDE VERSIE met klasse headers en zonder Type kolom
export async function exportToExcel(rows, meta = {}, calculatedTimes = {}) {
  try {
    const XLSX = await import("xlsx");
    
    let previousClass = null;
    const grouped = exportRows(rows, calculatedTimes).flatMap((record, index) => {
      if (!isPlanningBlock(rows[index]) && record.Klasse !== previousClass) {
        previousClass = record.Klasse;
        return [{ ...Object.fromEntries(Object.keys(record).map(key => [key, ''])), Klasse: `KLASSE: ${record.Klasse}` }, record];
      }
      return [record];
    });
    const ws = XLSX.utils.json_to_sheet(grouped);
    
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Startlijst");
    
    // Verbeterde bestandsnaam met wedstrijdnaam en datum
    const wedstrijdNaam = meta.wedstrijdNaam || 'Wedstrijd';
    const datum = meta.datum || new Date().toISOString().split('T')[0];
    const klasseDeel = meta.klasse ? `_${meta.klasse}` : '';
    const rubriekDeel = meta.rubriek ? `_${meta.rubriek}` : '';
    const safeName = (str) => String(str).replace(/[^a-zA-Z0-9-]/g, '_').replace(/_+/g, '_');
    const filename = `Startlijst_${safeName(wedstrijdNaam)}_${datum}${klasseDeel}${rubriekDeel}.xlsx`;
    
    const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    downloadBlob(
      new Blob([wbout], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      filename
    );
  } catch (e) {
    console.error('Excel export error:', e);
    const csv = exportCSV(rows, calculatedTimes);
    downloadBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      "startlijst.csv"
    );
  }
}

export async function exportToImage(rows, meta = {}, calculatedTimes = {}) {
  const wedstrijdNaam = meta.wedstrijdNaam || 'Wedstrijd';
  const datum = meta.datum || new Date().toISOString().split('T')[0];
  const klasse = meta.klasse || 'Alle klassen';
  const rubriek = meta.rubriek || 'Alle rubrieken';

  const entries = [];
  let currentKlasse = null;
  let itemNr = 0;

  rows.forEach((r, idx) => {
    if(r.type === 'walk') return;
    if (isPlanningBlock(r)) {
      const times = calculatedTimes[r.id || idx] || {};
      entries.push({
        kind: 'break', blockType: r.type, noticeLines: wrapNotice(`${planningNotice(r, times)}`),
        nr: '—',
        klasse: blockClasses(r),
        dressuur: formatBreakWindow(times.dressuur, times.dressuurEnd),
        trail: formatBreakWindow(times.trail, times.trailEnd),
        speed: formatBreakWindow(times.speed, times.speedEnd),
        startnummer: '',
        ruiter: blockDescription(r),
        paard: `${r.duration || 0} minuten`,
      });
      return;
    }

    const rowKlasse = normalizeKlasse(r.klasse) || 'Geen klasse';
    if (rowKlasse !== currentKlasse) {
      currentKlasse = rowKlasse;
      itemNr = 0;
      entries.push({ kind: 'class-header', label: `Klasse ${rowKlasse}` });
    }

    itemNr += 1;
    const times = calculatedTimes[r.id || idx] || {};
    entries.push({
      kind: 'entry',
      nr: itemNr,
      klasse: rowKlasse,
      dressuur: times.dressuur || '--:--',
      trail: times.trail || '--:--',
      speed: times.speed || '—',
      startnummer: formatStartnummer(r.startnummer),
      ruiter: r.ruiter || '',
      paard: r.paard || '',
    });
  });

  const width = 1600;
  const padding = 36;
  const headerH = 120;
  const tableHeadH = 42;
  const rowH = 34;
  const footerH = 44;
  const noticeLines = walkNotices(rows, calculatedTimes).flatMap(n=>wrapNotice(n.text));
  const noticeH = noticeLines.length ? 24 + noticeLines.length * 24 : 0;
  const entryHeight = row => row.kind === 'break' ? row.noticeLines.length * 22 + 14 : rowH;
  const height = headerH + noticeH + tableHeadH + (entries.length ? entries.reduce((sum,row)=>sum+entryHeight(row),0) : rowH) + footerH;

  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context niet beschikbaar');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#102754');
  grad.addColorStop(1, '#1d4a9e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px Arial';
  ctx.fillText('Working Point - Startlijst', padding, 46);
  ctx.font = '500 19px Arial';
  ctx.fillText(`${wedstrijdNaam} | ${dutchDate(meta.datum || new Date())}`, padding, 76);
  ctx.font = '500 16px Arial';
  ctx.fillText(`Klasse: ${klasse} | Rubriek: ${rubriek}`, padding, 100);

  const cols = [
    {key:'startnummer',label:'Startnummer',x:padding,w:110},
    {key:'klasse',label:'Klasse',x:padding+120,w:140},
    {key:'ruiter',label:'Ruiter',x:padding+270,w:330},
    {key:'paard',label:'Paard',x:padding+610,w:340},
    {key:'dressuur',label:'Dressuur',x:padding+960,w:180},
    {key:'trail',label:'Stijltrail',x:padding+1150,w:180},
    {key:'speed',label:'Speedtrail',x:padding+1340,w:180},
  ];
  let y=headerH;
  if(noticeLines.length) {
    ctx.fillStyle='#edf5f5';ctx.fillRect(padding,y+8,width-padding*2,noticeH-16);
    ctx.fillStyle='#102754';
    ctx.font='600 16px Arial';noticeLines.forEach((line,i)=>ctx.fillText(line,padding+12,y+30+i*24,width-padding*2-24));
    y+=noticeH;
  }
  ctx.fillStyle = '#f3f6fb';
  ctx.fillRect(0, y, width, tableHeadH);
  ctx.strokeStyle = '#d9e1ee';
  ctx.beginPath();
  ctx.moveTo(0, y + tableHeadH);
  ctx.lineTo(width, y + tableHeadH);
  ctx.stroke();

  ctx.fillStyle = '#1f2937';
  ctx.font = '700 15px Arial';
  cols.forEach((c) => ctx.fillText(c.label, c.x, y + 27));
  y += tableHeadH;

  ctx.font = '500 14px Arial';
  entries.forEach((row, i) => {
    if (row.kind === 'class-header') {
      ctx.fillStyle = '#e8f0fe';
      ctx.fillRect(0, y, width, rowH);
      ctx.fillStyle = '#1e40af';
      ctx.font = '700 14px Arial';
      ctx.fillText(row.label, padding, y + 22);
      ctx.font = '500 14px Arial';
      y += rowH;
      return;
    }

    const height = entryHeight(row);
    if (row.kind === 'break') {
      ctx.fillStyle = row.blockType === 'walk' ? '#edf5f5' : '#fff7db';
      ctx.fillRect(0, y, width, height);
    } else if (i % 2 === 0) {
      ctx.fillStyle = '#fafcff';
      ctx.fillRect(0, y, width, rowH);
    }

    ctx.fillStyle = '#111827';
    if(row.kind === 'break') { ctx.font='700 14px Arial';row.noticeLines.forEach((line,i)=>ctx.fillText(line,padding,y+22+i*22,width-padding*2));ctx.font='500 14px Arial'; }
    else cols.forEach((c) => {
      const value = row[c.key] ?? '';
      ctx.fillText(String(value), c.x, y + 22, c.w);
    });

    ctx.strokeStyle = '#eef2f8';
    ctx.beginPath();
    ctx.moveTo(0, y + height);
    ctx.lineTo(width, y + height);
    ctx.stroke();
    y += height;
  });

  ctx.fillStyle = '#6b7280';
  ctx.font = '500 12px Arial';
  ctx.fillText(`Gegenereerd op ${dutchTimestamp()}`, padding, height - 14);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Afbeelding kon niet worden aangemaakt');

  const safeName = (str) => String(str).replace(/[^a-zA-Z0-9-]/g, '_').replace(/_+/g, '_');
  const filename = `Startlijst_${safeName(wedstrijdNaam)}_${datum}.png`;
  downloadBlob(blob, filename);
}

// ======= Component =======
export default function Startlijst() {
  // Filters met URL sync
  const [wedstrijd, setWedstrijd] = useState(getQueryParam("wedstrijd_id"));
  const { items: wedstrijden, loading: loadingWed } = useWedstrijden(false);
  const { selectedWedstrijdId: appSelectedWedstrijdId } = useWedstrijdContext();
  const [klasse, setKlasse] = useState(getQueryParam("klasse"));
  const [rubriek, setRubriek] = useState(getQueryParam("rubriek"));
  useEffect(() => {
    setQueryParam("wedstrijd_id", wedstrijd);
  }, [wedstrijd]);
  useEffect(() => {
    setQueryParam("klasse", klasse);
  }, [klasse]);
  useEffect(() => {
    setQueryParam("rubriek", rubriek);
  }, [rubriek]);

  useEffect(() => {
    if (!getQueryParam("wedstrijd_id") && appSelectedWedstrijdId) {
      setQueryParam("wedstrijd_id", appSelectedWedstrijdId);
      setWedstrijd(appSelectedWedstrijdId);
    }
  }, [appSelectedWedstrijdId]);

  // Lijst (entries + breaks)
  // Start met lege lijst - data wordt geladen via loadDeelnemersFromDB wanneer wedstrijd geselecteerd is
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [loadingFromDB, setLoadingFromDB] = useState(false);
  const [dbMessage, setDbMessage] = useState("");
  const [activeTab, setActiveTab] = useState("startlijst"); // "startlijst" of "deelnemers"
  const deelnemersLinkState = wedstrijd ? { wedstrijdId: wedstrijd } : undefined;

  // Volgorde van klassen + starttijden per klasse
  const [classOrder, setClassOrder] = useState([]);
  const [classStartTimes, setClassStartTimes] = useState({});

  // Zorg dat classOrder altijd alle gebruikte klassen bevat, in stabiele volgorde
  useEffect(() => {
    const classesInRows = Array.from(
      new Set(
        rows
          .filter((r) => r.type === "entry")
          .map((r) => r.klasse || "Zonder klasse")
      )
    );
    setClassOrder((prev) => {
      const kept = prev.filter((c) => classesInRows.includes(c));
      const added = classesInRows.filter((c) => !kept.includes(c));
      return [...kept, ...added];
    });
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return rows.filter(r => isPlanningBlock(r)
      ? blockMatchesClass(r, klasse)
      : matchesStartlijstClass(r, klasse) && (!rubriek || (r.rubriek || 'Algemeen') === rubriek) &&
        (!q || [r.ruiter, r.paard, r.startnummer].some(v => String(v || '').toLowerCase().includes(q))));
  }, [rows, search, klasse, rubriek]);

  // Preview per klasse groeperen (alleen deelnemers; pauzes apart)
  const previewClassMap = useMemo(() => {
    const map = new Map();
    filtered.forEach((r) => {
      if (r.type === "entry") {
        const key = r.klasse || "Zonder klasse";
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(r);
      }
    });
    return map;
  }, [filtered]);

  const previewBreaks = useMemo(
    () => filtered.filter((r) => isPlanningBlock(r)),
    [filtered]
  );

  // CSV upload → voegt alleen RIT-regels toe (type: entry)
  const onCSV = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const parsed = parseCSV(text);
    setRows(parsed);
    e.target.value = "";
  };

  // Drag & drop handlers voor deelnemers
  const draggedRow = useRef(null);
  
  // Klasse verplaats functies (up/down knoppen)
  const moveClassUp = useCallback((klasseToMove) => {
    console.log('⬆️ Moving class up:', klasseToMove);
    
    setRows(prev => {
      // Group rows by class in CURRENT order
      const klasseGroups = {};
      const klasseOrder = [];
      const breaks = [];
      
      prev.forEach(row => {
        if (isPlanningBlock(row)) {
          breaks.push(row);
        } else {
          const rowKlasse = normalizeKlasse(row.klasse) || 'Geen klasse';
          if (!klasseGroups[rowKlasse]) {
            klasseGroups[rowKlasse] = [];
            klasseOrder.push(rowKlasse);
          }
          klasseGroups[rowKlasse].push(row);
        }
      });
      
      const currentIndex = klasseOrder.indexOf(klasseToMove);
      if (currentIndex <= 0) {
        console.log('Already at top');
        return prev; // Already at top
      }
      
      // Swap with previous class
      const newOrder = [...klasseOrder];
      [newOrder[currentIndex - 1], newOrder[currentIndex]] = [newOrder[currentIndex], newOrder[currentIndex - 1]];
      
      // Rebuild rows
      const newRows = [];
      newOrder.forEach(klasse => {
        if (klasseGroups[klasse] && klasseGroups[klasse].length > 0) {
          newRows.push(...klasseGroups[klasse]);
        }
      });
      prev.forEach((row, index) => { if (isPlanningBlock(row)) newRows.splice(index, 0, row); });
      
      console.log('✅ Moved up:', klasseToMove);
      return newRows;
    });
  }, []);

  const moveClassDown = useCallback((klasseToMove) => {
    console.log('⬇️ Moving class down:', klasseToMove);
    
    setRows(prev => {
      // Group rows by class in CURRENT order
      const klasseGroups = {};
      const klasseOrder = [];
      const breaks = [];
      
      prev.forEach(row => {
        if (isPlanningBlock(row)) {
          breaks.push(row);
        } else {
          const rowKlasse = normalizeKlasse(row.klasse) || 'Geen klasse';
          if (!klasseGroups[rowKlasse]) {
            klasseGroups[rowKlasse] = [];
            klasseOrder.push(rowKlasse);
          }
          klasseGroups[rowKlasse].push(row);
        }
      });
      
      const currentIndex = klasseOrder.indexOf(klasseToMove);
      if (currentIndex === -1 || currentIndex >= klasseOrder.length - 1) {
        console.log('Already at bottom');
        return prev; // Already at bottom
      }
      
      // Swap with next class
      const newOrder = [...klasseOrder];
      [newOrder[currentIndex], newOrder[currentIndex + 1]] = [newOrder[currentIndex + 1], newOrder[currentIndex]];
      
      // Rebuild rows
      const newRows = [];
      newOrder.forEach(klasse => {
        if (klasseGroups[klasse] && klasseGroups[klasse].length > 0) {
          newRows.push(...klasseGroups[klasse]);
        }
      });
      prev.forEach((row, index) => { if (isPlanningBlock(row)) newRows.splice(index, 0, row); });
      
      console.log('✅ Moved down:', klasseToMove);
      return newRows;
    });
  }, []);

  const handleDragStart = (e, row) => {
    console.log('🚀 Drag start:', row.id, row.ruiter || row.label || 'Unknown');
    draggedRow.current = row;
    e.target.style.opacity = '0.5';
    e.target.style.transform = 'scale(1.02)';
    e.target.style.boxShadow = '0 4px 8px rgba(0,0,0,0.2)';
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify({id: row.id, type: 'row'}));
  };

  const handleDragEnd = (e) => {
    e.target.style.opacity = '';
    e.target.style.transform = '';
    e.target.style.boxShadow = '';
    e.target.closest('tr')?.classList.remove('bg-blue-100');
    draggedRow.current = null;
  };

  const handleDragOver = (e) => {
    e.preventDefault(); // MUST prevent default to allow drop
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    // Add visual feedback for drop zone
    const tr = e.target.closest('tr');
    if (tr && !tr.classList.contains('bg-blue-50')) {
      // Add border to show where item will be dropped
      tr.style.borderTop = '3px solid #3b82f6';
      tr.classList.add('bg-blue-100');
    }
  };

  const handleDragLeave = (e) => {
    // Remove visual feedback when leaving drop zone
    const tr = e.target.closest('tr');
    if (tr) {
      tr.classList.remove('bg-blue-100');
      tr.style.borderTop = '';
    }
  };

  const handleDrop = (e, targetRow) => {
    e.preventDefault();
    e.stopPropagation();
    
    const tr = e.target.closest('tr');
    if (tr) {
      tr.classList.remove('bg-blue-100');
      tr.style.borderTop = '';
    }
    
    if (!draggedRow.current) {
      console.log('❌ No dragged row');
      return;
    }
    
    if (draggedRow.current.id === targetRow.id) {
      console.log('↩️ Same row, ignoring');
      draggedRow.current = null;
      return;
    }
    
    const sourceRow = draggedRow.current;
    console.log('🔄 Moving:', sourceRow.ruiter || sourceRow.label, '→', targetRow.ruiter || targetRow.label);
    
    setRows(prev => {
      const newRows = [...prev];
      const sourceIndex = newRows.findIndex(r => r.id === sourceRow.id);
      const targetIndex = newRows.findIndex(r => r.id === targetRow.id);
      
      if (sourceIndex === -1 || targetIndex === -1) {
        console.log('❌ Invalid indices:', { sourceIndex, targetIndex });
        return prev;
      }
      
      // Remove from original position
      const [movedRow] = newRows.splice(sourceIndex, 1);
      
      // Insert at new position
      newRows.splice(targetIndex, 0, movedRow);
      
      console.log('✅ Reorder complete');
      return newRows;
    });
    
    draggedRow.current = null;
  };

  // Pauze toevoegen
  const [pauseLabel, setPauseLabel] = useState("");
  const [pauseMin, setPauseMin] = useState(10);
  const addPauseAtEnd = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `break_${crypto.randomUUID()}`,
        components: COMPONENTS.map(c => c.key),
        classes: [],
        type: "break",
        label: pauseLabel || "Pauze",
        duration: Number(pauseMin) || 10,
      },
    ]);
    setPauseLabel("");
    setPauseMin(10);
  };

  const addWalk = () => { setScheduleVersion(2); setRows(prev => [...prev, { id: `walk_${crypto.randomUUID()}`, type: 'walk',
    label: 'Traillopen', duration: 15, classes: [], components: COMPONENTS.map(c => c.key) }]); };
  const blockEditor = row => <PlanningBlockEditor row={row} classes={[...new Set([...classOrder, ...KLASSE_OPTIONS, ...(row.classes || [])])]}
    position={rows.indexOf(row)} total={rows.length} times={calculatedTimesForView[row.id]}
    onChange={patch => setRows(prev => prev.map(r => r.id === row.id ? { ...r, ...patch } : r))}
    onMove={position => setRows(prev => { const next = [...prev]; const index = next.findIndex(r => r.id === row.id);
      const [moved] = next.splice(index, 1); next.splice(position, 0, moved); return next; })} />;

  // Starttijd systeem state
  const [dressuurStarttijd, setDressuurStarttijd] = useState("");
  const [trailStarttijd, setTrailStarttijd] = useState("13:00");
  const [tussenPauze, setTussenPauze] = useState(6); // minuten tussen deelnemers
  const [trailInterval, setTrailInterval] = useState(6);
  const [speedInterval, setSpeedInterval] = useState(6);
  const [speedStarttijd, setSpeedStarttijd] = useState('');
  const [enabledComponents, setEnabledComponents] = useState(['dressuur', 'trail', 'speed']);
  const [classComponents, setClassComponents] = useState({});
  const [trailMode, setTrailMode] = useState('separate');
  const [classTrailModes, setClassTrailModes] = useState({});
  const [classIntervals, setClassIntervals] = useState({});
  const [scheduleVersion, setScheduleVersion] = useState(null);
  const [loadedScope, setLoadedScope] = useState(startlijstScope('', ''));
  const [savedConfigSignature, setSavedConfigSignature] = useState('');
  const [showAdvancedTiming, setShowAdvancedTiming] = useState(false);
  const [pauzeMinuten, setPauzeMinuten] = useState(15); // minuten voor een pauze
  const [saving, setSaving] = useState(false);
  const [savedRowsSignature, setSavedRowsSignature] = useState(getRowsSignature([]));
  
  // Per-klasse starttijden state
  const [klasseStartTimes, setKlasseStartTimes] = useState({});
  
  // Sorteer functie voor klassen 
  const sortRowsByClass = useCallback(() => {
    const klasseOrder = KLASSE_OPTIONS;
    
    setRows(prev => {
      // Groepeer per klasse, behoud pauzes op hun positie
      const groups = [];
      let currentGroup = [];
      
      prev.forEach(row => {
        if (isPlanningBlock(row)) {
          // Pauze: voeg huidige groep toe en start nieuwe
          if (currentGroup.length > 0) {
            groups.push({ type: 'entries', items: currentGroup });
            currentGroup = [];
          }
          groups.push({ type: 'break', items: [row] });
        } else {
          currentGroup.push(row);
        }
      });
      
      // Voeg laatste groep toe
      if (currentGroup.length > 0) {
        groups.push({ type: 'entries', items: currentGroup });
      }
      
      // Sorteer entries binnen elke groep
      const sorted = [];
      groups.forEach(group => {
        if (isPlanningBlock(group)) {
          sorted.push(...group.items);
        } else {
          // Sorteer entries op klasse
          const sortedEntries = group.items.sort((a, b) => {
            const klasseA = normalizeKlasse(a.klasse || '') || 'ZZZ_Geen_klasse';
            const klasseB = normalizeKlasse(b.klasse || '') || 'ZZZ_Geen_klasse';
            
            const indexA = klasseOrder.indexOf(klasseA);
            const indexB = klasseOrder.indexOf(klasseB);
            
            if (indexA !== -1 && indexB !== -1) {
              return indexA - indexB;
            }
            if (indexA !== -1) return -1;
            if (indexB !== -1) return 1;
            return klasseA.localeCompare(klasseB);
          });
          sorted.push(...sortedEntries);
        }
      });
      
      return sorted;
    });
  }, []);

  // Auto-sorteer wanneer er klassen veranderen
  useEffect(() => {
    if (rows.length > 0) {
      sortRowsByClass();
    }
  }, []); // Alleen bij component mount

  const addEmptyRow = () => {
    const newRow = {
      id: `manual_${Date.now()}`,
      type: "entry",
      ruiter: "",
      paard: "",
      startnummer: "",
      klasse: "",
      starttijd: "",
      fromDB: false,
    };
    setRows(prev => [...prev, newRow]);
  };

  // Emergency data recovery function
  const recoverFromLocalStorage = () => {
    const LS_KEY = "startlijst-rows";
    const backup = localStorage.getItem(LS_KEY);
    
    console.log("Checking localStorage keys:", Object.keys(localStorage));
    console.log("Checking for backup in key:", LS_KEY);
    
    // Check alternative localStorage keys that might have data
    const possibleKeys = [
      "startlijst-rows",
      "rows", 
      "inschrijvingen",
      "deelnemers",
      "wedstrijd-data"
    ];
    
    let foundBackup = null;
    let foundKey = null;
    
    for (const key of possibleKeys) {
      const data = localStorage.getItem(key);
      if (data && data !== 'null' && data !== '[]') {
        console.log(`Found data in localStorage key '${key}':`, data.substring(0, 100) + "...");
        foundBackup = data;
        foundKey = key;
        break;
      }
    }
    
    if (foundBackup) {
      try {
        const parsedData = JSON.parse(foundBackup);
        console.log("Found backup data:", parsedData);
        
        const confirmed = confirm(
          `Backup gevonden in '${foundKey}' met ${Array.isArray(parsedData) ? parsedData.length : 'onbekend aantal'} entries. Wil je deze herstellen?`
        );
        
        if (confirmed) {
          restoreToDatabase(Array.isArray(parsedData) ? parsedData : [parsedData]);
        }
      } catch (e) {
        console.error("Error parsing backup:", e);
        setDbMessage(`❌ Fout bij lezen backup: ${e.message}`);
      }
    } else {
      setDbMessage("❌ Geen backup gevonden in localStorage");
      console.log("No backup found in any localStorage keys");
      
      // Show manual recovery option
      const manual = confirm("Geen backup gevonden. Wil je handmatig data invoeren?");
      if (manual) {
        showManualRecoveryForm();
      }
    }
  };

  const showManualRecoveryForm = () => {
    const csvData = prompt(`Bulk invoer - meerdere formats ondersteund:

FORMAT 1 (CSV): ruiter,paard,startnummer,klasse
Jan Jansen,Zwarte Piet,1,Junior
Marie de Boer,Witte Roos,2,Junior

FORMAT 2 (Tab-separated, kopieer uit Excel):
Jan Jansen    Zwarte Piet    1    Junior
Marie de Boer    Witte Roos    2    Junior

FORMAT 3 (Ruiter-lijst, auto startnummers):
Jan Jansen
Marie de Boer
Piet de Vries

Plak je data hieronder:`);
    
    if (csvData) {
      try {
        const lines = csvData.split('\n').filter(line => line.trim());
        const entries = [];
        
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          let ruiter, paard, startnummer, klasse;
          
          // Detect format and parse accordingly
          if (line.includes(',')) {
            // CSV format
            [ruiter, paard, startnummer, klasse] = line.split(',').map(s => s.trim());
          } else if (line.includes('\t')) {
            // Tab-separated (Excel copy/paste)
            [ruiter, paard, startnummer, klasse] = line.split('\t').map(s => s.trim());
          } else {
            // Simple ruiter list - generate startnummer
            ruiter = line;
            paard = '';
            startnummer = (i + 1).toString();
            klasse = '';
          }
          
          if (ruiter) {
            entries.push({
              id: `manual_recovery_${Date.now()}_${i}`,
              type: "entry",
              ruiter: ruiter || "",
              paard: paard || "",
              startnummer: startnummer || (i + 1).toString(),
              klasse: klasse || "",
              starttijd: "",
              fromDB: false,
            });
          }
        }
        
        if (entries.length > 0) {
          setRows(entries);
          setDbMessage(`✅ ${entries.length} entries geïmporteerd - controleer en klik Preview > Opslaan`);
        } else {
          setDbMessage("❌ Geen geldige data gevonden in invoer");
        }
      } catch (e) {
        setDbMessage(`❌ Fout bij verwerken data: ${e.message}`);
      }
    }
  };

  // Quick template generator
  const generateTemplate = () => {
    const count = prompt("Hoeveel lege rijen wil je genereren? (bijv. 24)");
    const num = parseInt(count);
    
    if (num && num > 0 && num <= 100) {
      const emptyRows = Array.from({length: num}, (_, i) => ({
        id: `template_${Date.now()}_${i}`,
        type: "entry",
        ruiter: "",
        paard: "",
        startnummer: (i + 1).toString(),
        klasse: "",
        starttijd: "",
        fromDB: false,
      }));
      setRows(emptyRows);
      setDbMessage(`✅ ${num} lege rijen gegenereerd met genummerde startnummers`);
    } else {
      alert("Voer een geldig getal in tussen 1 en 100");
    }
  };

  const restoreToDatabase = async (backupData) => {
    try {
      const entries = backupEntries(backupData, wedstrijd);
      setDbMessage("Herstellen van backup data...");

      if (entries.length > 0) {
        const { error: insertError } = await supabase
          .from('inschrijvingen')
          .insert(entries);
        
        if (insertError) throw insertError;
        
        setDbMessage(`✅ ${entries.length} entries hersteld van backup!`);
        
        // Reload data
        setTimeout(() => {
          loadDeelnemersFromDB();
        }, 1000);
      } else {
        setDbMessage("❌ Geen geldige entries gevonden in backup");
      }
    } catch (error) {
      console.error('Restore error:', error);
      const errorMsg = error?.message || String(error);
      setDbMessage(`❌ Fout bij herstellen: ${errorMsg}`);
    }
  };
  // Function to COPY (not move) entries from another wedstrijd to current one
  const copyFromOtherWedstrijd = async () => {
    if (!wedstrijd) {
      alert("Selecteer eerst een wedstrijd");
      return;
    }

    const sourceWedstrijdId = "6837ee22-6992-4cee-a23f-f8bbae8b4f42"; // The source ID
    const confirmed = confirm(
      `Wil je alle deelnemers van de andere wedstrijd KOPIËREN naar deze wedstrijd? (Originele data blijft behouden)`
    );
    
    if (!confirmed) return;

    try {
      setDbMessage("Kopiëren van deelnemers...");
      
      // First get all entries from source wedstrijd
      const { data: sourceEntries, error: fetchError } = await supabase
        .from('inschrijvingen')
        .select('ruiter,paard,startnummer,klasse,rubriek')
        .eq('wedstrijd_id', sourceWedstrijdId);
      
      if (fetchError) throw fetchError;
      
      if (sourceEntries && sourceEntries.length > 0) {
        // Insert copies with new wedstrijd_id
        const copiesToInsert = sourceEntries.map(entry => ({
          ...entry,
          wedstrijd_id: wedstrijd
        }));
        
        const { error: insertError } = await supabase
          .from('inschrijvingen')
          .insert(copiesToInsert);
        
        if (insertError) throw insertError;
        
        setDbMessage(`✅ ${sourceEntries.length} deelnemers gekopieerd`);
      } else {
        setDbMessage("❌ Geen brondata gevonden om te kopiëren");
      }
      
      // Reload data for current wedstrijd
      setTimeout(() => {
        loadDeelnemersFromDB();
      }, 500);
      
    } catch (error) {
      console.error('Copy error:', error);
      const errorMsg = error?.message || String(error);
      setDbMessage(`❌ Fout bij kopiëren: ${errorMsg}`);
    }
  };

  const saveList = async () => {
    if (!wedstrijd) {
      alert("Selecteer eerst een wedstrijd om wijzigingen op te slaan.");
      return;
    }

    console.log("SaveList called with:", { wedstrijd, rowsLength: rows.length });
    
    // Create timestamped backup BEFORE any database operations
    const timestamp = new Date().toISOString();
    const backupKey = `backup_${timestamp.replace(/[^0-9]/g, '')}_${crypto.randomUUID()}`;
    let backupCreated = false;
    try {
      localStorage.setItem(backupKey, JSON.stringify(rows));
      writePlanningBackup(localStorage, wedstrijd, loadedScope, rows, timingConfig, backupKey);
      localStorage.setItem("last_backup", JSON.stringify({ key: backupKey, timestamp, wedstrijd }));
      backupCreated = true;
    } catch (storageError) {
      console.warn('Lokale backup niet beschikbaar:', storageError);
    }
    
    setSaving(true);
    setDbMessage("Opslaan...");

    try {
      const startlijstConfig = {
        dressuurStart: dressuurStarttijd,
        trailStart: trailStarttijd,
        interval: tussenPauze,
        dressuurInterval: tussenPauze, trailInterval, speedInterval,
        speedStart: speedStarttijd, enabledComponents, classComponents, trailMode, classTrailModes, classIntervals, scheduleVersion,
        pauzeMinuten,
        klasseStartTimes,
      };
      validateSchedule(rows, startlijstConfig);
      const savedRows = await saveStartlijst(supabase, wedstrijd, rows.map(row => row.type === 'entry'
        ? { ...row, klasse: normalizeKlasse(row.klasse) } : row), startlijstConfig,
        loadedScope);
      setRows(savedRows);
      setSavedConfigSignature(JSON.stringify(timingConfig));
      try {
        localStorage.setItem(`startlijst_${wedstrijd}`, JSON.stringify(savedRows));
        writePlanningBackup(localStorage, wedstrijd, loadedScope, savedRows, timingConfig);
      } catch (storageError) {
        console.warn('Database opgeslagen; lokale backup niet beschikbaar:', storageError);
      }
      setSavedRowsSignature(getRowsSignature(savedRows));
      setDbMessage(`✅ ${savedRows.filter(r => r.type === 'entry').length} deelnemers en instellingen opgeslagen`);

    } catch (error) {
      console.error('Error saving to database:', error);
      const errorMsg = error?.message || String(error);
      setDbMessage(`❌ Fout bij opslaan naar database: ${errorMsg}`);
      alert(`Fout bij opslaan naar database:\n\n${errorMsg}${backupCreated ? `\n\nLokale backup: ${backupKey}` : ''}`);
    } finally {
      setSaving(false);
    }
  };

  const restorePlanningBackup = () => {
    try {
      const restored = readPlanningBackup(localStorage, wedstrijd, loadedScope, rows);
      const normalized = normalizeSchedule(restored.config);
      setRows(restored.rows);
      setDressuurStarttijd(normalized.dressuurStart); setTrailStarttijd(normalized.trailStart); setSpeedStarttijd(normalized.speedStart);
      setTussenPauze(normalized.dressuurInterval); setTrailInterval(normalized.trailInterval); setSpeedInterval(normalized.speedInterval);
      setEnabledComponents(normalized.enabledComponents); setClassComponents(normalized.classComponents);
      setTrailMode(normalized.trailMode); setClassTrailModes(normalized.classTrailModes); setClassIntervals(normalized.classIntervals);
      setKlasseStartTimes(normalized.klasseStartTimes); setPauzeMinuten(normalized.pauzeMinuten ?? 15); setScheduleVersion(normalized.scheduleVersion ?? null);
      setDbMessage('Lokale planning hersteld. Controleer en klik Opslaan om deze centraal te bewaren. Deelnemersgegevens zijn behouden.');
    } catch (error) { setDbMessage(`Herstellen niet uitgevoerd: ${error.message}`); }
  };

  const wedstrijdNaam = wedstrijden?.find(w => w.id === wedstrijd)?.naam || '';
  const wedstrijdDatum = wedstrijden?.find(w => w.id === wedstrijd)?.datum || '';
  const meta = { 
    wedstrijd, 
    wedstrijdNaam, 
    datum: wedstrijdDatum,
    klasse, 
    rubriek, 
    dressuurStarttijd, 
    trailStarttijd, 
    tussenPauze, 
    pauzeMinuten 
  };

  const makeBatchPDF = async () => {
    try {
      console.log('Starting PDF generation...');
      const calculatedTimes = calculatedTimesForView;

      const wedstrijdInfo = {
        naam: wedstrijdNaam,
        datum: wedstrijdDatum,
        klasse: klasse,
        rubriek: rubriek
      };
      
      console.log('Generating PDF...', { wedstrijdInfo, rowCount: filtered.length });
      console.log('First 3 rows:', filtered.slice(0, 3).map(r => ({ klasse: r.klasse, ruiter: r.ruiter, type: r.type })));
      console.log('Breaks in filtered:', filtered.filter(r => isPlanningBlock(r)).map(r => ({ type: r.type, label: r.label, duration: r.duration })));
      const blob = await generateSimplePDF(
        `Startlijst ${klasse || ""} ${rubriek || ""}`.trim(),
        filtered,
        calculatedTimes,
        wedstrijdInfo
      );
      
      // Verbeterde bestandsnaam
      const safeName = (str) => String(str).replace(/[^a-zA-Z0-9-]/g, '_').replace(/_+/g, '_');
      const datum = wedstrijdDatum || new Date().toISOString().split('T')[0];
      const klasseDeel = klasse ? `_${klasse}` : '';
      const rubriekDeel = rubriek ? `_${rubriek}` : '';
      const filename = `Startlijst_${safeName(wedstrijdNaam)}_${datum}${klasseDeel}${rubriekDeel}.pdf`;
      
      console.log('Downloading PDF...', filename);
      downloadBlob(blob, filename);
      console.log('PDF download complete');
    } catch (error) {
      console.error('PDF generation failed:', error);
      alert('Er is een fout opgetreden bij het genereren van de PDF: ' + error.message);
    }
  };

  // Load deelnemers from database
  const loadDeelnemersFromDB = useCallback(async () => {
    if (!wedstrijd) {
      setDbMessage("Selecteer eerst een wedstrijd");
      return;
    }
    setLoadingFromDB(true);
    setDbMessage("Laden van deelnemers...");
    
    console.log("Loading deelnemers for wedstrijd:", wedstrijd, "klasse:", klasse);
    
    try {
      // Stap 1: Laad wedstrijd config (voor pauzes en instellingen)
      const { data: wedstrijdData, error: wedstrijdError } = await supabase
        .from("wedstrijden")
        .select("startlijst_config")
        .eq("id", wedstrijd)
        .maybeSingle();
      
      if (wedstrijdError) throw wedstrijdError;
      const requestedScope = startlijstScope(normalizeKlasseCode(klasse), rubriek);
      const hasLegacyScope = requestedScope !== startlijstScope('', '') && Boolean(wedstrijdData?.startlijst_config?.startlijstScopes?.[requestedScope]);
      const config = configForScope(wedstrijdData?.startlijst_config, hasLegacyScope ? requestedScope : startlijstScope('', ''));
      setLoadedScope(hasLegacyScope ? requestedScope : startlijstScope('', ''));

      // Herstel instellingen
      setDressuurStarttijd(config.dressuurStart ?? "");
      const normalized = normalizeSchedule(config);
      setTrailStarttijd(normalized.trailStart);
      setTussenPauze(normalized.dressuurInterval);
      setTrailInterval(normalized.trailInterval);
      setSpeedInterval(normalized.speedInterval);
      setSpeedStarttijd(normalized.speedStart);
      setEnabledComponents(normalized.enabledComponents);
      setClassComponents(normalized.classComponents || {});
      setTrailMode(normalized.trailMode);
      setClassTrailModes(normalized.classTrailModes); setClassIntervals(normalized.classIntervals);
      setScheduleVersion(normalized.scheduleVersion ?? null);
      setSavedConfigSignature(JSON.stringify({ dressuurStart: normalized.dressuurStart, trailStart: normalized.trailStart,
        speedStart: normalized.speedStart, dressuurInterval: normalized.dressuurInterval,
        trailInterval: normalized.trailInterval, speedInterval: normalized.speedInterval,
        enabledComponents: normalized.enabledComponents, classComponents: normalized.classComponents || {},
        trailMode: normalized.trailMode, classTrailModes: normalized.classTrailModes, classIntervals: normalized.classIntervals,
        klasseStartTimes: normalized.klasseStartTimes, pauzeMinuten: normalized.pauzeMinuten ?? 15, scheduleVersion: normalized.scheduleVersion ?? null }));
      setPauzeMinuten(config.pauzeMinuten ?? 15);
      setKlasseStartTimes(normalized.klasseStartTimes);
      
      // Stap 2: Laad deelnemers (sorteer op volgorde veld indien aanwezig)
      const baseFilters = (q, includeRubriek = true) => {
        let qq = q.eq("wedstrijd_id", wedstrijd);
        qq = qq.or("deelnemer_status.is.null,deelnemer_status.eq.actief");
        if (hasLegacyScope && includeRubriek && rubriek) {
          const rubriekValue = String(rubriek).trim();
          if (/^algemeen$/i.test(rubriekValue)) {
            qq = qq.or("rubriek.is.null,rubriek.eq.Algemeen,rubriek.eq.");
          } else {
            qq = qq.eq("rubriek", rubriekValue);
          }
        }
        return qq;
      };

      let query = baseFilters(
        supabase
          .from("inschrijvingen")
          .select("id,ruiter,paard,startnummer,klasse,rubriek,wedstrijd_id,volgorde,deelnemer_status,created_at")
      );

      let { data, error } = await query;

      if (error && /column .*rubriek|column .*volgorde|column .*deelnemer_status/i.test(String(error.message || error))) {
        console.warn("Kolom ontbreekt in inschrijvingen, fallback zonder rubriek/volgorde:", error);
        query = baseFilters(
          supabase
            .from("inschrijvingen")
            .select("id,ruiter,paard,startnummer,klasse,wedstrijd_id"),
          false
        );
        ({ data, error } = await query);
      }
      console.log("🔍 DATABASE QUERY RESULT:", { 
        wedstrijd_id: wedstrijd, 
        klasse_filter: klasse,
        dataLength: data?.length, 
        error,
        firstRows: data?.slice(0, 3).map(d => ({ ruiter: d.ruiter, wedstrijd_id: d.wedstrijd_id }))
      });
      
      if (error) {
        console.warn("Database error, trying localStorage:", error);
        throw error;
      }

      // An empty DB result is authoritative: never resurrect cancelled participants from cache.
      const sortedData = sortStartlijst((data || []).filter(row => !hasLegacyScope || matchesStartlijstClass(row, klasse)), config);

      const loadedRows = sortedData.map((r, i) => ({
        id: r.id || `db_${Date.now()}_${i}`,
        type: "entry",
        ruiter: r.ruiter || "",
        paard: r.paard || "",
        startnummer: formatStartnummer(r.startnummer),
        klasse: normalizeKlasse(r.klasse) || "",
        rubriek: r.rubriek || "Algemeen",
        starttijd: "",
        dbId: r.id,
        fromDB: true,
      }));

      // Stap 3: Voeg pauzes weer toe op juiste positie
      let pauses = config.pauses || [];
      // Handle both old array format and new object format (per-klasse pauses)
      if (pauses && typeof pauses === 'object' && !Array.isArray(pauses)) {
        // New format: object with klasse keys
        // Use pauses for selected klasse or __default__
        const klasseKey = klasse || '__default__';
        pauses = pauses[klasseKey] || pauses['__default__'] || [];
      }
      // Ensure pauses is an array
      if (!Array.isArray(pauses)) {
        pauses = [];
      }
      const combined = [...loadedRows];
      
      pauses.forEach(pause => {
        const pauseRow = {
          id: pause.id || `break_${Date.now()}_${Math.random()}`,
          ...pause,
          type: pause.type || 'break',
          label: pause.label || (pause.type === 'walk' ? 'Traillopen' : 'Pauze'),
          duration: Number(pause.duration ?? 15)
        };
        
        // Voeg pauze in op opgeslagen positie
        if (pause.position !== undefined && pause.position <= combined.length) {
          combined.splice(pause.position, 0, pauseRow);
        } else {
          // Fallback: voeg toe aan eind
          combined.push(pauseRow);
        }
      });

      const ordered = config.rowOrder?.length && combined.filter(isPlanningBlock).every(row => config.rowOrder.some(item => item.id === row.id)) ? sortStartlijst(combined, config) : combined;
      setRows(ordered);
      setSavedRowsSignature(getRowsSignature(ordered));
      setDbMessage(`✅ ${loadedRows.length} deelnemers + ${pauses.length} planningsblokken geladen`);
      console.log("Loaded rows with pauses:", combined);
    } catch (e) {
      const errorMsg = e?.message || String(e);
      console.error("Error loading participants:", e);
      setDbMessage(`❌ Laden mislukt: ${errorMsg}. Probeer opnieuw; lokale backups zijn niet geladen.`);
      setRows([]);
      setSavedRowsSignature(getRowsSignature([]));
    } finally {
      setLoadingFromDB(false);
    }
  }, [wedstrijd, klasse, rubriek]);

  // Wis rows ONMIDDELLIJK wanneer wedstrijd verandert (voordat nieuwe data wordt geladen)
  useEffect(() => {
    setRows([]);
    setSavedRowsSignature(getRowsSignature([]));
    setDbMessage(""); // Wis ook oude berichten
  }, [wedstrijd]);

  useEffect(() => {
    if (wedstrijd) {
      loadDeelnemersFromDB();
    }
  }, [wedstrijd, loadDeelnemersFromDB]);

  const timingConfig = useMemo(() => ({ dressuurStart: dressuurStarttijd, trailStart: trailStarttijd,
    speedStart: speedStarttijd, dressuurInterval: tussenPauze, trailInterval, speedInterval,
    enabledComponents, classComponents, trailMode, classTrailModes, classIntervals, klasseStartTimes, pauzeMinuten, scheduleVersion }),
    [dressuurStarttijd, trailStarttijd, speedStarttijd, tussenPauze, trailInterval, speedInterval,
      enabledComponents, classComponents, trailMode, classTrailModes, classIntervals, klasseStartTimes, pauzeMinuten, scheduleVersion]);
  const schedule = useMemo(() => calculateSchedule(rows, timingConfig), [rows, timingConfig]);
  const calculatedTimesForView = schedule.times;
  const pairedClass = klasse => trailModeFor(timingConfig, klasse) === 'combined' && ['trail','speed'].every(key => entryComponents({klasse}, normalizeSchedule(timingConfig)).includes(key));
  const speedClasses = classOrder.filter(klasse => entryComponents({klasse}, normalizeSchedule(timingConfig)).includes('speed'));
  const allSpeedAutomatic = speedClasses.length > 0 && speedClasses.every(pairedClass);
  const summaryStart = key => key === 'speed' && speedClasses.some(pairedClass)
    ? (allSpeedAutomatic ? 'automatisch na Stijltrail' : `${timingConfig.speedStart || '—'} (afzonderlijk); aansluitend automatisch`)
    : timingConfig[`${key}Start`] || '—';

  const entryCount = filtered.filter((r) => r.type === 'entry').length;
  const breakCount = filtered.filter((r) => isPlanningBlock(r)).length;
  const classCount = new Set(
    filtered
      .filter((r) => r.type === 'entry')
      .map((r) => normalizeKlasse(r.klasse) || 'Geen klasse')
  ).size;
  const rowsSignature = useMemo(() => getRowsSignature(rows), [rows]);
  const hasUnsavedChanges = rowsSignature !== savedRowsSignature || JSON.stringify(timingConfig) !== savedConfigSignature;

  const fieldClass = "w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500";
  const cardClass = "bg-white rounded-xl shadow-sm border border-gray-200";
  const primaryBtnClass = "px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors";

  const openFullOverview = () => {
    const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const calculatedTimes = calculatedTimesForView;
    const printRowsHtml = filtered.filter(row=>row.type!=='walk').map(row => {
      const times=calculatedTimes[row.id] || {};
      if(isPlanningBlock(row))return '<tr class="break-row"><td colspan="7">'+html(planningNotice(row,times))+'</td></tr>';
      return '<tr>'+[formatStartnummer(row.startnummer),normalizeKlasse(row.klasse) || '',row.ruiter || '',row.paard || '',times.dressuur || '—',times.trail || '—',times.speed || '—'].map(value=>'<td>'+html(value)+'</td>').join('')+'</tr>';
    }).join('');
    const noticesHtml = walkNotices(filtered,calculatedTimes).map(n=>'<p class="walk-notice">'+html(n.text)+'</p>').join('');

    const htmlContent =
      '<!DOCTYPE html>' +
      '<html>' +
      '<head>' +
      '<title>Startlijst Volledig Overzicht</title>' +
      '<style>' +
      'body { font-family: Arial, sans-serif; margin: 20px; }' +
      'table { width: 100%; border-collapse: collapse; margin-top: 20px; }' +
      'th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }' +
      'th { background-color: #f2f2f2; font-weight: bold; }' +
      '.class-header { background-color: #e3f2fd; font-weight: bold; }' +
      '.break-row { background-color: #fff3e0; font-weight: bold; } .walk-row { background-color: #edf5f5; font-weight: bold; }' +
      '.walk-notice { border:2px solid #102754; padding:12px; font-weight:bold; break-inside:avoid; }' +
      '.dressuur { color: #1976d2; }' +
      '.trail { color: #388e3c; }' +
      '@media print { body { margin: 0; } }' +
      '</style>' +
      '</head>' +
      '<body>' +
      '<h1>Startlijst ' + html(wedstrijdNaam || 'Wedstrijd') + '</h1>' +
      (wedstrijdDatum ? '<p>Datum: '+html(dutchDate(wedstrijdDatum))+'</p>' : '') +
      '<p>Gegenereerd op: ' + dutchTimestamp() + '</p>' +
      '<p>' + COMPONENTS.filter(c => enabledComponents.includes(c.key)).map(c => `${c.label}: ${summaryStart(c.key)} / ${timingConfig[`${c.key}Interval`]} min`).join(' | ') + '</p>' +
      (noticesHtml ? '<section>'+noticesHtml+'</section>' : '') +
      '<table><tr>' + VISUAL_COLUMNS.map(label=>'<th>'+label+'</th>').join('') +
      '</tr>' +
      printRowsHtml +
      '</table>' +
      '<script>' +
      'window.onload = function() { window.print(); };' +
      '</script>' +
      '</body>' +
      '</html>';

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  return (
    <Container className="startlijst-shell" maxWidth="1800px">
      <div className="sl-cozy max-w-7xl mx-auto py-6 space-y-6">
        {/* Header sectie */}
        <div>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Startlijst</h1>
              <p className="text-gray-600 mt-2">
                Beheer deelnemers, volgorde, pauzes en export op een plek.
              </p>
            </div>
            
            {/* Navigation links */}
            <div className="flex gap-2">
              <Link
                to="/deelnemers"
                state={deelnemersLinkState}
                className="px-3 py-2 border border-blue-200 bg-blue-50 text-blue-700 rounded-md hover:bg-blue-100 transition-colors text-sm font-medium"
              >
                Naar deelnemers
              </Link>
            </div>
          </div>
        </div>

        <div className={`${cardClass} px-4 py-3 flex flex-wrap items-center gap-3`}>
          <div className="px-3 py-2 rounded-lg bg-blue-50 text-blue-800 text-sm font-medium">
            {wedstrijd ? `Wedstrijd: ${wedstrijdNaam || 'geselecteerd'}` : 'Geen wedstrijd geselecteerd'}
          </div>
          <div className="px-3 py-2 rounded-lg bg-emerald-50 text-emerald-800 text-sm font-medium">
            {entryCount} deelnemers
          </div>
          <div className="px-3 py-2 rounded-lg bg-amber-50 text-amber-800 text-sm font-medium">
            {breakCount} planningsblokken
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 text-slate-700 text-sm font-medium">
            {classCount} klassen
          </div>
          <div className={`px-3 py-2 rounded-lg text-sm font-medium ${hasUnsavedChanges ? 'bg-orange-50 text-orange-800' : 'bg-emerald-50 text-emerald-800'}`}>
            {hasUnsavedChanges ? 'Niet opgeslagen wijzigingen' : 'Alles opgeslagen'}
          </div>
          {(klasse || rubriek) && (
            <div className="ml-auto flex flex-wrap gap-2">
              {klasse && <span className="px-3 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm">Klasse: {klasse}</span>}
              {rubriek && <span className="px-3 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm">Rubriek: {rubriek}</span>}
            </div>
          )}
        </div>

      {/* Flex layout - links bewerkingstabel, rechts preview */}
      <div className="flex gap-6 items-start startlijst-main-layout">
        {/* Main editing area (links) - nu 65% van de ruimte */}
        <div className="startlijst-editor-col">
        {/* Filters sectie */}
        <div className={`${cardClass} p-6`}>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Filters en zoeken</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                Wedstrijd:
              </label>
              <select
                className={fieldClass}
                value={wedstrijd}
                onChange={(e) => setWedstrijd(e.target.value)}
              >
                <option value="">
                  {loadingWed ? "Laden..." : "— kies wedstrijd —"}
                </option>
                {(wedstrijden || []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.naam}
                    {w.datum ? ` (${w.datum})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                Klasse:
              </label>
              <select
                className={fieldClass}
                value={klasse}
                onChange={(e) => setKlasse(e.target.value)}
              >
                <option value="">Alle klassen</option>
                {KLASSE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                Rubriek:
              </label>
              <select
                className={fieldClass}
                value={rubriek}
                onChange={(e) => setRubriek(e.target.value)}
              >
                <option value="">Alle rubrieken</option>
                {RUBRIEK_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                Zoeken:
              </label>
              <input
                className={fieldClass}
                placeholder="ruiter/paard/startnummer"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Startnummer Configuratie (vereenvoudigd) */}
        <div className={`${cardClass} p-4`}>
          <div className="flex items-center justify-between mb-3 sl-timing-toolbar">
            <div className="flex items-center gap-4 flex-wrap">
              <h2 className="text-lg font-semibold text-gray-900">Starttijden</h2>
              <div className="sl-timing-fields">
                {COMPONENTS.map(({ key, label }) => {
                  const start = { dressuur: dressuurStarttijd, trail: trailStarttijd, speed: speedStarttijd }[key];
                  const setStart = { dressuur: setDressuurStarttijd, trail: setTrailStarttijd, speed: setSpeedStarttijd }[key];
                  const interval = { dressuur: tussenPauze, trail: trailInterval, speed: speedInterval }[key];
                  const setInterval = { dressuur: setTussenPauze, trail: setTrailInterval, speed: setSpeedInterval }[key];
                  return <fieldset key={key}>
                    <label><input type="checkbox" checked={enabledComponents.includes(key)} onChange={e => setEnabledComponents(prev => e.target.checked ? [...prev, key] : prev.filter(c => c !== key))} /> {label}</label>
                    <label>Starttijd <input aria-label={`${label} starttijd`} type="time" value={key === 'speed' && allSpeedAutomatic ? '' : start} disabled={!enabledComponents.includes(key) || (key === 'speed' && allSpeedAutomatic)} onChange={e => { setScheduleVersion(2); setStart(e.target.value); }} /></label>
                    {key === 'speed' && allSpeedAutomatic && <small>Automatisch na Stijltrail per combinatie.</small>}
                    <label>Interval (min) <input aria-label={`${label} interval`} type="number" min="1" step="1" value={interval} disabled={!enabledComponents.includes(key)} onChange={e => { setScheduleVersion(2); setInterval(Number(e.target.value)); }} /></label>
                  </fieldset>;
                })}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                className="px-3 py-1 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
                onClick={() => {
                  const updatedRows = autoAssignStartnumbers(rows);
                  setRows(updatedRows);
                }}
                disabled={!rows.filter(r => r.type === 'entry').length}
              >
                Auto startnummers
              </button>
              
              <button
                className="px-3 py-1 bg-slate-700 text-white rounded-md text-sm hover:bg-slate-800"
                onClick={sortRowsByClass}
                disabled={!rows.filter(r => r.type === 'entry').length}
                title="Sorteer klassen: WE0, WE1, WE2, WE2+, WE3, WE4, Junioren, Young Riders"
              >
                Sorteer klassen
              </button>
            </div>
          </div>
          
          {/* Geavanceerde timing */}
          <div className="border-t pt-3">
            <button
              type="button"
              className="text-sm font-medium text-blue-700 hover:text-blue-800"
              onClick={() => setShowAdvancedTiming((prev) => !prev)}
            >
              {showAdvancedTiming ? 'Verberg geavanceerde timing' : 'Toon geavanceerde timing'}
            </button>

          </div>
        </div>

        {showAdvancedTiming && <div className={`${cardClass} p-4`}>
          <label className="font-medium text-sm">Volgorde trailonderdelen — algemene instelling
            <select aria-label="Algemene trailplanning" value={trailMode} onChange={e => setTrailMode(e.target.value)} className="border rounded p-2 ml-2">
              <option value="separate">Afzonderlijke onderdelen</option>
              <option value="combined">Stijltrail en Speedtrail aansluitend per combinatie</option>
            </select>
          </label>
          <p className="text-sm text-gray-600 mt-2">Bij aansluitend rijden begint Speedtrail na het Stijltrailinterval van dezelfde combinatie. De volgende combinatie volgt na beide intervallen. Klassen zonder Speedtrail reserveren alleen Stijltrail. Afwijkende keuzes per klasse blijven behouden. Een onderbreking in één trailonderdeel kan in deze modus het hele paar verschuiven, zodat beide ritten aansluitend blijven.</p>
        </div>}
        {/* Per-klasse starttijden configuratie */}
        {showAdvancedTiming && classOrder.length > 0 && (
          <div className={`${cardClass} p-4`}>
            <h3 className="text-md font-semibold text-gray-900 mb-3">Geavanceerde timing per klasse</h3>
            <p className="text-sm text-gray-600 mb-3">
              <strong>Automatisch doornummeren:</strong> Vul een starttijd in voor de eerste klasse. Alle klassen erna nummeren automatisch door, 
              tenzij je voor een volgende klasse een nieuwe starttijd invult - dan begint vanaf daar weer een nieuwe reeks.
            </p>
            <p className="text-sm text-gray-500 mb-3">
              Voorbeeld: WE0 start om 09:00, WE1 start automatisch door (bijv. 09:30), maar WE2 kun je instellen op 13:00 (na pauze).
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {classOrder.map((klasse) => (
                <div key={klasse} className="border rounded p-3 bg-gray-50">
                  <div className="font-medium text-sm mb-2 text-gray-700">{klasse}</div>
                  <label className="text-sm">Trailplanning
                    <select aria-label={`${klasse} trailplanning`} value={classTrailModes[klasse] || ''}
                      disabled={!getClass(klasse)?.requiredComponents.includes('Speedtrail')}
                      onChange={e => { const mode=e.target.value; setClassTrailModes(previous => { const next={...previous}; if(mode)next[klasse]=mode;else delete next[klasse];return next; }); }}>
                      <option value="">Volg algemene instelling</option>
                      <option value="separate">Afzonderlijke onderdelen</option>
                      <option value="combined">Aansluitend per combinatie</option>
                    </select>
                  </label>
                  {pairedClass(klasse) && <p className="text-xs text-gray-500">Speedtrailstart wordt automatisch berekend. Een eerder ingevulde tijd blijft bewaard voor afzonderlijke planning.</p>}
                  <div className="sl-timing-fields">
                    {COMPONENTS.filter(c => enabledComponents.includes(c.key) && (!getClass(klasse) || getClass(klasse).requiredComponents.includes(c.label))).map(c => {
                      const selected = classComponents[klasse] || COMPONENTS.map(x => x.key);
                      return <label key={c.key}>
                        <input type="checkbox" checked={selected.includes(c.key)} onChange={e => setClassComponents(prev => ({ ...prev, [klasse]: e.target.checked ? [...selected, c.key] : selected.filter(k => k !== c.key) }))} /> {c.label}
                        <input type="time" aria-label={`${klasse} ${c.label} starttijd`} disabled={!selected.includes(c.key) || (c.key === 'speed' && pairedClass(klasse))} value={c.key === 'speed' && pairedClass(klasse) ? '' : klasseStartTimes[klasse]?.[c.key] || ''}
                          onChange={e => setKlasseStartTimes(prev => ({ ...prev, [klasse]: { ...prev[klasse], [c.key]: e.target.value } }))} />
                        <span>Interval (minuten)</span>
                        <input type="number" min="1" step="1" aria-label={`${klasse} ${c.label} interval`}
                          disabled={!selected.includes(c.key)} placeholder={String({dressuur:tussenPauze,trail:trailInterval,speed:speedInterval}[c.key])}
                          value={classIntervals[klasse]?.[c.key] ?? ''}
                          onChange={e => { const value=e.target.value; setClassIntervals(previous => {
                            const next={...previous}, overrides={...next[klasse]};
                            if(value === '') delete overrides[c.key]; else overrides[c.key]=Number(value);
                            if(Object.keys(overrides).length) next[klasse]=overrides; else delete next[klasse];
                            return next;
                          }); }} />
                        <span className="text-xs text-gray-500">Leeg = algemeen: {{dressuur:tussenPauze,trail:trailInterval,speed:speedInterval}[c.key]} min. Wis de waarde om terug te keren.</span>
                      </label>;
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actieknoppen sectie (vereenvoudigd) */}
        <div className={`${cardClass} p-4`}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Data laden</h2>
            <button type="button" className="px-3 py-1 border rounded text-sm" disabled={!wedstrijd || loadingFromDB} onClick={restorePlanningBackup}>Herstel lokale planning</button>
            
            <div className="flex items-center gap-3">
              <label className="cursor-pointer px-3 py-2 border-2 border-dashed border-gray-300 rounded hover:border-blue-400 hover:bg-blue-50 transition-colors text-sm">
                CSV upload
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={onCSV}
                />
              </label>

              <button
                className="px-3 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors text-sm"
                onClick={loadDeelnemersFromDB}
                disabled={!wedstrijd || loadingFromDB}
              >
                {loadingFromDB ? "Laden..." : "Laden uit database"}
              </button>
              
              <button
                className="px-3 py-2 border border-red-300 text-red-700 bg-red-50 rounded-md hover:bg-red-100 transition-colors text-sm"
                onClick={() => {
                  // Toon alle startlijst-gerelateerde localStorage keys
                  const keys = Object.keys(localStorage).filter(k => k.includes('startlijst') || k.includes('wp_'));
                  console.log('LocalStorage keys gevonden:', keys);
                  
                  if (keys.length === 0) {
                    alert('Geen startlijst cache gevonden');
                    return;
                  }
                  
                  const msg = `Gevonden cache keys:\n${keys.join('\n')}\n\nAlles wissen?`;
                  if (confirm(msg)) {
                    keys.forEach(k => localStorage.removeItem(k));
                    setRows([]);
                    setDbMessage('🗑️ Cache gewist - klik "DB Laden" om opnieuw te laden');
                  }
                }}
                title="Debug: wis alle lokale cache"
              >
                Cache wissen
              </button>
            </div>
          </div>
        </div>

          {schedule.conflicts.length > 0 && <div role="alert" className="sl-overlap-warning">
            <strong>Controleer de planning</strong><p>De controle gebruikt het startinterval als tijdsduur.</p>
            <ul>{schedule.conflicts.map(conflict => <li key={conflict.id}>
              {conflict.message}
              {conflict.corrections?.length > 0 && <button type="button" className="sl-correct-start"
                onClick={() => {
                  setKlasseStartTimes(prev => {
                    const next = { ...prev };
                    for (const correction of conflict.corrections) {
                      const key = Object.keys(prev).find(k => (normalizeClass(k) || k) === (normalizeClass(correction.klasse) || correction.klasse)) || correction.klasse;
                      next[key] = { ...next[key], [correction.component]: correction.value };
                    }
                    return next;
                  });
                  setDbMessage('Klassestarttijd aangepast. Klik op Opslaan om de wijziging te bewaren.');
                }}>
                Corrigeer klassestart {conflict.klasse}: {conflict.corrections.map(c => `${COMPONENTS.find(x => x.key === c.component).label} ${c.value}`).join(', ')}
              </button>}
            </li>)}</ul>
          </div>}
          {schedule.information.length > 0 && <div role="status" className="sl-planning-information">
            <strong>Informatie over de planning</strong>
            <ul>{schedule.information.map(message => <li key={message}>{message}</li>)}</ul>
          </div>}
          {dbMessage && (
            <div className="mb-6">
              <div
                className={`p-4 rounded-lg border ${
                  dbMessage.includes("Fout")
                    ? "bg-red-50 border-red-200 text-red-800"
                    : dbMessage.includes("✅")
                    ? "bg-green-50 border-green-200 text-green-800"
                    : "bg-blue-50 border-blue-200 text-blue-800"
                }`}
              >
                <p className="font-medium">{dbMessage}</p>
              </div>
            </div>
          )}

          {/* Geen deelnemers gevonden helper */}
          {wedstrijd && rows.length === 0 && (
            <div className="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-6">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                    <span className="text-blue-600 text-lg">ℹ️</span>
                  </div>
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-medium text-blue-900 mb-2">
                    Geen deelnemers gevonden
                  </h3>
                  <p className="text-blue-700 mb-4">
                    Er zijn geen deelnemers gevonden voor deze wedstrijd. Je kunt:
                  </p>
                  <div className="flex gap-3 flex-wrap">
                    <button
                      className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-sm font-medium"
                      onClick={copyFromOtherWedstrijd}
                    >
                      Kopieer van andere wedstrijd
                    </button>
                    <button
                      className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors text-sm font-medium"
                      onClick={() => addEmptyRow(setRows, klasse)}
                    >
                      Nieuwe deelnemer
                    </button>
                    <button
                      className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 transition-colors text-sm font-medium"
                      onClick={showManualRecoveryForm}
                    >
                      Bulk import
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className={`${cardClass} p-4`}>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Planningsblokken</h2>
            <button type="button" className="sl-walk-button" onClick={addWalk}>Traillopen toevoegen</button>
            <p className="text-sm text-gray-600">Stel na toevoegen de onderdelen, klassen en positie in. Je kunt blokken ook verslepen.</p>
            <div className="flex items-end gap-3 flex-wrap">
              <div className="flex flex-col">
                <label className="text-sm text-gray-600 mb-1">Pauze titel</label>
                <input
                  className="border rounded px-2 py-1"
                  placeholder="Bijv. Koffiepauze"
                  value={pauseLabel}
                  onChange={(e) => setPauseLabel(e.target.value)}
                />
              </div>
              <div className="flex flex-col">
                <label className="text-sm text-gray-600 mb-1">Minuten</label>
                <input
                  className="border rounded px-2 py-1 w-24"
                  type="number"
                  min={1}
                  value={pauseMin}
                  onChange={(e) => setPauseMin(e.target.value)}
                />
              </div>
              <button
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-md font-medium transition-colors"
                onClick={addPauseAtEnd}
              >
                Pauze toevoegen
              </button>
            </div>
          </div>

          {walkNotices(filtered,calculatedTimesForView).length > 0 && <section className="sl-walk-notices" aria-label="Traillopen informatie">
            {walkNotices(filtered,calculatedTimesForView).map(n=><p key={n.id}>{n.text}</p>)}
          </section>}
          {/* Eenvoudige bewerkingstabel - alle deelnemers op volgorde */}
          <div className={cardClass}>
            <div className="px-6 py-4 border-b border-gray-200 bg-gray-50/60 rounded-t-xl">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Startlijst Bewerken</h2>
                  <p className="text-xs text-gray-500 mt-1">Duidelijke tabelweergave met kleurcodes per klasse en pauzes.</p>
                </div>
                <div className="text-sm text-gray-600">
                  {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
                </div>
              </div>
            </div>

            <div className="px-6 py-3 border-b border-gray-100 bg-white">
              <div className="flex flex-wrap gap-2 text-xs text-gray-700">
                <span className="px-2 py-1 rounded bg-blue-100 text-blue-800">WE0/WE1</span>
                <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800">WE2/WE2+</span>
                <span className="px-2 py-1 rounded bg-violet-100 text-violet-800">WE3/WE4</span>
                <span className="px-2 py-1 rounded bg-rose-100 text-rose-800">Junior/YR</span>
                <span className="px-2 py-1 rounded bg-amber-100 text-amber-800">Pauze</span><span className="sl-walk-row px-2 py-1 rounded">Traillopen</span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-b-xl">
              <table className="min-w-full">
                <thead className="bg-gray-50 sticky top-0 z-20">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Startnr</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Klasse</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ruiter</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Paard</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Dressuur</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stijltrail</th>
                    <th className="px-4 py-3">Speedtrail</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Rubriek</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Acties</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {(() => {
                    // Gebruik filtered rows in huidige volgorde (geen extra sorting)
                    // De volgorde wordt nu bepaald door moveClassUp/Down functies
                    let currentKlasse = null;
                    const klasseItemNumbers = new Map();
                    const seenKlasses = new Set(); // Track which class headers we've shown
                    return filtered.map((row, index) => {
                      // Ensure every row has a valid ID
                      if (!row.id) {
                        row.id = `row_${Date.now()}_${index}`;
                      }
                      // Check if we need a class header
                      const rowKlasse = isPlanningBlock(row) ? blockTitle(row) : (normalizeKlasse(row.klasse) || 'Geen klasse');
                      const showClassHeader = rowKlasse !== currentKlasse;
                      const isFirstHeaderForClass = !seenKlasses.has(rowKlasse);
                      
                      if (showClassHeader) {
                        currentKlasse = rowKlasse;
                        seenKlasses.add(rowKlasse);
                      }
                      
                      if (!isPlanningBlock(row)) {
                        klasseItemNumbers.set(rowKlasse, (klasseItemNumbers.get(rowKlasse) || 0) + 1);
                      }

                      const times = calculatedTimesForView[row.id || index] || {};

                      return (
                        <React.Fragment key={`${row.id || index}-${rowKlasse}`}>
                          {showClassHeader && (
                            <tr className={`${!isPlanningBlock(row) ? 'bg-slate-100' : 'bg-amber-100'} transition-colors`}>
                              <td colSpan="10" className="px-4 py-2 text-sm font-semibold text-slate-800 border-b border-slate-200">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    {isPlanningBlock(row) ?
                                      blockTitle(row) :
                                      `Klasse ${rowKlasse} ${!isPlanningBlock(row) ? `(startnrs vanaf ${getStartnummerBase(rowKlasse).toString().padStart(3, '0')})` : ''}`
                                    }
                                  </div>
                                  {!isPlanningBlock(row) && isFirstHeaderForClass && (
                                    <div className="flex gap-1">
                                      <button
                                        onClick={() => moveClassUp(rowKlasse)}
                                        className="px-2 py-1 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
                                        title="Verplaats klasse naar boven"
                                      >
                                        ▲
                                      </button>
                                      <button
                                        onClick={() => moveClassDown(rowKlasse)}
                                        className="px-2 py-1 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
                                        title="Verplaats klasse naar beneden"
                                      >
                                        ▼
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}                          <tr 
                            className={`hover:bg-gray-50 ${row.type === 'walk' ? 'sl-walk-row' : isPlanningBlock(row) ? 'bg-amber-50' : ''} cursor-move transition-colors`}
                            draggable={true}
                            onDragStart={(e) => {
                              console.log('Drag start on element:', e.target.tagName);
                              handleDragStart(e, row);
                            }}
                            onDragEnd={handleDragEnd}
                            onDragOver={(e) => {
                              e.preventDefault(); // Critical for drop to work
                              handleDragOver(e);
                            }}
                            onDragLeave={handleDragLeave}
                            onDrop={(e) => handleDrop(e, row)}
                            title="Sleep om rij te verplaatsen"
                          >
                            <td className="px-4 py-4 text-sm text-gray-600">
                              <div className="flex items-center gap-2">
                                <span className="cursor-move text-gray-400 hover:text-gray-600" title="Sleep hier om rij te verplaatsen">
                                  ⋮⋮
                                </span>
                                {isPlanningBlock(row) ? '—' : klasseItemNumbers.get(rowKlasse)}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              {isPlanningBlock(row) ? (
                                <span className="text-gray-400">—</span>
                              ) : (
                                <span className="text-sm font-mono text-gray-700">{row.startnummer || '—'}</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {isPlanningBlock(row) ? (
                                <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs font-medium">
                                  {blockTitle(row)} · {blockClasses(row)}
                                </span>
                              ) : (
                                <span className="px-2 py-1 text-xs font-medium rounded bg-slate-100 text-slate-800">
                                  {normalizeKlasse(row.klasse) || 'Geen klasse'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {isPlanningBlock(row) ? (
                                <input
                                  className="border rounded px-2 py-1 text-sm font-medium"
                                  value={row.label || ""}
                                  placeholder={blockTitle(row)}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setRows((prev) => {
                                      const next = prev.slice();
                                      const realIndex = rows.indexOf(row);
                                      if (realIndex >= 0) {
                                        next[realIndex] = { ...next[realIndex], label: val };
                                      }
                                      return next;
                                    });
                                  }}
                                />
                              ) : (
                                <span className="text-sm text-gray-800">{row.ruiter || '—'}</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {isPlanningBlock(row) ? (
                                <div className="flex items-center space-x-1">
                                  <input
                                    className="border rounded px-1 py-1 w-12 text-xs"
                                    type="number"
                                    value={row.duration || ""}
                                    placeholder="15"
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setRows((prev) => {
                                        const next = prev.slice();
                                        const realIndex = rows.indexOf(row);
                                        if (realIndex >= 0) {
                                          next[realIndex] = { ...next[realIndex], duration: Number(val) || 0 };
                                        }
                                        return next;
                                      });
                                    }}
                                  />
                                  <span className="text-xs text-gray-500">min</span>
                                </div>
                              ) : (
                                <span className="text-sm text-gray-800">{row.paard || '—'}</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <div className="text-sm font-mono text-blue-600">
                                {isPlanningBlock(row)
                                  ? formatBreakWindow(times.dressuur, times.dressuurEnd)
                                  : (times.dressuur || '--:--')}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <div className="text-sm font-mono text-green-600">
                                {isPlanningBlock(row)
                                  ? formatBreakWindow(times.trail, times.trailEnd)
                                  : (times.trail || '--:--')}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <div className="text-sm font-mono text-purple-600">
                                {isPlanningBlock(row)
                                  ? formatBreakWindow(times.speed, times.speedEnd)
                                  : (times.speed || '--:--')}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              {isPlanningBlock(row) ? (
                                <span className="text-gray-400">—</span>
                              ) : (
                                <span className="text-sm text-gray-700">{row.rubriek || 'Algemeen'}</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {isPlanningBlock(row) && blockEditor(row)}
                              <div className="flex items-center space-x-1">
                                {isPlanningBlock(row) ? (
                                  <button
                                    className="px-2 py-1 text-xs border rounded hover:bg-red-50 text-red-600"
                                    onClick={() => {
                                      const realIndex = rows.indexOf(row);
                                      if (realIndex >= 0) {
                                        setRows((prev) => prev.filter((_, i) => i !== realIndex));
                                      }
                                    }}
                                    title="Verwijderen"
                                  >
                                    🗑️
                                  </button>
                                ) : (
                                  <Link
                                    to="/deelnemers"
                                    state={deelnemersLinkState}
                                    className="px-2 py-1 text-xs border rounded hover:bg-blue-50 text-blue-700"
                                    title="Afmelden of heractiveren via Deelnemers; de inschrijving blijft bewaard"
                                  >
                                    Beheer
                                  </Link>
                                )}
                                {row.fromDB && (
                                  <span
                                    className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded font-medium"
                                    title="Deze deelnemer is geladen vanuit de database"
                                  >
                                    Uit database
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>

            <div className="sl-mobile-list">
              {filtered.map((row, index) => {
                const times = calculatedTimesForView[row.id || index] || {};
                const rowKlasse = isPlanningBlock(row) ? blockTitle(row) : (normalizeKlasse(row.klasse) || 'Geen klasse');
                return (
                  <article key={`mobile-${row.id || index}`} className={`sl-mobile-card ${row.type === 'walk' ? 'sl-walk-row' : ''}`}>
                    <div className="sl-mobile-head">
                      <div>
                        <div className="text-sm font-semibold text-gray-900">
                          {isPlanningBlock(row) ? blockDescription(row) : (row.ruiter || 'Onbekende ruiter')}
                        </div>
                        <div className="text-xs text-gray-600">
                          {isPlanningBlock(row) ? blockClasses(row) : (row.paard || 'Onbekend paard')}
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded ${isPlanningBlock(row) ? 'bg-yellow-100 text-yellow-800' : 'bg-slate-100 text-slate-800'}`}>
                        {rowKlasse}
                      </span>
                    </div>

                    <div className="sl-mobile-grid">
                      <div>
                        <div className="sl-mobile-label">Dressuur</div>
                        <div className="text-sm font-mono text-blue-700">
                          {isPlanningBlock(row)
                            ? formatBreakWindow(times.dressuur, times.dressuurEnd)
                            : (times.dressuur || '--:--')}
                        </div>
                      </div>
                      <div>
                        <div className="sl-mobile-label">Stijltrail</div>
                        <div className="text-sm font-mono text-green-700">
                          {isPlanningBlock(row)
                            ? formatBreakWindow(times.trail, times.trailEnd)
                            : (times.trail || '--:--')}
                        </div>
                      </div>
                      <div>
                        <div className="sl-mobile-label">Speedtrail</div>
                        <div className="text-sm font-mono text-green-700">
                          {isPlanningBlock(row)
                            ? formatBreakWindow(times.speed, times.speedEnd)
                            : (times.speed || '--:--')}
                        </div>
                      </div>
                      <div>
                        <div className="sl-mobile-label">Startnr</div>
                        <div className="text-sm font-mono text-gray-700">{isPlanningBlock(row) ? '—' : (row.startnummer || '—')}</div>
                      </div>
                      <div>
                        <div className="sl-mobile-label">Rubriek</div>
                        <div className="text-sm text-gray-700">{isPlanningBlock(row) ? '—' : (row.rubriek || 'Algemeen')}</div>
                      </div>
                    </div>

                    {isPlanningBlock(row) ? (
                      <div className="sl-mobile-break-edit">
                        {blockEditor(row)}
                        <input
                          className="border rounded px-2 py-1 text-sm"
                          value={row.label || ''}
                          placeholder={blockTitle(row)}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRows((prev) => {
                              const next = prev.slice();
                              const realIndex = rows.indexOf(row);
                              if (realIndex >= 0) {
                                next[realIndex] = { ...next[realIndex], label: val };
                              }
                              return next;
                            });
                          }}
                        />
                        <div className="sl-mobile-break-row">
                          <input
                            className="border rounded px-2 py-1 w-20 text-sm"
                            type="number"
                            value={row.duration || ''}
                            placeholder="15"
                            onChange={(e) => {
                              const val = e.target.value;
                              setRows((prev) => {
                                const next = prev.slice();
                                const realIndex = rows.indexOf(row);
                                if (realIndex >= 0) {
                                  next[realIndex] = { ...next[realIndex], duration: Number(val) || 0 };
                                }
                                return next;
                              });
                            }}
                          />
                          <button
                            className="px-3 py-1 text-xs border rounded hover:bg-red-50 text-red-600"
                            onClick={() => {
                              const realIndex = rows.indexOf(row);
                              if (realIndex >= 0) {
                                setRows((prev) => prev.filter((_, i) => i !== realIndex));
                              }
                            }}
                          >
                            Verwijder
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="sl-mobile-actions">
                        <Link
                          to="/deelnemers"
                          state={deelnemersLinkState}
                          className="px-2 py-1 text-xs border rounded hover:bg-blue-50 text-blue-700"
                          title="Afmelden of heractiveren via Deelnemers; de inschrijving blijft bewaard"
                        >
                          Beheer
                        </Link>
                        {row.fromDB && (
                          <span className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded font-medium">
                            Uit database
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Lege staat */}
            {filtered.length === 0 && (
              <div className="p-12 text-center text-gray-500">
                <div className="text-4xl mb-4">🏇</div>
                <p className="text-lg mb-2">Geen deelnemers om te tonen</p>
                <p className="text-sm mb-4">Selecteer een wedstrijd en laad deelnemers</p>
              </div>
            )}
          </div>

          <div className={`mt-6 ${cardClass} p-4`}>
            <div className="flex items-center justify-between gap-4 flex-wrap mb-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Acties</h2>
                <p className="text-sm text-gray-500">Bewerken, exporteren en opslaan.</p>
              </div>
              <div className="flex gap-3 flex-wrap">
                <Link
                  to="/deelnemers"
                  state={deelnemersLinkState}
                  className={primaryBtnClass}
                >
                  Naar Deelnemersbeheer
                </Link>
                <button
                  className="px-4 py-2 bg-amber-600 text-white rounded-md hover:bg-amber-700 transition-colors"
                  onClick={() => addBreak(setRows)}
                >
                  + Pauze
                </button>
              </div>
              
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  className="px-4 py-2 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
                  onClick={() => {
                    exportToExcel(filtered, meta, calculatedTimesForView);
                  }}
                  disabled={!filtered.length}
                >
                  Excel export
                </button>
                <button className="px-4 py-2 border rounded-md" onClick={() => downloadBlob(new Blob([exportCSV(filtered, calculatedTimesForView)], { type: 'text/csv;charset=utf-8' }), 'startlijst.csv')}>CSV export</button>

                <button
                  className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
                  onClick={async () => {
                    try {
                      await exportToImage(filtered, meta, calculatedTimesForView);
                    } catch (e) {
                      alert('Fout bij afbeelding export: ' + (e?.message || String(e)));
                    }
                  }}
                  disabled={!filtered.length}
                >
                  Afbeelding export
                </button>
                
                <button
                  className={`px-4 py-2 rounded text-white font-medium ${saving ? 'bg-gray-400' : 'bg-blue-600 hover:bg-blue-700'}`}
                  onClick={saveList}
                  disabled={saving || loadingFromDB || !wedstrijd}
                  title={!wedstrijd ? "Selecteer eerst een wedstrijd" : "Sla wijzigingen op naar database"}
                >
                  {saving ? 'Bezig...' : 'Opslaan'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="startlijst-side-col">
          <div className="sticky top-4 space-y-4">
            <div className={`${cardClass} p-4`}>
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Overzicht</h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                  <div className="text-xs uppercase tracking-wide text-blue-600">Deelnemers</div>
                  <div className="mt-1 text-xl font-bold text-blue-800">{entryCount}</div>
                </div>
                <div className="p-3 bg-amber-50 rounded-lg border border-amber-100">
                  <div className="text-xs uppercase tracking-wide text-amber-600">Planningsblokken</div>
                  <div className="mt-1 text-xl font-bold text-amber-800">{breakCount}</div>
                </div>
              </div>

              {(() => {
                const klassen = {};
                filtered.filter((r) => r.type === 'entry').forEach((r) => {
                  const kl = normalizeKlasse(r.klasse) || 'Geen klasse';
                  klassen[kl] = (klassen[kl] || 0) + 1;
                });

                if (Object.keys(klassen).length === 0) return null;

                return (
                  <div className="border-t pt-3 mt-3">
                    <div className="text-sm font-medium text-gray-700 mb-2">Per klasse</div>
                    <div className="space-y-1">
                      {Object.entries(klassen)
                        .sort(([a], [b]) => a.localeCompare(b))
                        .map(([klasseNaam, count]) => (
                          <div key={klasseNaam} className="flex justify-between items-center text-sm">
                            <span className="text-gray-600">{klasseNaam}:</span>
                            <span className="font-medium">{count}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                );
              })()}

              {wedstrijd && (
                <div className="border-t pt-3 mt-3 text-xs text-gray-500">
                  <div>Wedstrijd: {wedstrijden?.find((w) => w.id === wedstrijd)?.naam || wedstrijd}</div>
                  {klasse && <div>Filter klasse: {klasse}</div>}
                  {rubriek && <div>Rubriek: {rubriek}</div>}
                </div>
              )}

              <div className="border-t pt-3 mt-3 text-xs text-gray-500 space-y-1">
                {COMPONENTS.filter(c => enabledComponents.includes(c.key)).map(c => <div key={c.key}>
                  {c.label}: <span className="font-mono">{summaryStart(c.key)}</span> · {timingConfig[`${c.key}Interval`]} minuten
                </div>)}
              </div>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
              <h4 className="font-medium text-gray-700 mb-3">Snelle acties</h4>
              <div className="space-y-2">
                <button
                  className="w-full px-3 py-2 text-sm bg-white border rounded hover:bg-gray-50 text-left"
                  onClick={makeBatchPDF}
                  disabled={!filtered.length}
                >
                  Download PDF
                </button>
                <button
                  className="w-full px-3 py-2 text-sm bg-white border rounded hover:bg-gray-50 text-left"
                  onClick={openFullOverview}
                  disabled={!filtered.length}
                >
                  Volledig overzicht
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
    </Container>
  );
}
