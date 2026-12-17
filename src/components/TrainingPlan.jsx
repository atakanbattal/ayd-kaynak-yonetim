import { monthlyTrend } from '@/lib/reportSections';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, Plus, Save, Edit, Upload, Download, BarChart3, TrendingUp, Users, Award, Target, CheckCircle, Search } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { logAction, openPrintWindow, formatCurrency } from '@/lib/utils';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Combobox } from '@/components/ui/combobox';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, LineChart, Line, CartesianGrid, AreaChart, Area } from 'recharts';

import EmployeeTrainingHistory from '@/components/EmployeeTrainingHistory';
import { readAllRows } from '@/lib/readAllRows';
import { sortTrainings, trainingDate, hasExam, normalizeSearch, evaluatedExams } from '@/lib/trainingStats';

const CHART_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];

const TrainingPlan = () => {
  const [trainings, setTrainings] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [showFormDialog, setShowFormDialog] = useState(false);
  const [editingTraining, setEditingTraining] = useState(null);
  const [formState, setFormState] = useState(getInitialFormState());
  const [results, setResults] = useState([]);
  const [sortOrder, setSortOrder] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('data');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const { toast } = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Analiz verileri
  const analysisData = useMemo(() => {
    if (!trainings.length) return null;

    // Durum bazlı analiz
    const byStatus = {};
    trainings.forEach(t => {
      const status = t.status || 'Belirtilmemiş';
      if (!byStatus[status]) byStatus[status] = 0;
      byStatus[status]++;
    });

    const statusColors = {
      'Planlandı': '#F59E0B',
      'Devam Ediyor': '#3B82F6',
      'Tamamlandı': '#10B981',
      'İptal Edildi': '#EF4444'
    };

    const statusData = Object.entries(byStatus)
      .map(([name, value]) => ({ name, value, color: statusColors[name] || '#9CA3AF' }))
      .sort((a, b) => b.value - a.value);

    // Aylık trend
    const byMonth = {};
    trainings.forEach(t => {
      if (!trainingDate(t)) return;
      const month = trainingDate(t).slice(0, 7);
      if (!byMonth[month]) byMonth[month] = { planned: 0, completed: 0 };
      if (t.status === 'Planlandı') byMonth[month].planned++;
      if (t.status === 'Tamamlandı') byMonth[month].completed++;
    });

    const monthlyData = Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({ month: format(new Date(month + '-01'), 'MMM yyyy', { locale: tr }), ...data }))
      .slice(-12);

    // Eğitmen bazlı analiz
    const byTrainer = {};
    trainings.forEach(t => {
      const trainer = t.trainer_name || 'Belirtilmemiş';
      if (!byTrainer[trainer]) byTrainer[trainer] = { total: 0, completed: 0 };
      byTrainer[trainer].total++;
      if (t.status === 'Tamamlandı') byTrainer[trainer].completed++;
    });

    const trainerData = Object.entries(byTrainer)
      .map(([name, data]) => ({ name: name.length > 15 ? name.substring(0, 15) + '...' : name, ...data }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    // Katılımcı istatistikleri
    const totalParticipants = participants.length;
    const attendedParticipants = participants.filter(p => p.participation_status === 'Katıldı').length;
    const absent = participants.filter(p => p.participation_status === 'Katılmadı').length;
    const successfulParticipants = results.filter(r => r.status === 'Başarılı').length;
    const totalCertificates = certificates.length;

    // Katılım oranı
    const attendanceRate = totalParticipants > 0 ? Math.round((attendedParticipants / totalParticipants) * 100) : 0;
    const successRate = results.length ? '%' + Math.round(100 * successfulParticipants / results.length) : '—';

    // Katılım durumu pasta grafiği
    const participationData = [
      { name: 'Katıldı', value: attendedParticipants, color: '#10B981' },
      { name: 'Katılmadı', value: absent, color: '#EF4444' },
      { name: 'Bekleniyor', value: totalParticipants - attendedParticipants - absent, color: '#F59E0B' },
    ].filter(d => d.value > 0);

    return {
      total: trainings.length,
      planned: byStatus['Planlandı'] || 0,
      inProgress: byStatus['Devam Ediyor'] || 0,
      completed: byStatus['Tamamlandı'] || 0,
      totalParticipants,
      attendedParticipants,
      totalCertificates,
      attendanceRate,
      successRate,
      statusData,
      monthlyData,
      trainerData,
      participationData,
    };
  }, [trainings, participants, certificates, results]);

  const employeeOptions = useMemo(() => employees.filter(e => e.is_active || e.id === formState.trainer_id).map(emp => ({
    value: emp.id,
    label: `${emp.registration_number} - ${emp.first_name} ${emp.last_name}`
  })).sort((a, b) => a.label.localeCompare(b.label)), [employees, formState.trainer_id]);

  function getInitialFormState() {
    return {
      planned_date: format(new Date(), 'yyyy-MM-dd'),
      actual_date: null,
      name: '',
      description: '',
      location: '',
      status: 'Planlandı',
      trainer_id: null,
      exam_required: false,
      duration_minutes: '',
      passing_grade: 80,
    };
  }

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const read = (table, columns) => readAllRows(options => supabase.from(table).select(columns, options));
      const [sessions, staff, entries, certs, exams] = await Promise.all([
        read('trainings', '*, trainer:employees(first_name,last_name)'),
        read('employees', 'id,registration_number,first_name,last_name,department,is_active'),
        read('training_participants', 'id,training_id,employee_id,participation_status'),
        read('training_certificates', 'id,training_id,participant_id'),
        read('training_exam_results', 'id,training_id,participant_id,status,percentage'),
      ]);
      setTrainings(sessions.map(t => ({ ...t, trainer_name: t.trainer ? [t.trainer.first_name, t.trainer.last_name].join(' ') : 'Belirtilmemiş' })));
      setEmployees(staff);
      const canceled = new Set(sessions.filter(t => t.status === 'İptal Edildi').map(t => t.id));
      setParticipants(entries.filter(p => !canceled.has(p.training_id)));
      setCertificates(certs);
      setResults(evaluatedExams(sessions, exams));
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSave = async () => {
    if (!formState.name.trim() || !formState.planned_date) {
      toast({ title: "Eksik Bilgi", description: "Eğitim adı ve planlanan tarih zorunludur.", variant: "destructive" });
      return;
    }

    const { name, planned_date, actual_date, description, trainer_id, location, status, exam_required } = formState;
    const duration = formState.duration_minutes === '' ? null : Number(formState.duration_minutes);
    if (duration !== null && (!Number.isInteger(duration) || duration <= 0)) {
      toast({ title: 'Süre pozitif bir tam sayı olmalıdır.', variant: 'destructive' });
      return;
    }
    const grade = Number(formState.passing_grade);
    if (exam_required && (formState.passing_grade === '' || !Number.isFinite(grade) || grade < 0 || grade > 100)) {
      toast({ title: 'Geçme notu 0 ile 100 arasında olmalıdır.', variant: 'destructive' });
      return;
    }
    const saveData = { name: name.trim(), planned_date, actual_date, description, location, status,
      trainer_id: trainer_id || null, duration_minutes: duration, exam_required,
      passing_grade: exam_required ? grade : editingTraining?.passing_grade ?? null };
    setSaving(true);
    const table = supabase.from('trainings');
    const response = await (editingTraining ? table.update(saveData).eq('id', editingTraining.id) : table.insert(saveData))
      .select('id,name').single();
    setSaving(false);

    if (response.error) {
      toast({ title: "Kayıt Başarısız", description: response.error.message, variant: "destructive" });
    } else {
      toast({ title: editingTraining ? "Eğitim Güncellendi" : "Eğitim Eklendi" });
      logAction(editingTraining ? 'UPDATE_TRAINING' : 'CREATE_TRAINING', `Eğitim: ${response.data.name}`, user);
      fetchData();
      setShowFormDialog(false);
      setEditingTraining(null);
    }
  };

  const openForm = (training = null) => {
    if (training) {
      setEditingTraining(training);
      setFormState({
        ...training,
        description: training.description || '',
        location: training.location || '',
        exam_required: hasExam(training),
        duration_minutes: training.duration_minutes ?? '',
        passing_grade: training.passing_grade ?? 80,
        planned_date: new Date(training.planned_date).toISOString().split('T')[0],
        actual_date: training.actual_date ? new Date(training.actual_date).toISOString().split('T')[0] : null
      });
    } else {
      setEditingTraining(null);
      setFormState(getInitialFormState());
    }
    setShowFormDialog(true);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Planlandı': return 'bg-yellow-100 text-yellow-800';
      case 'Devam Ediyor': return 'bg-blue-100 text-blue-800';
      case 'Tamamlandı': return 'bg-green-100 text-green-800';
      case 'İptal Edildi': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const handleGenerateDetailedReport = async () => {
    try {
      toast({ title: "Detaylı eğitim raporu hazırlanıyor...", description: "Tüm eğitim verileri toplanıyor." });

      const filteredData = activeTab === 'data' ? filteredTrainings : trainings;
      const ids = new Set(filteredData.map(t => t.id));
      const included = row => ids.has(row.training_id);
      const allParticipants = participants.filter(included);
      const allCertificates = certificates.filter(included);
      const examResults = results.filter(included);

      const trainingsByStatus = filteredData.reduce((acc, t) => {
        const status = t.status || 'Belirtilmemiş';
        if (!acc[status]) acc[status] = 0;
        acc[status]++;
        return acc;
      }, {});

      const participantsByTraining = filteredData.reduce((acc, t) => {
        const participants = allParticipants.filter(p => p.training_id === t.id);
        acc[t.id] = {
          total: participants.length,
          attended: participants.filter(p => p.participation_status === 'Katıldı').length,
          certificates: allCertificates.filter(c => c.training_id === t.id).length
        };
        return acc;
      }, {});

      // Eğitmen bazlı analiz
      const byTrainer = filteredData.reduce((acc, t) => {
        const trainerName = t.trainer ? `${t.trainer.first_name} ${t.trainer.last_name}` : 'Belirtilmemiş';
        if (!acc[trainerName]) acc[trainerName] = { total: 0, completed: 0, participants: 0 };
        acc[trainerName].total++;
        if (t.status === 'Tamamlandı') acc[trainerName].completed++;
        const trainingParticipants = allParticipants.filter(p => p.training_id === t.id);
        acc[trainerName].participants += trainingParticipants.length;
        return acc;
      }, {});

      // Katılımcı başarı analizi (sınav sonuçları)
      const successfulExams = examResults.filter(e => e.status === 'Başarılı').length;
      const failedExams = examResults.filter(e => e.status === 'Başarısız').length;
      const examSuccessRate = examResults.length > 0 ? Math.round((successfulExams / examResults.length) * 100) : 0;

      const totalParticipants = allParticipants.length;
      const totalAttended = allParticipants.filter(p => p.participation_status === 'Katıldı').length;
      const totalCertificates = allCertificates.length;

      const reportId = `RPR-TRAINING-DET-${format(new Date(), 'yyyyMMdd')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const reportData = {
        title: 'Eğitim Planlama - Detaylı Rapor',
        reportId,
        filters: {
          'Durum Filtresi': activeTab !== 'data' || filterStatus === 'all' ? 'Tümü' : filterStatus,
          'Toplam Eğitim Sayısı': filteredData.length.toString()
        },
        kpiCards: [
          { title: 'Toplam Eğitim', value: filteredData.length.toString() },
          { title: 'Planlanan Eğitimler', value: (trainingsByStatus['Planlandı'] || 0).toString() },
          { title: 'Devam Eden Eğitimler', value: (trainingsByStatus['Devam Ediyor'] || 0).toString() },
          { title: 'Tamamlanan Eğitimler', value: (trainingsByStatus['Tamamlandı'] || 0).toString() },
          { title: 'Toplam Katılımcı', value: totalParticipants.toString() },
          { title: 'Katılan Katılımcı', value: totalAttended.toString() },
          { title: 'Verilen Sertifika', value: totalCertificates.toString() },
          { title: 'Katılım Oranı', value: totalParticipants > 0 ? `%${Math.round((totalAttended / totalParticipants) * 100)}` : '%0' },
          { title: 'Sınav Başarı Oranı', value: examResults.length ? `%${examSuccessRate}` : 'Sınav sonucu yok' },
          { title: 'Başarılı Sınav', value: successfulExams.toString() },
          { title: 'Başarısız Sınav', value: failedExams.toString() },
          { title: 'Farklı Eğitmen', value: Object.keys(byTrainer).length.toString() }
        ],
        sections: [
          monthlyTrend(filteredData, trainingDate, 'Aylık eğitim sayısı (gerçekleşen veya planlanan tarih)', 'Eğitim'),
          { title: 'Katılıma göre eğitim süresi', headers: ['Eğitim', 'Tarih', 'Katılan', 'Dakika', 'Kişi × dakika'],
            rows: filteredData.filter(t => t.status !== 'İptal Edildi').map(t => {
              const n = participantsByTraining[t.id].attended;
              return [t.name, trainingDate(t), n, t.duration_minutes || null, t.duration_minutes ? n * t.duration_minutes : null];
            }) },
          {
            title: 'EĞİTİM LİSTESİ',
            headers: ['Eğitim Adı', 'Eğitmen', 'Planlanan Tarih', 'Gerçekleşen Tarih', 'Dakika', 'Sınav', 'Durum', 'Katılımcı', 'Katılan', 'Sertifika'],
            rows: filteredData.map(t => {
              const participants = participantsByTraining[t.id] || { total: 0, attended: 0, certificates: 0 };
              return [
                t.name || '-',
                t.trainer ? `${t.trainer.first_name} ${t.trainer.last_name}` : 'N/A',
                t.planned_date ? format(new Date(t.planned_date), 'dd.MM.yyyy', { locale: tr }) : '-',
                t.actual_date ? format(new Date(t.actual_date), 'dd.MM.yyyy', { locale: tr }) : '-',
                t.duration_minutes ?? 'Eksik', hasExam(t) ? 'Var' : 'Yok',
                t.status || 'Belirtilmemiş',
                participants.total.toString(),
                participants.attended.toString(),
                participants.certificates.toString()
              ];
            })
          },
          {
            title: 'EĞİTMEN BAZLI ANALİZ',
            headers: ['Eğitmen', 'Toplam Eğitim', 'Tamamlanan', 'Toplam Katılımcı', 'Tamamlanma Oranı'],
            rows: Object.entries(byTrainer)
              .sort((a, b) => b[1].total - a[1].total)
              .map(([trainer, data]) => [
                trainer,
                data.total.toString(),
                data.completed.toString(),
                data.participants.toString(),
                data.total > 0 ? `%${Math.round((data.completed / data.total) * 100)}` : '%0'
              ])
          },
          {
            title: 'DURUM BAZLI ÖZET',
            headers: ['Durum', 'Eğitim Sayısı', 'Oran (%)'],
            rows: Object.entries(trainingsByStatus)
              .sort((a, b) => b[1] - a[1])
              .map(([status, count]) => [
                status,
                count.toString(),
                `%${((count / filteredData.length) * 100).toFixed(1)}`
              ])
          }
        ],
        signatureFields: [
          { title: 'Hazırlayan', name: user?.user_metadata?.name || 'Sistem Kullanıcısı', role: ' ' },
          { title: 'Kontrol Eden', name: '', role: '..................' },
          { title: 'Onaylayan', name: '', role: '..................' }
        ]
      };

      await openPrintWindow(reportData, toast);
    } catch (error) {
      console.error('Detaylı rapor hatası:', error);
      toast({
        title: "Rapor Oluşturulamadı",
        description: error.message || "Rapor oluşturulurken bir hata oluştu.",
        variant: "destructive"
      });
    }
  };

  const handleRowClick = (trainingId) => {
    navigate(`/trainings/${trainingId}`);
  };

  const handleEditClick = (e, training) => {
    e.stopPropagation();
    openForm(training);
  };

  const filteredTrainings = useMemo(() => {
    const term = normalizeSearch(searchTerm);
    return sortTrainings(trainings.filter(t =>
      (filterStatus === 'all' || t.status === filterStatus) &&
      normalizeSearch([t.name, t.description, t.trainer_name, t.location].join(' ')).includes(term)
    ), sortOrder);
  }, [trainings, searchTerm, filterStatus, sortOrder]);

  if (loadError) return <Card className="p-6 space-y-4"><p role="alert">Eğitim verileri yüklenemedi. {loadError}</p><Button onClick={fetchData}>Tekrar dene</Button></Card>;
  if (loading) return <div className="p-12 text-center text-slate-500">Eğitimler yükleniyor…</div>;

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card>
          <CardHeader>
            <div className="flex flex-wrap gap-3 justify-between items-center">
              <div>
                <CardTitle className="flex items-center space-x-2"><BookOpen className="h-5 w-5" /><span>Personel Eğitim Yönetimi</span></CardTitle>
                <CardDescription>Planlanan ve tamamlanan personel eğitimlerini, dokümanlarını ve sınavlarını yönetin.</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => openForm()}><Plus className="h-4 w-4 mr-2" />Yeni Eğitim Planla</Button>
                {activeTab !== 'people' && <Button variant="outline" onClick={handleGenerateDetailedReport}><Download className="h-4 w-4 mr-2" />Detaylı Rapor</Button>}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="mb-4 flex-wrap h-auto">
                <TabsTrigger value="data" className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4" /> Eğitim Listesi
                </TabsTrigger>
                <TabsTrigger value="people" className="gap-2"><Users className="w-4 h-4"/>Personel Geçmişi</TabsTrigger>
                <TabsTrigger value="analysis" className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" /> Detaylı Analiz
                </TabsTrigger>
              </TabsList>

              <TabsContent value="people">
                <EmployeeTrainingHistory employees={employees} trainings={trainings} participants={participants} />
              </TabsContent>
              <TabsContent value="data">
                {/* Filtreler */}
                <div className="flex flex-col sm:flex-row gap-2 mb-4 p-2 bg-gray-50 rounded-lg">
                  <div className="relative flex-grow">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input placeholder="Eğitim, eğitmen veya yer ara" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-10" />
                  </div>
                  <select aria-label="Tarih sıralaması" className="border px-3 rounded-md text-sm h-10 bg-white" value={sortOrder} onChange={e => setSortOrder(e.target.value)}>
                    <option value="newest">Tarih · en yeni önce</option>
                    <option value="oldest">Tarih · en eski önce</option>
                    <option value="planned">Plan tarihi · en yeni önce</option>
                  </select>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="Durum" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tümü</SelectItem>
                      <SelectItem value="Planlandı">Planlandı</SelectItem>
                      <SelectItem value="Devam Ediyor">Devam Ediyor</SelectItem>
                      <SelectItem value="Tamamlandı">Tamamlandı</SelectItem>
                      <SelectItem value="İptal Edildi">İptal Edildi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <p className="mb-3 text-sm text-slate-500">{filteredTrainings.length} eğitim · {sortOrder === 'planned' ? 'Plan tarihine göre sıralı.' : 'Gerçekleşme tarihi yoksa plan tarihi kullanılır.'}</p>
                <div className="border rounded-lg overflow-x-auto max-h-[600px] overflow-y-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Eğitim Adı</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Planlanan Tarih</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Gerçekleşen Tarih</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Süre / Sınav</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Durum</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Eğitmen</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">İşlemler</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {filteredTrainings.map((training) => (
                        <tr key={training.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => handleRowClick(training.id)}>
                          <td className="px-4 py-4 min-w-44 text-sm font-medium text-gray-900"><button className="text-left hover:underline" onClick={e => { e.stopPropagation(); handleRowClick(training.id); }}>{training.name}</button></td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">{new Date(training.planned_date).toLocaleDateString('tr-TR')}</td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                            {training.actual_date ? new Date(training.actual_date).toLocaleDateString('tr-TR') : <span className="text-gray-400 italic">Henüz gerçekleşmedi</span>}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm">
                            {training.duration_minutes ? training.duration_minutes + ' dk' : <span className="text-amber-700">Süre eksik</span>}
                            <div className="text-xs text-slate-500">{hasExam(training) ? 'Sınavlı' : 'Sınavsız'}</div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm"><span className={`inline-flex px-2 py-1 font-semibold rounded-full ${getStatusColor(training.status)}`}>{training.status}</span></td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">{training.trainer_name}</td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center space-x-2">
                              <Button variant="outline" size="sm" aria-label="Eğitimi düzenle" onClick={(e) => handleEditClick(e, training)} className="h-8 w-8 p-0"><Edit className="h-4 w-4" /></Button>
                              <Button variant="outline" size="sm" className="h-8 w-8 p-0" aria-label="Dokümanları aç" onClick={() => navigate('/trainings/' + training.id + '?tab=documents')}><Upload className="h-4 w-4"/></Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredTrainings.length === 0 && <div className="text-center py-8 text-gray-500"><BookOpen className="h-8 w-8 mx-auto mb-2" /><p>Eğitim bulunamadı.</p></div>}
                </div>
              </TabsContent>

              <TabsContent value="analysis">
                {analysisData ? (
                  <div className="space-y-6">
                    {/* KPI Kartları */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <Card className="bg-gradient-to-br from-blue-50 to-blue-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-blue-600">Toplam Eğitim</p>
                              <p className="text-3xl font-bold text-blue-900">{analysisData.total}</p>
                            </div>
                            <BookOpen className="h-8 w-8 text-blue-500" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-gradient-to-br from-green-50 to-green-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-green-600">Tamamlanan</p>
                              <p className="text-3xl font-bold text-green-900">{analysisData.completed}</p>
                            </div>
                            <CheckCircle className="h-8 w-8 text-green-500" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-gradient-to-br from-purple-50 to-purple-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-purple-600">Toplam Katılımcı</p>
                              <p className="text-3xl font-bold text-purple-900">{analysisData.totalParticipants}</p>
                            </div>
                            <Users className="h-8 w-8 text-purple-500" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-yellow-600">Verilen Sertifika</p>
                              <p className="text-3xl font-bold text-yellow-900">{analysisData.totalCertificates}</p>
                            </div>
                            <Award className="h-8 w-8 text-yellow-500" />
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* İkinci Satır KPI */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <Card className="bg-gradient-to-br from-indigo-50 to-indigo-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-indigo-600">Katılım Oranı</p>
                              <p className="text-3xl font-bold text-indigo-900">%{analysisData.attendanceRate}</p>
                            </div>
                            <Target className="h-8 w-8 text-indigo-500" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-gradient-to-br from-emerald-50 to-emerald-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-emerald-600">Başarı Oranı</p>
                              <p className="text-3xl font-bold text-emerald-900">{analysisData.successRate}</p>
                            </div>
                            <TrendingUp className="h-8 w-8 text-emerald-500" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-gradient-to-br from-orange-50 to-orange-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-orange-600">Planlanan</p>
                              <p className="text-3xl font-bold text-orange-900">{analysisData.planned}</p>
                            </div>
                            <BookOpen className="h-8 w-8 text-orange-500" />
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-gradient-to-br from-cyan-50 to-cyan-100">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-cyan-600">Devam Eden</p>
                              <p className="text-3xl font-bold text-cyan-900">{analysisData.inProgress}</p>
                            </div>
                            <BookOpen className="h-8 w-8 text-cyan-500" />
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Grafikler */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Durum Dağılımı */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-lg flex items-center gap-2">
                            <Target className="h-5 w-5" /> Eğitim Durumu Dağılımı
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ResponsiveContainer width="100%" height={300}>
                            <PieChart>
                              <Pie
                                data={analysisData.statusData}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={100}
                                paddingAngle={3}
                                dataKey="value"
                                label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                              >
                                {analysisData.statusData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip formatter={(value) => [value + ' eğitim', '']} />
                              <Legend />
                            </PieChart>
                          </ResponsiveContainer>
                        </CardContent>
                      </Card>

                      {/* Aylık Trend */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-lg flex items-center gap-2">
                            <TrendingUp className="h-5 w-5" /> Aylık Eğitim Trendi
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ResponsiveContainer width="100%" height={300}>
                            <AreaChart data={analysisData.monthlyData}>
                              <CartesianGrid strokeDasharray="3 3" />
                              <XAxis dataKey="month" fontSize={11} />
                              <YAxis fontSize={12} />
                              <Tooltip />
                              <Legend />
                              <Area type="monotone" dataKey="planned" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.3} name="Planlanan" />
                              <Area type="monotone" dataKey="completed" stroke="#10B981" fill="#10B981" fillOpacity={0.3} name="Tamamlanan" />
                            </AreaChart>
                          </ResponsiveContainer>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Eğitmen ve Katılım */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Eğitmen Bazlı */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-lg flex items-center gap-2">
                            <Users className="h-5 w-5" /> Eğitmen Bazlı Analiz
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={analysisData.trainerData} layout="vertical">
                              <CartesianGrid strokeDasharray="3 3" />
                              <XAxis type="number" fontSize={12} />
                              <YAxis dataKey="name" type="category" fontSize={10} width={100} />
                              <Tooltip />
                              <Legend />
                              <Bar dataKey="completed" stackId="a" fill="#10B981" name="Tamamlandı" />
                              <Bar dataKey="total" fill="#3B82F6" name="Toplam" radius={[0, 4, 4, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </CardContent>
                      </Card>

                      {/* Katılım Durumu */}
                      {analysisData.participationData.length > 0 && (
                        <Card>
                          <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                              <CheckCircle className="h-5 w-5" /> Katılım Durumu
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <ResponsiveContainer width="100%" height={300}>
                              <PieChart>
                                <Pie
                                  data={analysisData.participationData}
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={60}
                                  outerRadius={100}
                                  paddingAngle={3}
                                  dataKey="value"
                                  label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                                >
                                  {analysisData.participationData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                  ))}
                                </Pie>
                                <Tooltip formatter={(value) => [value + ' kişi', '']} />
                                <Legend />
                              </PieChart>
                            </ResponsiveContainer>
                          </CardContent>
                        </Card>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-20 text-gray-500">
                    <BarChart3 className="h-16 w-16 mx-auto mb-4 text-gray-300" />
                    <p>Analiz için yeterli veri bulunmuyor.</p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </motion.div>

      <Dialog open={showFormDialog} onOpenChange={setShowFormDialog}>
        <DialogContent className="sm:max-w-[600px] bg-white rounded-xl shadow-2xl p-0 overflow-hidden border-0">
          <DialogHeader className="bg-gradient-to-r from-purple-600 to-purple-500 p-6 text-white">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/20 rounded-lg"><Save className="h-5 w-5" /></div>
              <div>
                <DialogTitle className="text-xl font-bold text-white">{editingTraining ? 'Eğitimi Düzenle' : 'Yeni Eğitim Planla'}</DialogTitle>
              </div>
            </div>
          </DialogHeader>
          <div className="p-6 grid grid-cols-2 gap-4 modal-body-scroll">
            <div className="col-span-2 space-y-2"><Label className="font-medium text-gray-700">Eğitim Adı *</Label><Input className="rounded-lg border-gray-300 focus:border-purple-500 focus:ring-purple-500" placeholder="Örn: MAG Kaynakçılığı Temelleri" value={formState.name} onChange={(e) => setFormState({ ...formState, name: e.target.value })} /></div>
            <div className="col-span-2 space-y-2"><Label className="font-medium text-gray-700">Açıklama</Label><Input className="rounded-lg border-gray-300 focus:border-purple-500 focus:ring-purple-500" placeholder="Eğitimin amacı ve içeriği" value={formState.description} onChange={(e) => setFormState({ ...formState, description: e.target.value })} /></div>
            <div className="space-y-2"><Label className="font-medium text-gray-700">Planlanan Tarih *</Label><Input className="rounded-lg border-gray-300 focus:border-purple-500 focus:ring-purple-500" type="date" value={formState.planned_date} onChange={(e) => setFormState({ ...formState, planned_date: e.target.value })} /></div>
            <div className="space-y-2"><Label className="font-medium text-gray-700">Gerçekleşen Tarih</Label><Input className="rounded-lg border-gray-300 focus:border-purple-500 focus:ring-purple-500" type="date" value={formState.actual_date || ''} onChange={(e) => setFormState({ ...formState, actual_date: e.target.value || null })} /></div>
            <div className="space-y-2"><Label className="font-medium text-gray-700">Eğitim Yeri</Label><Input className="rounded-lg border-gray-300 focus:border-purple-500 focus:ring-purple-500" placeholder="Örn: Konferans Salonu" value={formState.location} onChange={(e) => setFormState({ ...formState, location: e.target.value })} /></div>
            <div className="space-y-2 min-w-0"><Label className="font-medium text-gray-700">Eğitmen</Label><Combobox options={employeeOptions} value={formState.trainer_id} onSelect={(value) => setFormState({ ...formState, trainer_id: value })} placeholder="Eğitmen Seç" searchPlaceholder="Personel ara..." emptyPlaceholder="Personel bulunamadı." /></div>
            <div className="space-y-2"><Label className="font-medium text-gray-700">Durum</Label><Select value={formState.status} onValueChange={status => setFormState({ ...formState, status })}><SelectTrigger className="rounded-lg border-gray-300"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Planlandı">Planlandı</SelectItem><SelectItem value="Devam Ediyor">Devam Ediyor</SelectItem><SelectItem value="Tamamlandı">Tamamlandı</SelectItem><SelectItem value="İptal Edildi">İptal Edildi</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="duration">Eğitim süresi (dk)</Label>
              <Input id="duration" type="number" min="1" step="1" placeholder="Örn. 45" value={formState.duration_minutes} onChange={e => setFormState({ ...formState, duration_minutes: e.target.value })} />
            </div>
            <label className="flex gap-2 items-center text-sm font-medium">
              <input type="checkbox" className="w-4 h-4" checked={formState.exam_required} onChange={e => setFormState({ ...formState, exam_required: e.target.checked })} />Sınav yapılacak
            </label>
            {formState.exam_required && <div className="space-y-2"><Label htmlFor="grade">Geçme notu (%)</Label>
              <Input id="grade" type="number" min="0" max="100" value={formState.passing_grade} onChange={e => setFormState({ ...formState, passing_grade: e.target.value })} />
            </div>}
          </div>
          <DialogFooter className="p-6 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
            <Button variant="outline" className="rounded-lg" onClick={() => setShowFormDialog(false)}>İptal</Button>
            <Button className="rounded-lg bg-purple-600 hover:bg-purple-700" disabled={saving} onClick={handleSave}><Save className="h-4 w-4 mr-2" />{editingTraining ? 'Güncelle' : 'Kaydet'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TrainingPlan;