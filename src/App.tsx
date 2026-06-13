/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useParams } from 'react-router-dom';
import { db, auth } from './lib/firebase';
import { collection, doc, getDoc, getDocs, query, setDoc, orderBy, serverTimestamp, updateDoc, onSnapshot, deleteDoc } from 'firebase/firestore';
import { Link2, Scissors, History, Loader2, ArrowRight, MousePointerClick, Edit2, Check, ExternalLink, CalendarDays, Trash2, QrCode, ArrowUpDown, Search, X, Download } from 'lucide-react';
import { cn } from './lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Toaster, toast } from 'sonner';
import { QRCodeCanvas } from 'qrcode.react';

function Redirector() {
  const { id } = useParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function performRedirect() {
      if (!id) return;
      try {
        const docRef = doc(db, 'urls', id);
        const snapshot = await getDoc(docRef);
        
        if (snapshot.exists()) {
          const data = snapshot.data();
          // Update clicks in background
          updateDoc(docRef, { clicks: (data.clicks || 0) + 1 }).catch(() => {});
          
          window.location.replace(data.originalUrl);
        } else {
          setError("URL not found");
        }
      } catch (err) {
        setError("Error fetching URL");
      }
    }
    performRedirect();
  }, [id]);

  if (error) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-50 text-slate-900">
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <Link2 className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold">Покликання не знайдено</h1>
          <p className="text-sm text-slate-500">{error}</p>
          <a href="/" className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700">
            <ArrowRight className="h-4 w-4 rotate-180" /> Повернутись
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-4 text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-medium">Перенаправлення...</p>
      </div>
    </div>
  );
}

function MainApp() {
  const [loading, setLoading] = useState(true);
  
  const [urlInput, setUrlInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shortUrl, setShortUrl] = useState<string | null>(null);
  
  const [urls, setUrls] = useState<any[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [sortCol, setSortCol] = useState<'createdAt' | 'clicks'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [qrModalUrl, setQrModalUrl] = useState<string | null>(null);

  useEffect(() => {
    // Subscribe to all urls history
    const q = query(collection(db, 'urls'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const results: any[] = [];
      snapshot.forEach((doc) => results.push({ id: doc.id, ...doc.data() }));
      results.sort((a, b) => {
        const timeA = a.createdAt?.toMillis() || 0;
        const timeB = b.createdAt?.toMillis() || 0;
        return timeB - timeA;
      });
      setUrls(results);
      setLoading(false);
    }, (error) => {
      console.error("Snapshot error: ", error);
      setLoading(false);
    });
    
    return unsubscribe;
  }, []);

  const generateId = () => {
    return Math.random().toString(36).substring(2, 8);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.startsWith('http')) {
      return toast.error('Покликання має починатись з http:// або https://');
    }
    
    setIsSubmitting(true);
    setShortUrl(null);
    try {
      const id = generateId();
      const docRef = doc(db, 'urls', id);
      await setDoc(docRef, {
        originalUrl: urlInput,
        name: nameInput.trim() || '',
        createdAt: serverTimestamp(),
        clicks: 0
      });
      
      const appUrl = import.meta.env.VITE_APP_URL || window.location.origin;
      setShortUrl(`${appUrl}/s/${id}`);
      setUrlInput('');
      setNameInput('');
      toast.success('Покликання скорочено!');
    } catch (err) {
      console.error('Error creating short URL', err);
      toast.error('Не вдалося скоротити покликання');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Ви впевнені, що хочете видалити це покликання?')) {
      try {
        await deleteDoc(doc(db, 'urls', id));
        toast.success('Покликання видалено');
      } catch (err) {
        toast.error('Помилка при видаленні');
      }
    }
  };

  const filteredUrls = urls.filter(u => 
    (u.name || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
    (u.originalUrl || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const sortedUrls = [...filteredUrls].sort((a, b) => {
    let valA = a[sortCol];
    let valB = b[sortCol];
    if (sortCol === 'createdAt') {
      valA = a.createdAt?.toMillis() || 0;
      valB = b.createdAt?.toMillis() || 0;
    }
    if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
    if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
    return 0;
  });

  const totalPages = Math.ceil(sortedUrls.length / itemsPerPage);
  const paginatedUrls = sortedUrls.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const toggleSort = (col: 'createdAt' | 'clicks') => {
    if (sortCol === col) {
      setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
    } else {
      setSortCol(col);
      setSortOrder('desc');
    }
  };

  const downloadQR = () => {
    const canvas = document.getElementById("qr-code-canvas") as HTMLCanvasElement;
    if (canvas) {
      const pngUrl = canvas.toDataURL("image/png").replace("image/png", "image/octet-stream");
      let downloadLink = document.createElement("a");
      downloadLink.href = pngUrl;
      downloadLink.download = "qrcode.png";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
    }
  };

  const handleSaveEdit = async (id: string) => {
    try {
      const docRef = doc(db, 'urls', id);
      await updateDoc(docRef, { 
        name: editName.trim(),
        updatedAt: serverTimestamp()
      });
      setEditingId(null);
    } catch (err) {
      console.error('Error updating name', err);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen w-full bg-slate-50 text-slate-900 font-sans overflow-auto md:overflow-hidden">
      <header className="flex shrink-0 h-16 items-center justify-between border-b border-slate-200 bg-white px-8">
        <div className="flex items-center gap-2 text-[20px] font-bold text-indigo-600">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
          <span>IFK-Links</span>
        </div>
      </header>

      <section className="shrink-0 py-12 px-8 bg-gradient-to-br from-white to-slate-100 border-b border-slate-200">
        <div className="relative mx-auto w-full max-w-[800px] rounded-2xl border border-slate-200 bg-white p-8 shadow-[0_10px_25px_-5px_rgba(0,0,0,0.05),0_8px_10px_-6px_rgba(0,0,0,0.05)]">
          <div className="mb-6 text-center sm:text-left">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Скорочуй свої покликання.
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Створюй швидкі, надійні короткі покликання та категоризуй їх.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="relative flex flex-col gap-3 sm:flex-row">
            <div className="flex flex-1 flex-col gap-1.5">
              <label htmlFor="url" className="text-xs font-semibold uppercase tracking-wider text-slate-700">Оригінальне покликання</label>
              <input
                type="url"
                name="url"
                id="url"
                required
                placeholder="https://example.com/very-long-url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="w-full rounded-lg border-[1.5px] border-slate-200 px-4 py-3 text-sm text-slate-900 transition-colors focus:border-indigo-600 focus:outline-none"
              />
            </div>
            
            <div className="flex flex-col gap-1.5 sm:flex-[0.5]">
              <label htmlFor="name" className="text-xs font-semibold uppercase tracking-wider text-slate-700">Назва <span className="font-normal lowercase text-slate-400">(Опціонально)</span></label>
              <input
                type="text"
                name="name"
                id="name"
                placeholder="Назва кампанії"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full rounded-lg border-[1.5px] border-slate-200 px-4 py-3 text-sm text-slate-900 transition-colors focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !urlInput}
              className="mt-auto flex h-[46px] items-center justify-center gap-2 self-end rounded-lg bg-indigo-600 px-6 font-semibold text-white transition-colors disabled:opacity-70 hover:bg-indigo-700"
            >
              {isSubmitting ? (
                <><Loader2 className="h-5 w-5 animate-spin" /> ...</>
              ) : (
                <>Скоротити</>
              )}
            </button>
          </form>
          <p className="mt-4 text-center text-[13px] text-slate-700 sm:text-left">
            Натискаючи "Скоротити", ви зберігаєте покликання в базу.
          </p>

          <AnimatePresence>
            {shortUrl && (
              <motion.div 
                initial={{ opacity: 0, y: 10, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -10, height: 0 }}
                className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-4"
              >
                <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-indigo-800">Ваше коротке покликання готове</p>
                    <a href={shortUrl} target="_blank" rel="noreferrer" className="break-all text-lg font-semibold text-indigo-700 hover:text-indigo-800">
                      {shortUrl}
                    </a>
                  </div>
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(shortUrl);
                      alert('Скопійовано!');
                    }}
                    className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    Копіювати
                  </button>
                  <button 
                    onClick={() => setQrModalUrl(shortUrl)}
                    className="shrink-0 flex items-center justify-center h-9 w-9 rounded-lg border border-indigo-200 bg-white text-indigo-600 transition-colors hover:bg-indigo-50"
                    title="Показати QR-код"
                  >
                    <QrCode className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-5xl flex-auto flex-col overflow-hidden bg-slate-50 p-8">
        <div className="mb-5 flex shrink-0 items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Історія покликань</h2>
          <div className="flex gap-3 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 pr-3 rounded-lg border-[1.5px] border-slate-200 py-1.5 text-[13px] transition-colors focus:border-indigo-600 focus:outline-none w-[200px]" 
              placeholder="Пошук..." 
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
          {urls.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-16 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
              </div>
              <h3 className="text-sm font-medium text-slate-900">Поки немає жодного покликання</h3>
              <p className="mt-1 text-sm text-slate-500">Скоротіть своє перше покликання вище.</p>
            </div>
          ) : (
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr>
                    <th className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
                      <button onClick={() => toggleSort('createdAt')} className="flex items-center gap-1 font-semibold uppercase hover:text-slate-900">
                        Дата <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">Назва</th>
                    <th className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">Оригінальне покликання</th>
                    <th className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">Скорочене</th>
                    <th className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
                      <button onClick={() => toggleSort('clicks')} className="flex items-center gap-1 font-semibold uppercase hover:text-slate-900">
                        Кліки <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-700 text-right">Дії</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence mode="popLayout">
                    {paginatedUrls.map((url) => {
                      const shortLink = `${import.meta.env.VITE_APP_URL || window.location.origin}/s/${url.id}`;
                      const formattedDate = url.createdAt 
                        ? new Date(url.createdAt.toMillis()).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                        : '';
                      return (
                        <motion.tr
                          layout
                          initial={{ opacity: 0, backgroundColor: '#f8fafc' }}
                          animate={{ opacity: 1, backgroundColor: '#ffffff' }}
                          exit={{ opacity: 0 }}
                          key={url.id}
                          className="group border-b border-slate-200 transition-colors hover:bg-slate-50"
                        >
                          <td className="whitespace-nowrap p-4 text-sm text-slate-900">{formattedDate}</td>
                          <td className="p-4 text-sm">
                            {editingId === url.id ? (
                              <div className="flex items-center gap-2">
                                <input 
                                  type="text"
                                  autoFocus
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  className="rounded-[4px] border border-slate-300 px-2 py-1 text-[11px] font-semibold focus:border-indigo-500 focus:outline-none"
                                />
                                <button 
                                  onClick={() => handleSaveEdit(url.id)}
                                  className="inline-flex shrink-0 items-center justify-center rounded bg-indigo-600 p-1 text-white hover:bg-indigo-700"
                                >
                                  <Check className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                {url.name ? (
                                  <span className="inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                                    {url.name}
                                  </span>
                                ) : <span className="text-slate-400">—</span>}
                                <button 
                                  onClick={() => {
                                    setEditingId(url.id);
                                    setEditName(url.name || '');
                                  }}
                                  className="p-1 text-slate-400 opacity-0 transition-opacity hover:text-slate-600 group-hover:opacity-100"
                                  title="Редагувати назву"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="max-w-[250px] truncate p-4 text-sm text-slate-700" title={url.originalUrl}>
                            {url.originalUrl}
                          </td>
                          <td className="p-4 text-sm">
                            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-700">
                              lnsw.it/{url.id}
                            </span>
                          </td>
                          <td className="p-4 text-sm text-slate-900">{url.clicks || 0}</td>
                          <td className="p-4 text-sm text-slate-900 text-right space-x-3">
                            <button 
                              onClick={() => setQrModalUrl(shortLink)}
                              className="text-slate-400 hover:text-indigo-600 transition-colors"
                              title="QR-код"
                            >
                              <QrCode className="h-4 w-4 inline" />
                            </button>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(shortLink);
                                toast.success('Скопійовано!');
                              }}
                              className="text-slate-400 hover:text-indigo-600 transition-colors"
                              title="Копіювати"
                            >
                              <Link2 className="h-4 w-4 inline" />
                            </button>
                            <button 
                              onClick={() => handleDelete(url.id)}
                              className="text-slate-400 hover:text-red-500 transition-colors"
                              title="Видалити"
                            >
                              <Trash2 className="h-4 w-4 inline" />
                            </button>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            )}
          </div>
          
          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <p className="text-sm text-slate-500">
                Показано сторінку <span className="font-semibold text-slate-900">{currentPage}</span> з <span className="font-semibold text-slate-900">{totalPages}</span>
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  Попередня
                </button>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  Наступна
                </button>
              </div>
            </div>
          )}
        </section>
        
        <AnimatePresence>
          {qrModalUrl && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setQrModalUrl(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="w-full max-w-xs rounded-2xl bg-white p-6 shadow-xl"
              >
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">QR-код покликання</h3>
                  <button onClick={() => setQrModalUrl(null)} className="text-slate-400 hover:text-slate-600">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex flex-col items-center justify-center p-4">
                  <QRCodeCanvas 
                    id="qr-code-canvas"
                    value={qrModalUrl}
                    size={200}
                    level="H"
                    includeMargin={true}
                    className="rounded-lg border border-slate-100 shadow-sm"
                  />
                  <button 
                    onClick={downloadQR}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    <Download className="h-4 w-4" /> Завантажити PNG
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<MainApp />} />
          <Route path="/s/:id" element={<Redirector />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="bottom-right" richColors />
    </>
  );
}

