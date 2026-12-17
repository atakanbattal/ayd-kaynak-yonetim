import React, { useState, useEffect, useCallback } from 'react';
    import { supabase } from '@/lib/customSupabaseClient';
    import { useToast } from '@/components/ui/use-toast';
    import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
    import { Button } from '@/components/ui/button';
    import { Loader2, Award, Download, RefreshCw } from 'lucide-react';
    import { openPrintWindow } from '@/lib/utils';

    const CertificateSystem = ({ trainingId, trainingName, trainer, canceled, examRequired, passingGrade }) => {
      const [certificates, setCertificates] = useState([]);
      const [successfulParticipants, setSuccessfulParticipants] = useState([]);
      const [allParticipants, setAllParticipants] = useState([]);
      const [loading, setLoading] = useState(true);
      const { toast } = useToast();
    
      const fetchData = useCallback(async () => {
        setLoading(true);
        
        const { data: resultsData, error: resultsError } = examRequired
          ? await supabase.from('training_exam_results').select('participant_id,percentage,status').eq('training_id', trainingId)
          : { data: [] };

        // Kayıtlı katılımcılar (Bekleniyor + Katıldı; Katılmadı hariç — sertifika verilmeyecekler)
        const { data: allParticipantsData, error: allParticipantsError } = await supabase
          .from('training_participants')
          .select('id, participation_status, employee:employees(id, first_name, last_name)')
          .eq('training_id', trainingId)
          .or('participation_status.is.null,participation_status.neq.Katılmadı');
    
        const { data: certsData, error: certsError } = await supabase
          .from('training_certificates')
          .select('*')
          .eq('training_id', trainingId);
    
        if (resultsError || certsError || allParticipantsError) {
          toast({ title: 'Hata', description: 'Veriler alınamadı.', variant: 'destructive' });
        } else {
          setSuccessfulParticipants(resultsData.filter(r => r.percentage != null
            ? Number(r.percentage) >= Number(passingGrade) : r.status === 'Başarılı'));
          setAllParticipants(allParticipantsData || []);
          setCertificates(certsData || []);
        }
        setLoading(false);
      }, [trainingId, toast, examRequired, passingGrade]);
    
      useEffect(() => {
        fetchData();
      }, [fetchData]);
    
      const [issuing, setIssuing] = useState(false);
      const eligible = canceled ? [] : allParticipants.filter(p => p.participation_status === 'Katıldı' &&
        (!examRequired || successfulParticipants.some(r => r.participant_id === p.id)) &&
        !certificates.some(c => c.participant_id === p.id));

      const handleGenerateCertificates = async () => {
        if (issuing || !eligible.length) return;
        setIssuing(true);
        const certsToCreate = eligible
          .map(p => ({
            training_id: trainingId,
            participant_id: p.id,
            certificate_number: `AYD-CERT-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            issue_date: new Date().toISOString(),
          }));
    
        const { error } = await supabase.from('training_certificates').insert(certsToCreate);
    
        setIssuing(false);
        if (error) {
          toast({ title: 'Hata', description: error.message || 'Sertifikalar oluşturulamadı.', variant: 'destructive' });
        } else {
          toast({ title: 'Başarılı', description: `${certsToCreate.length} adet yeni sertifika kaydı oluşturuldu.` });
          fetchData();
        }
      };

      const handleDownloadCertificate = (participant) => {
        // Hem successfulParticipants hem de allParticipants için çalışacak şekilde düzenle
        const participantId = participant.participant?.id || participant.id;
        const employee = participant.participant?.employee || participant.employee;
        
        const certificate = certificates.find(c => c.participant_id === participantId);
        if (!certificate) {
             toast({ title: 'Hata', description: 'Sertifika verisi bulunamadı.', variant: 'destructive' });
             return;
        }

        // Eğitmen adını formatla: İsim camel case (ilk harf büyük), soyisim tamamen büyük
        const formatTrainerName = (trainer) => {
          if (!trainer) return 'Eğitmen';
          const firstName = trainer.first_name ? trainer.first_name.charAt(0).toUpperCase() + trainer.first_name.slice(1).toLowerCase() : '';
          const lastName = trainer.last_name ? trainer.last_name.toUpperCase() : '';
          return `${firstName} ${lastName}`.trim();
        };

        const reportData = {
          title: `Sertifika - ${employee.first_name} ${employee.last_name}`,
          certificateData: {
            participantName: `${employee.first_name} ${employee.last_name}`,
            trainingName: trainingName,
            issueDate: new Date(certificate.issue_date).toLocaleDateString('tr-TR'),
            certificateNumber: certificate.certificate_number,
            trainerName: formatTrainerName(trainer),
          }
        };
        openPrintWindow(reportData, toast);
      };
      
      // Eğitim adına göre tüm sertifikaları otomatik bas
      const handlePrintAllCertificates = async () => {
        // Tüm katılımcılar için sertifikaları bul
        const allParticipantsWithCerts = allParticipants
          .map(p => ({
            id: p.id,
            employee: p.employee,
            certificate: certificates.find(c => c.participant_id === p.id),
          }))
          .filter(p => p.certificate); // Sadece sertifikası olanları al
        
        if (allParticipantsWithCerts.length === 0) {
          toast({ 
            title: 'Uyarı', 
            description: 'Yazdırılacak sertifika bulunamadı. Önce sertifikaları oluşturun.', 
            variant: 'default' 
          });
          return;
        }
        
        toast({ 
          title: 'Bilgi', 
          description: `${allParticipantsWithCerts.length} adet sertifika yazdırılıyor...` 
        });
        
        // Her sertifikayı sırayla yazdır (kısa gecikme ile)
        for (let i = 0; i < allParticipantsWithCerts.length; i++) {
          const p = allParticipantsWithCerts[i];
          setTimeout(() => {
            handleDownloadCertificate(p);
          }, i * 500); // Her sertifika arasında 500ms bekle
        }
      };
    
      if (loading) {
        return <div className="flex justify-center items-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
      }
    
      // Tüm katılımcılar için sertifika listesi oluştur
      const participantsWithCerts = allParticipants.map(p => {
        const sp = successfulParticipants.find(r => r.participant_id === p.id);
        return {
          id: p.id,
          participationStatus: p.participation_status,
          participant: { id: p.id, employee: p.employee },
          certificate: certificates.find(c => c.participant_id === p.id),
          isSuccessful: !!sp
        };
      });
      
      const hasCertificates = participantsWithCerts.filter(p => p.certificate).length > 0;
    
      return (
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle>Sertifika Yönetimi</CardTitle>
                <CardDescription>{canceled ? 'İptal edilen eğitim için sertifika oluşturulamaz.' : examRequired ? 'Katıldı işaretlenen ve sınavı geçen personel için sertifika oluşturulur.' : 'Sınavsız eğitimde katılım yeterlidir. Bekleyenler için önce yoklama girin.'}</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={handleGenerateCertificates} disabled={issuing || !eligible.length}>
                  <RefreshCw className="mr-2 h-4 w-4" /> Sertifika oluştur ({eligible.length})
                </Button>
                <Button
                  onClick={handlePrintAllCertificates} 
                  disabled={!hasCertificates}
                  variant="outline"
                >
                  <Download className="mr-2 h-4 w-4" /> Tümünü Yazdır ({trainingName})
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {participantsWithCerts.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Award className="mx-auto h-10 w-10 text-gray-400" />
                <p className="mt-2 text-lg">Sertifika için uygun katılımcı yok.</p>
                <p className="text-sm mt-1">Katılımcılar sekmesinden ekleyin; &quot;Katılmadı&quot; işaretlenenler bu listede görünmez.</p>
              </div>
            ) : (
              <div className="border rounded-lg">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Personel</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Katılım</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Sınav</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Sertifika Durumu</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {participantsWithCerts.map(p => (
                      <tr key={p.id}>
                        <td className="px-4 py-2 whitespace-nowrap text-sm font-medium">
                          {p.participant.employee?.first_name} {p.participant.employee?.last_name}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-600">
                          {p.participationStatus || '—'}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                          {!examRequired ? 'Sınavsız' : p.isSuccessful ? (
                            <span className="text-green-600 font-semibold">Başarılı</span>
                          ) : (
                            <span className="text-gray-500">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                          {p.certificate ? (
                            <span className="text-green-600 font-semibold">Oluşturuldu</span>
                          ) : (
                            <span className="text-yellow-600 font-semibold">Bekliyor</span>
                          )}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                          <Button variant="ghost" size="icon" disabled={!p.certificate} onClick={() => handleDownloadCertificate(p)}>
                            <Download className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      );
    };
    
    export default CertificateSystem;