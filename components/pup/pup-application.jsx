'use client';

import React, { useState, useEffect } from 'react';
import {
  ChevronRight, CheckCircle, Info, X, FileText, Sparkles, Loader2, Database, Upload, Search,
  Building2, GraduationCap, Calculator, UserCheck, HardDrive, Wallet, ShieldAlert, Plus,
  Trash2, MapPin
} from 'lucide-react';

import { Modal, InfoTooltip } from './ui-components';
import { CompanyFetcher } from './company-fetcher';
import { pkdDatabase } from './pkd-database';
import {
  initializeFirebase, initAuth, getAppId, saveApplication, fetchApplications, onAuthStateChanged
} from './firebase-utils';

// Initial form data state
const initialFormData = {
  id: '',
  // Step 1: Verification
  isUnemployed: '',
  registrationDate: '',
  hasIPD: '',
  hasOtherFunding: '',
  refusedWork: '',
  warnings: [],

  // Step 2: Personal Data
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  pesel: '',
  birthDate: '',
  addressResidence: '',
  addressRegistration: '',

  // Step 3: Marital Status
  isMarried: '',
  hasSeparation: '',
  spouseConsent: '',

  // Step 4: Location and Business
  locationType: '',
  locationAddress: '',
  ownerConsent: '',
  contractType: '',
  businessIdea: '',
  businessType: '',
  pkdCode: '',

  // Step 5: Education and Work
  schools: [],
  trainings: [],
  workExperiences: [],

  // Step 6: Finances
  requestedAmount: '45000',
  hasGuarantor: '',
  guarantorName: '',
  guarantorIncome: '',
  guarantorMaritalStatus: '',

  // Step 7: Files
  uploadedFiles: [],
  driveLink: '',

  // Operator
  status: 'new',
  aiAnalysis: '',
  operatorNotes: ''
};

export default function PupApplication() {
  const [view, setView] = useState('welcome');
  const [user, setUser] = useState(null);
  const [applications, setApplications] = useState([]);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [firebaseInstances, setFirebaseInstances] = useState({ auth: null, db: null });

  // Form state
  const [step, setStep] = useState(1);
  const [pkdSearch, setPkdSearch] = useState('');
  const [showPkdResults, setShowPkdResults] = useState(false);
  const [formData, setFormData] = useState(initialFormData);
  const [modal, setModal] = useState({ isOpen: false, title: '', message: '', type: 'info' });
  const [loadingAI, setLoadingAI] = useState(false);

  // Initialize Firebase
  useEffect(() => {
    const { auth, db } = initializeFirebase();

    if (auth && db) {
      setFirebaseInstances({ auth, db });
      initAuth(auth);
      const unsubscribe = onAuthStateChanged(auth, (u) => {
        setUser(u);
        setFirebaseReady(true);
      });
      return () => unsubscribe();
    } else {
      // Firebase not configured - still allow UI to work
      setFirebaseReady(true);
    }
  }, []);

  // Validation warnings
  const validateWarnings = () => {
    const warns = [];
    if (formData.isUnemployed === 'nie') warns.push("Brak statusu osoby bezrobotnej (wymagana rejestracja).");
    if (formData.hasIPD === 'nie') warns.push("Brak IPD (konieczna wizyta u doradcy).");
    if (formData.hasOtherFunding === 'tak') warns.push("Otrzymano wcześniej środki bezzwrotne (ryzyko odrzucenia).");
    setFormData(prev => ({ ...prev, warnings: warns }));
    return warns;
  };

  // Calculate collateral amount
  const calculateCollateral = (amount) => {
    const val = parseFloat(amount) || 0;
    const interest = val * 0.0925; // 9.25% statutory interest
    return Math.ceil(val + interest);
  };

  // Call Gemini AI API
  const callGemini = async (prompt) => {
    const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY || '';
    if (!apiKey) {
      return "Klucz API Gemini nie jest skonfigurowany.";
    }

    setLoadingAI(true);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        }
      );
      const data = await response.json();
      setLoadingAI(false);
      return data.candidates?.[0]?.content?.parts?.[0]?.text || "Błąd generowania.";
    } catch (error) {
      setLoadingAI(false);
      return "Błąd połączenia z AI.";
    }
  };

  // Enhance business description with AI
  const enhanceDescription = async () => {
    if (formData.businessIdea.length < 10) return;
    const prompt = `Jesteś ekspertem piszącym wnioski do PUP. Przeredaguj opis pomysłu na profesjonalny język urzędowy (1 osoba lp.): "${formData.businessIdea}"`;
    const improved = await callGemini(prompt);
    setFormData(prev => ({ ...prev, businessIdea: improved }));
  };

  // Save to Firebase
  const saveToFirebase = async () => {
    if (!user || !firebaseInstances.db) {
      setModal({ isOpen: true, title: 'Błąd', message: 'Brak autoryzacji lub połączenia z bazą danych.', type: 'alert' });
      return;
    }

    try {
      const appId = getAppId();
      await saveApplication(firebaseInstances.db, appId, formData, user.uid);

      const emailBody = `ZGŁOSZENIE NR: ${formData.id}\nKANDYDAT: ${formData.firstName} ${formData.lastName}\nTEL: ${formData.phone}\n\nLINK DO PANELU OPERATORA: [Dostęp chroniony]`;
      const mailto = `mailto:dotacje@fundacjanh.org?subject=Nowe Zgloszenie ${formData.id}&body=${encodeURIComponent(emailBody)}`;

      setModal({
        isOpen: true,
        title: 'Zgłoszenie Wysłane!',
        message: `Dane zapisane bezpiecznie.\nKod: ${formData.id}\nOtwieram klienta poczty, aby wysłać powiadomienie.`,
        onConfirm: () => { window.location.href = mailto; setModal({ isOpen: false }); setView('welcome'); }
      });
    } catch (e) {
      console.error(e);
      setModal({ isOpen: true, title: 'Błąd zapisu', message: 'Sprawdź połączenie z internetem.', type: 'alert' });
    }
  };

  // Fetch applications for operator view
  const fetchApps = async () => {
    if (!user || !firebaseInstances.db) return;
    const appId = getAppId();
    const data = await fetchApplications(firebaseInstances.db, appId);
    setApplications(data);
  };

  // Welcome view
  if (view === 'welcome') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans text-slate-800">
        <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full overflow-hidden flex flex-col md:flex-row">
          <div className="bg-blue-600 p-10 md:w-2/5 flex flex-col justify-between text-white">
            <div>
              <div className="bg-blue-500/30 inline-block p-3 rounded-2xl mb-6"><Database size={32} className="text-blue-100" /></div>
              <h1 className="text-4xl font-bold mb-4 text-white">Dotacje PUP 2025</h1>
              <p className="text-blue-100 text-lg opacity-90">Fundacja Promocji Nowej Huty</p>
            </div>
            <div className="mt-8 opacity-75 text-sm">System Weryfikacji Wniosków v3.5</div>
          </div>
          <div className="p-10 md:w-3/5">
            <h2 className="text-2xl font-bold mb-6 text-gray-900">Rozpocznij Proces</h2>
            <div className="space-y-4 mb-8">
              <div className="flex gap-4"><Wallet className="text-green-600 mt-1" /><div className="text-sm text-gray-600"><strong>Success Fee:</strong> 0 zł na start. 10% (min 4200 zł netto) po sukcesie.</div></div>
              <div className="flex gap-4"><ShieldAlert className="text-blue-600 mt-1" /><div className="text-sm text-gray-600"><strong>Weryfikacja:</strong> Sprawdzimy Twoje szanse przed złożeniem wniosku.</div></div>
              <div className="flex gap-4"><HardDrive className="text-purple-600 mt-1" /><div className="text-sm text-gray-600"><strong>Google Drive:</strong> Dedykowany folder na Twoje dokumenty.</div></div>
            </div>
            <div className="border-t pt-6">
              <label className="flex items-center gap-3 cursor-pointer group">
                <input type="checkbox" id="rodo" className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-gray-500 group-hover:text-gray-700">Akceptuję warunki umowy oraz RODO.</span>
              </label>
              <div className="flex gap-4 mt-6">
                <button onClick={() => {
                  if (document.getElementById('rodo').checked) {
                    setFormData(prev => ({ ...prev, id: crypto.randomUUID().slice(0, 8).toUpperCase() }));
                    setView('client');
                  } else setModal({ isOpen: true, title: 'Wymagana zgoda', message: 'Musisz zaakceptować warunki.' });
                }} className="flex-1 bg-gray-900 text-white py-3.5 rounded-xl font-bold hover:bg-gray-800 transition">Start</button>
                <button onClick={() => { fetchApps(); setView('operator'); }} className="px-6 py-3.5 bg-gray-100 text-gray-600 font-bold rounded-xl hover:bg-gray-200">Operator</button>
              </div>
            </div>
          </div>
        </div>
        <Modal isOpen={modal.isOpen} title={modal.title} message={modal.message} type={modal.type} onConfirm={() => setModal({ isOpen: false })} />
      </div>
    );
  }

  // Client form view
  if (view === 'client') {
    return (
      <div className="min-h-screen bg-slate-50 pb-24 font-sans text-slate-800">
        <Modal isOpen={modal.isOpen} title={modal.title} message={modal.message} type={modal.type} onConfirm={modal.onConfirm || (() => setModal({ isOpen: false }))} onCancel={modal.onCancel} />

        <div className="bg-white sticky top-0 z-30 shadow-sm border-b border-gray-200 px-4 py-3">
          <div className="max-w-4xl mx-auto flex justify-between items-center">
            <div><span className="text-xs font-bold text-gray-400 uppercase">Formularz</span><div className="font-mono text-sm text-blue-600 font-bold">ID: {formData.id}</div></div>
            <div className="text-sm font-medium text-blue-600 bg-blue-50 px-3 py-1 rounded-full">Krok {step} / 7</div>
          </div>
          <div className="h-1.5 bg-gray-200 w-full mt-2"><div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${(step / 7) * 100}%` }}></div></div>
        </div>

        <div className="max-w-3xl mx-auto p-4 md:p-8 space-y-6">

          {/* STEP 1: VERIFICATION */}
          {step === 1 && (
            <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 space-y-6 animation-fade-in">
              <h2 className="text-2xl font-bold flex items-center gap-2 text-gray-900"><UserCheck className="text-blue-500" /> Weryfikacja Wstępna</h2>
              {[
                { id: 'isUnemployed', l: 'Czy jesteś zarejestrowany w PUP Kraków?', sub: 'Wymagany status bezrobotnego.' },
                { id: 'hasIPD', l: 'Czy posiadasz IPD?', sub: 'Indywidualny Plan Działania z wpisem o dotacji.' },
                { id: 'hasOtherFunding', l: 'Czy brałeś już dotacje na start?', sub: 'Jednorazowa pomoc publiczna.' },
                { id: 'refusedWork', l: 'Czy odmówiłeś pracy/stażu w ost. 12 m-cy?', sub: 'Możliwa karencja.' }
              ].map(q => (
                <div key={q.id} className="border-b pb-4 last:border-0">
                  <p className="font-medium text-gray-900">{q.l}</p>
                  <p className="text-xs text-gray-500 mb-2">{q.sub}</p>
                  <div className="flex gap-3">
                    <button onClick={() => setFormData({ ...formData, [q.id]: 'tak' })} className={`flex-1 py-2 rounded-lg border-2 font-bold ${formData[q.id] === 'tak' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-700'}`}>TAK</button>
                    <button onClick={() => setFormData({ ...formData, [q.id]: 'nie' })} className={`flex-1 py-2 rounded-lg border-2 font-bold ${formData[q.id] === 'nie' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-700'}`}>NIE</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 2: PERSONAL DATA */}
          {step === 2 && (
            <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 space-y-6 animation-fade-in">
              <h2 className="text-2xl font-bold flex items-center gap-2 text-gray-900"><Building2 className="text-blue-500" /> Dane Wnioskodawcy</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <input placeholder="Imię" className="input-std" value={formData.firstName} onChange={e => setFormData({ ...formData, firstName: e.target.value })} />
                <input placeholder="Nazwisko" className="input-std" value={formData.lastName} onChange={e => setFormData({ ...formData, lastName: e.target.value })} />
                <input placeholder="PESEL" className="input-std" maxLength={11} value={formData.pesel} onChange={e => setFormData({ ...formData, pesel: e.target.value })} />
                <input placeholder="Telefon" className="input-std" value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} />
                <input placeholder="Email" className="input-std md:col-span-2" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} />
                <div className="md:col-span-2 border-t pt-4 mt-2">
                  <label className="text-sm font-medium text-gray-500 mb-1 block">Adres Zamieszkania (Pobytu)</label>
                  <input placeholder="Ulica, nr domu/lokalu, kod, miasto" className="input-std" value={formData.addressResidence} onChange={e => setFormData({ ...formData, addressResidence: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className="text-sm font-medium text-gray-500 mb-1 block">Adres Zameldowania (jeśli inny)</label>
                  <input placeholder="Zostaw puste jeśli taki sam" className="input-std" value={formData.addressRegistration} onChange={e => setFormData({ ...formData, addressRegistration: e.target.value })} />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: MARITAL STATUS */}
          {step === 3 && (
            <div className="space-y-6 animation-fade-in">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-gray-900">
                  <UserCheck className="text-blue-500" /> Sytuacja Rodzinna
                </h2>

                <div className="space-y-6">
                  <div>
                    <label className="font-bold text-gray-800 mb-2 block">Stan Cywilny</label>
                    <select className="input-std" value={formData.isMarried} onChange={e => setFormData({ ...formData, isMarried: e.target.value })}>
                      <option value="">-- Wybierz --</option>
                      <option value="panna_kawaler">Panna / Kawaler</option>
                      <option value="zamenzna_zonaty">Zamężna / Żonaty</option>
                      <option value="rozwiedziona_y">Rozwiedziona / Rozwiedziony</option>
                      <option value="wdowa_iec">Wdowa / Wdowiec</option>
                    </select>
                  </div>

                  {formData.isMarried === 'zamenzna_zonaty' && (
                    <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-4">
                      <div>
                        <label className="font-bold text-gray-800 mb-2 block">Ustrój Majątkowy</label>
                        <div className="flex gap-3">
                          <button onClick={() => setFormData({ ...formData, hasSeparation: 'tak' })} className={`flex-1 py-2 rounded-lg border ${formData.hasSeparation === 'tak' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700'}`}>Rozdzielność</button>
                          <button onClick={() => setFormData({ ...formData, hasSeparation: 'nie' })} className={`flex-1 py-2 rounded-lg border ${formData.hasSeparation === 'nie' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700'}`}>Wspólnota</button>
                        </div>
                      </div>

                      {formData.hasSeparation === 'nie' && (
                        <div>
                          <label className="font-bold text-gray-800 mb-2 block">Czy małżonek wyrazi zgodę na działalność i poręczenie?</label>
                          <div className="flex gap-3">
                            <button onClick={() => setFormData({ ...formData, spouseConsent: 'tak' })} className={`flex-1 py-2 rounded-lg border ${formData.spouseConsent === 'tak' ? 'bg-green-600 text-white' : 'bg-white text-gray-700'}`}>Tak</button>
                            <button onClick={() => setFormData({ ...formData, spouseConsent: 'nie' })} className={`flex-1 py-2 rounded-lg border ${formData.spouseConsent === 'nie' ? 'bg-red-600 text-white' : 'bg-white text-gray-700'}`}>Nie</button>
                          </div>
                          <p className="text-xs text-blue-600 mt-2 flex items-center"><Info size={12} className="mr-1" /> Zgoda musi być podpisana w Urzędzie w obecności urzędnika.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: LOCATION AND BUSINESS */}
          {step === 4 && (
            <div className="space-y-6 animation-fade-in">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-gray-900">
                  <MapPin className="text-purple-500" /> Siedziba Firmy
                </h2>

                <div className="space-y-4 mb-8">
                  <div>
                    <label className="font-bold text-gray-800 mb-2 block">Adres Siedziby</label>
                    <input className="input-std" placeholder="Gdzie firma będzie zarejestrowana?" value={formData.locationAddress} onChange={e => setFormData({ ...formData, locationAddress: e.target.value })} />
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <label className="font-bold text-gray-800 mb-2 block">Tytuł Prawny do Lokalu</label>
                      <select className="input-std" value={formData.locationType} onChange={e => setFormData({ ...formData, locationType: e.target.value })}>
                        <option value="">-- Wybierz --</option>
                        <option value="wlasnosc">Własność</option>
                        <option value="najem">Najem (Umowa)</option>
                        <option value="uzyczenie">Użyczenie (Rodzina I/II grupa)</option>
                      </select>
                    </div>
                    {formData.locationType && formData.locationType !== 'wlasnosc' && (
                      <div>
                        <label className="font-bold text-gray-800 mb-2 block">Zgoda właściciela</label>
                        <select className="input-std" value={formData.ownerConsent} onChange={e => setFormData({ ...formData, ownerConsent: e.target.value })}>
                          <option value="">-- Wybierz --</option>
                          <option value="jest">Mam zgodę / Umowę</option>
                          <option value="bedzie">Pozyskam przed umową</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {formData.locationType === 'uzyczenie' && (
                    <div className="bg-blue-50 p-3 rounded-lg text-sm text-blue-700 border border-blue-200">
                      <strong>Ważne:</strong> Użyczenie jest możliwe tylko od członków najbliższej rodziny (I lub II grupa podatkowa). Wymagana pisemna umowa użyczenia.
                    </div>
                  )}
                </div>

                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 pt-4 border-t text-gray-900">
                  <Sparkles className="text-purple-500" /> Profil Biznesowy
                </h2>

                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="font-bold text-gray-800">Opisz swój pomysł</label>
                      <button onClick={enhanceDescription} className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded flex items-center gap-1 hover:bg-purple-200 transition">
                        {loadingAI ? <Loader2 className="animate-spin" size={12} /> : <Sparkles size={12} />} Ulepsz opis (AI)
                      </button>
                    </div>
                    <textarea
                      className="w-full p-4 border rounded-xl h-40 focus:ring-2 focus:ring-purple-500 outline-none transition bg-gray-50 focus:bg-white text-gray-900"
                      placeholder="Co chcesz robić? Dla kogo? Jakie usługi?"
                      value={formData.businessIdea}
                      onChange={e => setFormData({ ...formData, businessIdea: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="font-bold text-gray-800 mb-2 block">Kod PKD (Główny)</label>
                    <div className="relative">
                      <input
                        className="input-std pl-10"
                        placeholder="Szukaj kodu (np. budowlanka, fryzjer, 41.20)..."
                        value={pkdSearch}
                        onChange={e => { setPkdSearch(e.target.value); setShowPkdResults(true); }}
                        onFocus={() => setShowPkdResults(true)}
                      />
                      <Search size={18} className="absolute left-3 top-3.5 text-gray-400" />

                      {showPkdResults && pkdSearch.length > 1 && (
                        <div className="absolute z-20 w-full mt-1 bg-white border rounded-xl shadow-xl max-h-60 overflow-y-auto">
                          {pkdDatabase
                            .filter(p => p.name.toLowerCase().includes(pkdSearch.toLowerCase()) || p.code.includes(pkdSearch))
                            .map((pkd, i) => (
                              <div key={i} className="p-3 hover:bg-blue-50 cursor-pointer border-b text-sm" onClick={() => {
                                setFormData({ ...formData, pkdCode: pkd.code, businessType: pkd.section.toLowerCase() });
                                setPkdSearch(`${pkd.code} - ${pkd.name}`);
                                setShowPkdResults(false);
                              }}>
                                <span className="font-bold text-blue-600">{pkd.code}</span> <span className="text-gray-600">{pkd.name}</span>
                              </div>
                            ))
                          }
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: EDUCATION AND WORK */}
          {step === 5 && (
            <div className="space-y-6 animation-fade-in">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-gray-900">
                  <GraduationCap className="text-blue-500" /> Kwalifikacje
                </h2>

                <div className="space-y-6">
                  {/* Schools */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="font-bold text-gray-800">Wykształcenie (Szkoły)</label>
                      <button
                        onClick={() => setFormData(prev => ({ ...prev, schools: [...prev.schools, { name: '', year: '' }] }))}
                        className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded hover:bg-blue-200 flex items-center"
                      >
                        <Plus size={12} className="mr-1" /> Dodaj szkołę
                      </button>
                    </div>
                    {formData.schools.map((school, idx) => (
                      <div key={idx} className="flex gap-2 mb-2">
                        <input placeholder="Nazwa szkoły / Kierunek" className="input-sm flex-1" value={school.name} onChange={e => {
                          const arr = [...formData.schools]; arr[idx].name = e.target.value; setFormData({ ...formData, schools: arr });
                        }} />
                        <input placeholder="Rok" className="input-sm w-20" value={school.year} onChange={e => {
                          const arr = [...formData.schools]; arr[idx].year = e.target.value; setFormData({ ...formData, schools: arr });
                        }} />
                        <button onClick={() => { const arr = [...formData.schools]; arr.splice(idx, 1); setFormData({ ...formData, schools: arr }) }} className="text-red-400 hover:text-red-600"><Trash2 size={16} /></button>
                      </div>
                    ))}
                    {formData.schools.length === 0 && <p className="text-sm text-gray-400 italic">Dodaj ukończone szkoły.</p>}
                  </div>

                  {/* Courses */}
                  <div className="border-t pt-4">
                    <div className="flex justify-between items-center mb-2">
                      <label className="font-bold text-gray-800">Kursy i Szkolenia</label>
                      <button
                        onClick={() => setFormData(prev => ({ ...prev, trainings: [...prev.trainings, { name: '', year: '' }] }))}
                        className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded hover:bg-blue-200 flex items-center"
                      >
                        <Plus size={12} className="mr-1" /> Dodaj kurs
                      </button>
                    </div>
                    {formData.trainings.map((course, idx) => (
                      <div key={idx} className="flex gap-2 mb-2">
                        <input placeholder="Nazwa kursu" className="input-sm flex-1" value={course.name} onChange={e => {
                          const arr = [...formData.trainings]; arr[idx].name = e.target.value; setFormData({ ...formData, trainings: arr });
                        }} />
                        <input placeholder="Rok" className="input-sm w-20" value={course.year} onChange={e => {
                          const arr = [...formData.trainings]; arr[idx].year = e.target.value; setFormData({ ...formData, trainings: arr });
                        }} />
                        <button onClick={() => { const arr = [...formData.trainings]; arr.splice(idx, 1); setFormData({ ...formData, trainings: arr }) }} className="text-red-400 hover:text-red-600"><Trash2 size={16} /></button>
                      </div>
                    ))}
                  </div>

                  {/* Work Experience */}
                  <div className="border-t pt-4">
                    <div className="flex justify-between items-center mb-2">
                      <label className="font-bold text-gray-800">Historia Zatrudnienia</label>
                      <button
                        onClick={() => setFormData(prev => ({ ...prev, workExperiences: [...prev.workExperiences, { company: '', position: '', from: '', to: '' }] }))}
                        className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded hover:bg-blue-200 flex items-center"
                      >
                        <Plus size={12} className="mr-1" /> Dodaj pracę
                      </button>
                    </div>

                    {formData.workExperiences.map((exp, idx) => (
                      <div key={idx} className="bg-gray-50 p-4 rounded-xl border border-gray-200 mb-3 relative">
                        <button
                          onClick={() => { const newExp = [...formData.workExperiences]; newExp.splice(idx, 1); setFormData({ ...formData, workExperiences: newExp }); }}
                          className="absolute top-2 right-2 text-red-400 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                        <div className="mb-2">
                          <input placeholder="Nazwa Firmy" className="input-sm w-full mb-1" value={exp.company} onChange={e => {
                            const arr = [...formData.workExperiences]; arr[idx].company = e.target.value; setFormData({ ...formData, workExperiences: arr });
                          }} />
                          <CompanyFetcher onFetch={(data) => {
                            const arr = [...formData.workExperiences];
                            arr[idx].company = data.companyName;
                            setFormData({ ...formData, workExperiences: arr });
                          }} />
                        </div>
                        <input placeholder="Stanowisko" className="input-sm w-full mb-2" value={exp.position} onChange={e => {
                          const arr = [...formData.workExperiences]; arr[idx].position = e.target.value; setFormData({ ...formData, workExperiences: arr });
                        }} />
                        <div className="grid grid-cols-2 gap-3">
                          <input type="month" className="input-sm" value={exp.from} onChange={e => {
                            const arr = [...formData.workExperiences]; arr[idx].from = e.target.value; setFormData({ ...formData, workExperiences: arr });
                          }} />
                          <input type="month" className="input-sm" value={exp.to} onChange={e => {
                            const arr = [...formData.workExperiences]; arr[idx].to = e.target.value; setFormData({ ...formData, workExperiences: arr });
                          }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: FINANCES */}
          {step === 6 && (
            <div className="space-y-6 animation-fade-in">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-gray-900">
                  <Calculator className="text-green-500" /> Finanse i Zabezpieczenie
                </h2>

                <div className="bg-green-50 p-6 rounded-2xl border border-green-200 mb-6">
                  <label className="font-bold block text-green-900 mb-2 uppercase text-xs">Wnioskowana Kwota (Max 45 000 zł)</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      className="flex-1 p-4 border-2 border-green-300 rounded-xl text-2xl font-bold text-green-900 outline-none bg-white"
                      value={formData.requestedAmount}
                      onChange={e => setFormData({ ...formData, requestedAmount: e.target.value })}
                      max="45000"
                    />
                    <span className="font-bold text-green-700 text-xl">PLN</span>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="font-bold text-gray-800 block">Forma Zabezpieczenia</label>
                  <div className="grid grid-cols-2 gap-4">
                    <div
                      onClick={() => setFormData({ ...formData, hasGuarantor: 'tak' })}
                      className={`cursor-pointer p-4 rounded-xl border-2 transition ${formData.hasGuarantor === 'tak' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-blue-300'}`}
                    >
                      <div className="font-bold text-gray-800 mb-1">Poręczyciel</div>
                      <div className="text-xs text-gray-500">Wymagany dochód min. 5600 zł brutto.</div>
                    </div>
                    <div
                      onClick={() => setFormData({ ...formData, hasGuarantor: 'nie' })}
                      className={`cursor-pointer p-4 rounded-xl border-2 transition ${formData.hasGuarantor === 'nie' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-blue-300'}`}
                    >
                      <div className="font-bold text-gray-800 mb-1">Blokada Konta</div>
                      <div className="text-xs text-gray-500">Blokada 109.25% kwoty dotacji.</div>
                    </div>
                  </div>

                  {formData.hasGuarantor === 'tak' && (
                    <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-3 mt-4 animation-slide-down">
                      <h4 className="font-bold text-blue-800 text-sm uppercase">Dane Poręczyciela</h4>
                      <input placeholder="Imię i Nazwisko Poręczyciela" className="input-std" value={formData.guarantorName} onChange={e => setFormData({ ...formData, guarantorName: e.target.value })} />
                      <input placeholder="Średni dochód brutto (3 m-ce)" className="input-std" type="number" value={formData.guarantorIncome} onChange={e => setFormData({ ...formData, guarantorIncome: e.target.value })} />
                      <select className="input-std" value={formData.guarantorMaritalStatus} onChange={e => setFormData({ ...formData, guarantorMaritalStatus: e.target.value })}>
                        <option value="">-- Stan Cywilny Poręczyciela --</option>
                        <option value="wolny">Wolny/a</option>
                        <option value="zajety">W związku (wymagana zgoda małżonka)</option>
                      </select>
                    </div>
                  )}

                  {formData.hasGuarantor === 'nie' && (
                    <div className="bg-green-50 p-4 rounded-xl border border-green-200 mt-4 animation-slide-down flex items-center justify-between">
                      <span className="text-sm text-green-800 font-medium">Wymagana kwota blokady:</span>
                      <span className="text-xl font-bold text-green-900">{calculateCollateral(formData.requestedAmount).toLocaleString()} PLN</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: ATTACHMENTS */}
          {step === 7 && (
            <div className="space-y-6 animation-fade-in">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-gray-900">
                  <HardDrive className="text-blue-500" /> Wymagane Załączniki
                </h2>

                <div className="space-y-4 mb-6">
                  <div className="p-3 bg-gray-50 rounded-lg border flex items-start gap-3">
                    <CheckCircle className="text-green-500 shrink-0 mt-1" size={18} />
                    <div>
                      <span className="font-bold block text-gray-800">Listy Intencyjne (min. 7 szt.)</span>
                      <p className="text-sm text-gray-600">Od przyszłych klientów. <InfoTooltip text="Deklaracje współpracy od osób prywatnych lub firm. Nie mogą być podpisane przez rodzinę." /></p>
                    </div>
                  </div>

                  {['handel', 'gastronomia'].includes(formData.businessType) && (
                    <div className="p-3 bg-gray-50 rounded-lg border flex items-start gap-3">
                      <CheckCircle className="text-green-500 shrink-0 mt-1" size={18} />
                      <div>
                        <span className="font-bold block text-gray-800">Listy od Hurtowni/Dostawców</span>
                        <p className="text-sm text-gray-600">Wymagane dla handlu/gastronomii. <InfoTooltip text="Potwierdzenie możliwości zakupu towaru." /></p>
                      </div>
                    </div>
                  )}

                  <div className="p-3 bg-gray-50 rounded-lg border flex items-start gap-3">
                    <CheckCircle className="text-green-500 shrink-0 mt-1" size={18} />
                    <div>
                      <span className="font-bold block text-gray-800">Referencje (Opcjonalne)</span>
                      <p className="text-sm text-gray-600">Od poprzednich pracodawców. <InfoTooltip text="Podnoszą punktację za doświadczenie." /></p>
                    </div>
                  </div>
                </div>

                <div className="border-2 border-dashed border-gray-300 rounded-xl p-10 text-center hover:bg-gray-50 transition cursor-pointer relative">
                  <input type="file" multiple className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => {
                    const files = Array.from(e.target.files).map(f => f.name);
                    setFormData(prev => ({ ...prev, uploadedFiles: [...prev.uploadedFiles, ...files] }));
                  }} />
                  <Upload className="mx-auto text-gray-400 mb-4" size={40} />
                  <p className="font-medium text-gray-700">Wgraj skany dokumentów</p>
                  <p className="text-xs text-gray-500 mt-2">Dyplomy, świadectwa, certyfikaty, listy intencyjne.</p>
                </div>

                {formData.uploadedFiles.length > 0 && (
                  <div className="mt-4 bg-gray-50 rounded-xl p-4">
                    <h4 className="text-xs font-bold text-gray-500 uppercase mb-2">Dodane pliki:</h4>
                    <ul className="space-y-2">
                      {formData.uploadedFiles.map((f, i) => (
                        <li key={i} className="flex items-center gap-2 text-sm text-gray-700">
                          <FileText size={16} className="text-blue-500" /> {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* NAVIGATION BUTTONS */}
          <div className="fixed bottom-0 left-0 right-0 bg-white border-t p-4 z-20">
            <div className="max-w-3xl mx-auto flex justify-between items-center">
              <button
                onClick={() => step > 1 ? setStep(step - 1) : setView('welcome')}
                className="px-6 py-3 rounded-xl font-bold text-gray-600 hover:bg-gray-100 transition"
              >
                Wstecz
              </button>

              {step < 7 ? (
                <button
                  onClick={() => {
                    if (step === 1) {
                      const warns = validateWarnings();
                      if (warns.length > 0) {
                        setModal({
                          isOpen: true,
                          title: 'Ostrzeżenie',
                          message: 'Twoje odpowiedzi wskazują na ryzyko odrzucenia wniosku:\n\n' + warns.map(w => `- ${w}`).join('\n') + '\n\nCzy chcesz kontynuować mimo to?',
                          type: 'warning',
                          onConfirm: () => { setModal({ isOpen: false }); setStep(step + 1); },
                          onCancel: () => setModal({ isOpen: false })
                        });
                        return;
                      }
                    }
                    setStep(step + 1);
                    window.scrollTo(0, 0);
                  }}
                  className="px-8 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 transition transform hover:scale-105 flex items-center gap-2"
                >
                  Dalej <ChevronRight size={20} />
                </button>
              ) : (
                <button
                  onClick={saveToFirebase}
                  className="px-8 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 shadow-lg shadow-green-200 transition transform hover:scale-105 flex items-center gap-2"
                >
                  Wyślij Zgłoszenie <CheckCircle size={20} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Operator view
  if (view === 'operator') {
    return (
      <div className="min-h-screen bg-slate-100 p-6 font-sans">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex justify-between items-center bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
            <div>
              <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
                <div className="bg-blue-600 text-white p-2 rounded-lg"><Database size={24} /></div>
                Panel Operatora
              </h2>
              <p className="text-xs text-slate-500 mt-1 ml-12">Zarządzanie wnioskami i generator dokumentów</p>
            </div>
            <div className="flex gap-3">
              <button onClick={fetchApps} className="px-4 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition text-sm font-bold">Odśwież</button>
              <button onClick={() => setView('welcome')} className="px-4 py-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition text-sm">Wyloguj</button>
            </div>
          </div>

          {applications.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl text-center text-slate-400">
              {firebaseReady ? 'Brak zgłoszeń. Kliknij "Odśwież" aby pobrać dane.' : 'Ładowanie...'}
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="text-left p-4 text-xs font-bold text-slate-500 uppercase">ID</th>
                    <th className="text-left p-4 text-xs font-bold text-slate-500 uppercase">Kandydat</th>
                    <th className="text-left p-4 text-xs font-bold text-slate-500 uppercase">PKD</th>
                    <th className="text-left p-4 text-xs font-bold text-slate-500 uppercase">Kwota</th>
                    <th className="text-left p-4 text-xs font-bold text-slate-500 uppercase">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app, i) => (
                    <tr key={i} className="border-t hover:bg-slate-50">
                      <td className="p-4 font-mono text-sm">{app.id}</td>
                      <td className="p-4">{app.firstName} {app.lastName}</td>
                      <td className="p-4 text-sm text-slate-600">{app.pkdCode}</td>
                      <td className="p-4 font-bold">{parseInt(app.requestedAmount || 0).toLocaleString()} PLN</td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${app.status === 'new' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                          {app.status === 'new' ? 'Nowy' : app.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
