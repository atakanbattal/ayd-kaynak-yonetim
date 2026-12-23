import { downloadReport } from '@/lib/reportWorkbook';
import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { sanitizeReportData } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Printer, Download } from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';

const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

const waitForAnimationFrames = async (count = 2) => {
  for (let index = 0; index < count; index += 1) {
    await new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
  }
};

const waitForImages = async (root = document) => {
  const images = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    images.map((image) => {
      if (image.complete) return Promise.resolve();
      return new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
    })
  );
};

const waitForCharts = async (root = document, timeoutMs = 4000) => {
  const startTime = performance.now();

  while (performance.now() - startTime < timeoutMs) {
    const chartContainers = Array.from(root.querySelectorAll('.recharts-responsive-container'));

    if (chartContainers.length === 0) {
      return;
    }

    const allChartsReady = chartContainers.every((container) => {
      const containerRect = container.getBoundingClientRect();
      const svgElement = container.querySelector('svg');
      return containerRect.width > 0 && containerRect.height > 0 && svgElement;
    });

    if (allChartsReady) {
      return;
    }

    await waitForAnimationFrames(1);
  }
};

const waitForPrintAssets = async (root = document) => {
  await waitForAnimationFrames(2);

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch (error) {
      console.warn('Print fonts readiness check failed:', error);
    }
  }

  await waitForImages(root);
  await waitForAnimationFrames(2);
  await waitForCharts(root);
  await sleep(150);
};

// Kurumsal Renkler
const COLORS = {
  primary: '#0B2C5F',      // Koyu Mavi (Logo rengi)
  secondary: '#1e40af',    // Mavi
  accent: '#FFC107',       // Sarı/Altın
  text: '#1f2937',
  muted: '#64748b',
  border: '#e5e7eb',
  background: '#f8fafc'
};

// AYD Logo - Public klasöründen PNG/JPG olarak yüklenir
const AydLogo = ({ height = 50 }) => {
  return (
    <img 
      src="/logo.png" 
      alt="AYD Kaynak Teknolojileri" 
      style={{ 
        height: `${height}px`, 
        width: 'auto',
        display: 'block',
        objectFit: 'contain'
      }}
      onError={(e) => {
        // PNG bulunamazsa JPG dene
        if (e.target.src.endsWith('.png')) {
          e.target.src = '/logo.jpg';
        } else {
          e.target.style.display = 'none';
        }
      }}
    />
  );
};

// Standart Rapor Header Bileşeni
const ReportHeader = ({ title, subtitle, date, reportId }) => {
  const today = date || new Date().toLocaleDateString('tr-TR');
  const now = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  
  return (
    <header style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderBottom: `3px solid ${COLORS.primary}`,
      paddingBottom: '12px',
      marginBottom: '16px'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <AydLogo height={50} />
        <div>
          <h1 style={{ fontSize: '14pt', fontWeight: '700', color: COLORS.primary, margin: '0' }}>AYD Kaynak Teknolojileri</h1>
          <p style={{ fontSize: '8pt', color: COLORS.muted, margin: '2px 0 0 0', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Yönetim Sistemi</p>
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <h2 style={{ fontSize: '11pt', fontWeight: '600', color: COLORS.primary, margin: '0 0 4px 0' }}>{title}</h2>
        {subtitle && <p style={{ fontSize: '9pt', color: COLORS.text, margin: '0 0 2px 0' }}>{subtitle}</p>}
        {reportId && <p style={{ fontSize: '7pt', color: COLORS.muted, margin: '0 0 2px 0', fontFamily: 'monospace' }}>{reportId}</p>}
        <p style={{ fontSize: '8pt', color: COLORS.muted, margin: '0' }}>{today} {now}</p>
      </div>
    </header>
  );
};

// Standart Sayfa Footer Bileşeni
const ReportFooter = ({ moduleName }) => {
  const today = new Date().toLocaleDateString('tr-TR');
  const now = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  
  return (
    <footer style={{
      marginTop: 'auto',
      paddingTop: '12px',
      borderTop: `1px solid ${COLORS.border}`,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      fontSize: '7pt',
      color: COLORS.muted
    }}>
      <span>AYD Kaynak Teknolojileri - {moduleName || 'Yönetim Sistemi'}</span>
      <span>Yazdırılma: {today} {now}</span>
      <span>© {new Date().getFullYear()}</span>
    </footer>
  );
};

// Standart İmza Alanı Bileşeni
const SignatureSection = ({ fields }) => {
  if (!fields || fields.length === 0) return null;
  
  return (
    <section style={{ 
      marginTop: '24px', 
      paddingTop: '16px', 
      borderTop: `1px solid ${COLORS.border}`,
      breakInside: 'avoid'
    }}>
      <h2 style={{ 
        fontSize: '9pt', 
        fontWeight: '700', 
        color: COLORS.muted, 
        textAlign: 'center', 
        margin: '0 0 24px 0', 
        textTransform: 'uppercase', 
        letterSpacing: '0.1em' 
      }}>İmza ve Onay</h2>
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: `repeat(${fields.length}, 1fr)`, 
        gap: '32px' 
      }}>
        {fields.map((field, index) => (
          <div key={index} style={{ textAlign: 'center' }}>
            <p style={{ 
              fontSize: '8pt', 
              fontWeight: '600', 
              color: COLORS.muted, 
              textTransform: 'uppercase', 
              margin: '0 0 40px 0' 
            }}>{field.title}</p>
            <div style={{ 
              borderTop: `1px solid ${COLORS.text}`, 
              margin: '0 20px', 
              paddingTop: '8px' 
            }}>
              <p style={{ fontSize: '9pt', fontWeight: '600', color: COLORS.text, margin: '0 0 2px 0' }}>{field.name || '.............................'}</p>
              <p style={{ fontSize: '8pt', color: COLORS.muted, margin: '0' }}>{field.role || ' '}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

const CertificatePrintLayout = ({ certificateData }) => {
  return (
    <div className="print-container certificate-layout bg-white text-[#0B2C5F] font-sans flex flex-col relative overflow-hidden" style={{ width: '297mm', height: '210mm', maxHeight: '210mm', padding: '8mm 20mm', boxSizing: 'border-box' }}>
      {/* Decorative Elements - Larger */}
      <div className="absolute top-0 left-0 bg-[#FFC107] opacity-90" style={{ width: '200px', height: '200px', clipPath: 'polygon(0 0, 100% 0, 0 40%)' }}></div>
      <div className="absolute bottom-0 right-0 bg-[#FFC107] opacity-90" style={{ width: '200px', height: '200px', clipPath: 'polygon(100% 100%, 0 100%, 100% 60%)' }}></div>

      <div className="absolute bg-[#4A90E2] rounded-full opacity-80" style={{ top: '-60px', right: '-60px', width: '220px', height: '220px' }}></div>
      <div className="absolute bg-[#357ABD] rounded-full opacity-70" style={{ top: '-30px', right: '-90px', width: '220px', height: '220px' }}></div>

      <div className="absolute bg-[#4A90E2] rounded-full opacity-80" style={{ bottom: '-60px', left: '-60px', width: '220px', height: '220px' }}></div>
      <div className="absolute bg-[#357ABD] rounded-full opacity-70" style={{ bottom: '-30px', left: '-90px', width: '220px', height: '220px' }}></div>

      {/* Main Content - Full page spread */}
      <div className="relative z-10 text-center w-full h-full flex flex-col items-center justify-between" style={{ padding: '0' }}>
        {/* Top Section: Logo */}
        <div>
          <AydLogo />
        </div>

        {/* Middle Section: Title, Name, Description */}
        <div className="flex flex-col items-center" style={{ flex: 1, justifyContent: 'center', width: '100%' }}>
          {/* Title */}
          <h1 style={{ fontFamily: "'Arial Black', sans-serif", fontSize: '42px', fontWeight: 800, letterSpacing: '6px', margin: '0 0 15px 0', color: '#0B2C5F' }}>
            BAŞARI SERTİFİKASI
          </h1>

          {/* Subtitle */}
          <p style={{ fontFamily: "'Georgia', serif", fontSize: '20px', color: '#555', margin: '0 0 10px 0' }}>
            Bu sertifika,
          </p>

          {/* Name */}
          <p style={{ fontFamily: "'Great Vibes', cursive", fontSize: '64px', margin: '0 0 25px 0', color: '#0B2C5F', lineHeight: '1.2' }}>
            {certificateData.participantName}
          </p>

          {/* Description */}
          <div style={{ fontFamily: "'Georgia', serif", fontSize: '17px', color: '#333', lineHeight: '1.8', maxWidth: '850px', textAlign: 'center' }}>
            <p style={{ margin: '0 0 12px 0' }}>
              "<span style={{ fontWeight: 'bold' }}>{certificateData.trainingName}</span>" programına katılarak gerekli tüm bilgi, beceri ve yeterlilikleri başarıyla göstermiştir.
            </p>
            <p style={{ margin: '0 0 12px 0' }}>
              Görevine olan özverisi, öğrenmeye olan isteği ve gelişime açık yaklaşımıyla bu eğitimi başarıyla tamamlamış, kurumumuzun kalite ve mükemmeliyet hedeflerine değerli katkılarda bulunmuştur.
            </p>
            <p style={{ margin: '0' }}>
              Bu belge, göstermiş olduğu gayret ve başarıyı onurlandırmak amacıyla kendisine verilmiştir.
            </p>
          </div>
        </div>

        {/* Bottom Section: Signatures */}
        <div className="w-full">
          <div style={{ display: 'flex', justifyContent: 'center', gap: '180px' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '200px', borderTop: '3px solid #555', margin: '0 auto 10px auto' }}></div>
              <p style={{ fontWeight: 'bold', fontSize: '18px', margin: '0 0 5px 0', color: '#0B2C5F' }}>{certificateData.trainerName || 'Eğitmen'}</p>
              <p style={{ color: '#666', fontSize: '15px', margin: '0' }}>Eğitmen</p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '200px', borderTop: '3px solid #555', margin: '0 auto 10px auto' }}></div>
              <p style={{ fontWeight: 'bold', fontSize: '18px', margin: '0 0 5px 0', color: '#0B2C5F' }}>Eren KAYA</p>
              <p style={{ color: '#666', fontSize: '15px', margin: '0' }}>Sac Salıncak Fabrika Müdürü</p>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: '15px', fontSize: '14px', color: '#777' }}>
            Tarih: {certificateData.issueDate} | Sertifika No: {certificateData.certificateNumber}
          </div>
        </div>
      </div>
    </div>
  );
}

const WPSPrintLayout = ({ wpsData }) => {
  const signatureFields = [
    { title: 'Hazırlayan', name: 'Tuğçe MAVİ BATTAL', role: 'Kaynak Mühendisi' },
    { title: 'Kontrol Eden', name: '', role: '' },
    { title: 'Onaylayan', name: '', role: 'Kalite Müdürü' }
  ];

  const getPartInfo = (part, isPipe) => {
    if (!part) return { material: '', thickness: '' };
    const material = part.material_type || 'N/A';
    const thickness = isPipe ? `${part.pipe_wt || 'N/A'} mm (Ø${part.pipe_od || 'N/A'})` : `${part.thickness || 'N/A'} mm`;
    return { material, thickness };
  };

  const { isPart1Pipe, isPart2Pipe } = (() => {
    switch (wpsData.joint_type) {
      case 'Plaka/Plaka': return { isPart1Pipe: false, isPart2Pipe: false };
      case 'Boru/Plaka': return { isPart1Pipe: true, isPart2Pipe: false };
      case 'Boru/Boru': return { isPart1Pipe: true, isPart2Pipe: true };
      default: return { isPart1Pipe: false, isPart2Pipe: false };
    }
  })();

  const part1Info = getPartInfo(wpsData.part1, isPart1Pipe);
  const part2Info = getPartInfo(wpsData.part2, isPart2Pipe);
  const mainThickness = wpsData.part1?.thickness || wpsData.part1?.pipe_wt || 'N/A';
  const wpsTitle = `WPS-${wpsData.part1?.material_type || 'MALZEME'}-${mainThickness}mm`;

  const renderRow = (label, value) => (
    <tr style={{ borderBottom: `1px solid ${COLORS.border}` }}>
      <td style={{ padding: '8px 12px', fontWeight: '600', background: COLORS.background, width: '35%', fontSize: '9pt', color: COLORS.text }}>{label}</td>
      <td style={{ padding: '8px 12px', fontSize: '9pt', color: COLORS.text }}>{value || 'N/A'}</td>
    </tr>
  );

  return (
    <div className="print-container" style={{
      background: '#fff',
      color: COLORS.text,
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      width: '210mm',
      minHeight: '297mm',
      padding: '12mm 15mm',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <ReportHeader 
        title="WPS Spesifikasyonu" 
        subtitle={wpsData.wps_code}
        reportId={`Parça: ${wpsData.part_code}`}
      />

      {/* Metadata */}
      <section style={{ 
        background: COLORS.background, 
        borderRadius: '4px', 
        padding: '10px 14px', 
        marginBottom: '16px',
        border: `1px solid ${COLORS.border}`,
        fontSize: '9pt'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span><strong>WPS No:</strong> {wpsData.wps_code}</span>
          <span><strong>Güncelleme:</strong> {new Date(wpsData.updated_at || wpsData.created_at).toLocaleDateString('tr-TR')}</span>
        </div>
      </section>

      {/* Temel Bilgiler */}
      <section style={{ marginBottom: '16px' }}>
        <h2 style={{ 
          fontSize: '10pt', 
          fontWeight: '700', 
          color: '#fff', 
          background: COLORS.primary, 
          padding: '8px 12px', 
          margin: '0',
          borderRadius: '4px 4px 0 0'
        }}>1. TEMEL BİLGİLER</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', border: `1px solid ${COLORS.border}`, borderTop: 'none' }}>
          <tbody>
            {renderRow('WPS Başlığı', wpsTitle)}
            {renderRow('Ana Malzemeler', `${part1Info.material} / ${part2Info.material}`)}
            {renderRow('Dolgu Malzemesi', wpsData.wire_type)}
            {renderRow('Kaynak Prosesi', wpsData.welding_process)}
            {renderRow('Kaynak Pozisyonu', wpsData.position)}
            {renderRow('Malzeme Kalınlığı', `${mainThickness} mm`)}
            {renderRow('Birleştirme Tipi', wpsData.joint_type)}
            {renderRow('Kaynak Ağzı Tasarımı', wpsData.joint_design)}
          </tbody>
        </table>
      </section>

      {/* Robot Parametreleri */}
      <section style={{ marginBottom: '16px' }}>
        <h2 style={{ 
          fontSize: '10pt', 
          fontWeight: '700', 
          color: '#fff', 
          background: '#b91c1c', 
          padding: '8px 12px', 
          margin: '0',
          borderRadius: '4px 4px 0 0'
        }}>2. ROBOT PARAMETRELERİ</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', border: `1px solid ${COLORS.border}`, borderTop: 'none' }}>
          <tbody>
            {renderRow('Kaynak Akımı', `${wpsData.current_range} A`)}
            {renderRow('Kaynak Gerilimi', `${wpsData.voltage_range} V`)}
            {renderRow('Robot Hızı', `${wpsData.robot_speed} mm/sn`)}
            {renderRow('Tel Sürme Hızı', `${wpsData.wire_feed_speed} m/min`)}
            {renderRow('Isı Girdisi (Heat Input)', `${wpsData.heat_input} kJ/mm`)}
            {renderRow('Koruyucu Gaz', wpsData.gas_type)}
            {renderRow('Gaz Debisi', `${wpsData.gas_flow} l/min`)}
            {renderRow('Tel Çapı', `${wpsData.wire_diameter} mm`)}
            {renderRow('Ark Boyu / Dinamik', `Ark: ${wpsData.arc_length}, Dinamik: ${wpsData.dynamic_correction}`)}
          </tbody>
        </table>
      </section>

      <SignatureSection fields={signatureFields} />
      <ReportFooter moduleName="WPS Sistemi" />
    </div>
  );
};

const ExamPrintLayout = ({ examData }) => {
  const totalPoints = examData.questions.reduce((acc, q) => acc + q.points, 0);

  return (
    <div className="print-container" style={{
      background: '#fff',
      color: COLORS.text,
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      width: '210mm',
      minHeight: '297mm',
      padding: '12mm 15mm',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <ReportHeader 
        title="Eğitim Değerlendirme Sınavı" 
        subtitle={examData.trainingName}
      />

      {/* Katılımcı Bilgi Formu */}
      <section style={{ 
        background: COLORS.background, 
        borderRadius: '4px', 
        padding: '14px 16px', 
        marginBottom: '16px',
        border: `1px solid ${COLORS.border}`
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontWeight: '600', fontSize: '9pt', width: '70px', color: COLORS.text }}>Ad Soyad:</label>
            <div style={{ flex: 1, borderBottom: `1px solid ${COLORS.muted}`, height: '20px' }}></div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontWeight: '600', fontSize: '9pt', width: '70px', color: COLORS.text }}>Tarih:</label>
            <div style={{ flex: 1, borderBottom: `1px solid ${COLORS.muted}`, height: '20px' }}></div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontWeight: '600', fontSize: '9pt', width: '70px', color: COLORS.text }}>Sicil No:</label>
            <div style={{ flex: 1, borderBottom: `1px solid ${COLORS.muted}`, height: '20px' }}></div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontWeight: '600', fontSize: '9pt', width: '70px', color: COLORS.text }}>İmza:</label>
            <div style={{ flex: 1, borderBottom: `1px solid ${COLORS.muted}`, height: '20px' }}></div>
          </div>
        </div>
      </section>

      {/* Sorular */}
      <section style={{ flex: 1 }}>
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          background: '#dbeafe', 
          color: COLORS.primary, 
          padding: '8px 12px', 
          borderRadius: '4px', 
          marginBottom: '16px' 
        }}>
          <h3 style={{ fontSize: '11pt', fontWeight: '700', margin: 0 }}>Sorular</h3>
          <span style={{ fontSize: '10pt', fontWeight: '600' }}>Toplam Puan: {totalPoints}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {examData.questions.map((q, index) => (
            <div key={q.id} style={{ borderBottom: `1px solid ${COLORS.border}`, paddingBottom: '12px' }}>
              <p style={{ fontWeight: '600', fontSize: '10pt', marginBottom: '10px', color: COLORS.text }}>
                {index + 1}. {q.question_text} <span style={{ fontWeight: '400', color: COLORS.muted }}>({q.points} Puan)</span>
              </p>
              {q.question_type === 'çoktan seçmeli' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 24px', paddingLeft: '16px' }}>
                  {q.options.map((opt, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center' }}>
                      <span style={{ fontSize: '10pt', fontWeight: '600', marginRight: '8px', color: COLORS.primary }}>{String.fromCharCode(65 + i)})</span>
                      <span style={{ fontSize: '10pt', color: COLORS.text }}>{opt.text}</span>
                    </div>
                  ))}
                </div>
              )}
              {q.question_type === 'doğru/yanlış' && (
                <div style={{ display: 'flex', gap: '32px', paddingLeft: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span style={{ fontSize: '10pt', fontWeight: '600', marginRight: '8px', color: COLORS.primary }}>A)</span>
                    <span style={{ fontSize: '10pt' }}>Doğru</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span style={{ fontSize: '10pt', fontWeight: '600', marginRight: '8px', color: COLORS.primary }}>B)</span>
                    <span style={{ fontSize: '10pt' }}>Yanlış</span>
                  </div>
                </div>
              )}
              {q.question_type === 'açık uçlu' && (
                <div style={{ marginTop: '8px', borderBottom: '2px dotted #cbd5e1', height: '60px' }}></div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Puan Kutusu */}
      <div style={{ textAlign: 'center', marginTop: '24px' }}>
        <p style={{ fontSize: '11pt', fontWeight: '700', color: COLORS.primary, marginBottom: '8px' }}>Alınan Puan:</p>
        <div style={{ width: '120px', height: '50px', border: `2px solid ${COLORS.muted}`, margin: '0 auto' }}></div>
      </div>

      <ReportFooter moduleName="Eğitim Sistemi" />
    </div>
  );
}

const GeneralReportLayout = ({ reportData }) => {
  const today = new Date().toLocaleDateString('tr-TR');
  const now = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

  // Renk Paleti
  const CHART_COLORS = ['#1e40af', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#65a30d', '#475569'];

  const formatChartValue = (value, formatType = 'number') => {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return value ?? '-';

    if (formatType === 'currency') {
      return new Intl.NumberFormat('tr-TR', {
        style: 'currency',
        currency: 'TRY',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      }).format(numericValue);
    }

    if (formatType === 'percent') {
      return '%' + numericValue.toLocaleString('tr-TR', { maximumFractionDigits: 3 });
    }

    return numericValue.toLocaleString('tr-TR');
  };

  // Grafik Render
  const renderChart = (chartType, data, config = {}) => {
    const {
      dataKey = 'value',
      nameKey = 'name',
      xAxisKey = 'name',
      bars = [],
      lines = [],
      colors = CHART_COLORS,
      height = 240,
      xAxisAngle = 0,
      xAxisHeight = xAxisAngle ? 60 : 30,
      yAxisWidth = 60,
      yAxisFormat = 'number'
    } = config;
    if (!data || data.length === 0) return <p style={{ color: '#6b7280', fontStyle: 'italic', textAlign: 'center', padding: '16px' }}>Grafik verisi bulunamadı.</p>;

    const seriesFormats = Object.fromEntries(
      [...bars, ...lines]
        .filter(series => series?.key)
        .map(series => [series.key, series.format || yAxisFormat || 'number'])
    );

    const tooltipFormatter = (value, name, item) => {
      const formatType = seriesFormats[item?.dataKey] || yAxisFormat || 'number';
      return [formatChartValue(value, formatType), name];
    };

    if (chartType === 'bar') {
      return (
        <div style={{ width: '100%', height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: config.showValues ? 20 : 10, right: 10, left: 4, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
              <XAxis
                dataKey={xAxisKey}
                tick={{ fontSize: 9, fill: '#4b5563' }}
                axisLine={false}
                tickLine={false}
                angle={xAxisAngle}
                textAnchor={xAxisAngle ? 'end' : 'middle'}
                interval={data.length > 15 ? 'preserveStartEnd' : 0}
                height={xAxisHeight}
              />
              <YAxis
                domain={config.yAxisDomain}
                tick={{ fontSize: 9, fill: '#4b5563' }}
                axisLine={false}
                tickLine={false}
                width={yAxisWidth}
                tickFormatter={(value) => formatChartValue(value, yAxisFormat)}
              />
              <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '4px' }} formatter={tooltipFormatter} />
              <Legend wrapperStyle={{ fontSize: '9px' }} />
              {bars.length > 0 ? bars.map((bar, idx) => (
                <Bar isAnimationActive={false} key={idx} dataKey={bar.key} name={bar.name}
                  fill={bar.color || colors[idx % colors.length]} maxBarSize={config.maxBarSize}
                  label={config.showValues && { position: 'top', fontSize: 10, fill: '#334155',
                    formatter: value => value == null ? '' : formatChartValue(value, bar.format || yAxisFormat) }} />
              )) : <Bar isAnimationActive={false} dataKey={dataKey} fill={colors[0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      );
    }
    if (chartType === 'line') {
      return (
        <div style={{ width: '100%', height }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 10, left: 4, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
              <XAxis
                dataKey={xAxisKey}
                tick={{ fontSize: 9, fill: '#4b5563' }}
                axisLine={false}
                tickLine={false}
                angle={xAxisAngle}
                textAnchor={xAxisAngle ? 'end' : 'middle'}
                interval={data.length > 15 ? 'preserveStartEnd' : 0}
                height={xAxisHeight}
              />
              <YAxis
                tick={{ fontSize: 9, fill: '#4b5563' }}
                axisLine={false}
                tickLine={false}
                width={yAxisWidth}
                tickFormatter={(value) => formatChartValue(value, yAxisFormat)}
              />
              <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '4px' }} formatter={tooltipFormatter} />
              <Legend wrapperStyle={{ fontSize: '9px' }} />
              {lines.length > 0 ? lines.map((line, idx) => (
                <Line
                  key={idx}
                  type="linear"
                  isAnimationActive={false}
                  connectNulls={false}
                  dataKey={line.key}
                  name={line.name}
                  stroke={line.color || colors[idx % colors.length]}
                  strokeWidth={2}
                  dot={data.length <= 36 ? { r: 3 } : false}
                  activeDot={data.length <= 4 ? { r: 4 } : false}
                />
              )) : <Line type="monotone" dataKey={dataKey} stroke={colors[0]} strokeWidth={2} dot={data.length <= 36 ? { r: 3 } : false} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      );
    }
    if (chartType === 'pie') {
      return (
        <div style={{ width: '100%', height }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie isAnimationActive={false}
                data={data}
                cx="50%"
                cy="50%"
                outerRadius={78}
                fill="#8884d8"
                dataKey={dataKey}
                nameKey={nameKey}
                label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {data.map((entry, index) => <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />)}
              </Pie>
              <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '4px' }} formatter={(value) => formatChartValue(value, config.valueFormat || 'number')} />
              <Legend wrapperStyle={{ fontSize: '9px' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );
    }
    return null;
  };

  const renderChartCard = (section, sectionIndex, accentColor = COLORS.primary) => (
    <div key={sectionIndex} style={{ border: '1px solid #e5e7eb', borderRadius: '6px', overflow: 'hidden', breakInside: 'avoid-page', pageBreakInside: 'avoid', background: '#fff', minHeight: '280px' }}>
      <div style={{ borderLeft: `4px solid ${accentColor}`, padding: '10px 14px', background: '#f8fafc' }}>
        <h3 style={{ fontSize: '8.5pt', fontWeight: '700', color: accentColor, margin: '0', textTransform: 'uppercase', lineHeight: 1.3 }}>{section.title}</h3>
      </div>
      <div style={{ padding: '14px 12px 16px' }}>{renderChart(section.chartType, section.data, section.config)}</div>
    </div>
  );

  const renderSectionBlocks = (sections) => {
    const blocks = [];
    let index = 0;

    while (index < sections.length) {
      const section = sections[index];

      if (section.type === 'chart') {
        const chartBatch = [];
        while (index < sections.length && sections[index].type === 'chart') {
          chartBatch.push({ section: sections[index], sectionIndex: index });
          index += 1;
        }

        for (let i = 0; i < chartBatch.length;) {
          const pair = chartBatch[i].section.config?.halfWidth && chartBatch[i + 1]?.section.config?.halfWidth;
          const row = chartBatch.slice(i, i + (pair ? 2 : 1));
          i += row.length;
          blocks.push(
            <div
              key={`chart-row-${row[0].sectionIndex}`}
              style={{
                display: 'grid',
                gridTemplateColumns: pair ? 'repeat(2, minmax(0, 1fr))' : '1fr',
                gap: '20px',
                breakInside: 'avoid-page',
                pageBreakInside: 'avoid',
              }}
            >
              {row.map(({ section: chartSection, sectionIndex }) => renderChartCard(chartSection, sectionIndex))}
            </div>
          );
        }
        continue;
      }

      const isTopSection = section.title && (section.title.includes('TOP') || section.title.includes('EN YÜKSEK'));
      const isBottomSection = section.title && section.title.includes('BOTTOM');
      const accentColor = isTopSection ? COLORS.secondary : isBottomSection ? '#b91c1c' : COLORS.primary;
      const headerBg = isTopSection ? COLORS.secondary : isBottomSection ? '#b91c1c' : COLORS.primary;
      const headers = section.headers || (section.tableData && section.tableData.headers);
      const rows = section.rows || (section.tableData && section.tableData.rows);
      const sectionOptions = section.options || section.tableData?.options || {};

      blocks.push(
        <div key={index} style={{ border: '1px solid #d1d5db', borderRadius: '6px', overflow: 'visible', breakInside: sectionOptions.keepTogether ? 'avoid' : 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
          <div style={{ borderLeft: `4px solid ${accentColor}`, padding: '8px 14px', background: isTopSection ? '#eff6ff' : '#f8fafc', borderBottom: `1px solid #e2e8f0` }}>
            <h3 style={{ fontSize: '9pt', fontWeight: '700', color: accentColor, margin: '0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{section.title}</h3>
          </div>
          {headers && rows && rows.length > 0 ? (
            <div style={{ padding: '0' }}>{renderTable(headers, rows, { headerBg, ...sectionOptions })}</div>
          ) : section.type === 'list' && section.items ? (
            <div style={{ padding: '10px 12px' }}>
              {section.items.map((item, itemIdx) => (
                <div key={itemIdx} style={{ marginBottom: '8px', breakInside: 'avoid' }}>
                  <p style={{ fontWeight: '600', fontSize: '9pt', color: '#1f2937', margin: '0 0 4px 0' }}>{item.header}</p>
                  {item.details && (
                    <ul style={{ margin: '0', paddingLeft: '16px' }}>
                      {item.details.map((d, dIdx) => <li key={dIdx} style={{ fontSize: '8pt', color: '#475569', marginBottom: '2px' }}>{d}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: '8pt', color: '#6b7280', fontStyle: 'italic', padding: '10px 12px', margin: '0' }}>Veri bulunamadı.</p>
          )}
        </div>
      );
      index += 1;
    }

    return blocks;
  };

  // Tablo Render Helper
  const renderTable = (headers, rows, options = {}) => {
    const { headerBg = COLORS.primary, zebraStripe = true, columnWidths, wrapColumns = [], rightAlignColumns = [], noTruncateColumns = [], compact = false } = options;
    if (!headers || !rows || rows.length === 0) return null;

    // Gerçek veri satır indeksini takip et (zebra stripe için __DESC__ satırlarını sayma)
    let dataRowIndex = 0;

    return (
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: compact ? '7pt' : '8pt', tableLayout: columnWidths || headers.length > 7 ? 'fixed' : 'auto' }}>
        <colgroup>
          {headers.map((_, i) => (
            <col key={i} style={{ width: columnWidths && columnWidths[i] ? columnWidths[i] : undefined }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {headers.map((header, i) => (
              <th key={i} style={{
                padding: compact ? '5px 4px' : '7px 8px',
                textAlign: rightAlignColumns.includes(i) ? 'right' : 'left',
                fontWeight: '700',
                color: '#fff',
                background: headerBg,
                fontSize: compact ? '6pt' : '7pt',
                textTransform: 'uppercase',
                letterSpacing: '0.02em',
                whiteSpace: 'normal',
                wordBreak: 'break-word',
                overflowWrap: 'break-word',
                lineHeight: 1.15,
                verticalAlign: 'bottom',
                borderBottom: '2px solid rgba(0,0,0,0.1)'
              }}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => {
            // Description sub-row detection
            const isDescRow = row.length > 0 && typeof row[0] === 'string' && row[0] === '__DESC__';
            if (isDescRow) {
              const descText = row[1] || '-';
              if (!descText || descText === '-') return null;
              return (
                <tr key={rowIdx} style={{ background: '#f0f4f8' }}>
                  <td colSpan={headers.length} style={{
                    padding: compact ? '3px 8px 5px 20px' : '4px 10px 6px 24px',
                    borderBottom: '2px solid #cbd5e1',
                    color: '#475569',
                    fontSize: compact ? '6.5pt' : '7.5pt',
                    fontStyle: 'italic',
                    whiteSpace: 'normal',
                    wordBreak: 'break-word',
                    lineHeight: 1.4
                  }}>
                    <span style={{ 
                      fontWeight: '700', 
                      color: COLORS.primary, 
                      marginRight: '6px',
                      fontSize: compact ? '6pt' : '7pt',
                      textTransform: 'uppercase',
                      letterSpacing: '0.02em',
                      background: '#dbeafe',
                      padding: '1px 5px',
                      borderRadius: '2px'
                    }}>Aç.</span>{descText}
                  </td>
                </tr>
              );
            }

            // Section header detection
            const isSectionHeader = row.length > 0 && row.slice(1).every(c => !c) && typeof row[0] === 'string' &&
              (row[0].includes('TOP') || row[0].includes('BOTTOM') || row[0].includes('BAZLI') ||
               row[0].includes('ANALİZ') || row[0].includes('ÖZET'));

            if (isSectionHeader) {
              return (
                <tr key={rowIdx}>
                  <td colSpan={headers.length} style={{
                    padding: '8px 10px',
                    fontWeight: '700',
                    fontSize: '8pt',
                    color: COLORS.primary,
                    background: '#e0e7ff',
                    borderTop: `2px solid ${COLORS.primary}`,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em'
                  }}>{row[0]}</td>
                </tr>
              );
            }

            const currentDataRowIdx = dataRowIndex++;
            const isEvenRow = currentDataRowIdx % 2 === 0;

            return (
              <tr key={rowIdx} style={{ 
                background: zebraStripe ? (isEvenRow ? '#fff' : '#f8fafc') : '#fff',
                borderBottom: '1px solid #e2e8f0'
              }}>
                {row.map((cell, cellIdx) => {
                  const isObjectCell = cell && typeof cell === 'object' && !Array.isArray(cell);
                  const cellValue = isObjectCell ? (cell.value ?? '—') : typeof cell === 'number' ? cell.toLocaleString('tr-TR', { maximumFractionDigits: 4 }) : cell ?? '—';
                  const cellStyleOverride = isObjectCell && cell.style ? cell.style : {};
                  const badgeStyle = isObjectCell && cell.badge ? cell.badge : null;
                  const isWrap = wrapColumns.includes(cellIdx);
                  const isNoTruncate = noTruncateColumns.includes(cellIdx);
                  const isRightAlign = rightAlignColumns.includes(cellIdx);
                  const allowWrap = isWrap || isNoTruncate || typeof cellValue === 'string';
                  const isFirstCol = cellIdx === 0;
                  const isLastCol = cellIdx === row.length - 1;
                  return (
                    <td key={cellIdx} style={{
                      padding: compact ? '4px 5px' : '5px 8px',
                      borderBottom: '1px solid #e5e7eb',
                      color: isFirstCol ? COLORS.primary : '#1f2937',
                      fontSize: compact ? '6.5pt' : '7.5pt',
                      fontWeight: isFirstCol ? '600' : '400',
                      ...(allowWrap
                        ? { wordBreak: 'break-word', overflowWrap: 'break-word', whiteSpace: 'normal', lineHeight: 1.3 }
                        : columnWidths
                          ? { whiteSpace: 'normal', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.3 }
                          : { whiteSpace: 'nowrap' }
                      ),
                      ...(isRightAlign ? { textAlign: 'right', fontFamily: 'monospace', letterSpacing: '-0.02em' } : {}),
                      ...(isLastCol && !isRightAlign ? { fontWeight: '600' } : {}),
                      ...cellStyleOverride
                    }}>
                      {badgeStyle ? (
                        <span style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontWeight: '700',
                          fontSize: compact ? '6pt' : '7pt',
                          ...badgeStyle
                        }}>
                          {cellValue}
                        </span>
                      ) : cellValue}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  // KPI Kartları için renkler - Kurumsal Tema
  const kpiColors = [COLORS.primary, '#166534', '#c2410c', '#7e22ce', '#0e7490', '#b91c1c', '#4338ca', '#0f766e', '#a16207', '#6b21a8'];

  return (
    <div className="print-container" style={{
      background: '#fff',
      color: '#1f2937',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      width: reportData?.landscape ? '297mm' : '210mm',
      minHeight: reportData?.landscape ? '210mm' : '297mm',
      padding: '12mm 15mm',
      boxSizing: 'border-box'
    }}>

      {/* ===== HEADER ===== */}
      <ReportHeader 
        title={reportData.title || 'Rapor'}
        reportId={reportData.reportId}
      />

      {/* ===== METADATA / FİLTRELER ===== */}
      {reportData.filters && Object.keys(reportData.filters).length > 0 && (
        <section style={{
          background: '#f1f5f9',
          borderRadius: '4px',
          padding: '10px 14px',
          marginBottom: '16px',
          border: '1px solid #e2e8f0'
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
            {reportData.generatedAt && <span className="text-xs text-slate-600">Veri zamanı {new Date(reportData.generatedAt).toLocaleString('tr-TR')}</span>}
            {Object.entries(reportData.filters).map(([key, value]) => {
            if (key === 'Rapor Tarihi' && reportData.generatedAt) return null;
            return (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '8pt', fontWeight: '600', color: '#475569', textTransform: 'uppercase' }}>{key}:</span>
                  <span style={{ fontSize: '9pt', fontWeight: '700', color: '#0f172a' }}>{value}</span>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* ===== KPI KARTLARI ===== */}
      {reportData.kpiCards && reportData.kpiCards.length > 0 && (
        <section style={{ marginBottom: '18px' }}>
          <h2 style={{
            fontSize: '10pt',
            fontWeight: '700',
            color: COLORS.primary,
            margin: '0 0 10px 0',
            paddingBottom: '8px',
            borderBottom: `3px solid ${COLORS.primary}`,
            textTransform: 'uppercase',
            letterSpacing: '0.05em'
          }}>Özet Göstergeler</h2>
          <div style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.min(reportData.kpiCards.length, reportData.landscape ? 6 : 5)}, 1fr)`,
            gap: '8px'
          }}>
            {reportData.kpiCards.map((card, index) => (
              <div key={index} style={{
                background: kpiColors[index % kpiColors.length],
                padding: '8px 10px',
                borderRadius: '6px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.12)'
              }}>
                <p style={{
                  fontSize: '6.5pt',
                  fontWeight: '600',
                  color: 'rgba(255,255,255,0.85)',
                  margin: '0 0 3px 0',
                  textTransform: 'uppercase',
                  letterSpacing: '0.03em',
                  lineHeight: '1.2'
                }}>{card.title}</p>
                <p style={{
                  fontSize: '12pt',
                  fontWeight: '800',
                  color: '#fff',
                  margin: '0',
                  lineHeight: '1.1'
                }}>{card.value}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===== TEK KAYIT DETAY ===== */}
      {reportData.singleItemData && (
        <section style={{ marginBottom: '20px' }}>
          <h2 style={{ fontSize: '10pt', fontWeight: '700', color: COLORS.primary, margin: '0 0 10px 0', paddingBottom: '6px', borderBottom: `2px solid ${COLORS.primary}`, textTransform: 'uppercase' }}>Detay Bilgiler</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #e5e7eb' }}>
              <tbody>
              {Object.entries(reportData.singleItemData).map(([key, value], idx) => (
                <tr key={key} style={{ background: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                  <td style={{ padding: '8px 12px', fontWeight: '600', color: '#475569', width: '35%', fontSize: '9pt', borderBottom: '1px solid #e5e7eb' }}>{key}</td>
                  <td style={{ padding: '8px 12px', color: '#1f2937', fontSize: '9pt', borderBottom: '1px solid #e5e7eb' }}>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
        </section>
      )}

      {/* ===== EKLER ===== */}
      {reportData.attachments && reportData.attachments.length > 0 && (
        <section style={{ marginBottom: '20px' }}>
          <h2 style={{ fontSize: '10pt', fontWeight: '700', color: COLORS.primary, margin: '0 0 10px 0', paddingBottom: '6px', borderBottom: '2px solid #059669', textTransform: 'uppercase' }}>Kanıt Dokümanları</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
              {reportData.attachments.map((file, index) => {
                const isImage = file.type && file.type.startsWith('image/');
                return (
                <div key={index} style={{ border: '1px solid #e5e7eb', borderRadius: '4px', padding: '6px', background: '#f8fafc', textAlign: 'center' }}>
                    {isImage ? (
                    <img src={file.url} alt={file.name} style={{ width: '100%', height: '50px', objectFit: 'contain', borderRadius: '2px' }} onError={(e) => { e.target.style.display = 'none'; }} />
                  ) : (
                    <div style={{ height: '50px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#e2e8f0', borderRadius: '2px' }}>
                      <span style={{ fontSize: '7pt', color: '#64748b' }}>DOSYA</span>
                            </div>
                          )}
                  <p style={{ fontSize: '7pt', color: '#475569', margin: '4px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</p>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* ===== BÖLÜMLER (SECTIONS) ===== */}
      {reportData.sections && reportData.sections.length > 0 && (
        <section style={{ marginBottom: '20px' }}>
          <h2 style={{ fontSize: '10pt', fontWeight: '700', color: COLORS.primary, margin: '0 0 14px 0', paddingBottom: '8px', borderBottom: `3px solid ${COLORS.primary}`, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Detaylı Analiz</h2>
          <div className="report-blocks" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {renderSectionBlocks(reportData.sections)}
          </div>
        </section>
      )}

      {/* ===== TABLO VERİLERİ ===== */}
      {reportData.tableData && reportData.tableData.headers && reportData.tableData.rows && (
        <section style={{ marginBottom: '20px' }}>
          <h2 style={{ fontSize: '10pt', fontWeight: '700', color: COLORS.primary, margin: '0 0 14px 0', paddingBottom: '8px', borderBottom: `3px solid ${COLORS.primary}`, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Detaylı Veriler</h2>
          <div style={{ border: '1px solid #d1d5db', borderRadius: '6px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
            {renderTable(reportData.tableData.headers, reportData.tableData.rows, reportData.tableData.options)}
          </div>
        </section>
      )}

      {/* ===== İMZA ALANI ===== */}
      <SignatureSection fields={reportData.signatureFields} />

      {/* ===== FOOTER ===== */}
      <ReportFooter />
    </div>
  );
};

const PrintableLayout = React.memo(({ reportContent }) => {
  if (reportContent.wpsData) {
    return <WPSPrintLayout wpsData={reportContent.wpsData} />;
  }
  if (reportContent.examData) {
    return <ExamPrintLayout examData={reportContent.examData} />;
  }
  if (reportContent.certificateData) {
    return <CertificatePrintLayout certificateData={reportContent.certificateData} />;
  }
  return <GeneralReportLayout reportData={reportContent} />;
});

const PrintPage = () => {
  const [searchParams] = useSearchParams();
  const snapshotId = searchParams.get('snapshot_id');
  const landscapeFromUrl = new URLSearchParams(window.location.search).get('landscape') === '1';
  const [original, setReportContent] = useState(null);
  const [section, setSection] = useState('all');
  const reportContent = React.useMemo(() => {
    if (!original || section === 'all') return original;
    const chosen = original.sections?.[Number(section)];
    const rows = section === 'rows';
    const label = chosen?.title || (rows ? 'Detaylı veriler' : 'Özet');
    return { ...original, sections: chosen ? [chosen] : [], tableData: rows ? original.tableData : null,
      filters: { ...original.filters, 'Çıktı kapsamı': label } };
  }, [original, section]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPrintReady, setIsPrintReady] = useState(false);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [pageClass, setPageClass] = useState(landscapeFromUrl ? 'page-landscape' : 'page-portrait');
  const printInProgressRef = useRef(false);

  // URL'den landscape=1 varsa @page stilini hemen uygula (veri gelmeden önce)
  useEffect(() => {
    if (landscapeFromUrl) {
      const styleId = 'print-landscape-page-style';
      let styleEl = document.getElementById(styleId);
      if (styleEl) styleEl.remove();
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      styleEl.textContent = `
        @page { size: A4 landscape !important; margin: 8mm 10mm; }
        @media print {
          @page { size: A4 landscape !important; margin: 8mm 10mm; }
        }
      `;
      document.head.appendChild(styleEl);
    }
    return () => {
      if (landscapeFromUrl) {
        const el = document.getElementById('print-landscape-page-style');
        if (el) el.remove();
      }
    };
  }, [landscapeFromUrl]);

  useEffect(() => {
    const fetchSnapshot = async (id) => {
      const { data, error: fetchError } = await supabase
        .from('report_snapshots')
        .select('data')
        .eq('id', id)
        .single();

      if (fetchError || !data) {
        throw new Error(fetchError?.message || "Rapor verisi bulunamadı.");
      }
      return data.data;
    };

    const loadData = async () => {
      try {
        setIsPrintReady(false);
        setIsPreparingPrint(true);

        if (!snapshotId) {
          throw new Error("Geçersiz Rapor ID'si. Lütfen ilgili sayfaya geri dönüp tekrar deneyin.");
        }

        const data = sanitizeReportData(await fetchSnapshot(snapshotId));
        setReportContent(data);

        if (data.certificateData || data.landscape) {
          setPageClass('page-landscape');
          // Landscape @page kuralını document.head'e ekle (statik CSS'ten sonra gelsin)
          const styleId = 'print-landscape-page-style';
          let styleEl = document.getElementById(styleId);
          if (styleEl) styleEl.remove();
          styleEl = document.createElement('style');
          styleEl.id = styleId;
          styleEl.textContent = `
            @page { size: A4 landscape !important; margin: ${data.certificateData ? '0' : '8mm 10mm'}; }
            @media print {
              @page { size: A4 landscape !important; margin: ${data.certificateData ? '0' : '8mm 10mm'}; }
            }
          `;
          document.head.appendChild(styleEl);
        } else {
          setPageClass('page-portrait');
          const styleEl = document.getElementById('print-landscape-page-style');
          if (styleEl) styleEl.remove();
        }

        document.title = `Rapor - ${data.wpsData?.wps_code || data.title || 'Detay'}`;
      } catch (e) {
        console.error("Failed to fetch print data:", e);
        setError(e.message);
      } finally {
        setLoading(false);
      } 
    };

    loadData();
    return () => {
      const el = document.getElementById('print-landscape-page-style');
      if (el) el.remove();
    };
  }, [snapshotId]);

  useEffect(() => {
    if (!reportContent || loading || error) return undefined;

    let cancelled = false;

    const preparePrintSurface = async () => {
      setIsPrintReady(false);
      setIsPreparingPrint(true);

      try {
        await waitForPrintAssets(document);
        if (!cancelled) {
          setIsPrintReady(true);
        }
      } finally {
        if (!cancelled) {
          setIsPreparingPrint(false);
        }
      }
    };

    preparePrintSurface();

    return () => {
      cancelled = true;
    };
  }, [error, loading, pageClass, reportContent]);

  if (loading) {
    return <div className="flex items-center justify-center h-screen">Rapor verisi hazırlanıyor...</div>;
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-screen text-red-600 p-4 text-center">
        <h2 className="font-bold text-lg mb-2">Yazdırma Hatası</h2>
        <p>{error}</p>
        <button onClick={() => window.close()} className="mt-4 p-2 bg-gray-200 text-gray-800 rounded">Pencereyi Kapat</button>
      </div>
    );
  }

  if (!reportContent) {
    return <div className="flex items-center justify-center h-screen">Yazdırılacak veri bulunamadı.</div>;
  }

  const triggerPrint = async () => {
    if (!reportContent || !isPrintReady || isPreparingPrint || printInProgressRef.current) {
      return;
    }

    printInProgressRef.current = true;

    try {
      await waitForPrintAssets(document);
      await waitForAnimationFrames(2);

      const handleAfterPrint = () => {
        printInProgressRef.current = false;
        window.removeEventListener('afterprint', handleAfterPrint);
      };

      window.addEventListener('afterprint', handleAfterPrint);
      window.print();
    } catch (printError) {
      printInProgressRef.current = false;
      console.error('Print preparation failed:', printError);
    }
  };

  const handleSaveAsPDF = () => {
    // Tarayıcının native yazdırma/PDF kaydetme penceresini aç
    // Bu yöntem CSS @page kurallarına saygı duyar, metinleri bölmez ve en kaliteli çıktıyı verir.
    triggerPrint();
  };

  return (
    <>
      <div className="print-controls no-print sticky top-0 z-[9999] flex flex-wrap items-center justify-center gap-2 border-b border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur-sm">
        {!original.certificateData && !original.wpsData && !original.examData && <>
          {(original.sections?.length > 0 || original.tableData) && <select aria-label="Çıktı kapsamı" value={section} onChange={e => setSection(e.target.value)} className="max-w-[80vw] sm:max-w-xs h-10 px-3 rounded-md border text-sm bg-white">
            <option value="all">Tüm rapor</option>
            {!!original.kpiCards?.length && <option value="summary">Yalnızca özet</option>}
            {original.sections?.map((s,i) => <option key={i} value={i}>{i+1}. {s.title}{s.tableData ? ' (' + s.tableData.rows.length + ')' : ''}</option>)}
            {original.tableData && <option value="rows">Detaylı veriler ({original.tableData.rows.length})</option>}
          </select>}
          <Button variant="outline" onClick={() => downloadReport(reportContent)}><Download className="mr-2 h-4 w-4"/>Excel indir</Button>
        </>}
        <Button onClick={triggerPrint} disabled={loading || !reportContent || !isPrintReady || isPreparingPrint}>
          <Printer className="mr-2 h-4 w-4" />
          {isPreparingPrint ? 'Hazırlanıyor...' : 'Yazdır'}
        </Button>
        <Button onClick={handleSaveAsPDF} variant="default" disabled={loading || !reportContent || !isPrintReady || isPreparingPrint}>
          <Download className="mr-2 h-4 w-4" />
          {isPreparingPrint ? 'Hazırlanıyor...' : 'PDF Olarak Kaydet'}
        </Button>
        <Button variant="secondary" onClick={() => window.close()}>Kapat</Button>
        {(!isPrintReady || isPreparingPrint) && !loading && (
          <div className="rounded-md bg-white/95 px-3 py-2 text-xs text-slate-600 shadow-sm border border-slate-200 max-w-[220px]">
            Rapor, grafik ve tablolar tam yüklenene kadar hazırlanıyor.
          </div>
        )}
      </div>
      <div className={`print-area ${pageClass}`}>
        <PrintableLayout reportContent={reportContent} />
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        body {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          background-color: #e5e7eb;
          margin: 0;
          padding: 0;
        }
        @media screen {
          .print-area {
            display: flex;
            justify-content: center;
            align-items: flex-start;
            padding: 24px 0;
            min-height: 100vh;
          }
          .print-container {
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
            background: white;
          }
          .page-portrait .print-container { width: 210mm; }
          .page-landscape .print-container { width: 297mm; }
          .certificate-layout { aspect-ratio: 297 / 210; }
        }
        @page {
          size: ${pageClass === 'page-landscape' ? 'A4 landscape' : 'A4 portrait'} !important;
          margin: ${reportContent?.certificateData ? '0' : '8mm 10mm'};
        }
        @media print {
          @page {
            size: ${pageClass === 'page-landscape' ? 'A4 landscape' : 'A4 portrait'} !important;
            margin: ${reportContent?.certificateData ? '0' : '8mm 10mm'};
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            font-size: 10pt;
          }
          .no-print { display: none !important; }
          .report-blocks { display: block !important; }
          .report-blocks > div { margin-bottom: 14px; }
          .print-area td { overflow-wrap: anywhere; }
          .print-area { display: block; width: 100%; margin: 0; padding: 0; }
          .print-container {
            width: 100% !important; max-width: 100% !important; min-height: auto !important;
            box-shadow: none !important; border: none !important;
            padding: 0 !important; margin: 0 !important; background: white !important;
          }
          table { width: 100% !important; border-collapse: collapse !important; page-break-inside: auto !important; break-inside: auto !important; }
          thead { display: table-header-group !important; }
          tbody { display: table-row-group !important; }
          tr { page-break-inside: avoid !important; break-inside: avoid-page !important; }
          th, td { page-break-inside: auto !important; break-inside: auto !important; }
          section { page-break-inside: auto !important; break-inside: auto !important; }
          .print-area section,
          .print-area div {
            orphans: 2;
            widows: 2;
          }
          .print-area h2,
          .print-area h3 {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          header { page-break-after: avoid !important; }
          .signature-section, footer { page-break-inside: avoid !important; break-inside: avoid !important; }
          .recharts-responsive-container { page-break-inside: avoid !important; break-inside: avoid !important; }
          .certificate-layout { width: 100% !important; height: 100% !important; page-break-inside: avoid !important; }
        }
      ` }} />
    </>
  );
};

export default PrintPage;
