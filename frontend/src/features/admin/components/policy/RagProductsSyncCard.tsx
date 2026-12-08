'use client';

import { RagProductsInfo } from '@admin/types';
import { Button } from '@admin/components/ui/button';
import { Bot, Database, RefreshCw, Sparkles } from 'lucide-react';

interface RagProductsSyncCardProps {
  info: RagProductsInfo | null;
  loading: boolean;
  syncing: boolean;
  onSync: () => void;
  onRefresh?: () => void;
}

export default function RagProductsSyncCard({
  info,
  loading,
  syncing,
  onSync,
  onRefresh,
}: RagProductsSyncCardProps) {
  const hasError = !!info?.error || info?.status === 'error';
  const notCreated = !hasError && (info?.exists === false || info?.status === 'not_created');
  const modelName = info?.model ?? 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2';
  const shortModel = modelName.includes('/') ? modelName.split('/').pop() : modelName;
  const collectionName = info?.collection ?? 'fashion_products';
  const pointsCount = info?.points_count ?? 0;
  const vectorDim = info?.vector_size ?? 384;
  const distance = info?.distance ?? 'Cosine';

  const badgeClass = hasError
    ? 'bg-rose-50 text-rose-700 border-rose-200'
    : notCreated || pointsCount === 0
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  const statusText = loading
    ? 'Đang tải'
    : hasError
      ? 'Mất kết nối'
      : notCreated
        ? 'Chưa tạo collection'
        : pointsCount === 0
          ? 'Chưa có dữ liệu'
          : (info?.status ?? 'green');

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-indigo-50/50 border border-indigo-200/70 rounded-xl text-xs">
      {/* Chatbot RAG Model Info */}
      <div className="flex items-center gap-2 text-slate-600 flex-wrap">
        <Bot className="w-4 h-4 text-indigo-600 shrink-0" />
        <span className="font-semibold text-slate-700">Chatbot RAG Sản phẩm:</span>
        <span
          className="font-mono text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 text-[11px]"
          title={modelName}
        >
          {shortModel}
        </span>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
          {vectorDim} chiều • {distance}
        </span>
      </div>

      {/* Qdrant Status + Sync Action */}
      <div className="flex items-center gap-2 text-slate-600 flex-wrap">
        <Database className="w-4 h-4 text-indigo-500" />
        <span className="font-semibold text-slate-700">Qdrant:</span>
        <span className="font-mono text-slate-800">{collectionName}</span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-[#0099FF] border border-sky-200">
          {pointsCount.toLocaleString('vi-VN')} sản phẩm
        </span>
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}`}>
          {statusText}
        </span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || syncing}
            className="text-slate-400 hover:text-slate-700 transition-colors ml-0.5 cursor-pointer"
            title="Tải lại trạng thái Chatbot RAG"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
        <Button
          size="sm"
          variant="default"
          onClick={onSync}
          disabled={syncing}
          className="h-7 px-3 text-xs font-semibold gap-1.5 ml-1 bg-indigo-600 hover:bg-indigo-700 text-white"
        >
          {syncing ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang đồng bộ...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" /> Đồng bộ Chatbot RAG
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
