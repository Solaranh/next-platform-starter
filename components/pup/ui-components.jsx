'use client';

import { X, Info } from 'lucide-react';

export const Modal = ({ isOpen, title, message, onConfirm, onCancel, type = 'info', children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4 backdrop-blur-sm animation-fade-in">
      <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 transform transition-all scale-100 max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-start mb-4">
          <h3 className={`text-xl font-bold ${type === 'alert' ? 'text-red-600' : type === 'warning' ? 'text-amber-600' : 'text-gray-900'}`}>
            {title}
          </h3>
          <button onClick={onCancel || onConfirm} className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>
        <div className="text-gray-600 mb-6 leading-relaxed whitespace-pre-wrap text-sm overflow-y-auto custom-scrollbar">
          {message}
          {children}
        </div>
        <div className="flex justify-end gap-3 pt-4 border-t mt-auto">
          {onCancel && (
            <button
              onClick={onCancel}
              className="px-5 py-2.5 text-gray-700 font-medium hover:bg-gray-100 rounded-lg transition-colors"
            >
              Anuluj
            </button>
          )}
          <button
            onClick={onConfirm}
            className={`px-5 py-2.5 text-white font-medium rounded-lg transition-colors shadow-sm ${
              type === 'alert' ? 'bg-red-600 hover:bg-red-700' : type === 'warning' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {type === 'confirm' ? 'Potwierdź' : 'Zamknij'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const InfoTooltip = ({ text }) => (
  <div className="group relative inline-block ml-2 z-10 align-middle">
    <Info className="text-blue-500 cursor-help" size={16} />
    <div className="invisible group-hover:visible absolute z-50 w-72 p-4 bg-slate-800 text-white text-xs rounded-xl shadow-xl -left-32 bottom-full mb-3 opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none border border-slate-700">
      {text}
      <div className="absolute left-1/2 -bottom-1.5 w-3 h-3 bg-slate-800 transform -translate-x-1/2 rotate-45 border-r border-b border-slate-700"></div>
    </div>
  </div>
);
