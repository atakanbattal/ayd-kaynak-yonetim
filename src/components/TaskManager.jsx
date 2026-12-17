import { readAllRows } from '@/lib/readAllRows';
import { monthlyTrend } from '@/lib/reportSections';
import React, { useState, useEffect, useMemo } from 'react';
import { DndContext, closestCorners, PointerSensor, useSensor, useSensors, useDroppable, DragOverlay } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'framer-motion';
import { Plus, GripVertical, Calendar as CalendarIcon, User, AlertCircle, CheckCircle, Loader, Search, X as XIcon, Tag, Trash2, Edit, BarChart3, TrendingUp, Target, Clock, Download, Folder, FolderPlus, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DatePicker } from '@/components/ui/date-range-picker';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import { cn, logAction, openPrintWindow, formatCurrency } from '@/lib/utils';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { Combobox } from '@/components/ui/combobox';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, LineChart, Line, CartesianGrid, AreaChart, Area } from 'recharts';

const CHART_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];

const priorityMap = {
  low: { label: 'Düşük', icon: <CheckCircle className="h-4 w-4 text-gray-500" />, color: 'text-gray-500' },
  medium: { label: 'Orta', icon: <Loader className="h-4 w-4 text-blue-500" />, color: 'text-blue-500' },
  high: { label: 'Yüksek', icon: <AlertCircle className="h-4 w-4 text-yellow-500" />, color: 'text-yellow-500' },
  critical: { label: 'Kritik', icon: <AlertCircle className="h-4 w-4 text-red-500" />, color: 'text-red-500' },
};

const statusMap = {
  'todo': 'Beklemede',
  'in-progress': 'Devam Ediyor',
  'done': 'Tamamlandı'
};

const TaskCard = ({ task, onSelect, compact = false }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.8 : 1,
    zIndex: isDragging ? 9999 : 1,
    position: 'relative'
  };
  const priority = priorityMap[task.priority] || priorityMap.medium;

  if (compact) {
    return (
      <div ref={setNodeRef} style={style} {...attributes} data-task-id={task.id} className={isDragging ? 'z-[9999]' : ''}>
        <Card className={`hover:shadow-md transition-shadow cursor-pointer ${isDragging ? 'shadow-2xl ring-2 ring-blue-400' : ''}`} onClick={() => onSelect(task)}>
          <CardContent className="p-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <p className={`font-medium text-xs leading-snug ${isDragging ? 'text-gray-900' : ''}`}>{task.title}</p>
                <p className={`text-xs mt-1 truncate ${isDragging ? 'text-gray-700' : 'text-gray-500'}`}>{task.assignee_name}</p>
              </div>
              <div {...listeners} className="cursor-grab active:cursor-grabbing p-1 text-gray-400 hover:text-gray-600 touch-none flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                <GripVertical className="h-3 w-3" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} className={`mb-3 ${isDragging ? 'z-[9999]' : ''}`} data-task-id={task.id}>
      <Card className={`hover:shadow-md transition-shadow ${isDragging ? 'shadow-2xl ring-2 ring-blue-400' : ''}`}>
        <CardContent className="p-3">
          <div className="flex items-start justify-between">
            <div className="flex-1 cursor-pointer" onClick={() => onSelect(task)}>
              <p className={`font-medium text-sm leading-snug ${isDragging ? 'text-gray-900' : ''}`}>{task.title}</p>
            </div>
            <div {...listeners} className="cursor-grab active:cursor-grabbing p-1 text-gray-400 hover:text-gray-600 touch-none">
              <GripVertical className="h-4 w-4" />
            </div>
          </div>
          <div className="cursor-pointer" onClick={() => onSelect(task)}>
            {task.description && <p className={`text-xs mt-2 line-clamp-2 ${isDragging ? 'text-gray-700' : 'text-gray-600'}`}>{task.description}</p>}
            <div className={`flex items-center justify-between mt-3 text-xs ${isDragging ? 'text-gray-700' : 'text-gray-500'}`}>
              <div className="flex items-center space-x-2 overflow-hidden">
                <div className={`flex items-center space-x-1 ${priority.color}`}>{React.cloneElement(priority.icon, {})}<span>{priority.label}</span></div>
                {task.due_date && <div className="flex items-center space-x-1"><CalendarIcon className="h-3 w-3" /><span>{format(new Date(task.due_date), 'dd MMM', { locale: tr })}</span></div>}
                {task.tags && task.tags.split(',').map(tag => tag.trim() && <div key={tag} className="flex items-center space-x-1 bg-gray-200 px-1.5 py-0.5 rounded"><Tag className="h-3 w-3" /><span>{tag}</span></div>)}
              </div>
              <div className="flex items-center space-x-1 flex-shrink-0"><User className="h-3 w-3" /><span>{task.assignee_name}</span></div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

const TaskColumn = ({ id, title, tasks, onSelectTask }) => {
  const { setNodeRef, isOver } = useDroppable({
    id,
    data: {
      type: 'column',
      status: id
    }
  });

  return (
    <div
      ref={setNodeRef}
      className={`bg-gray-100 rounded-lg p-3 w-full md:w-1/3 transition-colors ${isOver ? 'bg-blue-50 ring-2 ring-blue-400' : ''}`}
      data-column-id={id}
      data-status={id}
      style={{ minHeight: '400px', position: 'relative' }}
    >
      <h3 className="font-semibold text-gray-700 mb-4 px-1">{title} ({tasks.length})</h3>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div className="min-h-[350px] relative z-0">
          {tasks.length > 0 ? (
            tasks.map(task => <TaskCard key={task.id} task={task} onSelect={onSelectTask} />)
          ) : (
            <div className="text-sm text-gray-400 text-center py-8">Görevleri buraya sürükleyin</div>
          )}
        </div>
      </SortableContext>
    </div>
  );
};

const ProjectTaskColumn = ({ id, title, tasks, onSelectTask, projectId }) => {
  const columnId = `${projectId}-${id}`;
  const { setNodeRef, isOver } = useDroppable({
    id: columnId,
    data: {
      type: 'column',
      status: id,
      projectId: projectId
    }
  });

  return (
    <div
      ref={setNodeRef}
      className={`bg-white rounded-lg p-2 transition-colors ${isOver ? 'bg-blue-50 ring-2 ring-blue-400' : ''}`}
      data-column-id={columnId}
      data-status={id}
      style={{ minHeight: '200px', position: 'relative' }}
    >
      <h4 className="text-sm font-medium mb-2 flex items-center gap-1">
        {id === 'todo' && <Clock className="h-4 w-4 text-blue-600" />}
        {id === 'in-progress' && <Loader className="h-4 w-4 text-yellow-600" />}
        {id === 'done' && <CheckCircle className="h-4 w-4 text-green-600" />}
        <span className={id === 'todo' ? 'text-blue-600' : id === 'in-progress' ? 'text-yellow-600' : 'text-green-600'}>
          {title} ({tasks.length})
        </span>
      </h4>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div className="min-h-[150px] space-y-1 relative z-0">
          {tasks.length > 0 ? (
            tasks.map(task => (
              <TaskCard key={task.id} task={task} onSelect={onSelectTask} compact={true} />
            ))
          ) : (
            <div className="text-xs text-gray-400 text-center py-8">Görevleri buraya sürükleyin</div>
          )}
        </div>
      </SortableContext>
    </div>
  );
};

const TaskManager = ({ user }) => {
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isProjectFormOpen, setIsProjectFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [viewingTask, setViewingTask] = useState(null);
  const [activeTab, setActiveTab] = useState('projects');
  const [expandedProjects, setExpandedProjects] = useState({});
  const [selectedProject, setSelectedProject] = useState(null);
  const [overColumnId, setOverColumnId] = useState(null);
  const [activeTask, setActiveTask] = useState(null);
  const { toast } = useToast();
  const { user: authUser } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [filterProject, setFilterProject] = useState('all');
  const [showProjectReportDialog, setShowProjectReportDialog] = useState(false);
  const [selectedProjectForReport, setSelectedProjectForReport] = useState(null);

  // Analiz verileri
  const analysisData = useMemo(() => {
    if (!tasks.length) return null;

    const today = new Date();

    // Durum bazlı analiz
    const byStatus = {
      todo: tasks.filter(t => t.status === 'todo').length,
      inProgress: tasks.filter(t => t.status === 'in-progress').length,
      done: tasks.filter(t => t.status === 'done').length,
    };

    const statusData = [
      { name: 'Beklemede', value: byStatus.todo, color: '#3B82F6' },
      { name: 'Devam Ediyor', value: byStatus.inProgress, color: '#F59E0B' },
      { name: 'Tamamlandı', value: byStatus.done, color: '#10B981' },
    ];

    // Öncelik bazlı analiz
    const byPriority = {};
    tasks.forEach(t => {
      const priority = t.priority || 'medium';
      if (!byPriority[priority]) byPriority[priority] = 0;
      byPriority[priority]++;
    });

    const priorityData = [
      { name: 'Düşük', value: byPriority.low || 0, color: '#9CA3AF' },
      { name: 'Orta', value: byPriority.medium || 0, color: '#3B82F6' },
      { name: 'Yüksek', value: byPriority.high || 0, color: '#F59E0B' },
      { name: 'Kritik', value: byPriority.critical || 0, color: '#EF4444' },
    ].filter(d => d.value > 0);

    // Atanan bazlı analiz
    const byAssignee = {};
    tasks.forEach(t => {
      const assignee = t.assignee_name || 'Atanmamış';
      if (!byAssignee[assignee]) byAssignee[assignee] = { total: 0, done: 0, pending: 0 };
      byAssignee[assignee].total++;
      if (t.status === 'done') byAssignee[assignee].done++;
      else byAssignee[assignee].pending++;
    });

    const assigneeData = Object.entries(byAssignee)
      .map(([name, data]) => ({ name: name.length > 15 ? name.substring(0, 15) + '...' : name, ...data }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    // Geciken görevler
    const overdueTasks = tasks.filter(t => {
      if (!t.due_date || t.status === 'done') return false;
      return new Date(t.due_date) < today;
    });

    // Aylık trend
    const byMonth = {};
    tasks.forEach(t => {
      if (!t.created_at) return;
      const month = format(new Date(t.created_at), 'MMM yyyy', { locale: tr });
      if (!byMonth[month]) byMonth[month] = { created: 0, done: 0 };
      byMonth[month].created++;
      if (t.status === 'done') byMonth[month].done++;
    });

    const monthlyData = Object.entries(byMonth)
      .map(([month, data]) => ({ month, ...data }))
      .slice(-12);

    // Etiket bazlı analiz
    const byTag = {};
    tasks.forEach(t => {
      if (!t.tags) return;
      t.tags.split(',').forEach(tag => {
        const trimmedTag = tag.trim();
        if (!trimmedTag) return;
        if (!byTag[trimmedTag]) byTag[trimmedTag] = 0;
        byTag[trimmedTag]++;
      });
    });

    const tagData = Object.entries(byTag)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    // Tamamlanma oranı
    const completionRate = tasks.length > 0 ? Math.round((byStatus.done / tasks.length) * 100) : 0;

    return {
      total: tasks.length,
      byStatus,
      completionRate,
      overdue: overdueTasks.length,
      statusData,
      priorityData,
      assigneeData,
      monthlyData,
      tagData,
    };
  }, [tasks]);

  const employeeOptions = useMemo(() => employees.map(emp => ({
    value: emp.id,
    label: `${emp.registration_number} - ${emp.first_name} ${emp.last_name}`
  })).sort((a, b) => a.label.localeCompare(b.label)), [employees]);

  const initialFormState = { title: '', description: '', status: 'todo', priority: 'medium', assignee_id: null, part_code: '', tags: '', comments: [], files: [], project_id: null };
  const initialProjectFormState = { name: '', description: '', color: '#3B82F6', status: 'active' };

  const fetchTasks = async () => {
    const [tasksRes, employeesRes, projectsRes] = await Promise.all([
      supabase.from('tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('employees').select('id, first_name, last_name, registration_number').eq('is_active', true),
      supabase.from('projects').select('*').order('created_at', { ascending: true })
    ]);

    if (tasksRes.error || employeesRes.error || projectsRes.error) {
      console.error("Error fetching data:", tasksRes.error || employeesRes.error || projectsRes.error);
    } else {
      const enrichedTasks = tasksRes.data.map(task => {
        const assignee = employeesRes.data.find(e => e.id === task.assignee_id);
        const project = projectsRes.data.find(p => p.id === task.project_id);
        return {
          ...task,
          assignee_name: assignee ? `${assignee.first_name} ${assignee.last_name}` : 'Atanmamış',
          project_name: project ? project.name : 'Proje Yok',
          project_color: project ? project.color : '#6B7280'
        }
      });
      setTasks(enrichedTasks);
      setEmployees(employeesRes.data);
      setProjects(projectsRes.data || []);

      // İlk yüklemede tüm projeleri genişlet
      if (Object.keys(expandedProjects).length === 0 && projectsRes.data.length > 0) {
        const initialExpanded = {};
        projectsRes.data.forEach(p => { initialExpanded[p.id] = true; });
        initialExpanded['no-project'] = true;
        setExpandedProjects(initialExpanded);
      }
    }
  };

  const projectOptions = useMemo(() => [
    { value: '', label: 'Proje Yok' },
    ...projects.map(p => ({ value: p.id, label: p.name }))
  ], [projects]);

  useEffect(() => {
    fetchTasks();
  }, []);

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      const searchMatch = searchTerm === '' || task.title.toLowerCase().includes(searchTerm.toLowerCase()) || (task.description && task.description.toLowerCase().includes(searchTerm.toLowerCase()));
      const assigneeMatch = filterAssignee === '' || (task.assignee_name && task.assignee_name.toLowerCase().includes(filterAssignee.toLowerCase()));
      const tagMatch = filterTag === '' || (task.tags && task.tags.toLowerCase().includes(filterTag.toLowerCase()));
      const projectMatch = filterProject === '' || filterProject === 'all' || task.project_id === filterProject || (filterProject === 'no-project' && !task.project_id);
      return searchMatch && assigneeMatch && tagMatch && projectMatch;
    });
  }, [tasks, searchTerm, filterAssignee, filterTag, filterProject]);

  // Proje bazlı görevlerin gruplandırılması
  const tasksByProject = useMemo(() => {
    const grouped = { 'no-project': [] };
    projects.forEach(p => { grouped[p.id] = []; });

    filteredTasks.forEach(task => {
      if (task.project_id && grouped[task.project_id]) {
        grouped[task.project_id].push(task);
      } else {
        grouped['no-project'].push(task);
      }
    });

    return grouped;
  }, [filteredTasks, projects]);

  const toggleProjectExpand = (projectId) => {
    setExpandedProjects(prev => ({ ...prev, [projectId]: !prev[projectId] }));
  };

  const handleSaveProject = async (projectData) => {
    if (!projectData.name) {
      toast({ title: "Hata", description: "Proje adı boş olamaz.", variant: "destructive" });
      return;
    }

    let response;
    if (editingProject) {
      response = await supabase.from('projects').update(projectData).eq('id', editingProject.id).select();
    } else {
      response = await supabase.from('projects').insert(projectData).select();
    }

    if (response.error) {
      toast({ title: "Kayıt Başarısız", description: response.error.message, variant: "destructive" });
    } else {
      toast({ title: editingProject ? "Proje Güncellendi" : "Proje Oluşturuldu" });
      logAction(editingProject ? 'UPDATE_PROJECT' : 'CREATE_PROJECT', `Proje: ${response.data[0].name}`, authUser);
      fetchTasks();
      setIsProjectFormOpen(false);
      setEditingProject(null);
    }
  };

  const handleDeleteProject = async (projectId) => {
    // Önce projeye ait görevleri projeden çıkar
    await supabase.from('tasks').update({ project_id: null }).eq('project_id', projectId);
    const { error } = await supabase.from('projects').delete().eq('id', projectId);
    if (error) {
      toast({ title: "Silme Başarısız", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Proje Silindi" });
      logAction('DELETE_PROJECT', `Proje silindi: ${projectId}`, authUser);
      fetchTasks();
    }
  };

  const columns = useMemo(() => ({
    todo: filteredTasks.filter(t => t.status === 'todo'),
    'in-progress': filteredTasks.filter(t => t.status === 'in-progress'),
    done: filteredTasks.filter(t => t.status === 'done'),
  }), [filteredTasks]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleDragStart = (event) => {
    const { active } = event;
    const task = tasks.find(t => t.id === active.id);
    setActiveTask(task);
  };

  const handleDragOver = (event) => {
    const { over } = event;
    if (!over) {
      setOverColumnId(null);
      return;
    }

    const overId = over.id;
    const overData = over.data.current;

    // Kolon ID'sini bul
    let columnId = null;

    // Öncelikle data'dan status'ü kontrol et (en güvenilir yöntem)
    if (overData?.type === 'column' && overData?.status) {
      columnId = overId;
    }
    // Direkt kolon ID'leri (Kanban sekmesi için)
    else if (overId === 'todo' || overId === 'in-progress' || overId === 'done') {
      columnId = overId;
    }
    // Proje bazlı kolon ID'leri (Proje Bazlı sekme için) - regex ile kontrol
    else if (typeof overId === 'string') {
      // in-progress için özel kontrol - regex ile
      if (/in-progress$/.test(overId) || overId === 'in-progress') {
        columnId = overId;
      }
      // todo için kontrol
      else if (/todo$/.test(overId) || overId === 'todo') {
        columnId = overId;
      }
      // done için kontrol
      else if (/done$/.test(overId) || overId === 'done') {
        columnId = overId;
      }
      // Görev kartı üzerindeyse, parent kolonu bul
      else {
        const task = tasks.find(t => t.id === overId);
        if (task) {
          // Görevin bulunduğu kolonu bul - data-status kullanarak
          const status = task.status;
          const elements = document.querySelectorAll(`[data-status="${status}"]`);
          if (elements.length > 0) {
            // Aktif görevin projesine göre kolonu bul
            const activeId = event.active?.id;
            const activeTask = tasks.find(t => t.id === activeId);
            if (activeTask && activeTask.project_id) {
              for (const element of elements) {
                const colId = element.getAttribute('data-column-id');
                if (colId && colId.startsWith(activeTask.project_id + '-')) {
                  columnId = colId;
                  break;
                }
              }
            }
            // Bulunamazsa ilk kolonu kullan
            if (!columnId && elements.length > 0) {
              columnId = elements[0].getAttribute('data-column-id') || overId;
            }
          }
        }
      }
    }

    setOverColumnId(columnId);
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!over) {
      setOverColumnId(null);
      setActiveTask(null);
      return;
    }

    const activeId = active.id;
    const overId = over.id;
    const overData = over.data.current;

    let overContainer = null;

    // 1. Öncelikle data'dan status'ü kontrol et (en güvenilir yöntem)
    if (overData?.type === 'column' && overData?.status) {
      overContainer = overData.status;
    }
    // 2. DOM'dan data-status attribute'unu kontrol et
    else {
      // Önce overId ile kolonu bul - özel karakterler için tüm kolonları kontrol et
      let columnElement = null;
      const allColumns = document.querySelectorAll('[data-column-id]');
      for (const col of allColumns) {
        const colId = col.getAttribute('data-column-id');
        if (colId === overId) {
          columnElement = col;
          break;
        }
      }

      // Eğer bulunamadıysa, overColumnId ile dene
      if (!columnElement && overColumnId) {
        for (const col of allColumns) {
          const colId = col.getAttribute('data-column-id');
          if (colId === overColumnId) {
            columnElement = col;
            break;
          }
        }
      }

      // Eğer hala bulunamadıysa, görev kartının parent kolonunu bul
      if (!columnElement) {
        const taskElement = document.querySelector(`[data-task-id="${activeId}"]`);
        if (taskElement) {
          columnElement = taskElement.closest('[data-column-id]');
        }
      }

      // Eğer hala bulunamadıysa, overId'nin bir görev ID'si olup olmadığını kontrol et
      if (!columnElement) {
        const task = tasks.find(t => t.id === overId);
        if (task) {
          // Görevin bulunduğu kolonu bul - data-status kullanarak
          const status = task.status;
          const statusColumns = document.querySelectorAll(`[data-status="${status}"]`);
          if (statusColumns.length > 0) {
            // Aktif görevin projesine göre kolonu bul
            const activeTask = tasks.find(t => t.id === activeId);
            if (activeTask && activeTask.project_id) {
              for (const col of statusColumns) {
                const colId = col.getAttribute('data-column-id');
                if (colId && colId.startsWith(activeTask.project_id + '-')) {
                  columnElement = col;
                  break;
                }
              }
            }
            // Bulunamazsa ilk kolonu kullan
            if (!columnElement && statusColumns.length > 0) {
              columnElement = statusColumns[0];
            }
          }
        }
      }

      // Kolon elementinden data-status'ü al
      if (columnElement) {
        const status = columnElement.getAttribute('data-status');
        if (status && (status === 'todo' || status === 'in-progress' || status === 'done')) {
          overContainer = status;
        }
      }
    }

    // 3. Fallback: Direkt ID kontrolü
    if (!overContainer) {
      const idToCheck = overColumnId || overId;

      // Direkt kolon ID'leri
      if (idToCheck === 'todo' || idToCheck === 'in-progress' || idToCheck === 'done') {
        overContainer = idToCheck;
      }
      // Proje bazlı kolon ID'leri - regex ile kontrol et
      else if (typeof idToCheck === 'string') {
        // in-progress için özel kontrol - regex ile
        if (/in-progress$/.test(idToCheck) || idToCheck === 'in-progress') {
          overContainer = 'in-progress';
        }
        // todo için kontrol
        else if (/todo$/.test(idToCheck) || idToCheck === 'todo') {
          overContainer = 'todo';
        }
        // done için kontrol
        else if (/done$/.test(idToCheck) || idToCheck === 'done') {
          overContainer = 'done';
        }
        // Görev kartı üzerindeyse, görevin status'ünü kullan (aynı kolona bırakıldı demektir)
        else {
          const task = tasks.find(t => t.id === overId);
          if (task) {
            overContainer = task.status;
          }
        }
      }
    }

    setOverColumnId(null);
    setActiveTask(null);

    // Eğer kolon bulunamadıysa veya aynı kolona bırakıldıysa işlem yapma
    if (!overContainer) {
      console.log('Kolon bulunamadı:', { overId, overData, activeId, overColumnId });
      setActiveTask(null);
      return;
    }

    const activeTask = tasks.find(t => t.id === activeId);
    if (!activeTask) {
      console.log('Aktif görev bulunamadı:', activeId);
      return;
    }

    if (activeTask.status === overContainer) {
      return; // Aynı kolona bırakıldı, işlem yapma
    }

    // Durumu güncelle
    const { error } = await supabase
      .from('tasks')
      .update({ status: overContainer })
      .eq('id', activeId);

    if (error) {
      toast({
        title: "Hata",
        description: "Görev durumu güncellenirken bir hata oluştu.",
        variant: "destructive"
      });
      console.error('Görev güncelleme hatası:', error);
      return;
    }

    // UI'ı güncelle
    setTasks((prevTasks) => {
      return prevTasks.map(task =>
        task.id === activeId ? { ...task, status: overContainer } : task
      );
    });

    toast({
      title: "Başarılı",
      description: `Görev "${statusMap[overContainer]}" durumuna taşındı.`
    });

    logAction('UPDATE_TASK_STATUS', `Görev durumu güncellendi: ${activeId} -> ${overContainer}`, authUser);
  };

  const handleSaveTask = async (taskData) => {
    if (!taskData.title) {
      toast({ title: "Hata", description: "Görev başlığı boş olamaz.", variant: "destructive" });
      return;
    }

    const saveData = { ...taskData };
    if (saveData.assignee_id === '') saveData.assignee_id = null;

    // UI için eklenen alanları temizle (veritabanında yok)
    const { assignee_name, project_name, project_color, ...cleanData } = saveData;

    let response;
    if (editingTask) {
      const { id, ...updateData } = cleanData;
      response = await supabase.from('tasks').update(updateData).eq('id', id).select();
    } else {
      response = await supabase.from('tasks').insert(cleanData).select();
    }

    if (response.error) {
      toast({ title: "Kayıt Başarısız", description: response.error.message, variant: "destructive" });
    } else {
      toast({ title: editingTask ? "Görev Güncellendi" : "Görev Eklendi" });
      logAction(editingTask ? 'UPDATE_TASK' : 'CREATE_TASK', `Görev: ${response.data[0].title}`, authUser);
      fetchTasks();
      setIsFormOpen(false);
      setEditingTask(null);
    }
  };

  const handleDeleteTask = async (taskId) => {
    const { error } = await supabase.from('tasks').delete().eq('id', taskId);
    if (error) {
      toast({ title: "Silme Başarısız", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Görev Silindi", variant: "destructive" });
      logAction('DELETE_TASK', `Görev silindi: ID ${taskId}`, authUser);
      fetchTasks();
      setViewingTask(null);
    }
  };

  const handleGenerateDetailedReport = async () => {
    try {
      toast({ title: "Detaylı görev raporu hazırlanıyor...", description: "Tüm görev verileri toplanıyor." });

      // Projeleri ve görevleri birlikte çek
      const [taskRows, projectRows] = await Promise.all([
        readAllRows(options => supabase.from('tasks')
          .select('*, assignee:employees(first_name, last_name, registration_number), project:projects(name, description, color)', options)
          .order('created_at', { ascending: false })),
        readAllRows(options => supabase.from('projects').select('*', options).order('created_at'))
      ]);

      // Görevleri zenginleştir
      const enrichedTasks = taskRows.map(task => {
        const assignee = task.assignee;
        return {
          ...task,
          assignee_name: assignee ? `${assignee.first_name} ${assignee.last_name}`.trim() : 'Atanmamış',
          assignee_registration: assignee?.registration_number || '',
          project_name: task.project?.name || 'Proje Yok',
          project_color: task.project?.color || '#6B7280'
        };
      });

      // Filtreleme
      const filteredData = enrichedTasks.filter(task => {
        const searchMatch = searchTerm === '' ||
          task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (task.description && task.description.toLowerCase().includes(searchTerm.toLowerCase()));
        const assigneeMatch = filterAssignee === '' ||
          (task.assignee_name && task.assignee_name.toLowerCase().includes(filterAssignee.toLowerCase()));
        const tagMatch = filterTag === '' ||
          (task.tags && task.tags.toLowerCase().includes(filterTag.toLowerCase()));
        return searchMatch && assigneeMatch && tagMatch;
      });

      // Proje bazlı gruplama
      const tasksByProject = {};
      projectRows.forEach(project => {
        tasksByProject[project.id] = filteredData.filter(t => t.project_id === project.id);
      });
      tasksByProject['no-project'] = filteredData.filter(t => !t.project_id);

      // Analiz verileri
      const tasksByStatus = {
        todo: filteredData.filter(t => t.status === 'todo'),
        inProgress: filteredData.filter(t => t.status === 'in-progress'),
        done: filteredData.filter(t => t.status === 'done')
      };

      const tasksByPriority = filteredData.reduce((acc, t) => {
        const priority = t.priority || 'medium';
        if (!acc[priority]) acc[priority] = 0;
        acc[priority]++;
        return acc;
      }, {});

      // Personel performansı detaylı analiz
      const employeePerformance = {};
      filteredData.forEach(t => {
        const assignee = t.assignee_name || 'Atanmamış';
        if (!employeePerformance[assignee]) {
          employeePerformance[assignee] = {
            total: 0,
            todo: 0,
            inProgress: 0,
            done: 0,
            overdue: 0,
            registration: t.assignee_registration || ''
          };
        }
        employeePerformance[assignee].total++;
        if (t.status === 'todo') employeePerformance[assignee].todo++;
        else if (t.status === 'in-progress') employeePerformance[assignee].inProgress++;
        else if (t.status === 'done') employeePerformance[assignee].done++;

        if (t.due_date && new Date(t.due_date) < new Date() && t.status !== 'done') {
          employeePerformance[assignee].overdue++;
        }
      });

      const overdueTasks = filteredData.filter(t => {
        if (!t.due_date) return false;
        return new Date(t.due_date) < new Date() && t.status !== 'done';
      });

      // Etiket bazlı analiz
      const tasksByTag = {};
      filteredData.forEach(t => {
        if (t.tags) {
          const tags = t.tags.split(',').map(tag => tag.trim()).filter(tag => tag);
          tags.forEach(tag => {
            if (!tasksByTag[tag]) tasksByTag[tag] = 0;
            tasksByTag[tag]++;
          });
        }
      });

      const reportId = `RPR-TASK-DET-${format(new Date(), 'yyyyMMdd')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const sections = [];

      // 1. PROJE BAZLI GÖREV LİSTESİ
      projectRows.forEach(project => {
        const projectTasks = tasksByProject[project.id] || [];
        if (projectTasks.length > 0) {
          sections.push({
            title: `PROJE: ${project.name.toUpperCase()}`,
            headers: ['Başlık', 'Açıklama', 'Durum', 'Öncelik', 'Atanan', 'Termin Tarihi', 'Etiketler'],
            rows: projectTasks.map(t => [
              t.title || '-',
              t.description ? (t.description.length > 80 ? t.description.substring(0, 80) + '...' : t.description) : '-',
              statusMap[t.status] || t.status,
              priorityMap[t.priority]?.label || t.priority,
              t.assignee_name || 'Atanmamış',
              t.due_date ? format(new Date(t.due_date), 'dd.MM.yyyy', { locale: tr }) : '-',
              t.tags || '-'
            ])
          });
        }
      });

      // 2. PROJESİZ GÖREVLER
      if (tasksByProject['no-project']?.length > 0) {
        sections.push({
          title: 'PROJE ATANMAMIŞ GÖREVLER',
          headers: ['Başlık', 'Açıklama', 'Durum', 'Öncelik', 'Atanan', 'Termin Tarihi', 'Etiketler'],
          rows: tasksByProject['no-project'].map(t => [
            t.title || '-',
            t.description ? (t.description.length > 80 ? t.description.substring(0, 80) + '...' : t.description) : '-',
            statusMap[t.status] || t.status,
            priorityMap[t.priority]?.label || t.priority,
            t.assignee_name || 'Atanmamış',
            t.due_date ? format(new Date(t.due_date), 'dd.MM.yyyy', { locale: tr }) : '-',
            t.tags || '-'
          ])
        });
      }

      // 3. PROJE BAZLI ÖZET
      const projectSummaryRows = [];
      projectRows.forEach(project => {
        const projectTasks = tasksByProject[project.id] || [];
        if (projectTasks.length > 0) {
          const projectTodo = projectTasks.filter(t => t.status === 'todo').length;
          const projectInProgress = projectTasks.filter(t => t.status === 'in-progress').length;
          const projectDone = projectTasks.filter(t => t.status === 'done').length;
          const projectOverdue = projectTasks.filter(t => {
            if (!t.due_date) return false;
            return new Date(t.due_date) < new Date() && t.status !== 'done';
          }).length;

          projectSummaryRows.push([
            project.name,
            projectTasks.length.toString(),
            projectTodo.toString(),
            projectInProgress.toString(),
            projectDone.toString(),
            projectOverdue.toString(),
            projectTasks.length > 0 ? `%${((projectDone / projectTasks.length) * 100).toFixed(1)}` : '%0'
          ]);
        }
      });

      if (tasksByProject['no-project']?.length > 0) {
        const noProjectTasks = tasksByProject['no-project'];
        const noProjectTodo = noProjectTasks.filter(t => t.status === 'todo').length;
        const noProjectInProgress = noProjectTasks.filter(t => t.status === 'in-progress').length;
        const noProjectDone = noProjectTasks.filter(t => t.status === 'done').length;
        const noProjectOverdue = noProjectTasks.filter(t => {
          if (!t.due_date) return false;
          return new Date(t.due_date) < new Date() && t.status !== 'done';
        }).length;

        projectSummaryRows.push([
          'Proje Atanmamış',
          noProjectTasks.length.toString(),
          noProjectTodo.toString(),
          noProjectInProgress.toString(),
          noProjectDone.toString(),
          noProjectOverdue.toString(),
          noProjectTasks.length > 0 ? `%${((noProjectDone / noProjectTasks.length) * 100).toFixed(1)}` : '%0'
        ]);
      }

      if (projectSummaryRows.length > 0) {
        sections.push({
          title: 'PROJE BAZLI ÖZET',
          headers: ['Proje', 'Toplam Görev', 'Bekleyen', 'Devam Eden', 'Tamamlanan', 'Geciken', 'Tamamlanma Oranı'],
          rows: projectSummaryRows
        });
      }

      // 4. DURUM BAZLI ÖZET
      sections.push({
        title: 'DURUM BAZLI ÖZET',
        headers: ['Durum', 'Görev Sayısı', 'Oran (%)'],
        rows: [
          ['Bekleyen', tasksByStatus.todo.length.toString(), filteredData.length > 0 ? `%${((tasksByStatus.todo.length / filteredData.length) * 100).toFixed(1)}` : '%0'],
          ['Devam Eden', tasksByStatus.inProgress.length.toString(), filteredData.length > 0 ? `%${((tasksByStatus.inProgress.length / filteredData.length) * 100).toFixed(1)}` : '%0'],
          ['Tamamlanan', tasksByStatus.done.length.toString(), filteredData.length > 0 ? `%${((tasksByStatus.done.length / filteredData.length) * 100).toFixed(1)}` : '%0']
        ]
      });

      // 5. ÖNCELİK BAZLI ANALİZ
      if (Object.keys(tasksByPriority).length > 0) {
        sections.push({
          title: 'ÖNCELİK BAZLI ANALİZ',
          headers: ['Öncelik', 'Görev Sayısı', 'Oran (%)'],
          rows: Object.entries(tasksByPriority)
            .sort((a, b) => {
              const priorityOrder = { 'critical': 4, 'high': 3, 'medium': 2, 'low': 1 };
              return (priorityOrder[b[0]] || 0) - (priorityOrder[a[0]] || 0);
            })
            .map(([priority, count]) => [
              priorityMap[priority]?.label || priority,
              count.toString(),
              `%${((count / filteredData.length) * 100).toFixed(1)}`
            ])
        });
      }

      // 6. PERSONEL PERFORMANSI (DETAYLI)
      const employeePerformanceRows = Object.entries(employeePerformance)
        .sort((a, b) => b[1].total - a[1].total)
        .map(([name, perf]) => [
          perf.registration ? `${perf.registration} - ${name}` : name,
          perf.total.toString(),
          perf.todo.toString(),
          perf.inProgress.toString(),
          perf.done.toString(),
          perf.overdue.toString(),
          perf.total > 0 ? `%${((perf.done / perf.total) * 100).toFixed(1)}` : '%0'
        ]);

      if (employeePerformanceRows.length > 0) {
        sections.push({
          title: 'PERSONEL PERFORMANSI',
          headers: ['Personel', 'Toplam Görev', 'Bekleyen', 'Devam Eden', 'Tamamlanan', 'Geciken', 'Tamamlanma Oranı'],
          rows: employeePerformanceRows
        });
      }

      // 7. GECİKEN GÖREVLER
      if (overdueTasks.length > 0) {
        sections.push({
          title: 'GECİKEN GÖREVLER',
          headers: ['Başlık', 'Proje', 'Atanan', 'Termin Tarihi', 'Durum', 'Öncelik'],
          rows: overdueTasks.map(t => [
            t.title || '-',
            t.project_name || 'Proje Yok',
            t.assignee_name || 'Atanmamış',
            t.due_date ? format(new Date(t.due_date), 'dd.MM.yyyy', { locale: tr }) : '-',
            statusMap[t.status] || t.status,
            priorityMap[t.priority]?.label || t.priority
          ])
        });
      }

      // 8. ETİKET BAZLI ANALİZ
      if (Object.keys(tasksByTag).length > 0) {
        sections.push({
          title: 'ETİKET BAZLI ANALİZ',
          headers: ['Etiket', 'Görev Sayısı', 'Oran (%)'],
          rows: Object.entries(tasksByTag)
            .sort((a, b) => b[1] - a[1])
            .map(([tag, count]) => [
              tag,
              count.toString(),
              `%${((count / filteredData.length) * 100).toFixed(1)}`
            ])
        });
      }

      const reportData = {
        title: 'Aksiyon Takibi - Detaylı Rapor',
        reportId,
        filters: {
          'Toplam Görev': filteredData.length.toString(),
          'Toplam Proje': projectRows.length.toString()
        },
        kpiCards: [
          { title: 'Toplam Görev', value: filteredData.length.toString() },
          { title: 'Bekleyen Görevler', value: tasksByStatus.todo.length.toString() },
          { title: 'Devam Eden Görevler', value: tasksByStatus.inProgress.length.toString() },
          { title: 'Tamamlanan Görevler', value: tasksByStatus.done.length.toString() },
          { title: 'Geciken Görevler', value: overdueTasks.length.toString() },
          { title: 'Farklı Personel', value: Object.keys(employeePerformance).length.toString() },
          { title: 'Toplam Proje', value: projectRows.length.toString() },
          { title: 'Tamamlanma Oranı', value: filteredData.length > 0 ? `%${((tasksByStatus.done.length / filteredData.length) * 100).toFixed(1)}` : '%0' }
        ],
        sections: [monthlyTrend(filteredData, t => t.created_at, 'Görev oluşturma eğilimi', 'Görev'), ...sections],
        signatureFields: [
          { title: 'Hazırlayan', name: authUser?.user_metadata?.name || 'Sistem Kullanıcısı', role: ' ' },
          { title: 'Kontrol Eden', name: '', role: '..................' },
          { title: 'Onaylayan', name: '', role: '..................' }
        ]
      };

      await openPrintWindow(reportData, toast);
      toast({ title: "Rapor Hazır", description: "Detaylı görev raporu başarıyla oluşturuldu." });
    } catch (error) {
      console.error('Detaylı rapor hatası:', error);
      toast({
        title: "Rapor Oluşturulamadı",
        description: error.message || "Rapor oluşturulurken bir hata oluştu.",
        variant: "destructive"
      });
    }
  };

  const handleGenerateProjectReport = async () => {
    if (!selectedProjectForReport) {
      toast({ title: "Hata", description: "Lütfen bir proje seçin.", variant: "destructive" });
      return;
    }

    try {
      setShowProjectReportDialog(false);
      toast({ title: "Proje bazlı rapor hazırlanıyor...", description: "Seçilen proje için görev verileri toplanıyor." });

      const project = projects.find(p => p.id === selectedProjectForReport);
      const projectName = project ? project.name : 'Bilinmeyen Proje';

      const allTasks = await readAllRows(options => supabase.from('tasks')
        .select('*, assignee:employees(first_name, last_name, registration_number), project:projects(name, description)', options)
        .eq('project_id', selectedProjectForReport)
        .order('created_at', { ascending: false }));

      const enrichedTasks = allTasks.map(task => {
        const assignee = task.assignee;
        return {
          ...task,
          assignee_name: assignee ? `${assignee.registration_number || ''} - ${assignee.first_name} ${assignee.last_name}`.trim() : 'Atanmamış',
          project_name: task.project?.name || 'Proje Yok'
        };
      });

      const tasksByStatus = {
        todo: enrichedTasks.filter(t => t.status === 'todo'),
        inProgress: enrichedTasks.filter(t => t.status === 'in-progress'),
        done: enrichedTasks.filter(t => t.status === 'done')
      };

      const tasksByPriority = enrichedTasks.reduce((acc, t) => {
        const priority = t.priority || 'medium';
        if (!acc[priority]) acc[priority] = 0;
        acc[priority]++;
        return acc;
      }, {});

      const tasksByAssignee = enrichedTasks.reduce((acc, t) => {
        const assignee = t.assignee_name || 'Atanmamış';
        if (!acc[assignee]) acc[assignee] = 0;
        acc[assignee]++;
        return acc;
      }, {});

      const overdueTasks = enrichedTasks.filter(t => {
        if (!t.due_date) return false;
        return new Date(t.due_date) < new Date() && t.status !== 'done';
      });

      const reportId = `RPR-TASK-PROJ-${format(new Date(), 'yyyyMMdd')}-${Math.floor(1000 + Math.random() * 9000)}`;

      // Sections formatı kullan - her bölüm ayrı tablo olarak render edilir
      const sections = [];

      // 1. Görev Listesi
      if (enrichedTasks.length > 0) {
        sections.push({
          title: 'GÖREV LİSTESİ',
          headers: ['Başlık', 'Durum', 'Öncelik', 'Atanan', 'Termin Tarihi'],
          rows: enrichedTasks.map(t => [
            t.title || '-',
            statusMap[t.status]?.label || t.status,
            priorityMap[t.priority]?.label || t.priority,
            t.assignee_name || 'Atanmamış',
            t.due_date ? format(new Date(t.due_date), 'dd.MM.yyyy', { locale: tr }) : '-'
          ])
        });
      }

      // 2. Durum Bazlı Özet
      sections.push({
        title: 'DURUM BAZLI ÖZET',
        headers: ['Durum', 'Görev Sayısı', 'Oran (%)'],
        rows: [
          ['Bekleyen', tasksByStatus.todo.length.toString(), enrichedTasks.length > 0 ? `%${((tasksByStatus.todo.length / enrichedTasks.length) * 100).toFixed(1)}` : '%0'],
          ['Devam Eden', tasksByStatus.inProgress.length.toString(), enrichedTasks.length > 0 ? `%${((tasksByStatus.inProgress.length / enrichedTasks.length) * 100).toFixed(1)}` : '%0'],
          ['Tamamlanan', tasksByStatus.done.length.toString(), enrichedTasks.length > 0 ? `%${((tasksByStatus.done.length / enrichedTasks.length) * 100).toFixed(1)}` : '%0']
        ]
      });

      // 3. Öncelik Bazlı Özet
      if (Object.keys(tasksByPriority).length > 0) {
        sections.push({
          title: 'ÖNCELİK BAZLI ÖZET',
          headers: ['Öncelik', 'Görev Sayısı', 'Oran (%)'],
          rows: Object.entries(tasksByPriority).sort((a, b) => {
            const priorityOrder = { 'critical': 4, 'high': 3, 'medium': 2, 'low': 1 };
            return (priorityOrder[b[0]] || 0) - (priorityOrder[a[0]] || 0);
          }).map(([priority, count]) => [
            priorityMap[priority]?.label || priority,
            count.toString(),
            `%${((count / enrichedTasks.length) * 100).toFixed(1)}`
          ])
        });
      }

      // 4. Geciken Görevler
      if (overdueTasks.length > 0) {
        sections.push({
          title: 'GECİKEN GÖREVLER',
          headers: ['Başlık', 'Atanan', 'Termin Tarihi', 'Öncelik'],
          rows: overdueTasks.map(t => [
            t.title || '-',
            t.assignee_name || 'Atanmamış',
            t.due_date ? format(new Date(t.due_date), 'dd.MM.yyyy', { locale: tr }) : '-',
            priorityMap[t.priority]?.label || t.priority
          ])
        });
      }

      // 5. Atanan Bazlı Özet
      if (Object.keys(tasksByAssignee).length > 1) {
        sections.push({
          title: 'ATANAN BAZLI ÖZET',
          headers: ['Atanan', 'Toplam Görev', 'Tamamlanan', 'Tamamlanma Oranı'],
          rows: Object.entries(tasksByAssignee).sort((a, b) => b[1] - a[1]).map(([assignee, count]) => {
            const doneCount = enrichedTasks.filter(t => (t.assignee_name || 'Atanmamış') === assignee && t.status === 'done').length;
            return [
              assignee,
              count.toString(),
              doneCount.toString(),
              `%${((doneCount / count) * 100).toFixed(0)}`
            ];
          })
        });
      }

      const reportData = {
        title: `Proje Bazlı Görev Raporu: ${projectName}`,
        reportId,
        filters: {
          'Rapor Tarihi': format(new Date(), 'dd.MM.yyyy HH:mm', { locale: tr }),
          'Proje': projectName,
          'Açıklama': project?.description || '-'
        },
        kpiCards: [
          { title: 'Toplam Görev', value: enrichedTasks.length.toString() },
          { title: 'Bekleyen', value: tasksByStatus.todo.length.toString() },
          { title: 'Devam Eden', value: tasksByStatus.inProgress.length.toString() },
          { title: 'Tamamlanan', value: tasksByStatus.done.length.toString() },
          { title: 'Geciken', value: overdueTasks.length.toString() },
          { title: 'Tamamlanma Oranı', value: enrichedTasks.length > 0 ? `%${((tasksByStatus.done.length / enrichedTasks.length) * 100).toFixed(1)}` : '%0' }
        ],
        sections: [monthlyTrend(enrichedTasks, t => t.created_at, 'Görev oluşturma eğilimi', 'Görev'), ...sections],
        signatureFields: [
          { title: 'Hazırlayan', name: authUser?.user_metadata?.name || 'Sistem Kullanıcısı', role: ' ' },
          { title: 'Kontrol Eden', name: '', role: '..................' },
          { title: 'Onaylayan', name: '', role: '..................' }
        ]
      }

      await openPrintWindow(reportData, toast);
      toast({ title: "Rapor Hazır", description: `${projectName} projesi için rapor başarıyla oluşturuldu.` });
      setSelectedProjectForReport(null);
    } catch (error) {
      console.error('Proje bazlı rapor hatası:', error);
      toast({
        title: "Rapor Oluşturulamadı",
        description: error.message || "Rapor oluşturulurken bir hata oluştu.",
        variant: "destructive"
      });
    }
  };

  const TaskForm = ({ task, onSave }) => {
    const [formData, setFormData] = useState(task || { ...initialFormState, project_id: selectedProject });
    return (
      <div className="grid gap-4 py-4 px-6 modal-body-scroll">
        <div className="space-y-2"><Label>Başlık</Label><Input value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} /></div>
        <div className="space-y-2"><Label>Açıklama</Label><Textarea value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><Label>Proje</Label><Select value={formData.project_id || 'none'} onValueChange={project_id => setFormData({ ...formData, project_id: project_id === 'none' ? null : project_id })}><SelectTrigger><SelectValue placeholder="Proje seçin..." /></SelectTrigger><SelectContent><SelectItem value="none">Proje Yok</SelectItem>{projects.map(p => <SelectItem key={p.id} value={p.id}><div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: p.color }}></div>{p.name}</div></SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>Öncelik</Label><Select value={formData.priority} onValueChange={priority => setFormData({ ...formData, priority })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="low">Düşük</SelectItem><SelectItem value="medium">Orta</SelectItem><SelectItem value="high">Yüksek</SelectItem><SelectItem value="critical">Kritik</SelectItem></SelectContent></Select></div>
          <div className="space-y-2"><Label>Atanan</Label><Combobox options={employeeOptions} value={formData.assignee_id} onSelect={(value) => setFormData({ ...formData, assignee_id: value })} placeholder="Personel Seç" searchPlaceholder="Personel ara..." emptyPlaceholder="Personel bulunamadı." /></div>
          <div className="space-y-2"><Label>Termin Tarihi</Label><DatePicker value={formData.due_date ? new Date(formData.due_date) : null} onChange={date => setFormData({ ...formData, due_date: date?.toISOString() })} placeholder="Tarih seçin" className="w-full" /></div>
          <div className="space-y-2 col-span-2"><Label>Etiketler (virgülle ayırın)</Label><Input value={formData.tags} onChange={e => setFormData({ ...formData, tags: e.target.value })} /></div>
        </div>
        <div className="flex justify-end pt-4"><Button onClick={() => onSave(formData)}>Kaydet</Button></div>
      </div>
    );
  };

  const ProjectForm = ({ project, onSave }) => {
    const [formData, setFormData] = useState(project || initialProjectFormState);
    const colorOptions = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1'];
    return (
      <div className="grid gap-4 py-4 px-6">
        <div className="space-y-2"><Label>Proje Adı</Label><Input value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Proje adı..." /></div>
        <div className="space-y-2"><Label>Açıklama</Label><Textarea value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} placeholder="Proje açıklaması..." /></div>
        <div className="space-y-2">
          <Label>Renk</Label>
          <div className="flex gap-2 flex-wrap">
            {colorOptions.map(color => (
              <button key={color} onClick={() => setFormData({ ...formData, color })} className={`w-8 h-8 rounded-full border-2 ${formData.color === color ? 'border-gray-800 scale-110' : 'border-transparent'}`} style={{ backgroundColor: color }}></button>
            ))}
          </div>
        </div>
        <div className="flex justify-end pt-4"><Button onClick={() => onSave(formData)}>Kaydet</Button></div>
      </div>
    );
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Aksiyon Takibi</CardTitle>
            <div className="flex space-x-2">
              <Button variant="outline" onClick={() => { setEditingProject(null); setIsProjectFormOpen(true); }}><FolderPlus className="mr-2 h-4 w-4" />Yeni Proje</Button>
              <Button onClick={() => { setEditingTask(null); setIsFormOpen(true); }}><Plus className="mr-2 h-4 w-4" />Yeni Görev</Button>
              <Button variant="outline" onClick={() => setShowProjectReportDialog(true)}><FileText className="h-4 w-4 mr-2" />Proje Bazlı Rapor</Button>
              <Button variant="outline" onClick={handleGenerateDetailedReport}><Download className="h-4 w-4 mr-2" />Detaylı Rapor</Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="projects" className="flex items-center gap-2">
                <Folder className="h-4 w-4" /> Proje Bazlı
              </TabsTrigger>
              <TabsTrigger value="kanban" className="flex items-center gap-2">
                <Target className="h-4 w-4" /> Kanban
              </TabsTrigger>
              <TabsTrigger value="analysis" className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4" /> Detaylı Analiz
              </TabsTrigger>
            </TabsList>

            {/* Proje Bazlı Sekme */}
            <TabsContent value="projects">
              <div className="flex flex-col sm:flex-row gap-2 mb-4 p-2 bg-gray-50 rounded-lg">
                <div className="relative flex-grow"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" /><Input placeholder="Görev ara..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-10" /></div>
                <Input placeholder="Personel filtrele..." value={filterAssignee} onChange={e => setFilterAssignee(e.target.value)} className="w-full sm:w-[180px]" />
                {(searchTerm || filterAssignee) && <Button variant="ghost" onClick={() => { setSearchTerm(''); setFilterAssignee(''); }}><XIcon className="h-4 w-4 mr-2" /> Temizle</Button>}
              </div>

              <DndContext sensors={sensors} onDragStart={handleDragStart} onDragOver={handleDragOver} onDragEnd={handleDragEnd} collisionDetection={closestCorners}>
                <DragOverlay>
                  {activeTask ? (
                    <Card className="bg-white shadow-2xl ring-2 ring-blue-400 opacity-95 rotate-2" style={{ zIndex: 10000, minWidth: '200px' }}>
                      <CardContent className="p-3">
                        <p className="font-medium text-sm leading-snug text-gray-900">{activeTask.title}</p>
                        <p className="text-xs text-gray-700 mt-1">{activeTask.assignee_name}</p>
                      </CardContent>
                    </Card>
                  ) : null}
                </DragOverlay>
                <div className="space-y-4">
                  {/* Projeler ve Görevler */}
                  {projects.map(project => (
                    <div key={project.id} className="border rounded-lg overflow-hidden">
                      <div
                        className="flex items-center justify-between p-3 cursor-pointer hover:bg-gray-50"
                        style={{ borderLeft: `4px solid ${project.color}` }}
                        onClick={() => toggleProjectExpand(project.id)}
                      >
                        <div className="flex items-center gap-3">
                          {expandedProjects[project.id] ? <ChevronDown className="h-5 w-5 text-gray-500" /> : <ChevronRight className="h-5 w-5 text-gray-500" />}
                          <Folder className="h-5 w-5" style={{ color: project.color }} />
                          <div>
                            <h3 className="font-semibold">{project.name}</h3>
                            {project.description && <p className="text-xs text-gray-500">{project.description}</p>}
                          </div>
                          <span className="ml-2 px-2 py-0.5 bg-gray-200 rounded-full text-xs font-medium">
                            {tasksByProject[project.id]?.length || 0} görev
                          </span>
                        </div>
                        <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                          <Button variant="ghost" size="sm" onClick={() => { setEditingProject(project); setIsProjectFormOpen(true); }}><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => { if (confirm('Bu projeyi silmek istediğinize emin misiniz?')) handleDeleteProject(project.id); }}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                          <Button size="sm" onClick={() => { setEditingTask(null); setSelectedProject(project.id); setIsFormOpen(true); }}><Plus className="h-4 w-4" /></Button>
                        </div>
                      </div>

                      {expandedProjects[project.id] && tasksByProject[project.id]?.length > 0 && (
                        <div className="border-t bg-gray-50 p-2">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                            <ProjectTaskColumn
                              id="todo"
                              title="Beklemede"
                              tasks={tasksByProject[project.id].filter(t => t.status === 'todo')}
                              onSelectTask={setViewingTask}
                              projectId={project.id}
                            />
                            <ProjectTaskColumn
                              id="in-progress"
                              title="Devam Eden"
                              tasks={tasksByProject[project.id].filter(t => t.status === 'in-progress')}
                              onSelectTask={setViewingTask}
                              projectId={project.id}
                            />
                            <ProjectTaskColumn
                              id="done"
                              title="Tamamlandı"
                              tasks={tasksByProject[project.id].filter(t => t.status === 'done')}
                              onSelectTask={setViewingTask}
                              projectId={project.id}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Projesiz Görevler */}
                  {tasksByProject['no-project']?.length > 0 && (
                    <div className="border rounded-lg overflow-hidden border-dashed">
                      <div
                        className="flex items-center justify-between p-3 cursor-pointer hover:bg-gray-50 bg-gray-100"
                        onClick={() => toggleProjectExpand('no-project')}
                      >
                        <div className="flex items-center gap-3">
                          {expandedProjects['no-project'] ? <ChevronDown className="h-5 w-5 text-gray-500" /> : <ChevronRight className="h-5 w-5 text-gray-500" />}
                          <Folder className="h-5 w-5 text-gray-400" />
                          <div>
                            <h3 className="font-semibold text-gray-600">Proje Atanmamış Görevler</h3>
                          </div>
                          <span className="ml-2 px-2 py-0.5 bg-gray-300 rounded-full text-xs font-medium">
                            {tasksByProject['no-project'].length} görev
                          </span>
                        </div>
                      </div>

                      {expandedProjects['no-project'] && (
                        <div className="border-t bg-gray-50 p-2">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                            <ProjectTaskColumn
                              id="todo"
                              title="Beklemede"
                              tasks={tasksByProject['no-project'].filter(t => t.status === 'todo')}
                              onSelectTask={setViewingTask}
                              projectId="no-project"
                            />
                            <ProjectTaskColumn
                              id="in-progress"
                              title="Devam Eden"
                              tasks={tasksByProject['no-project'].filter(t => t.status === 'in-progress')}
                              onSelectTask={setViewingTask}
                              projectId="no-project"
                            />
                            <ProjectTaskColumn
                              id="done"
                              title="Tamamlandı"
                              tasks={tasksByProject['no-project'].filter(t => t.status === 'done')}
                              onSelectTask={setViewingTask}
                              projectId="no-project"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {projects.length === 0 && tasksByProject['no-project']?.length === 0 && (
                    <div className="text-center py-10 text-gray-500">
                      <Folder className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                      <p>Henüz proje veya görev bulunmuyor.</p>
                      <Button className="mt-4" onClick={() => setIsProjectFormOpen(true)}><FolderPlus className="mr-2 h-4 w-4" />İlk Projeyi Oluştur</Button>
                    </div>
                  )}
                </div>
              </DndContext>
            </TabsContent>

            <TabsContent value="kanban">
              <div className="flex flex-col sm:flex-row gap-2 mb-4 p-2 bg-gray-50 rounded-lg">
                <div className="relative flex-grow"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" /><Input placeholder="Görev ara..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-10" /></div>
                <Input placeholder="Personel filtrele..." value={filterAssignee} onChange={e => setFilterAssignee(e.target.value)} className="w-full sm:w-[180px]" />
                <Select value={filterProject} onValueChange={setFilterProject}>
                  <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="Proje filtrele..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tüm Projeler</SelectItem>
                    <SelectItem value="no-project">Projesiz</SelectItem>
                    {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input placeholder="Etiket filtrele..." value={filterTag} onChange={e => setFilterTag(e.target.value)} className="w-full sm:w-[180px]" />
                {(searchTerm || filterAssignee || filterTag) && <Button variant="ghost" onClick={() => { setSearchTerm(''); setFilterAssignee(''); setFilterTag(''); }}><XIcon className="h-4 w-4 mr-2" /> Temizle</Button>}
              </div>
              <DndContext sensors={sensors} onDragStart={handleDragStart} onDragOver={handleDragOver} onDragEnd={handleDragEnd} collisionDetection={closestCorners}>
                <DragOverlay>
                  {activeTask ? (
                    <Card className="bg-white shadow-2xl ring-2 ring-blue-400 opacity-95 rotate-2" style={{ zIndex: 10000, minWidth: '200px' }}>
                      <CardContent className="p-3">
                        <p className="font-medium text-sm leading-snug text-gray-900">{activeTask.title}</p>
                        <p className="text-xs text-gray-700 mt-1">{activeTask.assignee_name}</p>
                      </CardContent>
                    </Card>
                  ) : null}
                </DragOverlay>
                <div className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4">
                  <TaskColumn id="todo" title={statusMap['todo']} tasks={columns.todo} onSelectTask={setViewingTask} />
                  <TaskColumn id="in-progress" title={statusMap['in-progress']} tasks={columns['in-progress']} onSelectTask={setViewingTask} />
                  <TaskColumn id="done" title={statusMap['done']} tasks={columns.done} onSelectTask={setViewingTask} />
                </div>
              </DndContext>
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
                            <p className="text-sm font-medium text-blue-600">Toplam Görev</p>
                            <p className="text-3xl font-bold text-blue-900">{analysisData.total}</p>
                          </div>
                          <Target className="h-8 w-8 text-blue-500" />
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-gradient-to-br from-green-50 to-green-100">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-green-600">Tamamlanma Oranı</p>
                            <p className="text-3xl font-bold text-green-900">%{analysisData.completionRate}</p>
                          </div>
                          <CheckCircle className="h-8 w-8 text-green-500" />
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-yellow-600">Devam Eden</p>
                            <p className="text-3xl font-bold text-yellow-900">{analysisData.byStatus.inProgress}</p>
                          </div>
                          <Loader className="h-8 w-8 text-yellow-500" />
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="bg-gradient-to-br from-red-50 to-red-100">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-red-600">Geciken</p>
                            <p className="text-3xl font-bold text-red-900">{analysisData.overdue}</p>
                          </div>
                          <Clock className="h-8 w-8 text-red-500" />
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Grafikler - İlk Satır */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Durum Dağılımı */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Target className="h-5 w-5" /> Durum Dağılımı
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
                            <Tooltip formatter={(value) => [value + ' görev', '']} />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>

                    {/* Öncelik Dağılımı */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                          <AlertCircle className="h-5 w-5" /> Öncelik Dağılımı
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                          <PieChart>
                            <Pie
                              data={analysisData.priorityData}
                              cx="50%"
                              cy="50%"
                              innerRadius={60}
                              outerRadius={100}
                              paddingAngle={3}
                              dataKey="value"
                              label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                            >
                              {analysisData.priorityData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(value) => [value + ' görev', '']} />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Grafikler - İkinci Satır */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Aylık Trend */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                          <TrendingUp className="h-5 w-5" /> Aylık Görev Trendi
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
                            <Area type="monotone" dataKey="created" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.3} name="Oluşturulan" />
                            <Area type="monotone" dataKey="done" stroke="#10B981" fill="#10B981" fillOpacity={0.3} name="Tamamlanan" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>

                    {/* Kişi Bazlı Performans */}
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                          <User className="h-5 w-5" /> Personel Bazlı Görevler
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                          <BarChart data={analysisData.assigneeData} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis type="number" fontSize={12} />
                            <YAxis dataKey="name" type="category" fontSize={10} width={100} />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey="done" stackId="a" fill="#10B981" name="Tamamlandı" radius={[0, 0, 0, 0]} />
                            <Bar dataKey="pending" stackId="a" fill="#F59E0B" name="Bekliyor" radius={[0, 4, 4, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Etiket Bazlı Analiz */}
                  {analysisData.tagData.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Tag className="h-5 w-5" /> Etiket Bazlı Dağılım
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ResponsiveContainer width="100%" height={250}>
                          <BarChart data={analysisData.tagData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" fontSize={11} />
                            <YAxis fontSize={12} />
                            <Tooltip />
                            <Bar dataKey="value" fill="#8B5CF6" name="Görev Sayısı" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </CardContent>
                    </Card>
                  )}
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
      <Dialog open={isFormOpen} onOpenChange={(open) => { setIsFormOpen(open); if (!open) setSelectedProject(null); }}><DialogContent className="sm:max-w-3xl bg-white rounded-xl shadow-2xl p-0 overflow-hidden border-0"><DialogHeader className="bg-gradient-to-r from-green-600 to-green-500 p-6 text-white"><div className="flex items-center gap-3"><div className="p-2 bg-white/20 rounded-lg"><Plus className="h-5 w-5" /></div><div><DialogTitle className="text-xl font-bold text-white">{editingTask ? 'Görevi Düzenle' : 'Yeni Görev Oluştur'}</DialogTitle><DialogDescription className="text-green-100 mt-1">Görev bilgilerini doldurun</DialogDescription></div></div></DialogHeader><div className="p-6"><TaskForm task={editingTask} onSave={handleSaveTask} /></div></DialogContent></Dialog>
      <Dialog open={isProjectFormOpen} onOpenChange={setIsProjectFormOpen}><DialogContent className="sm:max-w-md bg-white rounded-xl shadow-2xl p-0 overflow-hidden border-0"><DialogHeader className="bg-gradient-to-r from-blue-600 to-blue-500 p-6 text-white"><div className="flex items-center gap-3"><div className="p-2 bg-white/20 rounded-lg"><FolderPlus className="h-5 w-5" /></div><div><DialogTitle className="text-xl font-bold text-white">{editingProject ? 'Projeyi Düzenle' : 'Yeni Proje Oluştur'}</DialogTitle><DialogDescription className="text-blue-100 mt-1">Projeler, görevlerinizi düzenli ve organize tutmanıza yardımcı olur.</DialogDescription></div></div></DialogHeader><div className="p-6"><ProjectForm project={editingProject} onSave={handleSaveProject} /></div></DialogContent></Dialog>
      <Dialog open={showProjectReportDialog} onOpenChange={setShowProjectReportDialog}>
        <DialogContent className="sm:max-w-md bg-white rounded-xl shadow-2xl p-0 overflow-hidden border-0">
          <DialogHeader className="bg-gradient-to-r from-amber-500 to-amber-400 p-6 text-white">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/20 rounded-lg"><FileText className="h-5 w-5" /></div>
              <div>
                <DialogTitle className="text-xl font-bold text-white">Proje Bazlı Rapor</DialogTitle>
                <DialogDescription className="text-amber-100 mt-1">Rapor oluşturmak istediğiniz projeyi seçin.</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="p-6 space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Proje Seçin</label>
              <Select value={selectedProjectForReport || ''} onValueChange={setSelectedProjectForReport}>
                <SelectTrigger className="rounded-lg border-gray-300">
                  <SelectValue placeholder="Proje seçin..." />
                </SelectTrigger>
                <SelectContent>
                  {projects.length > 0 ? (
                    projects.map(project => (
                      <SelectItem key={project.id} value={project.id}>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: project.color || '#3B82F6' }}></div>
                          {project.name}
                        </div>
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="no-projects" disabled>Henüz proje yok</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            {selectedProjectForReport && (
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="text-sm text-blue-900">
                  <strong>Seçilen Proje:</strong> {projects.find(p => p.id === selectedProjectForReport)?.name || 'Bilinmeyen'}
                </p>
                {projects.find(p => p.id === selectedProjectForReport)?.description && (
                  <p className="text-xs text-blue-700 mt-1">
                    {projects.find(p => p.id === selectedProjectForReport)?.description}
                  </p>
                )}
              </div>
            )}
          </div>
          <DialogFooter className="p-6 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
            <Button variant="outline" className="rounded-lg" onClick={() => { setShowProjectReportDialog(false); setSelectedProjectForReport(null); }}>
              İptal
            </Button>
            <Button className="rounded-lg bg-amber-500 hover:bg-amber-600" onClick={handleGenerateProjectReport} disabled={!selectedProjectForReport}>
              <FileText className="h-4 w-4 mr-2" />
              Rapor Oluştur
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!viewingTask} onOpenChange={() => setViewingTask(null)}>
        <DialogContent className="max-w-2xl bg-white rounded-xl shadow-2xl p-0 overflow-hidden border-0">
          {viewingTask && <>
            <DialogHeader className="bg-gradient-to-r from-slate-700 to-slate-600 p-6 text-white">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-lg"><CheckCircle className="h-5 w-5" /></div>
                <div>
                  <DialogTitle className="text-xl font-bold text-white">{viewingTask.title}</DialogTitle>
                  <DialogDescription className="text-slate-200 mt-1">Oluşturan: {viewingTask.assignee_name} · Öncelik: {priorityMap[viewingTask.priority]?.label}</DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="p-6 space-y-4 modal-body-scroll"><p>{viewingTask.description || "Açıklama yok."}</p>
              <div className="text-sm text-gray-600 space-y-2">
                {viewingTask.due_date && <div className="flex items-center"><CalendarIcon className="h-4 w-4 mr-2" /><span>Termin: {format(new Date(viewingTask.due_date), 'PPP, p', { locale: tr })}</span></div>}
                {viewingTask.tags && <div className="flex items-center"><Tag className="h-4 w-4 mr-2" /><span>Etiketler: {viewingTask.tags}</span></div>}
              </div>
            </div>
            <DialogFooter className="p-6 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
              <Button variant="outline" className="rounded-lg" onClick={() => { setViewingTask(null); setEditingTask(viewingTask); setIsFormOpen(true); }}><Edit className="h-4 w-4 mr-2" />Düzenle</Button>
              <Button variant="destructive" className="rounded-lg" onClick={() => handleDeleteTask(viewingTask.id)}><Trash2 className="h-4 w-4 mr-2" />Sil</Button>
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
};

export default TaskManager;