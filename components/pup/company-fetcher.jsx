'use client';

import { useState } from 'react';
import { Search, Loader2 } from 'lucide-react';

export const CompanyFetcher = ({ onFetch }) => {
  const [nip, setNip] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchCompany = () => {
    if (nip.length < 10) return;
    setLoading(true);
    // Simulating CEIDG/KRS API
    setTimeout(() => {
      setLoading(false);
      onFetch({
        companyName: `Firma Przykładowa (NIP: ${nip})`,
        pkd: '41.20.Z'
      });
    }, 1000);
  };

  return (
    <div className="flex gap-2 mt-2">
      <input
        className="input-sm flex-1"
        placeholder="Wpisz NIP pracodawcy..."
        value={nip}
        onChange={e => setNip(e.target.value)}
        maxLength={10}
      />
      <button
        onClick={fetchCompany}
        disabled={loading || nip.length < 10}
        className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1 rounded text-xs flex items-center border"
      >
        {loading ? <Loader2 className="animate-spin" size={12}/> : <Search size={12}/>}
        <span className="ml-1">Pobierz z CEIDG/KRS</span>
      </button>
    </div>
  );
};
